import type {
  BookmarksMap,
  DisplayedWord,
  FilterState,
  SourceFile,
  VocabDataSnapshot,
  VocabEntry,
  WorkFileState,
} from '../types';
import { matchesCategorySelection } from './categories';
import {
  classifyScript,
  countJapaneseChars,
  formatWordEntry,
  isKanaOrKanjiWord,
  normalizeCategories,
  normalizeTranslations,
  parseWordEntry,
  stripStars,
} from './japanese';

export function buildWordMetadataMap(
  source?: SourceFile,
  workMeta?: WorkFileState,
): Record<string, VocabEntry> {
  const map: Record<string, VocabEntry> = {};

  if (source?.entries) {
    for (const entry of source.entries) {
      map[entry.word] = entry;
    }
  }

  if (workMeta?.entryTemplates) {
    for (const [base, tpl] of Object.entries(workMeta.entryTemplates)) {
      const existing = map[base];
      const furigana =
        typeof tpl.furigana === 'string' && tpl.furigana.trim()
          ? tpl.furigana.trim()
          : existing?.furigana ?? '';
      const romaji =
        typeof tpl.romaji === 'string' && tpl.romaji.trim()
          ? tpl.romaji.trim()
          : existing?.romaji ?? '';
      const normalizedCats = normalizeCategories(tpl.categories);
      const categories =
        normalizedCats.length > 0 ? normalizedCats : existing?.categories ?? [];
      const normalizedTrans = normalizeTranslations(tpl.translations);
      const translations =
        normalizedTrans.length > 0 ? normalizedTrans : existing?.translations;

      map[base] = {
        word: base,
        furigana,
        romaji,
        categories,
        ...(translations && translations.length > 0 ? { translations } : {}),
        isCountable: isKanaOrKanjiWord(base),
      };
    }
  }

  return map;
}

export function buildGlobalWordMetadataMap(
  sources: SourceFile[],
  workFilesMeta: WorkFileState[],
): Record<string, VocabEntry> {
  const map: Record<string, VocabEntry> = {};

  const mergeEntry = (entry: VocabEntry) => {
    const existing = map[entry.word];
    if (!existing) {
      map[entry.word] = entry;
      return;
    }
    const mergedTranslations =
      existing.translations && existing.translations.length > 0
        ? existing.translations
        : entry.translations;
    map[entry.word] = {
      word: entry.word,
      furigana: existing.furigana || entry.furigana,
      romaji: existing.romaji || entry.romaji,
      categories:
        existing.categories.length > 0 ? existing.categories : entry.categories,
      ...(mergedTranslations && mergedTranslations.length > 0
        ? { translations: mergedTranslations }
        : {}),
      isCountable: existing.isCountable,
    };
  };

  for (const src of sources) {
    if (!src.entries) continue;
    for (const entry of src.entries) {
      mergeEntry(entry);
    }
  }

  for (const wf of workFilesMeta) {
    if (!wf.entryTemplates) continue;
    for (const [base, tpl] of Object.entries(wf.entryTemplates)) {
      const translations = normalizeTranslations(tpl.translations);
      mergeEntry({
        word: base,
        furigana: typeof tpl.furigana === 'string' ? tpl.furigana.trim() : '',
        romaji: typeof tpl.romaji === 'string' ? tpl.romaji.trim() : '',
        categories: normalizeCategories(tpl.categories),
        ...(translations.length > 0 ? { translations } : {}),
        isCountable: isKanaOrKanjiWord(base),
      });
    }
  }

  return map;
}

export function countCountableWords(
  words: string[],
  metaByWord?: Record<string, VocabEntry>,
): number {
  let count = 0;
  for (const raw of words) {
    const base = stripStars(raw);
    const meta = metaByWord?.[base];
    if (meta ? meta.isCountable : isKanaOrKanjiWord(base)) {
      count++;
    }
  }
  return count;
}

export function cloneSnapshot(snapshot: VocabDataSnapshot): VocabDataSnapshot {
  const workFiles: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(snapshot.workFiles)) {
    workFiles[key] = [...list];
  }
  const bookmarks: BookmarksMap = {};
  for (const [key, list] of Object.entries(snapshot.bookmarks)) {
    bookmarks[key] = [...list];
  }
  return {
    workFiles,
    known: [...snapshot.known],
    bookmarks,
  };
}

function stringArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function bookmarksEqual(a: BookmarksMap, b: BookmarksMap): boolean {
  const keysA = Object.keys(a).filter((k) => (a[k]?.length ?? 0) > 0);
  const keysB = Object.keys(b).filter((k) => (b[k]?.length ?? 0) > 0);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    const listA = a[key] ?? [];
    const listB = b[key] ?? [];
    if (!stringArraysEqual(listA, listB)) return false;
  }
  return true;
}

export interface DirtyState {
  dirtyWorkFiles: string[];
  dirtyKnown: boolean;
  dirtyBookmarks: boolean;
  hasUnsavedChanges: boolean;
  dirtyCount: number;
}

export function computeDirtyState(
  current: VocabDataSnapshot,
  saved: VocabDataSnapshot,
): DirtyState {
  const dirtyWorkFiles: string[] = [];
  for (const filename of Object.keys(current.workFiles)) {
    const curList = current.workFiles[filename] ?? [];
    const savedList = saved.workFiles[filename] ?? [];
    if (!stringArraysEqual(curList, savedList)) {
      dirtyWorkFiles.push(filename);
    }
  }
  const dirtyKnown = !stringArraysEqual(current.known, saved.known);
  const dirtyBookmarks = !bookmarksEqual(current.bookmarks, saved.bookmarks);
  const dirtyCount =
    dirtyWorkFiles.length + (dirtyKnown ? 1 : 0) + (dirtyBookmarks ? 1 : 0);

  return {
    dirtyWorkFiles,
    dirtyKnown,
    dirtyBookmarks,
    hasUnsavedChanges: dirtyCount > 0,
    dirtyCount,
  };
}

export function adjustWordStars(
  snapshot: VocabDataSnapshot,
  filename: string,
  originalIndex: number,
  delta: 1 | -1,
): VocabDataSnapshot | null {
  const list = snapshot.workFiles[filename];
  if (!list || originalIndex < 0 || originalIndex >= list.length) {
    return null;
  }
  const raw = list[originalIndex];
  if (raw === undefined) return null;

  const { base, stars } = parseWordEntry(raw);
  const nextStars = Math.max(0, stars + delta);
  if (nextStars === stars) {
    return null;
  }

  const next = cloneSnapshot(snapshot);
  const targetList = next.workFiles[filename];
  if (!targetList) return null;
  targetList[originalIndex] = formatWordEntry(base, nextStars);
  return next;
}

export function setWordStars(
  snapshot: VocabDataSnapshot,
  filename: string,
  originalIndex: number,
  count: number,
): VocabDataSnapshot | null {
  const list = snapshot.workFiles[filename];
  if (!list || originalIndex < 0 || originalIndex >= list.length) {
    return null;
  }
  const raw = list[originalIndex];
  if (raw === undefined) return null;

  const { base, stars } = parseWordEntry(raw);
  const nextStars = Math.max(0, Math.min(99, Math.floor(count)));
  if (nextStars === stars) {
    return null;
  }

  const next = cloneSnapshot(snapshot);
  const targetList = next.workFiles[filename];
  if (!targetList) return null;
  targetList[originalIndex] = formatWordEntry(base, nextStars);
  return next;
}

export function markWordAsKnown(
  snapshot: VocabDataSnapshot,
  filename: string,
  cleanWord: string,
): VocabDataSnapshot {
  const target = stripStars(cleanWord);
  const next = cloneSnapshot(snapshot);

  // Remove ONLY from the active deck (no cross-deck propagation!)
  if (next.workFiles[filename]) {
    next.workFiles[filename] = next.workFiles[filename].filter(
      (entry) => stripStars(entry) !== target,
    );
  }

  // Clean up bookmarks referencing this word ONLY in the active deck
  if (next.bookmarks[filename]) {
    const filtered = next.bookmarks[filename].filter(
      (w) => stripStars(w) !== target,
    );
    if (filtered.length > 0) {
      next.bookmarks[filename] = filtered;
    } else {
      delete next.bookmarks[filename];
    }
  }

  // Append to known.json if not already present
  if (!next.known.some((w) => stripStars(w) === target)) {
    next.known.push(target);
  }

  return next;
}

function isWordAbsentFromAnyDeck(
  word: string,
  sources: SourceFile[],
  workFiles: Record<string, string[]>,
): boolean {
  for (const src of sources) {
    if (!src.words.includes(word)) continue;
    const workList = workFiles[src.filename];
    if (!workList) continue;
    const present = workList.some((entry) => stripStars(entry) === word);
    if (!present) {
      return true;
    }
  }
  return false;
}

export function restoreKnownWords(
  snapshot: VocabDataSnapshot,
  cleanWords: string[],
  sources: SourceFile[],
  targetFilename?: string,
): {
  next: VocabDataSnapshot;
  removedCount: number;
  restoredFiles: string[];
  alreadyPresentFiles: string[];
} {
  const targetSet = new Set(cleanWords.map(stripStars).filter(Boolean));
  const next = cloneSnapshot(snapshot);

  if (targetSet.size === 0) {
    return { next, removedCount: 0, restoredFiles: [], alreadyPresentFiles: [] };
  }

  const restoredFiles: string[] = [];
  const alreadyPresentFiles: string[] = [];

  const candidateSources =
    targetFilename === '__unassigned__'
      ? []
      : targetFilename
        ? sources.filter((src) => src.filename === targetFilename)
        : sources;

  for (const src of candidateSources) {
    const targetsInSrc: Array<{ word: string; srcIdx: number }> = [];
    const seenInSrc = new Set<string>();

    for (let si = 0; si < src.words.length; si++) {
      const w = src.words[si];
      if (w === undefined || !targetSet.has(w) || seenInSrc.has(w)) continue;
      seenInSrc.add(w);
      targetsInSrc.push({ word: w, srcIdx: si });
    }

    if (targetsInSrc.length === 0) continue;

    const workList = [...(next.workFiles[src.filename] ?? [])];
    let indexByWord = new Map<string, number>();
    const rebuildIndex = () => {
      indexByWord = new Map<string, number>();
      for (let wi = 0; wi < workList.length; wi++) {
        const entry = workList[wi];
        if (entry === undefined) continue;
        const base = stripStars(entry);
        if (!indexByWord.has(base)) {
          indexByWord.set(base, wi);
        }
      }
    };
    rebuildIndex();

    let insertedAny = false;
    let hadExisting = false;

    for (const { word, srcIdx } of targetsInSrc) {
      if (indexByWord.has(word)) {
        hadExisting = true;
        continue;
      }

      // When restoring across all decks (no targetFilename), only restore to decks
      // where the word is actually missing (already guaranteed by indexByWord check above).
      // Insert after nearest preceding present source word, or before nearest following present source word
      let insertAt = workList.length;
      let foundAnchor = false;

      for (let back = srcIdx - 1; back >= 0; back--) {
        const prevWord = src.words[back];
        if (prevWord !== undefined && indexByWord.has(prevWord)) {
          insertAt = (indexByWord.get(prevWord) ?? 0) + 1;
          foundAnchor = true;
          break;
        }
      }

      if (!foundAnchor) {
        for (let fwd = srcIdx + 1; fwd < src.words.length; fwd++) {
          const nextWord = src.words[fwd];
          if (nextWord !== undefined && indexByWord.has(nextWord)) {
            insertAt = indexByWord.get(nextWord) ?? 0;
            break;
          }
        }
      }

      workList.splice(insertAt, 0, word);
      insertedAny = true;
      rebuildIndex();
    }

    if (insertedAny) {
      next.workFiles[src.filename] = workList;
      restoredFiles.push(src.filename);
    } else if (hadExisting) {
      alreadyPresentFiles.push(src.filename);
    }
  }

  // Remove from known.json only if no other deck still treats the word as known
  const beforeLen = next.known.length;
  next.known = next.known.filter((rawWord) => {
    const clean = stripStars(rawWord);
    if (!targetSet.has(clean)) return true;
    if (!targetFilename || targetFilename === '__unassigned__') return false;
    return isWordAbsentFromAnyDeck(clean, sources, next.workFiles);
  });
  const removedCount = beforeLen - next.known.length;

  return { next, removedCount, restoredFiles, alreadyPresentFiles };
}

export function restoreKnownWord(
  snapshot: VocabDataSnapshot,
  cleanWord: string,
  sources: SourceFile[],
  targetFilename?: string,
): { next: VocabDataSnapshot; restoredTo: string[] } {
  const { next, restoredFiles, alreadyPresentFiles } = restoreKnownWords(
    snapshot,
    [cleanWord],
    sources,
    targetFilename,
  );
  const restoredSet = new Set([...restoredFiles, ...alreadyPresentFiles]);
  const restoredTo = sources
    .map((s) => s.filename)
    .filter((f) => restoredSet.has(f));
  return { next, restoredTo };
}

export interface KnownDeckGroup {
  filename: string;
  label: string;
  words: string[]; // Deduplicated clean words belonging to this deck
  isFallback: boolean;
}

export interface GroupedKnownWords {
  groups: KnownDeckGroup[];
  otherDecksByWord: Record<string, string[]>; // word -> labels of other decks also containing it
  sharedWordCount: number;
}

export function groupKnownWordsByDeck(
  knownWords: string[],
  sources: SourceFile[],
  workFiles?: Record<string, string[]>,
): GroupedKnownWords {
  const uniqueKnown: string[] = [];
  const knownSet = new Set<string>();
  for (const raw of knownWords) {
    const base = stripStars(raw);
    if (!base || knownSet.has(base)) continue;
    knownSet.add(base);
    uniqueKnown.push(base);
  }

  const decksByWord = new Map<string, string[]>();
  const groups: KnownDeckGroup[] = [];

  for (const src of sources) {
    const seenInDeck = new Set<string>();
    const wordsInDeck: string[] = [];
    const workSet =
      workFiles && workFiles[src.filename]
        ? new Set(workFiles[src.filename]!.map(stripStars))
        : null;

    for (const srcWord of src.words) {
      if (!knownSet.has(srcWord) || seenInDeck.has(srcWord)) continue;
      // If the word is still present in this deck's work file, it is NOT known in this deck
      if (workSet && workSet.has(srcWord)) continue;
      seenInDeck.add(srcWord);
      wordsInDeck.push(srcWord);

      const list = decksByWord.get(srcWord);
      if (list) {
        if (!list.includes(src.label)) list.push(src.label);
      } else {
        decksByWord.set(srcWord, [src.label]);
      }
    }

    if (wordsInDeck.length > 0) {
      groups.push({
        filename: src.filename,
        label: src.label,
        words: wordsInDeck,
        isFallback: false,
      });
    }
  }

  const unassigned = uniqueKnown.filter((w) => !decksByWord.has(w));
  if (unassigned.length > 0) {
    groups.push({
      filename: '__unassigned__',
      label: 'Autres / hors source',
      words: unassigned,
      isFallback: true,
    });
  }

  const otherDecksByWord: Record<string, string[]> = {};
  let sharedWordCount = 0;

  for (const [word, labels] of decksByWord.entries()) {
    if (labels.length > 1) {
      sharedWordCount++;
      otherDecksByWord[word] = labels;
    }
  }

  return { groups, otherDecksByWord, sharedWordCount };
}

export function toggleWordBookmark(
  snapshot: VocabDataSnapshot,
  filename: string,
  cleanWord: string,
): VocabDataSnapshot {
  const target = stripStars(cleanWord);
  const next = cloneSnapshot(snapshot);
  const current = next.bookmarks[filename] ?? [];

  if (current.includes(target)) {
    const filtered = current.filter((w) => w !== target);
    if (filtered.length > 0) {
      next.bookmarks[filename] = filtered;
    } else {
      delete next.bookmarks[filename];
    }
  } else {
    next.bookmarks[filename] = [...current, target];
  }

  return next;
}

export function generateShuffleRanks(length: number): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indices[i]!;
    indices[i] = indices[j]!;
    indices[j] = tmp;
  }
  const ranks = new Array<number>(length);
  for (let rank = 0; rank < indices.length; rank++) {
    const origIdx = indices[rank]!;
    ranks[origIdx] = rank;
  }
  return ranks;
}

export function createDefaultFilterState(): FilterState {
  return {
    search: '',
    shuffle: false,
    shuffleOrder: [],
    sort: 'original',
    script: 'all',
    status: 'all',
    categories: [],
    batchLimit: 'all',
    batchPage: 1,
  };
}

export interface DisplayedWordsResult {
  items: DisplayedWord[];
  totalMatchingBeforeBatch: number; // Countable entries matching filters before pagination
  totalMatchingRaw: number; // Raw matching entries count (for pagination math)
  displayedCountableCount: number; // Countable entries on the current page
  currentPage: number;
  totalPages: number;
  rangeStart: number; // 0-based offset of the current page
}

export function computeDisplayedWords(
  words: string[],
  bookmarkedWords: string[],
  filter: FilterState,
  metaByWord: Record<string, VocabEntry> = {},
): DisplayedWordsResult {
  const bookmarkSet = new Set(bookmarkedWords.map(stripStars));
  const query = filter.search.trim().toLowerCase();

  const matching: DisplayedWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const raw = words[i]!;
    const { base, stars } = parseWordEntry(raw);
    const meta = metaByWord[base];
    const furigana = meta?.furigana ?? '';
    const romaji = meta?.romaji ?? '';
    const categories = meta?.categories ?? [];
    const translations = meta?.translations ?? [];
    const isCountable = meta ? meta.isCountable : isKanaOrKanjiWord(base);
    const isBookmarked = bookmarkSet.has(base);

    if (query) {
      const matches =
        base.toLowerCase().includes(query) ||
        raw.toLowerCase().includes(query) ||
        furigana.toLowerCase().includes(query) ||
        romaji.toLowerCase().includes(query) ||
        translations.some((t) => t.en.toLowerCase().includes(query));
      if (!matches) {
        continue;
      }
    }

    if (filter.script !== 'all') {
      if (classifyScript(base) !== filter.script) {
        continue;
      }
    }

    if (!matchesCategorySelection(categories, filter.categories)) {
      continue;
    }

    if (filter.status === 'unstarred' && stars !== 0) continue;
    if (filter.status === 'hard' && stars < 1) continue;
    if (filter.status === 'very_hard' && stars < 3) continue;
    if (filter.status === 'bookmarked' && !isBookmarked) continue;

    matching.push({
      raw,
      base,
      stars,
      originalIndex: i,
      charCount: countJapaneseChars(base),
      isBookmarked,
      furigana,
      romaji,
      categories,
      translations,
      isCountable,
    });
  }

  if (filter.shuffle) {
    const ranks = filter.shuffleOrder;
    matching.sort((a, b) => {
      const rankA = ranks[a.originalIndex] ?? a.originalIndex + 1000000;
      const rankB = ranks[b.originalIndex] ?? b.originalIndex + 1000000;
      return rankA - rankB;
    });
  } else {
    switch (filter.sort) {
      case 'original':
        // Already in original index order
        break;
      case 'length_asc':
        matching.sort((a, b) => a.charCount - b.charCount || a.originalIndex - b.originalIndex);
        break;
      case 'length_desc':
        matching.sort((a, b) => b.charCount - a.charCount || a.originalIndex - b.originalIndex);
        break;
      case 'stars_desc':
        matching.sort((a, b) => b.stars - a.stars || a.originalIndex - b.originalIndex);
        break;
      case 'stars_asc':
        matching.sort((a, b) => a.stars - b.stars || a.originalIndex - b.originalIndex);
        break;
    }
  }

  const totalMatchingRaw = matching.length;
  const totalMatchingBeforeBatch = matching.reduce(
    (sum, item) => sum + (item.isCountable ? 1 : 0),
    0,
  );

  let totalPages = 1;
  let currentPage = 1;
  let rangeStart = 0;
  let items = matching;

  if (filter.batchLimit !== 'all') {
    totalPages = Math.max(1, Math.ceil(totalMatchingRaw / filter.batchLimit));
    currentPage = Math.min(Math.max(1, filter.batchPage || 1), totalPages);
    rangeStart = (currentPage - 1) * filter.batchLimit;
    items = matching.slice(rangeStart, rangeStart + filter.batchLimit);
  }

  const displayedCountableCount = items.reduce(
    (sum, item) => sum + (item.isCountable ? 1 : 0),
    0,
  );

  return {
    items,
    totalMatchingBeforeBatch,
    totalMatchingRaw,
    displayedCountableCount,
    currentPage,
    totalPages,
    rangeStart,
  };
}

export function findNextBookmarkIndex(
  items: DisplayedWord[],
  currentIndex: number,
): number {
  if (items.length === 0) return -1;
  for (let offset = 1; offset <= items.length; offset++) {
    const idx = (currentIndex + offset) % items.length;
    if (items[idx]?.isBookmarked) {
      return idx;
    }
  }
  return -1;
}
