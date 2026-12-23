import type {
  BookmarksMap,
  JsonVocabObject,
  RepoSession,
  SourceFile,
  VocabEntry,
  WorkFileState,
} from '../types';
import { decodeBase64ToUtf8, encodeUtf8ToBase64 } from '../utils/encoding';
import {
  detectJsonIndent,
  formatSectionLabel,
  isKanaOrKanjiWord,
  normalizeCategories,
  normalizeTranslations,
  parseWordEntry,
  serializeJsonArray,
  serializeJsonObject,
  stripStars,
} from '../utils/japanese';

const GITHUB_API_BASE = 'https://api.github.com';

export class GitHubApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  size: number;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  content?: string;
  encoding?: string;
}

interface GitHubPutResponse {
  content: {
    sha: string;
    path: string;
  };
}

function makeHeaders(token: string, hasBody = false): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function encodeRepoPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function parseErrorResponse(res: Response, contextPath?: string): Promise<GitHubApiError> {
  let apiMessage = '';
  try {
    const json = (await res.json()) as { message?: string };
    apiMessage = json.message ?? '';
  } catch {
    // Ignore non-JSON error body
  }

  if (res.status === 401) {
    return new GitHubApiError(
      'Token GitHub invalide ou expiré. Vérifiez votre Fine-Grained Personal Access Token.',
      401,
    );
  }
  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0' || apiMessage.toLowerCase().includes('rate limit')) {
      return new GitHubApiError(
        'Quota de requêtes GitHub API dépassé. Patientez quelques minutes avant de réessayer.',
        403,
      );
    }
    return new GitHubApiError(
      'Accès refusé (403). Vérifiez que le token possède la permission « Contents: Read and write » sur ce dépôt.',
      403,
    );
  }
  if (res.status === 404) {
    return new GitHubApiError(
      contextPath
        ? `Ressource introuvable sur GitHub : ${contextPath}`
        : 'Dépôt ou dossier /source/ introuvable (404).',
      404,
    );
  }
  if (res.status === 409) {
    return new GitHubApiError(
      'Conflit de version Git (409). Rechargez le dépôt ou réessayez la sauvegarde.',
      409,
    );
  }
  if (res.status === 429) {
    return new GitHubApiError(
      'Trop de requêtes envoyées à GitHub (429). Patientez un instant.',
      429,
    );
  }

  return new GitHubApiError(
    `Erreur GitHub (${res.status})${apiMessage ? ` : ${apiMessage}` : ''}`,
    res.status,
  );
}

async function githubFetch(
  url: string,
  options: RequestInit,
  contextPath?: string,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      cache: 'no-store',
    });
  } catch {
    throw new GitHubApiError(
      'Erreur réseau : impossible de joindre api.github.com. Vérifiez votre connexion.',
      0,
    );
  }

  if (!res.ok) {
    throw await parseErrorResponse(res, contextPath);
  }
  return res;
}

async function listDirectory(
  session: RepoSession,
  dirPath: string,
  allowNotFound = false,
): Promise<GitHubContentItem[]> {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(session.owner)}/${encodeURIComponent(session.repo)}/contents/${encodeRepoPath(dirPath)}`;
  try {
    const res = await githubFetch(
      url,
      { method: 'GET', headers: makeHeaders(session.token) },
      dirPath,
    );
    const data = (await res.json()) as GitHubContentItem | GitHubContentItem[];
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (allowNotFound && err instanceof GitHubApiError && err.status === 404) {
      return [];
    }
    throw err;
  }
}

async function readFileContent(
  session: RepoSession,
  filePath: string,
): Promise<{ text: string; sha: string }> {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(session.owner)}/${encodeURIComponent(session.repo)}/contents/${encodeRepoPath(filePath)}`;
  const res = await githubFetch(
    url,
    { method: 'GET', headers: makeHeaders(session.token) },
    filePath,
  );
  const data = (await res.json()) as GitHubContentItem;

  if (data.content && data.encoding === 'base64') {
    return {
      text: decodeBase64ToUtf8(data.content),
      sha: data.sha,
    };
  }

  // Fallback to Git Blobs API for files > 1 MB
  const blobUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(session.owner)}/${encodeURIComponent(session.repo)}/git/blobs/${encodeURIComponent(data.sha)}`;
  const blobRes = await githubFetch(
    blobUrl,
    { method: 'GET', headers: makeHeaders(session.token) },
    filePath,
  );
  const blob = (await blobRes.json()) as { content: string; encoding: string };
  return {
    text: decodeBase64ToUtf8(blob.content),
    sha: data.sha,
  };
}

async function fetchLatestSha(session: RepoSession, filePath: string): Promise<string | undefined> {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(session.owner)}/${encodeURIComponent(session.repo)}/contents/${encodeRepoPath(filePath)}`;
  try {
    const res = await githubFetch(
      url,
      { method: 'GET', headers: makeHeaders(session.token) },
      filePath,
    );
    const data = (await res.json()) as GitHubContentItem;
    return data.sha;
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 404) {
      return undefined;
    }
    throw err;
  }
}

async function putFileContent(
  session: RepoSession,
  filePath: string,
  textContent: string,
  commitMessage: string,
  sha?: string,
): Promise<string> {
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(session.owner)}/${encodeURIComponent(session.repo)}/contents/${encodeRepoPath(filePath)}`;
  const body: Record<string, string> = {
    message: commitMessage,
    content: encodeUtf8ToBase64(textContent),
  };
  if (sha) {
    body.sha = sha;
  }

  const res = await githubFetch(
    url,
    {
      method: 'PUT',
      headers: makeHeaders(session.token, true),
      body: JSON.stringify(body),
    },
    filePath,
  );
  const data = (await res.json()) as GitHubPutResponse;
  return data.content.sha;
}

interface ParsedVocabArray {
  rawWords: string[];
  entries: VocabEntry[];
  format: 'string' | 'object';
  entryTemplates: Record<string, JsonVocabObject>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseVocabArrayJson(rawText: string, filePath: string): ParsedVocabArray {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GitHubApiError(`JSON invalide dans ${filePath}.`);
  }
  if (!Array.isArray(parsed)) {
    throw new GitHubApiError(
      `Format inattendu dans ${filePath} : un tableau JSON est requis.`,
    );
  }

  const rawWords: string[] = [];
  const entries: VocabEntry[] = [];
  const entryTemplates: Record<string, JsonVocabObject> = {};
  let hasObjectEntry = false;

  for (const item of parsed) {
    if (typeof item === 'string') {
      const base = stripStars(item);
      rawWords.push(item);
      entries.push({
        word: base,
        furigana: '',
        romaji: '',
        categories: [],
        isCountable: isKanaOrKanjiWord(base),
      });
      continue;
    }

    if (isPlainObject(item) && typeof item.word === 'string') {
      hasObjectEntry = true;
      const rawWord = item.word;
      const { base } = parseWordEntry(rawWord);
      const furigana = typeof item.furigana === 'string' ? item.furigana.trim() : '';
      const romaji = typeof item.romaji === 'string' ? item.romaji.trim() : '';
      const categories = normalizeCategories(item.categories);
      const translations = normalizeTranslations(item.translations);

      rawWords.push(rawWord);
      entries.push({
        word: base,
        furigana,
        romaji,
        categories,
        ...(translations.length > 0 ? { translations } : {}),
        isCountable: isKanaOrKanjiWord(base),
      });

      if (!entryTemplates[base]) {
        const template: JsonVocabObject = {
          ...item,
          word: base,
          furigana,
          romaji,
          categories,
        };
        if (item.translations !== undefined) {
          template.translations = translations;
        }
        entryTemplates[base] = template;
      }
      continue;
    }

    throw new GitHubApiError(
      `Format inattendu dans ${filePath} : chaque entrée doit être une chaîne ou un objet { "word": ... }.`,
    );
  }

  return {
    rawWords,
    entries,
    format: hasObjectEntry ? 'object' : 'string',
    entryTemplates,
  };
}

export function serializeWorkFileContent(
  words: string[],
  workMeta: Pick<WorkFileState, 'format' | 'indent' | 'entryTemplates'> | undefined,
  sourceEntries?: VocabEntry[],
): string {
  const indent = workMeta?.indent ?? 2;
  if (workMeta?.format !== 'object') {
    return serializeJsonArray(words, indent);
  }

  const sourceByWord = new Map<string, VocabEntry>();
  if (sourceEntries) {
    for (const entry of sourceEntries) {
      if (!sourceByWord.has(entry.word)) {
        sourceByWord.set(entry.word, entry);
      }
    }
  }

  const templates = workMeta.entryTemplates ?? {};
  const payload: JsonVocabObject[] = words.map((raw) => {
    const base = stripStars(raw);
    const tpl = templates[base];
    if (tpl) {
      return {
        ...tpl,
        word: raw,
      };
    }
    const src = sourceByWord.get(base);
    if (src) {
      const obj: JsonVocabObject = {
        word: raw,
        furigana: src.furigana,
        romaji: src.romaji,
        categories: [...src.categories],
      };
      if (src.translations && src.translations.length > 0) {
        obj.translations = src.translations.map((t) => ({ ...t }));
      }
      return obj;
    }
    return {
      word: raw,
      furigana: '',
      romaji: '',
      categories: [],
    };
  });

  return serializeJsonArray(payload, indent);
}

function parseStringArrayJson(rawText: string, filePath: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GitHubApiError(`JSON invalide dans ${filePath}.`);
  }
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
    throw new GitHubApiError(
      `Format inattendu dans ${filePath} : un tableau JSON de chaînes est requis.`,
    );
  }
  return parsed;
}

function parseBookmarksJson(rawText: string, filePath: string): BookmarksMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new GitHubApiError(`JSON invalide dans ${filePath}.`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new GitHubApiError(`Format inattendu dans ${filePath} : un objet JSON est requis.`);
  }
  const result: BookmarksMap = {};
  for (const [key, val] of Object.entries(parsed)) {
    if (Array.isArray(val)) {
      result[key] = val.filter((v): v is string => typeof v === 'string');
    }
  }
  return result;
}

function sortSourceFilenames(a: string, b: string): number {
  const jlptA = a.match(/^jlpt[-_ ]?n([1-5])\.json$/i);
  const jlptB = b.match(/^jlpt[-_ ]?n([1-5])\.json$/i);
  if (jlptA && jlptB) {
    // N5 -> N4 -> N3 -> N2 -> N1
    return Number(jlptB[1]) - Number(jlptA[1]);
  }
  if (jlptA) return -1;
  if (jlptB) return 1;
  return a.localeCompare(b, 'fr', { numeric: true });
}

export interface LoadedWorkspace {
  sources: SourceFile[];
  workFiles: WorkFileState[];
  known: string[];
  knownSha: string | null;
  bookmarks: BookmarksMap;
  bookmarksSha: string | null;
  createdFiles: string[];
}

export async function loadAndSyncWorkspace(session: RepoSession): Promise<LoadedWorkspace> {
  // 1. Discover /source/ files (read-only)
  const sourceItems = await listDirectory(session, 'source', false);
  const jsonSourceItems = sourceItems
    .filter((item) => item.type === 'file' && item.name.toLowerCase().endsWith('.json'))
    .sort((a, b) => sortSourceFilenames(a.name, b.name));

  // 2. Discover /work/ files (404 means not yet initialized)
  const workItems = await listDirectory(session, 'work', true);
  const workByName = new Map(
    workItems.filter((i) => i.type === 'file').map((item) => [item.name, item]),
  );

  const createdFiles: string[] = [];
  const sources: SourceFile[] = [];
  const workFiles: WorkFileState[] = [];

  // 3. Load each source/*.json and ensure matching work/*.json exists
  for (const srcItem of jsonSourceItems) {
    const srcRead = await readFileContent(session, `source/${srcItem.name}`);
    const srcParsed = parseVocabArrayJson(srcRead.text, `source/${srcItem.name}`);
    const label = formatSectionLabel(srcItem.name);

    sources.push({
      filename: srcItem.name,
      label,
      words: srcParsed.rawWords.map(stripStars),
      entries: srcParsed.entries,
      format: srcParsed.format,
      rawContent: srcRead.text,
    });

    if (!workByName.has(srcItem.name)) {
      // Auto-create exact copy in /work/
      const newSha = await putFileContent(
        session,
        `work/${srcItem.name}`,
        srcRead.text,
        `chore(work): initialize work/${srcItem.name} from source`,
      );
      createdFiles.push(`work/${srcItem.name}`);
      workFiles.push({
        filename: srcItem.name,
        label,
        words: [...srcParsed.rawWords],
        sha: newSha,
        indent: detectJsonIndent(srcRead.text),
        format: srcParsed.format,
        entryTemplates: srcParsed.entryTemplates,
      });
    } else {
      const workRead = await readFileContent(session, `work/${srcItem.name}`);
      const workParsed = parseVocabArrayJson(workRead.text, `work/${srcItem.name}`);
      workFiles.push({
        filename: srcItem.name,
        label,
        words: workParsed.rawWords,
        sha: workRead.sha,
        indent: detectJsonIndent(workRead.text),
        format: workParsed.format,
        entryTemplates: workParsed.entryTemplates,
      });
    }
  }

  // 4. Ensure work/known.json exists
  let known: string[] = [];
  let knownSha: string | null = null;
  if (!workByName.has('known.json')) {
    const emptyKnown = serializeJsonArray([]);
    knownSha = await putFileContent(
      session,
      'work/known.json',
      emptyKnown,
      'chore(work): initialize work/known.json',
    );
    createdFiles.push('work/known.json');
  } else {
    const knownRead = await readFileContent(session, 'work/known.json');
    known = parseStringArrayJson(knownRead.text, 'work/known.json').map(stripStars);
    knownSha = knownRead.sha;
  }

  // 5. Ensure work/bookmarks.json exists
  let bookmarks: BookmarksMap = {};
  let bookmarksSha: string | null = null;
  if (!workByName.has('bookmarks.json')) {
    const emptyBookmarks = serializeJsonObject({});
    bookmarksSha = await putFileContent(
      session,
      'work/bookmarks.json',
      emptyBookmarks,
      'chore(work): initialize work/bookmarks.json',
    );
    createdFiles.push('work/bookmarks.json');
  } else {
    const bookmarksRead = await readFileContent(session, 'work/bookmarks.json');
    bookmarks = parseBookmarksJson(bookmarksRead.text, 'work/bookmarks.json');
    bookmarksSha = bookmarksRead.sha;
  }

  return {
    sources,
    workFiles,
    known,
    knownSha,
    bookmarks,
    bookmarksSha,
    createdFiles,
  };
}

export interface PendingFileUpdate {
  path: string;
  content: string;
  message: string;
}

export async function pushModifiedFiles(
  session: RepoSession,
  updates: PendingFileUpdate[],
): Promise<Record<string, string>> {
  const updatedShas: Record<string, string> = {};

  // Sequential commits avoid 409 branch head race conditions on GitHub API
  for (const update of updates) {
    const latestSha = await fetchLatestSha(session, update.path);
    const nextSha = await putFileContent(
      session,
      update.path,
      update.content,
      update.message,
      latestSha,
    );
    updatedShas[update.path] = nextSha;
  }

  return updatedShas;
}
