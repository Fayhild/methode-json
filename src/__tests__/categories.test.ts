import { describe, expect, it } from 'vitest';
import type { VocabEntry } from '../types';
import {
  buildCategoryFamilyGroups,
  classifyCategoryFamily,
  getFamilyCheckState,
  matchesCategoryFilter,
  matchesCategorySelection,
  toggleFamilySelection,
  toggleSubcategorySelection,
} from '../utils/categories';

describe('category families', () => {
  it('classifies French category strings into families without substring traps', () => {
    expect(classifyCategoryFamily('adjectif -i')).toBe('adjectif');
    expect(classifyCategoryFamily('adjectif -na')).toBe('adjectif');
    expect(classifyCategoryFamily('verbe -ru')).toBe('verbe');
    expect(classifyCategoryFamily('verbe -u')).toBe('verbe');
    expect(classifyCategoryFamily('verbe -suru')).toBe('verbe');
    expect(classifyCategoryFamily('adverbe')).toBe('adverbe');
    expect(classifyCategoryFamily('pronom')).toBe('pronom');
    expect(classifyCategoryFamily('nom')).toBe('nom');
    expect(classifyCategoryFamily('expression')).toBe('expression');
    expect(classifyCategoryFamily('catégorie exotique')).toBe('autre');
    expect(classifyCategoryFamily('')).toBe('uncategorized');
  });

  it('builds family groups with counts excluding non-kana/kanji entries', () => {
    const words = ['マッチ', '大きい', '静か', '食べる', 'ＰＥＴ', '謎'];
    const meta: Record<string, VocabEntry> = {
      マッチ: {
        word: 'マッチ',
        furigana: 'マッチ',
        romaji: 'matchi',
        categories: ['nom', 'verbe -suru'],
        isCountable: true,
      },
      大きい: {
        word: '大きい',
        furigana: 'おおきい',
        romaji: 'ookii',
        categories: ['adjectif -i'],
        isCountable: true,
      },
      静か: {
        word: '静か',
        furigana: 'しずか',
        romaji: 'shizuka',
        categories: ['adjectif -na'],
        isCountable: true,
      },
      食べる: {
        word: '食べる',
        furigana: 'たべる',
        romaji: 'taberu',
        categories: ['verbe -ru'],
        isCountable: true,
      },
      ＰＥＴ: {
        word: 'ＰＥＴ',
        furigana: '',
        romaji: 'ＰＥＴ',
        categories: ['nom'],
        isCountable: false,
      },
      謎: {
        word: '謎',
        furigana: 'なぞ',
        romaji: 'nazo',
        categories: [],
        isCountable: true,
      },
    };

    const groups = buildCategoryFamilyGroups(words, meta);
    const nom = groups.find((g) => g.id === 'nom');
    const verbe = groups.find((g) => g.id === 'verbe');
    const adjectif = groups.find((g) => g.id === 'adjectif');
    const uncat = groups.find((g) => g.id === 'uncategorized');

    expect(nom?.count).toBe(1); // ＰＥＴ excluded
    expect(verbe?.count).toBe(2); // マッチ + 食べる
    expect(verbe?.subcategories.map((s) => s.label)).toEqual([
      'verbe -ru',
      'verbe -suru',
    ]);
    expect(adjectif?.count).toBe(2);
    expect(adjectif?.subcategories.map((s) => s.label)).toEqual([
      'adjectif -i',
      'adjectif -na',
    ]);
    expect(uncat?.count).toBe(1);
  });

  it('filters by whole family, subcategory, or uncategorized', () => {
    expect(matchesCategoryFilter(['adjectif -i'], 'all')).toBe(true);
    expect(matchesCategoryFilter(['adjectif -i'], 'family:adjectif')).toBe(true);
    expect(matchesCategoryFilter(['adjectif -na'], 'family:adjectif')).toBe(true);
    expect(matchesCategoryFilter(['nom'], 'family:adjectif')).toBe(false);
    expect(matchesCategoryFilter(['adjectif -i'], 'sub:adjectif -i')).toBe(true);
    expect(matchesCategoryFilter(['adjectif -na'], 'sub:adjectif -i')).toBe(false);
    expect(matchesCategoryFilter([], 'family:uncategorized')).toBe(true);
    expect(matchesCategoryFilter(['nom'], 'family:uncategorized')).toBe(false);
  });

  it('supports hierarchical multi-select checkboxes with indeterminate state', () => {
    const words = ['走る', '食べる', '勉強する'];
    const meta: Record<string, VocabEntry> = {
      走る: { word: '走る', furigana: 'はしる', romaji: 'hashiru', categories: ['verbe -u'], isCountable: true },
      食べる: { word: '食べる', furigana: 'たべる', romaji: 'taberu', categories: ['verbe -ru'], isCountable: true },
      勉強する: { word: '勉強する', furigana: 'べんきょうする', romaji: 'benkyou suru', categories: ['verbe -suru'], isCountable: true },
    };
    const [verbes] = buildCategoryFamilyGroups(words, meta);
    expect(verbes).toBeDefined();

    // Initially none selected
    expect(getFamilyCheckState(verbes!, [])).toBe('none');

    // Toggle parent selects all subcategories
    const allSelected = toggleFamilySelection(verbes!, []);
    expect(allSelected).toEqual(['sub:verbe -ru', 'sub:verbe -suru', 'sub:verbe -u']);
    expect(getFamilyCheckState(verbes!, allSelected)).toBe('all');

    // Uncheck one child -> indeterminate ('some')
    const partial = toggleSubcategorySelection(verbes!, 'sub:verbe -ru', allSelected);
    expect(partial).toEqual(['sub:verbe -suru', 'sub:verbe -u']);
    expect(getFamilyCheckState(verbes!, partial)).toBe('some');
    expect(matchesCategorySelection(['verbe -u'], partial)).toBe(true);
    expect(matchesCategorySelection(['verbe -ru'], partial)).toBe(false);

    // Toggle parent when indeterminate -> checks ALL again
    const backToAll = toggleFamilySelection(verbes!, partial);
    expect(getFamilyCheckState(verbes!, backToAll)).toBe('all');

    // Toggle parent when all checked -> unchecks ALL
    const backToNone = toggleFamilySelection(verbes!, backToAll);
    expect(backToNone).toEqual([]);
    expect(getFamilyCheckState(verbes!, backToNone)).toBe('none');

    // Single subcategory selection
    const onlyU = toggleSubcategorySelection(verbes!, 'sub:verbe -u', []);
    expect(onlyU).toEqual(['sub:verbe -u']);
    expect(getFamilyCheckState(verbes!, onlyU)).toBe('some');
    expect(matchesCategorySelection(['verbe -u'], onlyU)).toBe(true);
    expect(matchesCategorySelection(['verbe -ru'], onlyU)).toBe(false);
  });
});
