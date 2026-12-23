export type ScriptFilter = 'all' | 'kanji' | 'hiragana' | 'katakana' | 'mixed';

export type StatusFilter = 'all' | 'unstarred' | 'hard' | 'very_hard' | 'bookmarked';

export type SortOrder =
  | 'original'
  | 'length_asc'
  | 'length_desc'
  | 'stars_desc'
  | 'stars_asc';

export type BatchLimit = 'all' | 15 | 30 | 50;

export type CategoryFamilyId =
  | 'adjectif'
  | 'verbe'
  | 'nom'
  | 'adverbe'
  | 'expression'
  | 'particule'
  | 'pronom'
  | 'affixe'
  | 'interjection'
  | 'numeral'
  | 'autre'
  | 'uncategorized';

/**
 * Encoded category filter:
 * - `'all'` -> no filter
 * - `'family:<CategoryFamilyId>'` -> entire family (e.g. all adjectives or uncategorized)
 * - `'sub:<rawCategory>'` -> exact subcategory (e.g. `'adjectif -i'`, `'verbe -suru'`)
 */
export type CategoryFilter = string;

export type ViewMode = 'list' | 'focus';

export type WordActionMode = 'jisho' | 'translations';

export interface VocabTranslation {
  rank: number;
  en: string;
  approx_weight_pct?: number;
}

export type ActiveTab =
  | { kind: 'list'; filename: string }
  | { kind: 'known' };

export interface FilterState {
  search: string;
  shuffle: boolean;
  shuffleOrder: number[]; // Permutation of original indices when shuffle is active
  sort: SortOrder;
  script: ScriptFilter;
  status: StatusFilter;
  categories: string[]; // Selected category tokens ('family:<id>' or 'sub:<rawCategory>'); empty = all
  batchLimit: BatchLimit;
  batchPage: number; // 1-indexed page when batchLimit !== 'all'
}

export interface BookmarksMap {
  [filename: string]: string[];
}

export interface JsonVocabObject {
  word: string;
  furigana?: string;
  romaji?: string;
  categories?: string[];
  translations?: VocabTranslation[];
  [key: string]: unknown;
}

export interface VocabEntry {
  word: string; // Base word without trailing stars
  furigana: string;
  romaji: string;
  categories: string[];
  translations?: VocabTranslation[];
  isCountable: boolean; // False when word contains no kana/kanji (e.g. "ＰＥＴ")
}

export interface SourceFile {
  filename: string;
  label: string;
  words: string[]; // Base words without trailing stars (for restore lookup)
  entries?: VocabEntry[]; // Normalized metadata entries (optional for legacy fixtures)
  format?: 'string' | 'object';
  rawContent: string;
}

export interface WorkFileState {
  filename: string;
  label: string;
  words: string[]; // Raw entries like "学校****" in preserved JSON order
  sha: string | null;
  indent: string | number; // Detected indentation for clean Git diffs
  format?: 'string' | 'object';
  entryTemplates?: Record<string, JsonVocabObject>; // Original object fields keyed by base word
}

export interface VocabDataSnapshot {
  workFiles: Record<string, string[]>; // filename -> raw entries array
  known: string[]; // clean words
  bookmarks: BookmarksMap;
}

export interface RepoSession {
  owner: string;
  repo: string;
  token: string;
}

export interface DisplayedWord {
  raw: string;
  base: string;
  stars: number;
  originalIndex: number;
  charCount: number;
  isBookmarked: boolean;
  furigana: string;
  romaji: string;
  categories: string[];
  translations: VocabTranslation[];
  isCountable: boolean;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'error';
}
