import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FocusView } from './components/FocusView';
import { FilterToolbar } from './components/FilterToolbar';
import { Header } from './components/Header';
import { KnownView } from './components/KnownView';
import { LoginScreen } from './components/LoginScreen';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Toast } from './components/Toast';
import { WordList } from './components/WordList';
import {
  GitHubApiError,
  loadAndSyncWorkspace,
  pushModifiedFiles,
  serializeWorkFileContent,
  type PendingFileUpdate,
} from './services/github';
import type {
  ActiveTab,
  DisplayedWord,
  FilterState,
  RepoSession,
  SourceFile,
  ToastMessage,
  ViewMode,
  VocabDataSnapshot,
  VocabEntry,
  WordActionMode,
  WorkFileState,
} from './types';
import { buildCategoryFamilyGroups } from './utils/categories';
import {
  buildAiPrompt,
  buildJishoUrl,
  serializeJsonArray,
  serializeJsonObject,
} from './utils/japanese';
import {
  clearStoredSession,
  loadStoredSession,
  saveStoredSession,
} from './utils/sessionStorage';
import {
  adjustWordStars,
  buildGlobalWordMetadataMap,
  buildWordMetadataMap,
  cloneSnapshot,
  computeDirtyState,
  computeDisplayedWords,
  countCountableWords,
  createDefaultFilterState,
  findNextBookmarkIndex,
  generateShuffleRanks,
  markWordAsKnown,
  restoreKnownWord,
  restoreKnownWords,
  setWordStars,
  toggleWordBookmark,
} from './utils/vocabState';

const STAR_INPUT_DEBOUNCE_MS = 550;

interface PendingStarBuffer {
  digits: string;
  filename: string;
  originalIndex: number;
  base: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function App() {
  // Session persisted in localStorage (cleared on logout / 401; never logged)
  const [session, setSession] = useState<RepoSession | null>(null);
  const [initialRepo, setInitialRepo] = useState<string>('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [sources, setSources] = useState<SourceFile[]>([]);
  const [workFilesMeta, setWorkFilesMeta] = useState<WorkFileState[]>([]);

  // Mutable in-memory data vs last saved GitHub snapshot
  const [snapshot, setSnapshot] = useState<VocabDataSnapshot>({
    workFiles: {},
    known: [],
    bookmarks: {},
  });
  const [savedSnapshot, setSavedSnapshot] = useState<VocabDataSnapshot>({
    workFiles: {},
    known: [],
    bookmarks: {},
  });
  const [undoStack, setUndoStack] = useState<VocabDataSnapshot[]>([]);

  // Latest snapshot ref for safe timer flushes (avoids nested setState in StrictMode)
  const snapshotRef = useRef<VocabDataSnapshot>(snapshot);
  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<ActiveTab>({ kind: 'known' });
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [wordActionMode, setWordActionMode] = useState<WordActionMode>('jisho');
  const [reverseMode, setReverseMode] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [filter, setFilter] = useState<FilterState>(() =>
    createDefaultFilterState(),
  );
  // Coupled furigana + romaji visibility (or revealed word in reverse mode; hidden by default)
  const [revealedWords, setRevealedWords] = useState<Set<string>>(
    () => new Set(),
  );
  // Inline translations visibility (when toggled in translations mode or with 'T')
  const [shownTranslations, setShownTranslations] = useState<Set<string>>(
    () => new Set(),
  );

  // Numeric star input buffer
  const [pendingStarsInput, setPendingStarsInput] = useState<string | null>(null);
  const starBufferRef = useRef<PendingStarBuffer | null>(null);
  const starTimerRef = useRef<number | null>(null);

  // Save / Reload / Modal / Toast state
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now();
      setToast({ id, text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 2600);
    },
    [],
  );

  const cancelStarBuffer = useCallback(() => {
    if (starTimerRef.current !== null) {
      window.clearTimeout(starTimerRef.current);
      starTimerRef.current = null;
    }
    starBufferRef.current = null;
    setPendingStarsInput(null);
  }, []);

  const commitSnapshotWithUndo = useCallback(
    (prev: VocabDataSnapshot, next: VocabDataSnapshot) => {
      snapshotRef.current = next;
      setUndoStack((stack) => [...stack.slice(-99), prev]);
      setSnapshot(next);
    },
    [],
  );

  const flushStarBuffer = useCallback((): VocabDataSnapshot => {
    if (starTimerRef.current !== null) {
      window.clearTimeout(starTimerRef.current);
      starTimerRef.current = null;
    }
    const pending = starBufferRef.current;
    starBufferRef.current = null;
    setPendingStarsInput(null);
    if (!pending) return snapshotRef.current;

    const value = Number.parseInt(pending.digits, 10);
    if (!Number.isFinite(value) || value < 0) return snapshotRef.current;

    const prev = snapshotRef.current;
    const next = setWordStars(
      prev,
      pending.filename,
      pending.originalIndex,
      value,
    );
    if (!next) return prev;

    commitSnapshotWithUndo(prev, next);
    showToast(`« ${pending.base} » → ${Math.min(999, value)} étoile${value > 1 ? 's' : ''}`);
    return next;
  }, [commitSnapshotWithUndo, showToast]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      if (starTimerRef.current !== null) {
        window.clearTimeout(starTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const dirtyState = useMemo(
    () => computeDirtyState(snapshot, savedSnapshot),
    [snapshot, savedSnapshot],
  );

  // Protect against closing tab / reloading with unsaved changes
  useEffect(() => {
    if (!dirtyState.hasUnsavedChanges) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirtyState.hasUnsavedChanges]);

  const applyWorkspaceData = useCallback(
    (loaded: Awaited<ReturnType<typeof loadAndSyncWorkspace>>) => {
      cancelStarBuffer();
      const workMap: Record<string, string[]> = {};
      for (const wf of loaded.workFiles) {
        workMap[wf.filename] = [...wf.words];
      }
      const initialSnapshot: VocabDataSnapshot = {
        workFiles: workMap,
        known: [...loaded.known],
        bookmarks: { ...loaded.bookmarks },
      };

      snapshotRef.current = cloneSnapshot(initialSnapshot);
      setSources(loaded.sources);
      setWorkFilesMeta(loaded.workFiles);
      setSnapshot(cloneSnapshot(initialSnapshot));
      setSavedSnapshot(cloneSnapshot(initialSnapshot));
      setUndoStack([]);
      setSyncError(null);

      setActiveTab((prev) => {
        if (
          prev.kind === 'list' &&
          loaded.workFiles.some((w) => w.filename === prev.filename)
        ) {
          return prev;
        }
        const first = loaded.workFiles[0];
        return first ? { kind: 'list', filename: first.filename } : { kind: 'known' };
      });
      setActiveIndex(0);
      setRevealedWords(new Set());
      setShownTranslations(new Set());
    },
    [cancelStarBuffer],
  );

  // Auto-restore session from localStorage on initial load
  useEffect(() => {
    const stored = loadStoredSession();
    if (!stored) return;

    let cancelled = false;
    setInitialRepo(`${stored.owner}/${stored.repo}`);
    setConnecting(true);
    setConnectError(null);

    loadAndSyncWorkspace(stored)
      .then((loaded) => {
        if (cancelled) return;
        setSession(stored);
        applyWorkspaceData(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof GitHubApiError && err.status === 401) {
          clearStoredSession();
          setConnectError(
            'Session expirée ou token invalide. Le token enregistré a été supprimé, veuillez vous reconnecter.',
          );
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de restaurer la session GitHub.';
        setConnectError(message);
      })
      .finally(() => {
        if (!cancelled) setConnecting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [applyWorkspaceData]);

  const handleConnect = useCallback(
    async (owner: string, repo: string, token: string) => {
      const nextSession: RepoSession = { owner, repo, token };
      setConnecting(true);
      setConnectError(null);
      try {
        const loaded = await loadAndSyncWorkspace(nextSession);
        saveStoredSession(nextSession);
        setSession(nextSession);
        setInitialRepo(`${owner}/${repo}`);
        applyWorkspaceData(loaded);
        if (loaded.createdFiles.length > 0) {
          showToast(
            `Initialisé ${loaded.createdFiles.length} fichier(s) dans /work/`,
            'success',
          );
        }
      } catch (err) {
        if (err instanceof GitHubApiError && err.status === 401) {
          clearStoredSession();
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de se connecter au dépôt GitHub.';
        setConnectError(message);
      } finally {
        setConnecting(false);
      }
    },
    [applyWorkspaceData, showToast],
  );

  const handleReload = useCallback(async () => {
    if (!session) return;
    if (
      dirtyState.hasUnsavedChanges &&
      !window.confirm(
        'Des modifications non enregistrées sont en mémoire. Recharger depuis GitHub les effacera. Continuer ?',
      )
    ) {
      return;
    }

    setReloading(true);
    try {
      const loaded = await loadAndSyncWorkspace(session);
      applyWorkspaceData(loaded);
      showToast('Dépôt rechargé depuis GitHub', 'success');
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 401) {
        clearStoredSession();
        setSyncError(
          'Token GitHub invalide ou expiré (401). Le token local a été supprimé — reconnectez-vous après avoir sauvegardé vos changements.',
        );
        showToast('Token invalide ou expiré (401)', 'error');
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Erreur lors du rechargement.';
      setSyncError(message);
      showToast(message, 'error');
    } finally {
      setReloading(false);
    }
  }, [session, dirtyState.hasUnsavedChanges, applyWorkspaceData, showToast]);

  const handleDisconnect = useCallback(() => {
    if (
      dirtyState.hasUnsavedChanges &&
      !window.confirm(
        'Vous avez des modifications non enregistrées. Quitter et vider la mémoire ?',
      )
    ) {
      return;
    }
    cancelStarBuffer();
    clearStoredSession();
    const emptySnapshot: VocabDataSnapshot = {
      workFiles: {},
      known: [],
      bookmarks: {},
    };
    snapshotRef.current = emptySnapshot;
    setSession(null);
    setSources([]);
    setWorkFilesMeta([]);
    setSnapshot(emptySnapshot);
    setSavedSnapshot(emptySnapshot);
    setUndoStack([]);
    setSyncError(null);
    setConnectError(null);
    setFilter(createDefaultFilterState());
    setRevealedWords(new Set());
    setShownTranslations(new Set());
    setReverseMode(false);
    setWordActionMode('jisho');
  }, [dirtyState.hasUnsavedChanges, cancelStarBuffer]);

  // Global & per-deck metadata maps
  const globalMetaByWord = useMemo(
    () => buildGlobalWordMetadataMap(sources, workFilesMeta),
    [sources, workFilesMeta],
  );

  const metaByDeck = useMemo(() => {
    const map: Record<string, Record<string, VocabEntry>> = {};
    const workByFile = new Map(workFilesMeta.map((w) => [w.filename, w]));
    for (const src of sources) {
      map[src.filename] = buildWordMetadataMap(src, workByFile.get(src.filename));
    }
    for (const wf of workFilesMeta) {
      if (!map[wf.filename]) {
        map[wf.filename] = buildWordMetadataMap(undefined, wf);
      }
    }
    return map;
  }, [sources, workFilesMeta]);

  // Active list words & displayed items
  const activeFilename =
    activeTab.kind === 'list' ? activeTab.filename : null;
  const activeWorkMeta = useMemo(
    () =>
      activeFilename
        ? workFilesMeta.find((w) => w.filename === activeFilename)
        : undefined,
    [activeFilename, workFilesMeta],
  );
  const activeSource = useMemo(
    () =>
      activeFilename
        ? sources.find((s) => s.filename === activeFilename)
        : undefined,
    [activeFilename, sources],
  );
  const activeDeckLabel = activeWorkMeta?.label ?? activeSource?.label ?? activeFilename ?? undefined;

  const activeMetaByWord = useMemo(
    () => (activeFilename ? metaByDeck[activeFilename] ?? {} : {}),
    [activeFilename, metaByDeck],
  );

  const activeRawWords = useMemo(() => {
    if (!activeFilename) return [];
    return snapshot.workFiles[activeFilename] ?? [];
  }, [activeFilename, snapshot.workFiles]);

  const totalCountableInList = useMemo(
    () => countCountableWords(activeRawWords, activeMetaByWord),
    [activeRawWords, activeMetaByWord],
  );

  const categoryFamilies = useMemo(
    () => buildCategoryFamilyGroups(activeRawWords, activeMetaByWord),
    [activeRawWords, activeMetaByWord],
  );

  const activeBookmarks = useMemo(() => {
    if (!activeFilename) return [];
    return snapshot.bookmarks[activeFilename] ?? [];
  }, [activeFilename, snapshot.bookmarks]);

  const {
    items: displayedItems,
    totalMatchingBeforeBatch,
    totalMatchingRaw,
    displayedCountableCount,
    currentPage,
    totalPages,
    rangeStart,
  } = useMemo(
    () =>
      computeDisplayedWords(
        activeRawWords,
        activeBookmarks,
        filter,
        activeMetaByWord,
      ),
    [activeRawWords, activeBookmarks, filter, activeMetaByWord],
  );

  const revealableDisplayedWords = useMemo(() => {
    const set = new Set<string>();
    for (const item of displayedItems) {
      if (reverseMode || item.furigana || item.romaji) {
        set.add(item.base);
      }
    }
    return [...set];
  }, [displayedItems, reverseMode]);

  const hasRevealableReadings = revealableDisplayedWords.length > 0;
  const allReadingsRevealed =
    hasRevealableReadings &&
    revealableDisplayedWords.every((w) => revealedWords.has(w));

  // Keep activeIndex clamped within displayedItems
  const safeActiveIndex =
    displayedItems.length === 0
      ? 0
      : Math.min(Math.max(0, activeIndex), displayedItems.length - 1);

  const pushSnapshot = useCallback(
    (next: VocabDataSnapshot) => {
      const prev = snapshotRef.current;
      commitSnapshotWithUndo(prev, next);
    },
    [commitSnapshotWithUndo],
  );

  const handleUndo = useCallback(() => {
    if (starBufferRef.current) {
      cancelStarBuffer();
      showToast('Saisie d’étoiles annulée');
      return;
    }
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1]!;
      snapshotRef.current = previous;
      setSnapshot(previous);
      showToast('Action annulée');
      return stack.slice(0, -1);
    });
  }, [cancelStarBuffer, showToast]);

  const handleSave = useCallback(async () => {
    if (!session || saving) return;
    const effectiveSnapshot = flushStarBuffer();
    const effectiveDirty = computeDirtyState(effectiveSnapshot, savedSnapshot);

    if (!effectiveDirty.hasUnsavedChanges) {
      showToast('Aucune modification à enregistrer');
      return;
    }

    const workMetaByFile = new Map(
      workFilesMeta.map((wf) => [wf.filename, wf]),
    );
    const sourceByFile = new Map(sources.map((s) => [s.filename, s]));
    const updates: PendingFileUpdate[] = [];

    for (const filename of effectiveDirty.dirtyWorkFiles) {
      const words = effectiveSnapshot.workFiles[filename] ?? [];
      const meta = workMetaByFile.get(filename);
      const src = sourceByFile.get(filename);
      updates.push({
        path: `work/${filename}`,
        content: serializeWorkFileContent(words, meta, src?.entries),
        message: `vocab: update work/${filename}`,
      });
    }

    if (effectiveDirty.dirtyKnown) {
      updates.push({
        path: 'work/known.json',
        content: serializeJsonArray(effectiveSnapshot.known),
        message: 'vocab: update work/known.json',
      });
    }

    if (effectiveDirty.dirtyBookmarks) {
      updates.push({
        path: 'work/bookmarks.json',
        content: serializeJsonObject(effectiveSnapshot.bookmarks),
        message: 'vocab: update work/bookmarks.json',
      });
    }

    setSaving(true);
    setSyncError(null);
    try {
      await pushModifiedFiles(session, updates);
      setSavedSnapshot(cloneSnapshot(effectiveSnapshot));
      showToast(
        `Enregistré sur GitHub ✓ (${updates.length} fichier${updates.length > 1 ? 's' : ''})`,
        'success',
      );
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 401) {
        clearStoredSession();
        const msg =
          'Token GitHub invalide ou expiré (401). Le token local a été supprimé. Vos modifications restent en mémoire.';
        setSyncError(msg);
        showToast('Token invalide ou expiré (401)', 'error');
        return;
      }
      const message =
        err instanceof GitHubApiError
          ? err.message
          : 'Erreur lors de la sauvegarde sur GitHub.';
      setSyncError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  }, [
    session,
    saving,
    flushStarBuffer,
    savedSnapshot,
    workFilesMeta,
    sources,
    showToast,
  ]);

  const handleOpenJisho = useCallback(
    (baseWord: string, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      // Open window synchronously before async clipboard write to avoid popup blockers
      window.open(buildJishoUrl(baseWord), 'jisho_lookup');
      void copyTextToClipboard(baseWord);
      showToast(`« ${baseWord} » copié + Jisho ouvert`);
    },
    [showToast],
  );

  const handleToggleTranslation = useCallback(
    (item: DisplayedWord, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      setShownTranslations((prev) => {
        const next = new Set(prev);
        if (next.has(item.base)) {
          next.delete(item.base);
        } else {
          next.add(item.base);
        }
        return next;
      });
      if (item.translations.length === 0) {
        showToast(`Aucune traduction disponible pour « ${item.base} »`);
      }
    },
    [showToast],
  );

  const handleWordPrimaryAction = useCallback(
    (item: DisplayedWord, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      if (wordActionMode === 'translations') {
        handleToggleTranslation(item, index);
        return;
      }
      handleOpenJisho(item.base, index);
    },
    [wordActionMode, handleToggleTranslation, handleOpenJisho],
  );

  const handleCopyAiPrompt = useCallback(
    (baseWord: string, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      const prompt = buildAiPrompt(baseWord, activeDeckLabel);
      void copyTextToClipboard(prompt).then((ok) => {
        showToast(
          ok
            ? `Prompt IA copié pour « ${baseWord} »`
            : 'Impossible d’accéder au presse-papier',
          ok ? 'info' : 'error',
        );
      });
    },
    [activeDeckLabel, showToast],
  );

  const handleToggleReading = useCallback((baseWord: string, index?: number) => {
    if (index !== undefined) setActiveIndex(index);
    setRevealedWords((prev) => {
      const next = new Set(prev);
      if (next.has(baseWord)) {
        next.delete(baseWord);
      } else {
        next.add(baseWord);
      }
      return next;
    });
  }, []);

  const handleToggleAllReadings = useCallback(() => {
    if (!hasRevealableReadings) return;
    setRevealedWords((prev) => {
      const next = new Set(prev);
      if (allReadingsRevealed) {
        for (const w of revealableDisplayedWords) next.delete(w);
      } else {
        for (const w of revealableDisplayedWords) next.add(w);
      }
      return next;
    });
  }, [hasRevealableReadings, allReadingsRevealed, revealableDisplayedWords]);

  const handleToggleReverseMode = useCallback(() => {
    setReverseMode((prev) => !prev);
    setRevealedWords(new Set());
  }, []);

  const handleAdjustStars = useCallback(
    (item: DisplayedWord, delta: 1 | -1, index?: number) => {
      if (!activeFilename) return;
      flushStarBuffer();
      if (index !== undefined) setActiveIndex(index);
      const current = snapshotRef.current;
      const next = adjustWordStars(
        current,
        activeFilename,
        item.originalIndex,
        delta,
      );
      if (next) {
        commitSnapshotWithUndo(current, next);
      }
    },
    [activeFilename, flushStarBuffer, commitSnapshotWithUndo],
  );

  const handleDigitStarInput = useCallback(
    (item: DisplayedWord, digit: string) => {
      if (!activeFilename) return;
      const existing = starBufferRef.current;
      if (
        existing &&
        (existing.filename !== activeFilename ||
          existing.originalIndex !== item.originalIndex)
      ) {
        flushStarBuffer();
      }
      const nextDigits =
        starBufferRef.current &&
        starBufferRef.current.filename === activeFilename &&
        starBufferRef.current.originalIndex === item.originalIndex
          ? `${starBufferRef.current.digits}${digit}`.slice(0, 3)
          : digit;

      starBufferRef.current = {
        digits: nextDigits,
        filename: activeFilename,
        originalIndex: item.originalIndex,
        base: item.base,
      };
      setPendingStarsInput(nextDigits);
      if (starTimerRef.current !== null) {
        window.clearTimeout(starTimerRef.current);
      }
      starTimerRef.current = window.setTimeout(() => {
        flushStarBuffer();
      }, STAR_INPUT_DEBOUNCE_MS);
    },
    [activeFilename, flushStarBuffer],
  );

  const handleToggleBookmark = useCallback(
    (baseWord: string, index?: number) => {
      if (!activeFilename) return;
      flushStarBuffer();
      if (index !== undefined) setActiveIndex(index);
      const current = snapshotRef.current;
      const next = toggleWordBookmark(current, activeFilename, baseWord);
      commitSnapshotWithUndo(current, next);
    },
    [activeFilename, flushStarBuffer, commitSnapshotWithUndo],
  );

  const handleMarkKnown = useCallback(
    (baseWord: string, index?: number) => {
      if (!activeFilename) return;
      cancelStarBuffer();
      if (index !== undefined) setActiveIndex(index);
      const current = snapshotRef.current;
      const next = markWordAsKnown(current, activeFilename, baseWord);
      commitSnapshotWithUndo(current, next);
      showToast(
        `« ${baseWord} » → known.json (${activeDeckLabel ?? activeFilename})`,
      );
    },
    [activeFilename, activeDeckLabel, cancelStarBuffer, commitSnapshotWithUndo, showToast],
  );

  const handleRestoreKnown = useCallback(
    (word: string, sourceFilename: string) => {
      const { next, restoredTo } = restoreKnownWord(
        snapshotRef.current,
        word,
        sources,
        sourceFilename,
      );
      pushSnapshot(next);
      if (restoredTo.length > 0) {
        showToast(`« ${word} » restauré dans ${restoredTo.join(', ')}`);
      } else {
        showToast(
          `« ${word} » retiré de known.json (hors source)`,
          'info',
        );
      }
    },
    [sources, pushSnapshot, showToast],
  );

  const handleRestoreDeck = useCallback(
    (words: string[], deckLabel: string, sourceFilename: string) => {
      if (words.length === 0) return;
      const { next, removedCount, restoredFiles } = restoreKnownWords(
        snapshotRef.current,
        words,
        sources,
        sourceFilename,
      );
      if (removedCount === 0 && restoredFiles.length === 0) return;
      pushSnapshot(next);
      if (restoredFiles.length > 0) {
        showToast(
          `${words.length} mot${words.length > 1 ? 's' : ''} de ${deckLabel} restauré${words.length > 1 ? 's' : ''} (Ctrl+Z pour annuler)`,
          'success',
        );
      } else {
        showToast(
          `${removedCount} mot${removedCount > 1 ? 's' : ''} retiré${removedCount > 1 ? 's' : ''} de known.json`,
          'info',
        );
      }
    },
    [sources, pushSnapshot, showToast],
  );

  const handleRestoreAllKnown = useCallback(() => {
    const current = snapshotRef.current;
    if (current.known.length === 0) return;
    const { next, removedCount } = restoreKnownWords(
      current,
      current.known,
      sources,
    );
    if (removedCount === 0) return;
    pushSnapshot(next);
    showToast(
      `Tous les mots connus (${removedCount}) ont été restaurés (Ctrl+Z pour annuler)`,
      'success',
    );
  }, [sources, pushSnapshot, showToast]);

  const handleSelectTab = useCallback(
    (tab: ActiveTab) => {
      flushStarBuffer();
      setActiveTab(tab);
      setActiveIndex(0);
      setRevealedWords(new Set());
      setShownTranslations(new Set());
      setFilter((prev) => ({
        ...prev,
        categories: [],
        batchPage: 1,
        shuffleOrder:
          tab.kind === 'list' && prev.shuffle
            ? generateShuffleRanks(
                snapshotRef.current.workFiles[tab.filename]?.length ?? 0,
              )
            : prev.shuffleOrder,
      }));
    },
    [flushStarBuffer],
  );

  const handleSelectIndex = useCallback(
    (nextIdx: number) => {
      flushStarBuffer();
      setActiveIndex(nextIdx);
    },
    [flushStarBuffer],
  );

  const handleUpdateFilter = useCallback((patch: Partial<FilterState>) => {
    setFilter((prev) => ({
      ...prev,
      ...patch,
      batchPage: patch.batchPage ?? 1,
    }));
    setActiveIndex(0);
  }, []);

  const handleChangePage = useCallback(
    (page: number) => {
      flushStarBuffer();
      setFilter((prev) => ({ ...prev, batchPage: page }));
      setActiveIndex(0);
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [flushStarBuffer],
  );

  const handleToggleShuffle = useCallback(() => {
    setFilter((prev) => {
      const nextShuffle = !prev.shuffle;
      return {
        ...prev,
        shuffle: nextShuffle,
        batchPage: 1,
        shuffleOrder: nextShuffle
          ? generateShuffleRanks(activeRawWords.length)
          : prev.shuffleOrder,
      };
    });
    setActiveIndex(0);
  }, [activeRawWords.length]);

  const handleReshuffle = useCallback(() => {
    setFilter((prev) => ({
      ...prev,
      shuffle: true,
      batchPage: 1,
      shuffleOrder: generateShuffleRanks(activeRawWords.length),
    }));
    setActiveIndex(0);
  }, [activeRawWords.length]);

  const handleResetFilters = useCallback(() => {
    setFilter(createDefaultFilterState());
    setActiveIndex(0);
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    if (!session) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase() ?? '';
      const isTyping =
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable === true;

      // Ctrl+S / Cmd+S always saves
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }

      // Escape closes modal, cancels pending numeric star input, or blurs search input
      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (starBufferRef.current) {
          cancelStarBuffer();
          showToast('Saisie d’étoiles annulée');
          return;
        }
        if (isTyping && target) {
          target.blur();
          return;
        }
      }

      if (isTyping) return;

      // '?' toggles shortcuts modal (may carry shiftKey depending on keyboard layout)
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (shortcutsOpen) return;

      // Ctrl+Z / Cmd+Z Undo
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z'
      ) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Ctrl+Delete / Ctrl+Backspace (or Cmd on macOS) marks current word as known
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        (e.key === 'Delete' || e.key === 'Backspace')
      ) {
        if (activeTab.kind === 'list' && displayedItems[safeActiveIndex]) {
          e.preventDefault();
          handleMarkKnown(displayedItems[safeActiveIndex]!.base);
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // '/' focuses search bar
      if (e.key === '/' && activeTab.kind === 'list') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      const lower = e.key.toLowerCase();

      // 'f' toggles Focus / List view
      if (lower === 'f' && activeTab.kind === 'list') {
        e.preventDefault();
        setViewMode((m) => (m === 'list' ? 'focus' : 'list'));
        return;
      }

      // 'v' toggles Reverse mode
      if (lower === 'v' && activeTab.kind === 'list') {
        e.preventDefault();
        handleToggleReverseMode();
        return;
      }

      if (activeTab.kind !== 'list' || displayedItems.length === 0) return;
      const currentItem = displayedItems[safeActiveIndex];
      if (!currentItem) return;

      // Digit keys 0-9 set star count with multi-digit debounce
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigitStarInput(currentItem, e.key);
        return;
      }

      if (e.key === 'ArrowDown' || lower === 'j') {
        e.preventDefault();
        flushStarBuffer();
        setActiveIndex((prev) =>
          Math.min(displayedItems.length - 1, prev + 1),
        );
        return;
      }

      if (e.key === 'ArrowUp' || lower === 'k') {
        e.preventDefault();
        flushStarBuffer();
        setActiveIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === 'ArrowRight' && viewMode === 'focus') {
        e.preventDefault();
        flushStarBuffer();
        setActiveIndex((prev) =>
          Math.min(displayedItems.length - 1, prev + 1),
        );
        return;
      }

      if (e.key === 'ArrowLeft' && viewMode === 'focus') {
        e.preventDefault();
        flushStarBuffer();
        setActiveIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === '+' || e.key === '*') {
        e.preventDefault();
        handleAdjustStars(currentItem, 1);
        return;
      }

      if (e.key === '-') {
        e.preventDefault();
        handleAdjustStars(currentItem, -1);
        return;
      }

      if (e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        handleMarkKnown(currentItem.base);
        return;
      }

      if (lower === 'r') {
        e.preventDefault();
        if (reverseMode || currentItem.furigana || currentItem.romaji) {
          handleToggleReading(currentItem.base);
        }
        return;
      }

      if (lower === 't') {
        e.preventDefault();
        handleToggleTranslation(currentItem);
        return;
      }

      if (lower === 'm') {
        e.preventDefault();
        handleToggleBookmark(currentItem.base);
        return;
      }

      if (lower === 'b') {
        e.preventDefault();
        flushStarBuffer();
        const nextIdx = findNextBookmarkIndex(displayedItems, safeActiveIndex);
        if (nextIdx === -1) {
          showToast('Aucun marque-page dans cette vue');
        } else {
          setActiveIndex(nextIdx);
        }
        return;
      }

      if (lower === 'i') {
        e.preventDefault();
        handleCopyAiPrompt(currentItem.base);
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        // Let focused buttons execute their own action if explicitly tabbed to
        if (tagName === 'BUTTON') return;
        e.preventDefault();
        if (reverseMode && !revealedWords.has(currentItem.base)) {
          handleToggleReading(currentItem.base);
          return;
        }
        handleWordPrimaryAction(currentItem);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    session,
    shortcutsOpen,
    activeTab.kind,
    displayedItems,
    safeActiveIndex,
    viewMode,
    reverseMode,
    revealedWords,
    cancelStarBuffer,
    flushStarBuffer,
    handleSave,
    handleUndo,
    handleAdjustStars,
    handleDigitStarInput,
    handleMarkKnown,
    handleToggleBookmark,
    handleToggleReading,
    handleToggleReverseMode,
    handleToggleTranslation,
    handleCopyAiPrompt,
    handleWordPrimaryAction,
    showToast,
  ]);

  const wordCountsByFile = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [k, list] of Object.entries(snapshot.workFiles)) {
      counts[k] = countCountableWords(list, metaByDeck[k]);
    }
    return counts;
  }, [snapshot.workFiles, metaByDeck]);

  const countableKnownCount = useMemo(
    () => countCountableWords(snapshot.known, globalMetaByWord),
    [snapshot.known, globalMetaByWord],
  );

  if (!session) {
    return (
      <LoginScreen
        loading={connecting}
        error={connectError}
        initialRepo={initialRepo}
        onConnect={handleConnect}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#1e1e1e] text-[#d4d4d4]">
      <Header
        repoSlug={`${session.owner}/${session.repo}`}
        workFiles={workFilesMeta}
        wordCountsByFile={wordCountsByFile}
        knownCount={countableKnownCount}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        dirtyState={dirtyState}
        saving={saving}
        reloading={reloading}
        canUndo={undoStack.length > 0 || pendingStarsInput !== null}
        viewMode={viewMode}
        onToggleViewMode={() =>
          setViewMode((m) => (m === 'list' ? 'focus' : 'list'))
        }
        onSave={handleSave}
        onUndo={handleUndo}
        onReload={handleReload}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onDisconnect={handleDisconnect}
      />

      {syncError && (
        <div
          role="alert"
          className="border-b border-[#f14c4c]/50 bg-[#3a1d1d] px-4 py-2 text-center text-xs text-[#f8b4b4]"
        >
          {syncError}
        </div>
      )}

      {workFilesMeta.length === 0 && activeTab.kind === 'list' ? (
        <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-[#969696]">
          Aucun fichier <code className="font-mono-ui text-[#e4e4e4]">.json</code>{' '}
          trouvé dans <code className="font-mono-ui text-[#e4e4e4]">/source/</code>.
        </div>
      ) : activeTab.kind === 'known' ? (
        <KnownView
          knownWords={snapshot.known}
          sources={sources}
          workFiles={snapshot.workFiles}
          metaByWord={globalMetaByWord}
          metaByDeck={metaByDeck}
          onRestore={handleRestoreKnown}
          onRestoreDeck={handleRestoreDeck}
          onRestoreAll={handleRestoreAllKnown}
          onOpenJisho={(w) => handleOpenJisho(w)}
        />
      ) : (
        <>
          <FilterToolbar
            filter={filter}
            displayedCount={displayedCountableCount}
            totalMatchingBeforeBatch={totalMatchingBeforeBatch}
            totalInList={totalCountableInList}
            categoryFamilies={categoryFamilies}
            hasRevealableReadings={hasRevealableReadings}
            allReadingsRevealed={allReadingsRevealed}
            wordActionMode={wordActionMode}
            reverseMode={reverseMode}
            searchInputRef={searchInputRef}
            onUpdateFilter={handleUpdateFilter}
            onChangeWordActionMode={setWordActionMode}
            onToggleReverseMode={handleToggleReverseMode}
            onToggleShuffle={handleToggleShuffle}
            onReshuffle={handleReshuffle}
            onResetFilters={handleResetFilters}
            onToggleAllReadings={handleToggleAllReadings}
          />

          <main>
            {viewMode === 'list' ? (
              <WordList
                items={displayedItems}
                activeIndex={safeActiveIndex}
                rangeStart={rangeStart}
                currentPage={currentPage}
                totalPages={totalPages}
                totalMatchingRaw={totalMatchingRaw}
                revealedWords={revealedWords}
                shownTranslations={shownTranslations}
                wordActionMode={wordActionMode}
                reverseMode={reverseMode}
                pendingStarsInput={pendingStarsInput}
                onChangePage={handleChangePage}
                onToggleReading={handleToggleReading}
                onSelectIndex={handleSelectIndex}
                onWordPrimaryAction={handleWordPrimaryAction}
                onOpenJisho={handleOpenJisho}
                onCopyAiPrompt={handleCopyAiPrompt}
                onAdjustStars={handleAdjustStars}
                onToggleBookmark={handleToggleBookmark}
                onMarkKnown={handleMarkKnown}
              />
            ) : (
              <FocusView
                items={displayedItems}
                activeIndex={safeActiveIndex}
                rangeStart={rangeStart}
                currentPage={currentPage}
                totalPages={totalPages}
                totalMatchingRaw={totalMatchingRaw}
                revealedWords={revealedWords}
                shownTranslations={shownTranslations}
                wordActionMode={wordActionMode}
                reverseMode={reverseMode}
                pendingStarsInput={pendingStarsInput}
                onChangePage={handleChangePage}
                onToggleReading={handleToggleReading}
                onSelectIndex={handleSelectIndex}
                onWordPrimaryAction={handleWordPrimaryAction}
                onOpenJisho={handleOpenJisho}
                onCopyAiPrompt={handleCopyAiPrompt}
                onAdjustStars={handleAdjustStars}
                onToggleBookmark={handleToggleBookmark}
                onMarkKnown={handleMarkKnown}
              />
            )}
          </main>
        </>
      )}

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      <Toast toast={toast} />
    </div>
  );
}

export default App;
