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
  WorkFileState,
} from './types';
import {
  buildAiPrompt,
  buildJishoUrl,
  serializeJsonArray,
  serializeJsonObject,
} from './utils/japanese';
import {
  adjustWordStars,
  cloneSnapshot,
  computeDirtyState,
  computeDisplayedWords,
  createDefaultFilterState,
  findNextBookmarkIndex,
  generateShuffleRanks,
  markWordAsKnown,
  restoreKnownWord,
  toggleWordBookmark,
} from './utils/vocabState';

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
  // RAM-only session & GitHub metadata
  const [session, setSession] = useState<RepoSession | null>(null);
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

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<ActiveTab>({ kind: 'known' });
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [activeIndex, setActiveIndex] = useState(0);
  const [filter, setFilter] = useState<FilterState>(() =>
    createDefaultFilterState(),
  );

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
      const workMap: Record<string, string[]> = {};
      for (const wf of loaded.workFiles) {
        workMap[wf.filename] = [...wf.words];
      }
      const initialSnapshot: VocabDataSnapshot = {
        workFiles: workMap,
        known: [...loaded.known],
        bookmarks: { ...loaded.bookmarks },
      };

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
    },
    [],
  );

  const handleConnect = useCallback(
    async (owner: string, repo: string, token: string) => {
      const nextSession: RepoSession = { owner, repo, token };
      setConnecting(true);
      setConnectError(null);
      try {
        const loaded = await loadAndSyncWorkspace(nextSession);
        setSession(nextSession);
        applyWorkspaceData(loaded);
        if (loaded.createdFiles.length > 0) {
          showToast(
            `Initialisé ${loaded.createdFiles.length} fichier(s) dans /work/`,
            'success',
          );
        }
      } catch (err) {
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
    setSession(null);
    setSources([]);
    setWorkFilesMeta([]);
    setSnapshot({ workFiles: {}, known: [], bookmarks: {} });
    setSavedSnapshot({ workFiles: {}, known: [], bookmarks: {} });
    setUndoStack([]);
    setSyncError(null);
    setConnectError(null);
    setFilter(createDefaultFilterState());
  }, [dirtyState.hasUnsavedChanges]);

  // Active list words & displayed items
  const activeFilename =
    activeTab.kind === 'list' ? activeTab.filename : null;
  const activeRawWords = useMemo(() => {
    if (!activeFilename) return [];
    return snapshot.workFiles[activeFilename] ?? [];
  }, [activeFilename, snapshot.workFiles]);

  const activeBookmarks = useMemo(() => {
    if (!activeFilename) return [];
    return snapshot.bookmarks[activeFilename] ?? [];
  }, [activeFilename, snapshot.bookmarks]);

  const { items: displayedItems, totalMatchingBeforeBatch } = useMemo(
    () => computeDisplayedWords(activeRawWords, activeBookmarks, filter),
    [activeRawWords, activeBookmarks, filter],
  );

  // Keep activeIndex clamped within displayedItems
  const safeActiveIndex =
    displayedItems.length === 0
      ? 0
      : Math.min(Math.max(0, activeIndex), displayedItems.length - 1);

  const pushSnapshot = useCallback((next: VocabDataSnapshot) => {
    setSnapshot((prev) => {
      setUndoStack((stack) => [...stack.slice(-99), prev]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1]!;
      setSnapshot(previous);
      showToast('Action annulée');
      return stack.slice(0, -1);
    });
  }, [showToast]);

  const handleSave = useCallback(async () => {
    if (!session || saving) return;
    if (!dirtyState.hasUnsavedChanges) {
      showToast('Aucune modification à enregistrer');
      return;
    }

    const indentByFile = new Map(
      workFilesMeta.map((wf) => [wf.filename, wf.indent]),
    );
    const updates: PendingFileUpdate[] = [];

    for (const filename of dirtyState.dirtyWorkFiles) {
      const words = snapshot.workFiles[filename] ?? [];
      const indent = indentByFile.get(filename) ?? 2;
      updates.push({
        path: `work/${filename}`,
        content: serializeJsonArray(words, indent),
        message: `vocab: update work/${filename}`,
      });
    }

    if (dirtyState.dirtyKnown) {
      updates.push({
        path: 'work/known.json',
        content: serializeJsonArray(snapshot.known),
        message: 'vocab: update work/known.json',
      });
    }

    if (dirtyState.dirtyBookmarks) {
      updates.push({
        path: 'work/bookmarks.json',
        content: serializeJsonObject(snapshot.bookmarks),
        message: 'vocab: update work/bookmarks.json',
      });
    }

    setSaving(true);
    setSyncError(null);
    try {
      await pushModifiedFiles(session, updates);
      setSavedSnapshot(cloneSnapshot(snapshot));
      showToast(
        `Enregistré sur GitHub ✓ (${updates.length} fichier${updates.length > 1 ? 's' : ''})`,
        'success',
      );
    } catch (err) {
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
    dirtyState,
    workFilesMeta,
    snapshot,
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

  const handleCopyAiPrompt = useCallback(
    (baseWord: string, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      const prompt = buildAiPrompt(baseWord);
      void copyTextToClipboard(prompt).then((ok) => {
        showToast(
          ok
            ? `Prompt IA copié pour « ${baseWord} »`
            : 'Impossible d’accéder au presse-papier',
          ok ? 'info' : 'error',
        );
      });
    },
    [showToast],
  );

  const handleAdjustStars = useCallback(
    (item: DisplayedWord, delta: 1 | -1, index?: number) => {
      if (!activeFilename) return;
      if (index !== undefined) setActiveIndex(index);
      const next = adjustWordStars(
        snapshot,
        activeFilename,
        item.originalIndex,
        delta,
      );
      if (next) {
        pushSnapshot(next);
      }
    },
    [activeFilename, snapshot, pushSnapshot],
  );

  const handleToggleBookmark = useCallback(
    (baseWord: string, index?: number) => {
      if (!activeFilename) return;
      if (index !== undefined) setActiveIndex(index);
      const next = toggleWordBookmark(snapshot, activeFilename, baseWord);
      pushSnapshot(next);
    },
    [activeFilename, snapshot, pushSnapshot],
  );

  const handleMarkKnown = useCallback(
    (baseWord: string, index?: number) => {
      if (index !== undefined) setActiveIndex(index);
      const next = markWordAsKnown(snapshot, baseWord);
      pushSnapshot(next);
      showToast(`« ${baseWord} » → known.json`);
    },
    [snapshot, pushSnapshot, showToast],
  );

  const handleRestoreKnown = useCallback(
    (word: string) => {
      const { next, restoredTo } = restoreKnownWord(snapshot, word, sources);
      pushSnapshot(next);
      if (restoredTo.length > 0) {
        showToast(`« ${word} » restauré dans ${restoredTo.join(', ')}`);
      } else {
        showToast(
          `« ${word} » retiré de known.json (absent de /source/)`,
          'info',
        );
      }
    },
    [snapshot, sources, pushSnapshot, showToast],
  );

  const handleSelectTab = useCallback(
    (tab: ActiveTab) => {
      setActiveTab(tab);
      setActiveIndex(0);
      if (tab.kind === 'list' && filter.shuffle) {
        const len = snapshot.workFiles[tab.filename]?.length ?? 0;
        setFilter((prev) => ({
          ...prev,
          shuffleOrder: generateShuffleRanks(len),
        }));
      }
    },
    [filter.shuffle, snapshot.workFiles],
  );

  const handleUpdateFilter = useCallback((patch: Partial<FilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setActiveIndex(0);
  }, []);

  const handleToggleShuffle = useCallback(() => {
    setFilter((prev) => {
      const nextShuffle = !prev.shuffle;
      return {
        ...prev,
        shuffle: nextShuffle,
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

      // Escape closes modal or blurs search input
      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (isTyping && target) {
          target.blur();
          return;
        }
      }

      if (shortcutsOpen || isTyping) return;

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

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (activeTab.kind !== 'list' || displayedItems.length === 0) return;
      const currentItem = displayedItems[safeActiveIndex];
      if (!currentItem) return;

      const lower = e.key.toLowerCase();

      if (e.key === 'ArrowDown' || lower === 'j') {
        e.preventDefault();
        setActiveIndex((prev) =>
          Math.min(displayedItems.length - 1, prev + 1),
        );
        return;
      }

      if (e.key === 'ArrowUp' || lower === 'k') {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (e.key === 'ArrowRight' && viewMode === 'focus') {
        e.preventDefault();
        setActiveIndex((prev) =>
          Math.min(displayedItems.length - 1, prev + 1),
        );
        return;
      }

      if (e.key === 'ArrowLeft' && viewMode === 'focus') {
        e.preventDefault();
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

      if (lower === 'm') {
        e.preventDefault();
        handleToggleBookmark(currentItem.base);
        return;
      }

      if (lower === 'b') {
        e.preventDefault();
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
        handleOpenJisho(currentItem.base);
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
    handleSave,
    handleUndo,
    handleAdjustStars,
    handleMarkKnown,
    handleToggleBookmark,
    handleCopyAiPrompt,
    handleOpenJisho,
    showToast,
  ]);

  const wordCountsByFile = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [k, list] of Object.entries(snapshot.workFiles)) {
      counts[k] = list.length;
    }
    return counts;
  }, [snapshot.workFiles]);

  if (!session) {
    return (
      <LoginScreen
        loading={connecting}
        error={connectError}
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
        knownCount={snapshot.known.length}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        dirtyState={dirtyState}
        saving={saving}
        reloading={reloading}
        canUndo={undoStack.length > 0}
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
          onRestore={handleRestoreKnown}
          onOpenJisho={(w) => handleOpenJisho(w)}
        />
      ) : (
        <>
          <FilterToolbar
            filter={filter}
            displayedCount={displayedItems.length}
            totalMatchingBeforeBatch={totalMatchingBeforeBatch}
            totalInList={activeRawWords.length}
            searchInputRef={searchInputRef}
            onUpdateFilter={handleUpdateFilter}
            onToggleShuffle={handleToggleShuffle}
            onReshuffle={handleReshuffle}
            onResetFilters={handleResetFilters}
          />

          <main>
            {viewMode === 'list' ? (
              <WordList
                items={displayedItems}
                activeIndex={safeActiveIndex}
                onSelectIndex={setActiveIndex}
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
                onSelectIndex={setActiveIndex}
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
