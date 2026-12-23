import { describe, expect, it } from 'vitest';
import type { SourceFile, VocabDataSnapshot, VocabEntry } from '../types';
import {
  adjustWordStars,
  computeDirtyState,
  computeDisplayedWords,
  countCountableWords,
  createDefaultFilterState,
  findNextBookmarkIndex,
  generateShuffleRanks,
  groupKnownWordsByDeck,
  markWordAsKnown,
  restoreKnownWord,
  restoreKnownWords,
  setWordStars,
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

  it('sets exact star count with clamping and returns null when unchanged', () => {
    const snap = makeInitialSnapshot();
    const five = setWordStars(snap, 'jlptn5.json', 2, 5)!;
    expect(five.workFiles['jlptn5.json']?.[2]).toBe('煙草*****');

    const fortyTwo = setWordStars(five, 'jlptn5.json', 2, 42)!;
    expect(fortyTwo.workFiles['jlptn5.json']?.[2]).toBe(`煙草${'*'.repeat(42)}`);

    expect(setWordStars(fortyTwo, 'jlptn5.json', 2, 42)).toBeNull();

    const zero = setWordStars(fortyTwo, 'jlptn5.json', 2, 0)!;
    expect(zero.workFiles['jlptn5.json']?.[2]).toBe('煙草');

    const clamped = setWordStars(snap, 'jlptn5.json', 2, 5000)!;
    expect(clamped.workFiles['jlptn5.json']?.[2]).toBe(`煙草${'*'.repeat(99)}`);
  });

  it('marks word as known ONLY in the active deck without propagating to other decks', () => {
    const snap = makeInitialSnapshot();
    const after = markWordAsKnown(snap, 'jlptn5.json', '川');
    expect(after.workFiles['jlptn5.json']).toEqual(['学校**', '煙草', '食べる***']);
    // Must NOT be removed from jlptn4.json!
    expect(after.workFiles['jlptn4.json']).toEqual(['川', '約束']);
    expect(after.known).toEqual(['手', '川']);

    const afterBookmarkWord = markWordAsKnown(after, 'jlptn5.json', '煙草');
    expect(afterBookmarkWord.bookmarks['jlptn5.json']).toBeUndefined();
  });

  it('restores a known word only into the targeted deck and keeps known entry if absent in another deck', () => {
    const snap = makeInitialSnapshot();
    // Mark 川 known in N5 only -> N4 still has 川
    const afterN5 = markWordAsKnown(snap, 'jlptn5.json', '川');
    const groupedAfterN5 = groupKnownWordsByDeck(afterN5.known, SOURCES, afterN5.workFiles);
    expect(groupedAfterN5.groups.map((g) => g.filename)).toEqual(['jlptn5.json', '__unassigned__']);
    expect(groupedAfterN5.groups.find((g) => g.filename === 'jlptn5.json')?.words).toEqual(['川']);
    expect(groupedAfterN5.groups.find((g) => g.filename === 'jlptn4.json')).toBeUndefined();

    // Now mark 川 known in N4 too -> both decks have it missing
    const afterBoth = markWordAsKnown(afterN5, 'jlptn4.json', '川');
    // Restore ONLY in N5 -> N4 stays missing and 川 stays in known.json!
    const { next: restoredN5, restoredTo } = restoreKnownWord(
      afterBoth,
      '川',
      SOURCES,
      'jlptn5.json',
    );
    expect(restoredTo).toEqual(['jlptn5.json']);
    expect(restoredN5.workFiles['jlptn5.json']).toEqual([
      '学校**',
      '川',
      '煙草',
      '食べる***',
    ]);
    expect(restoredN5.workFiles['jlptn4.json']).toEqual(['約束']);
    expect(restoredN5.known).toEqual(['手', '川']);

    // Now restore in N4 -> removed from known.json as well
    const { next: restoredAll } = restoreKnownWord(
      restoredN5,
      '川',
      SOURCES,
      'jlptn4.json',
    );
    expect(restoredAll.workFiles['jlptn4.json']).toEqual(['川', '約束']);
    expect(restoredAll.known).toEqual(['手']);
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

  it('groups known words by deck with duplicate tracking and fallback group, and supports batch restore', () => {
    const known = ['学校', '川', '約束', '未知語'];
    const grouped = groupKnownWordsByDeck(known, SOURCES);

    expect(grouped.groups.map((g) => g.label)).toEqual([
      'JLPT N5',
      'JLPT N4',
      'Autres / hors source',
    ]);
    expect(grouped.groups[0]?.words).toEqual(['学校', '川']);
    expect(grouped.groups[1]?.words).toEqual(['川', '約束']);
    expect(grouped.groups[2]?.words).toEqual(['未知語']);
    expect(grouped.sharedWordCount).toBe(1);
    expect(grouped.otherDecksByWord['川']).toEqual(['JLPT N5', 'JLPT N4']);

    const snap: VocabDataSnapshot = {
      workFiles: {
        'jlptn5.json': ['煙草', '食べる***'],
        'jlptn4.json': [],
      },
      known,
      bookmarks: {},
    };

    const { next, removedCount, restoredFiles } = restoreKnownWords(
      snap,
      ['学校', '川'],
      SOURCES,
    );
    expect(removedCount).toBe(2);
    expect(restoredFiles).toEqual(['jlptn5.json', 'jlptn4.json']);
    expect(next.known).toEqual(['約束', '未知語']);
    expect(next.workFiles['jlptn5.json']).toEqual([
      '学校',
      '川',
      '煙草',
      '食べる***',
    ]);
    expect(next.workFiles['jlptn4.json']).toEqual(['川']);
  });

  it('searches furigana/romaji, filters by category family, excludes non-kana/kanji counts, and paginates batches', () => {
    const words = Array.from({ length: 18 }, (_, i) => `語${i}`);
    words[0] = '学校';
    words[1] = 'マッチ';
    words[2] = 'ＰＥＴ';

    const meta: Record<string, VocabEntry> = {
      学校: {
        word: '学校',
        furigana: 'がっこう',
        romaji: 'gakkou',
        categories: ['nom'],
        isCountable: true,
      },
      マッチ: {
        word: 'マッチ',
        furigana: 'マッチ',
        romaji: 'matchi',
        categories: ['nom', 'verbe -suru'],
        isCountable: true,
      },
      ＰＥＴ: {
        word: 'ＰＥＴ',
        furigana: '',
        romaji: 'ＰＥＴ',
        categories: ['nom'],
        isCountable: false,
      },
    };

    // Non-kana/kanji excluded from deck count
    expect(countCountableWords(words, meta)).toBe(17);

    // Search by romaji
    const byRomaji = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), search: 'gakk' },
      meta,
    );
    expect(byRomaji.items.map((i) => i.base)).toEqual(['学校']);

    // Search by furigana
    const byFurigana = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), search: 'がっこう' },
      meta,
    );
    expect(byFurigana.items.map((i) => i.base)).toEqual(['学校']);

    // Filter by category family & subcategory
    const byVerbFamily = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), categories: ['family:verbe'] },
      meta,
    );
    expect(byVerbFamily.items.map((i) => i.base)).toEqual(['マッチ']);

    const bySuruSub = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), categories: ['sub:verbe -suru'] },
      meta,
    );
    expect(bySuruSub.items.map((i) => i.base)).toEqual(['マッチ']);

    // Pagination strictly by 15
    const page1 = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), batchLimit: 15, batchPage: 1 },
      meta,
    );
    expect(page1.items.length).toBe(15);
    expect(page1.displayedCountableCount).toBe(14); // ＰＥＴ on page 1 excluded from count
    expect(page1.totalMatchingBeforeBatch).toBe(17);
    expect(page1.totalPages).toBe(2);
    expect(page1.currentPage).toBe(1);

    const page2 = computeDisplayedWords(
      words,
      [],
      { ...createDefaultFilterState(), batchLimit: 15, batchPage: 2 },
      meta,
    );
    expect(page2.items.length).toBe(3);
    expect(page2.rangeStart).toBe(15);
    expect(page2.currentPage).toBe(2);
  });
});
