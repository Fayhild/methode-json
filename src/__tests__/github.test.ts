import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GitHubApiError,
  loadAndSyncWorkspace,
  parseVocabArrayJson,
  pushModifiedFiles,
  serializeWorkFileContent,
} from '../services/github';
import { decodeBase64ToUtf8, encodeUtf8ToBase64 } from '../utils/encoding';

describe('GitHub API sync layer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('auto-discovers /source/ and initializes missing /work/ files, known.json, and bookmarks.json', async () => {
    const putCalls: Array<{ url: string; body: Record<string, string> }> = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (method === 'GET' && url.endsWith('/contents/source')) {
        return new Response(
          JSON.stringify([
            { name: 'jlptn5.json', path: 'source/jlptn5.json', sha: 's1', size: 20, type: 'file' },
            { name: 'notes.txt', path: 'source/notes.txt', sha: 's2', size: 10, type: 'file' },
          ]),
          { status: 200 },
        );
      }

      if (method === 'GET' && url.endsWith('/contents/work')) {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }

      if (method === 'GET' && url.endsWith('/contents/source/jlptn5.json')) {
        return new Response(
          JSON.stringify({
            name: 'jlptn5.json',
            path: 'source/jlptn5.json',
            sha: 'sha-src-n5',
            size: 30,
            type: 'file',
            encoding: 'base64',
            content: encodeUtf8ToBase64('[\n  "学校",\n  "川"\n]\n'),
          }),
          { status: 200 },
        );
      }

      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as Record<string, string>;
        putCalls.push({ url, body });
        return new Response(
          JSON.stringify({ content: { sha: `new-sha-${putCalls.length}`, path: url } }),
          { status: 201 },
        );
      }

      return new Response('Unexpected request', { status: 500 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const workspace = await loadAndSyncWorkspace({
      owner: 'alice',
      repo: 'jp-vocab',
      token: 'pat-123',
    });

    expect(workspace.sources.map((s) => s.filename)).toEqual(['jlptn5.json']);
    expect(workspace.workFiles[0]?.words).toEqual(['学校', '川']);
    expect(workspace.createdFiles).toEqual([
      'work/jlptn5.json',
      'work/known.json',
      'work/bookmarks.json',
    ]);
    expect(putCalls.length).toBe(3);
    // Ensure /source/ is NEVER written to
    expect(putCalls.every((c) => !c.url.includes('/contents/source'))).toBe(true);
    expect(decodeBase64ToUtf8(putCalls[0]!.body.content!)).toContain('学校');
  });

  it('fetches latest SHA before pushing modified files sequentially', async () => {
    const callOrder: string[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      callOrder.push(`${method} ${url}`);

      if (method === 'GET' && url.endsWith('/contents/work/jlptn5.json')) {
        return new Response(JSON.stringify({ sha: 'latest-sha-n5' }), { status: 200 });
      }
      if (method === 'PUT' && url.endsWith('/contents/work/jlptn5.json')) {
        const body = JSON.parse(String(init?.body)) as { sha?: string };
        expect(body.sha).toBe('latest-sha-n5');
        return new Response(
          JSON.stringify({ content: { sha: 'pushed-sha-n5', path: 'work/jlptn5.json' } }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const result = await pushModifiedFiles(
      { owner: 'alice', repo: 'jp-vocab', token: 'pat-123' },
      [
        {
          path: 'work/jlptn5.json',
          content: '["学校*"]\n',
          message: 'vocab: update work/jlptn5.json',
        },
      ],
    );

    expect(result['work/jlptn5.json']).toBe('pushed-sha-n5');
    expect(callOrder.length).toBe(2);
  });

  it('surfaces clear error messages on 401 invalid token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 })),
    );

    await expect(
      loadAndSyncWorkspace({ owner: 'alice', repo: 'jp-vocab', token: 'bad' }),
    ).rejects.toThrowError(GitHubApiError);
  });

  it('parses new object JSON format, tolerates missing categories, and serializes back cleanly', () => {
    const raw = JSON.stringify(
      [
        {
          word: 'マッチ*',
          furigana: 'マッチ',
          romaji: 'matchi',
          categories: ['nom', 'verbe -suru'],
        },
        {
          word: 'ＰＥＴ',
          furigana: '',
          romaji: 'ＰＥＴ',
        },
      ],
      null,
      2,
    );

    const parsed = parseVocabArrayJson(raw, 'source/jlptn5.json');
    expect(parsed.format).toBe('object');
    expect(parsed.rawWords).toEqual(['マッチ*', 'ＰＥＴ']);
    expect(parsed.entries[0]).toEqual({
      word: 'マッチ',
      furigana: 'マッチ',
      romaji: 'matchi',
      categories: ['nom', 'verbe -suru'],
      isCountable: true,
    });
    expect(parsed.entries[1]).toEqual({
      word: 'ＰＥＴ',
      furigana: '',
      romaji: 'ＰＥＴ',
      categories: [],
      isCountable: false,
    });

    const serialized = serializeWorkFileContent(
      ['マッチ**', 'ＰＥＴ'],
      {
        format: 'object',
        indent: '  ',
        entryTemplates: parsed.entryTemplates,
      },
      parsed.entries,
    );
    const roundTripped = JSON.parse(serialized) as Array<Record<string, unknown>>;
    expect(roundTripped[0]?.word).toBe('マッチ**');
    expect(roundTripped[0]?.romaji).toBe('matchi');
    expect(roundTripped[0]?.categories).toEqual(['nom', 'verbe -suru']);
    expect(roundTripped[1]?.word).toBe('ＰＥＴ');
  });

  it('keeps legacy string format untouched when work/*.json is a string array', () => {
    const serialized = serializeWorkFileContent(
      ['学校*', '川'],
      { format: 'string', indent: '  ', entryTemplates: {} },
    );
    expect(JSON.parse(serialized)).toEqual(['学校*', '川']);
  });

  it('parses translations sorted by rank with optional approx_weight_pct and round-trips cleanly', () => {
    const raw = JSON.stringify(
      [
        {
          word: '寝る',
          furigana: 'ねる',
          romaji: 'neru',
          categories: ['verbe -ru'],
          translations: [
            { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
            { rank: 1, en: 'to sleep (lying down)', approx_weight_pct: 43.8 },
            { rank: 3, en: 'to lie down' },
          ],
        },
        {
          word: '学校',
          furigana: 'がっこう',
          romaji: 'gakkou',
          categories: ['nom'],
        },
      ],
      null,
      2,
    );

    const parsed = parseVocabArrayJson(raw, 'source/jlptn5.json');
    expect(parsed.entries[0]?.translations).toEqual([
      { rank: 1, en: 'to sleep (lying down)', approx_weight_pct: 43.8 },
      { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
      { rank: 3, en: 'to lie down' },
    ]);
    expect(parsed.entries[1]?.translations).toBeUndefined();

    const serialized = serializeWorkFileContent(
      ['寝る*', '学校'],
      {
        format: 'object',
        indent: '  ',
        entryTemplates: parsed.entryTemplates,
      },
      parsed.entries,
    );
    const roundTripped = JSON.parse(serialized) as Array<Record<string, unknown>>;
    expect(roundTripped[0]?.word).toBe('寝る*');
    expect(roundTripped[0]?.translations).toEqual([
      { rank: 1, en: 'to sleep (lying down)', approx_weight_pct: 43.8 },
      { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
      { rank: 3, en: 'to lie down' },
    ]);
    // Entry without translations must NOT gain a noisy empty translations array
    expect('translations' in (roundTripped[1] ?? {})).toBe(false);
  });
});
