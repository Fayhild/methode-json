import type {
  BookmarksMap,
  DisplayedWord,
  FilterState,
  SourceFile,
  VocabDataSnapshot,
} from '../types';
import {
  classifyScript,
  countJapaneseChars,
  formatWordEntry,
  parseWordEntry,
  stripStars,
} from './japanese';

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

export function markWordAsKnown(
  snapshot: VocabDataSnapshot,
  cleanWord: string,
): VocabDataSnapshot {
  const target = stripStars(cleanWord);
  const next = cloneSnapshot(snapshot);

  // Remove from ALL work files (also eliminates duplicates across levels)
  for (const filename of Object.keys(next.workFiles)) {
    const words = next.workFiles[filename] ?? [];
    next.workFiles[filename] = words.filter((entry) => stripStars(entry) !== target);
  }

  // Clean up bookmarks referencing this word
  for (const filename of Object.keys(next.bookmarks)) {
    const marks = next.bookmarks[filename] ?? [];
    const filtered = marks.filter((w) => stripStars(w) !== target);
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

export function restoreKnownWord(
  snapshot: VocabDataSnapshot,
  cleanWord: string,
  sources: SourceFile[],
): { next: VocabDataSnapshot; restoredTo: string[] } {
  const target = stripStars(cleanWord);
  const next = cloneSnapshot(snapshot);

  next.known = next.known.filter((w) => stripStars(w) !== target);

  const restoredTo: string[] = [];

  for (const src of sources) {
    const srcIdx = src.words.findIndex((w) => w === target);
    if (srcIdx === -1) continue;

    const workList = next.workFiles[src.filename] ?? [];
    if (workList.some((entry) => stripStars(entry) === target)) {
      restoredTo.push(src.filename);
      continue;
    }

    // Re-insert at the original relative position from /source/
    let insertAt = workList.length;
    let wi = 0;
    for (let si = 0; si < src.words.length; si++) {
      if (si === srcIdx) {
        insertAt = wi;
        break;
      }
      const workItem = workList[wi];
      if (workItem !== undefined && stripStars(workItem) === src.words[si]) {
        wi++;
      }
    }

    const updated = [...workList];
    updated.splice(insertAt, 0, target);
    next.workFiles[src.filename] = updated;
    restoredTo.push(src.filename);
  }

  return { next, restoredTo };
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
    batchLimit: 'all',
  };
}

export function computeDisplayedWords(
  words: string[],
  bookmarkedWords: string[],
  filter: FilterState,
): { items: DisplayedWord[]; totalMatchingBeforeBatch: number } {
  const bookmarkSet = new Set(bookmarkedWords.map(stripStars));
  const query = filter.search.trim().toLowerCase();

  const matching: DisplayedWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const raw = words[i]!;
    const { base, stars } = parseWordEntry(raw);
    const isBookmarked = bookmarkSet.has(base);

    if (query) {
      if (!base.toLowerCase().includes(query) && !raw.toLowerCase().includes(query)) {
        continue;
      }
    }

    if (filter.script !== 'all') {
      if (classifyScript(base) !== filter.script) {
        continue;
      }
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

  const totalMatchingBeforeBatch = matching.length;
  const items =
    filter.batchLimit === 'all' ? matching : matching.slice(0, filter.batchLimit);

  return { items, totalMatchingBeforeBatch };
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
