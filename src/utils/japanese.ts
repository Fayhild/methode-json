import type { ScriptFilter, VocabTranslation } from '../types';

export interface ParsedWord {
  base: string;
  stars: number;
}

const TRAILING_STARS_RE = /\*+$/;

export function parseWordEntry(raw: string): ParsedWord {
  const match = raw.match(TRAILING_STARS_RE);
  if (!match) {
    return { base: raw, stars: 0 };
  }
  const stars = match[0].length;
  return {
    base: raw.slice(0, raw.length - stars),
    stars,
  };
}

export function stripStars(raw: string): string {
  return raw.replace(TRAILING_STARS_RE, '');
}

export function formatWordEntry(base: string, stars: number): string {
  const clamped = Math.max(0, stars);
  return clamped === 0 ? base : `${base}${'*'.repeat(clamped)}`;
}

export function countJapaneseChars(baseWord: string): number {
  return [...baseWord].length;
}

function isKanjiCodePoint(cp: number): boolean {
  return (
    cp === 0x3005 || // 々 kanji iteration mark
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK Unified Ideographs
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Extension A
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0x20000 && cp <= 0x2fa1f) // CJK Extensions B-F & Compat Supplement
  );
}

function isHiraganaCodePoint(cp: number): boolean {
  return (
    (cp >= 0x3041 && cp <= 0x3096) ||
    (cp >= 0x309d && cp <= 0x309f)
  );
}

function isKatakanaCodePoint(cp: number): boolean {
  return (
    (cp >= 0x30a1 && cp <= 0x30fa) ||
    (cp >= 0x30fd && cp <= 0x30ff)
  );
}

export function isKanaOrKanjiWord(baseWord: string): boolean {
  const clean = stripStars(baseWord).trim();
  if (!clean) return false;
  for (const ch of clean) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (
      isKanjiCodePoint(cp) ||
      isHiraganaCodePoint(cp) ||
      isKatakanaCodePoint(cp)
    ) {
      return true;
    }
  }
  return false;
}

export function normalizeCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function normalizeTranslations(raw: unknown): VocabTranslation[] {
  if (!Array.isArray(raw)) return [];
  const indexed: Array<{ item: VocabTranslation; index: number }> = [];
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      continue;
    }
    const obj = entry as Record<string, unknown>;
    const en = typeof obj.en === 'string' ? obj.en.trim() : '';
    if (!en) continue;
    const rank =
      typeof obj.rank === 'number' && Number.isFinite(obj.rank)
        ? obj.rank
        : i + 1;
    const normalized: VocabTranslation = { rank, en };
    if (
      typeof obj.approx_weight_pct === 'number' &&
      Number.isFinite(obj.approx_weight_pct)
    ) {
      normalized.approx_weight_pct = obj.approx_weight_pct;
    }
    indexed.push({ item: normalized, index: i });
  }
  indexed.sort((a, b) => a.item.rank - b.item.rank || a.index - b.index);
  return indexed.map((entry) => entry.item);
}

export function formatWeightPct(weight: number): string {
  return Number.isInteger(weight) ? `${weight}%` : `${weight.toFixed(1)}%`;
}

export function classifyScript(baseWord: string): Exclude<ScriptFilter, 'all'> {
  const chars = [...baseWord];
  if (chars.length === 0) return 'mixed';

  let hasKanji = false;
  let hasHiragana = false;
  let hasKatakana = false;
  let hasProlongedMark = false;
  let hasOther = false;

  for (const ch of chars) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp === 0x30fc) {
      // Prolonged sound mark 'ー'
      hasProlongedMark = true;
    } else if (isKanjiCodePoint(cp)) {
      hasKanji = true;
    } else if (isHiraganaCodePoint(cp)) {
      hasHiragana = true;
    } else if (isKatakanaCodePoint(cp)) {
      hasKatakana = true;
    } else {
      hasOther = true;
    }
  }

  if (hasOther) return 'mixed';
  if (hasKanji && !hasHiragana && !hasKatakana && !hasProlongedMark) {
    return 'kanji';
  }
  if (hasHiragana && !hasKanji && !hasKatakana) {
    return 'hiragana';
  }
  if ((hasKatakana || hasProlongedMark) && !hasKanji && !hasHiragana) {
    return 'katakana';
  }
  return 'mixed';
}

export function formatSectionLabel(filename: string): string {
  const stem = filename.replace(/\.json$/i, '');
  const jlptMatch = stem.match(/^jlpt[-_ ]?n([1-5])$/i);
  if (jlptMatch) {
    return `JLPT N${jlptMatch[1]}`;
  }
  return stem
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function detectRepoFromLocation(hostname: string, pathname: string): string {
  const lowerHost = hostname.toLowerCase();
  if (!lowerHost.endsWith('.github.io')) {
    return '';
  }
  const owner = hostname.slice(0, -'.github.io'.length);
  const segments = pathname.split('/').filter(Boolean);
  if (owner && segments.length > 0 && segments[0]) {
    return `${owner}/${segments[0]}`;
  }
  return '';
}

export function buildJishoUrl(cleanWord: string): string {
  return `https://jisho.org/search/${encodeURIComponent(cleanWord)}`;
}

export function formatPromptLevel(deckLabelOrFilename?: string): string | null {
  if (!deckLabelOrFilename) return null;
  const stem = deckLabelOrFilename.replace(/\.json$/i, '').trim();
  if (!stem) return null;
  const jlptMatch = stem.match(/^jlpt[-_ ]?n([1-5])$/i);
  if (jlptMatch && jlptMatch[1]) {
    return `JLPTN${jlptMatch[1]}`;
  }
  return stem.replace(/[-_]+/g, ' ').trim();
}

export function buildAiPrompt(cleanWord: string, deckLabelOrFilename?: string): string {
  const level = formatPromptLevel(deckLabelOrFilename);
  const body = `Donne moi les utilisations les plus courantes du mot japonais « ${cleanWord} », et pour chacune des ces utilisations, illustre les moi avec une phrase utile.`;
  if (!level) {
    return body;
  }
  return `Niveau ${level} : ${body}`;
}

export function detectJsonIndent(rawJson: string): string | number {
  const match = rawJson.match(/^\[\r?\n([ \t]+)["{]/m);
  if (match && match[1]) {
    return match[1];
  }
  return 2;
}

export function serializeJsonArray(items: unknown[], indent: string | number = 2): string {
  return `${JSON.stringify(items, null, indent)}\n`;
}

export function serializeJsonObject(obj: unknown): string {
  return `${JSON.stringify(obj, null, 2)}\n`;
}
