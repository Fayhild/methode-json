import { describe, expect, it } from 'vitest';
import {
  buildAiPrompt,
  buildJishoUrl,
  classifyScript,
  countJapaneseChars,
  detectRepoFromLocation,
  formatSectionLabel,
  formatWordEntry,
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

  it('builds Jisho URL and AI prompt', () => {
    expect(buildJishoUrl('学校')).toBe('https://jisho.org/search/%E5%AD%A6%E6%A0%A1');
    expect(buildAiPrompt('煙草')).toBe(
      'Explique le mot japonais « 煙草 », ses nuances, ses lectures et donne 3 phrases d\'exemple naturelles.',
    );
  });
});
