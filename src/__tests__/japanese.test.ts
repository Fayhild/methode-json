import { describe, expect, it } from 'vitest';
import {
  buildAiPrompt,
  buildJishoUrl,
  classifyScript,
  countJapaneseChars,
  detectJsonIndent,
  detectRepoFromLocation,
  formatPromptLevel,
  formatSectionLabel,
  formatWeightPct,
  formatWordEntry,
  isKanaOrKanjiWord,
  normalizeCategories,
  normalizeTranslations,
  parseWordEntry,
} from '../utils/japanese';

describe('japanese utilities', () => {
  it('parses and formats trailing stars without altering base word', () => {
    expect(parseWordEntry('学校****')).toEqual({ base: '学校', stars: 4 });
    expect(parseWordEntry('川')).toEqual({ base: '川', stars: 0 });
    expect(formatWordEntry('学校', 3)).toBe('学校***');
    expect(formatWordEntry('学校', 0)).toBe('学校');
  });

  it('counts Unicode characters accurately including surrogate pairs', () => {
    expect(countJapaneseChars('学校')).toBe(2);
    expect(countJapaneseChars('ひらがな')).toBe(4);
    expect(countJapaneseChars('𠮷')).toBe(1);
  });

  it('classifies writing systems accurately', () => {
    expect(classifyScript('学校')).toBe('kanji');
    expect(classifyScript('人々')).toBe('kanji');
    expect(classifyScript('ひらがな')).toBe('hiragana');
    expect(classifyScript('コーヒー')).toBe('katakana');
    expect(classifyScript('食べる')).toBe('mixed');
    expect(classifyScript('ゴミ箱')).toBe('mixed');
  });

  it('formats section labels from filenames', () => {
    expect(formatSectionLabel('jlptn5.json')).toBe('JLPT N5');
    expect(formatSectionLabel('jlpt_n2.json')).toBe('JLPT N2');
    expect(formatSectionLabel('core_2k.json')).toBe('Core 2k');
  });

  it('detects owner/repo from *.github.io/{repo} URLs', () => {
    expect(detectRepoFromLocation('alice.github.io', '/jp-vocab/')).toBe('alice/jp-vocab');
    expect(detectRepoFromLocation('alice.github.io', '/')).toBe('');
    expect(detectRepoFromLocation('localhost', '/')).toBe('');
  });

  it('builds Jisho URL and dynamic AI prompt per deck level', () => {
    expect(buildJishoUrl('学校')).toBe('https://jisho.org/search/%E5%AD%A6%E6%A0%A1');

    expect(formatPromptLevel('JLPT N5')).toBe('JLPTN5');
    expect(formatPromptLevel('jlptn4.json')).toBe('JLPTN4');
    expect(formatPromptLevel('jlpt_n3.json')).toBe('JLPTN3');
    expect(formatPromptLevel('core_2k.json')).toBe('core 2k');
    expect(formatPromptLevel(undefined)).toBeNull();

    expect(buildAiPrompt('問題', 'JLPT N5')).toBe(
      'Niveau JLPTN5 : Donne moi les utilisations les plus courantes du mot japonais « 問題 », et pour chacune des ces utilisations, illustre les moi avec une phrase utile.',
    );
    expect(buildAiPrompt('約束', 'jlptn4.json')).toBe(
      'Niveau JLPTN4 : Donne moi les utilisations les plus courantes du mot japonais « 約束 », et pour chacune des ces utilisations, illustre les moi avec une phrase utile.',
    );
    expect(buildAiPrompt('煙草')).toBe(
      'Donne moi les utilisations les plus courantes du mot japonais « 煙草 », et pour chacune des ces utilisations, illustre les moi avec une phrase utile.',
    );
  });

  it('detects kana/kanji words accurately for counting exclusions', () => {
    expect(isKanaOrKanjiWord('学校')).toBe(true);
    expect(isKanaOrKanjiWord('マッチ')).toBe(true);
    expect(isKanaOrKanjiWord('コーヒー')).toBe(true);
    expect(isKanaOrKanjiWord('Tシャツ')).toBe(true);
    expect(isKanaOrKanjiWord('ＰＥＴ')).toBe(false);
    expect(isKanaOrKanjiWord('CD')).toBe(false);
    expect(isKanaOrKanjiWord('1234')).toBe(false);
    expect(isKanaOrKanjiWord('ー')).toBe(false);
    expect(isKanaOrKanjiWord('')).toBe(false);
  });

  it('normalizes categories and detects JSON indentation for string and object arrays', () => {
    expect(normalizeCategories([' nom ', 'verbe -suru', 'nom', '', 42])).toEqual([
      'nom',
      'verbe -suru',
    ]);
    expect(normalizeCategories(undefined)).toEqual([]);
    expect(detectJsonIndent('[\n    {\n      "word": "学校"\n    }\n]')).toBe('    ');
    expect(detectJsonIndent('[\n  "学校"\n]')).toBe('  ');
  });

  it('normalizes translations sorted by rank and formats percentage weights', () => {
    expect(
      normalizeTranslations([
        { rank: 3, en: 'to lie in bed' },
        { rank: 1, en: ' to sleep ', approx_weight_pct: 43.8 },
        { rank: 2, en: '' },
        null,
        { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
      ]),
    ).toEqual([
      { rank: 1, en: 'to sleep', approx_weight_pct: 43.8 },
      { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
      { rank: 3, en: 'to lie in bed' },
    ]);
    expect(normalizeTranslations(undefined)).toEqual([]);
    expect(formatWeightPct(43.8)).toBe('43.8%');
    expect(formatWeightPct(50)).toBe('50%');
  });
});
