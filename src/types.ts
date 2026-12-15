export type ScriptFilter = 'all' | 'kanji' | 'hiragana' | 'katakana' | 'mixed';

export type StatusFilter = 'all' | 'unstarred' | 'hard' | 'very_hard' | 'bookmarked';

export type SortOrder =
  | 'original'
  | 'length_asc'
  | 'length_desc'
  | 'stars_desc'
  | 'stars_asc';

export type BatchLimit = 'all' | 15 | 30 | 50;

export type ViewMode = 'list' | 'focus';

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
  batchLimit: BatchLimit;
}

export interface BookmarksMap {
  [filename: string]: string[];
}

export interface SourceFile {
  filename: string;
  label: string;
  words: string[]; // Base words without trailing stars (for restore lookup)
  rawContent: string;
}

export interface WorkFileState {
  filename: string;
  label: string;
  words: string[]; // Raw entries like "学校****" in preserved JSON order
  sha: string | null;
  indent: string | number; // Detected indentation for clean Git diffs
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
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'info' | 'success' | 'error';
}
