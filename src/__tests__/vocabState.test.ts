import { describe, expect, it } from 'vitest';
import type { SourceFile, VocabDataSnapshot } from '../types';
import {
  adjustWordStars,
  computeDirtyState,
  computeDisplayedWords,
  createDefaultFilterState,
  findNextBookmarkIndex,
  generateShuffleRanks,
  markWordAsKnown,
  restoreKnownWord,
  toggleWordBookmark,
} from '../utils/vocabState';

const SOURCES: SourceFile[] = [
  {
    filename: 'jlptn5.json',
    label: 'JLPT N5',
    words: ['学校', '川', '煙草', '食べる'],
    rawContent: '["学校","川","煙草","食べる"]',
  },
  {
    filename: 'jlptn4.json',
    label: 'JLPT N4',
    words: ['川', '約束'],
    rawContent: '["川","約束"]',
  },
];

function makeInitialSnapshot(): VocabDataSnapshot {
  return {
    workFiles: {
      'jlptn5.json': ['学校**', '川*', '煙草', '食べる***'],
      'jlptn4.json': ['川', '約束'],
    },
    known: ['手'],
    bookmarks: {
      'jlptn5.json': ['煙草'],
    },
  };
}

describe('vocabState', () => {
  it('adjusts stars while preserving original array order', () => {
    const snap = makeInitialSnapshot();
    const added = adjustWordStars(snap, 'jlptn5.json', 2, 1)!;
    expect(added.workFiles['jlptn5.json']).toEqual([
      '学校**',
      '川*',
      '煙草*',
      '食べる***',
    ]);

    const removed = adjustWordStars(added, 'jlptn5.json', 2, -1)!;
    expect(removed.workFiles['jlptn5.json']).toEqual(snap.workFiles['jlptn5.json']);
    expect(adjustWordStars(snap, 'jlptn5.json', 2, -1)).toBeNull();
  });

  it('marks word as known across all work lists, removes bookmarks, and avoids duplicates', () => {
    const snap = makeInitialSnapshot();
    const after = markWordAsKnown(snap, '川');
    expect(after.workFiles['jlptn5.json']).toEqual(['学校**', '煙草', '食べる***']);
    expect(after.workFiles['jlptn4.json']).toEqual(['約束']);
    expect(after.known).toEqual(['手', '川']);

    const afterBookmarkWord = markWordAsKnown(after, '煙草');
    expect(afterBookmarkWord.bookmarks['jlptn5.json']).toBeUndefined();
  });

  it('restores a known word to its original /source/ positions in /work/', () => {
    const snap = makeInitialSnapshot();
    const afterKnown = markWordAsKnown(snap, '川');
    const { next, restoredTo } = restoreKnownWord(afterKnown, '川', SOURCES);

    expect(restoredTo).toEqual(['jlptn5.json', 'jlptn4.json']);
    expect(next.known).toEqual(['手']);
    expect(next.workFiles['jlptn5.json']).toEqual([
      '学校**',
      '川',
      '煙草',
      '食べる***',
    ]);
    expect(next.workFiles['jlptn4.json']).toEqual(['川', '約束']);
  });

  it('tracks dirty files accurately and resets when reverted', () => {
    const saved = makeInitialSnapshot();
    const modified = toggleWordBookmark(saved, 'jlptn5.json', '学校');
    const dirty = computeDirtyState(modified, saved);
    expect(dirty.hasUnsavedChanges).toBe(true);
    expect(dirty.dirtyBookmarks).toBe(true);
    expect(dirty.dirtyWorkFiles).toEqual([]);

    const reverted = toggleWordBookmark(modified, 'jlptn5.json', '学校');
    expect(computeDirtyState(reverted, saved).hasUnsavedChanges).toBe(false);
  });

  it('filters, sorts, shuffles stably, and batches displayed words', () => {
    const words = ['学校**', 'コーヒー', 'ひらがな', '食べる***', '川'];
    const bookmarks = ['コーヒー', '川'];

    // Filter by script
    const katakana = computeDisplayedWords(words, bookmarks, {
      ...createDefaultFilterState(),
      script: 'katakana',
    });
    expect(katakana.items.map((i) => i.base)).toEqual(['コーヒー']);

    // Filter by status (very_hard >= 3*)
    const veryHard = computeDisplayedWords(words, bookmarks, {
      ...createDefaultFilterState(),
      status: 'very_hard',
    });
    expect(veryHard.items.map((i) => i.base)).toEqual(['食べる']);

    // Sort by length ascending
    const byLen = computeDisplayedWords(words, bookmarks, {
      ...createDefaultFilterState(),
      sort: 'length_asc',
    });
    expect(byLen.items.map((i) => i.base)).toEqual([
      '川',
      '学校',
      '食べる',
      'コーヒー',
      'ひらがな',
    ]);

    // Batch limit
    const batched = computeDisplayedWords(words, bookmarks, {
      ...createDefaultFilterState(),
      batchLimit: 15,
    });
    expect(batched.items.length).toBe(5);

    // Shuffle ranks keep length and cover all indices
    const ranks = generateShuffleRanks(words.length);
    expect(ranks.length).toBe(words.length);
    expect(new Set(ranks).size).toBe(words.length);

    // Find next bookmark wraps around
    const allDisplayed = computeDisplayedWords(
      words,
      bookmarks,
      createDefaultFilterState(),
    ).items;
    expect(findNextBookmarkIndex(allDisplayed, 1)).toBe(4);
    expect(findNextBookmarkIndex(allDisplayed, 4)).toBe(1);
  });
});
