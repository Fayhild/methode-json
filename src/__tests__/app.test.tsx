import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { encodeUtf8ToBase64 } from '../utils/encoding';

function setupMockGitHubFetch() {
  const puts: Array<{ path: string; body: { content: string; sha?: string } }> = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';

    if (method === 'GET' && url.endsWith('/contents/source')) {
      return new Response(
        JSON.stringify([
          { name: 'jlptn5.json', path: 'source/jlptn5.json', sha: 'src1', size: 20, type: 'file' },
        ]),
        { status: 200 },
      );
    }

    if (method === 'GET' && url.endsWith('/contents/work')) {
      return new Response(
        JSON.stringify([
          { name: 'jlptn5.json', path: 'work/jlptn5.json', sha: 'w1', size: 20, type: 'file' },
          { name: 'known.json', path: 'work/known.json', sha: 'k1', size: 10, type: 'file' },
          { name: 'bookmarks.json', path: 'work/bookmarks.json', sha: 'b1', size: 10, type: 'file' },
        ]),
        { status: 200 },
      );
    }

    if (method === 'GET' && url.endsWith('/contents/source/jlptn5.json')) {
      return new Response(
        JSON.stringify({
          sha: 'src1',
          encoding: 'base64',
          content: encodeUtf8ToBase64('["学校","川","煙草"]'),
        }),
        { status: 200 },
      );
    }

    if (method === 'GET' && url.endsWith('/contents/work/jlptn5.json')) {
      return new Response(
        JSON.stringify({
          sha: 'w1-fresh',
          encoding: 'base64',
          content: encodeUtf8ToBase64('["学校","川","煙草"]'),
        }),
        { status: 200 },
      );
    }

    if (method === 'GET' && url.endsWith('/contents/work/known.json')) {
      return new Response(
        JSON.stringify({
          sha: 'k1-fresh',
          encoding: 'base64',
          content: encodeUtf8ToBase64('["手"]'),
        }),
        { status: 200 },
      );
    }

    if (method === 'GET' && url.endsWith('/contents/work/bookmarks.json')) {
      return new Response(
        JSON.stringify({
          sha: 'b1-fresh',
          encoding: 'base64',
          content: encodeUtf8ToBase64('{"jlptn5.json":["煙草"]}'),
        }),
        { status: 200 },
      );
    }

    if (method === 'PUT') {
      const body = JSON.parse(String(init?.body)) as { content: string; sha?: string };
      const match = url.match(/\/contents\/(.+)$/);
      puts.push({ path: match?.[1] ?? url, body });
      return new Response(
        JSON.stringify({ content: { sha: 'updated-sha', path: match?.[1] ?? url } }),
        { status: 200 },
      );
    }

    return new Response('Not Found', { status: 404 });
  });

  vi.stubGlobal('fetch', fetchMock);
  return { puts };
}

describe('App integration & keyboard workflow', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('connects without browser storage, handles shortcuts, undo, focus mode, and Ctrl+S save', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const openSpy = vi.fn();
    vi.stubGlobal('open', openSpy);
    const { puts } = setupMockGitHubFetch();

    render(<App />);

    const repoInput = screen.getByLabelText(/Dépôt GitHub/i);
    const tokenInput = screen.getByLabelText(/GitHub Fine-Grained Token/i);

    expect(repoInput.getAttribute('type')).toBe('text');
    expect(tokenInput.getAttribute('type')).toBe('password');

    fireEvent.change(repoInput, { target: { value: 'alice/jp-vocab' } });
    fireEvent.change(tokenInput, { target: { value: 'github_pat_test' } });
    fireEvent.click(screen.getByRole('button', { name: /Connexion au dépôt/i }));

    await waitFor(() => {
      expect(screen.getByText('JLPT N5')).toBeTruthy();
    });

    expect(screen.getByText('Enregistré')).toBeTruthy();
    expect(screen.getByText('学校')).toBeTruthy();
    expect(screen.getByText('川')).toBeTruthy();

    // Add star with '+'
    fireEvent.keyDown(window, { key: '+' });
    expect(screen.getByText('● Non enregistré')).toBeTruthy();

    // Undo with Ctrl+Z
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByText('Enregistré')).toBeTruthy();

    // Add star again & open Jisho with Enter
    fireEvent.keyDown(window, { key: '+' });
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://jisho.org/search/%E5%AD%A6%E6%A0%A1',
      'jisho_lookup',
    );

    // Save with Ctrl+S
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByText('Enregistré')).toBeTruthy();
    });
    expect(puts.length).toBe(1);
    expect(puts[0]?.path).toBe('work/jlptn5.json');

    // Switch to Focus view
    fireEvent.click(screen.getByRole('button', { name: /Focus/i }));
    expect(screen.getByText('1 / 3')).toBeTruthy();

    // Switch to Connus tab
    fireEvent.click(screen.getByRole('button', { name: /Connus/i }));
    expect(screen.getByText('手')).toBeTruthy();

    // Verify ZERO browser storage writes
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('supports new JSON format, coupled furigana/romaji toggle, category family filter, pagination, dynamic prompt, and KnownView deck tree restore', async () => {
    const writeTextMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const n5Objects = [
      { word: '問題', furigana: 'もんだい', romaji: 'mondai', categories: ['nom'] },
      { word: 'マッチ', furigana: 'マッチ', romaji: 'matchi', categories: ['nom', 'verbe -suru'] },
      { word: '大きい', furigana: 'おおきい', romaji: 'ookii', categories: ['adjectif -i'] },
      { word: '静か', furigana: 'しずか', romaji: 'shizuka', categories: ['adjectif -na'] },
      { word: 'ＰＥＴ', furigana: '', romaji: 'ＰＥＴ', categories: ['nom'] },
      ...Array.from({ length: 12 }, (_, i) => ({
        word: `単語${i + 1}`,
        furigana: `たんご${i + 1}`,
        romaji: `tango${i + 1}`,
        categories: ['nom'],
      })),
    ];

    const n4Objects = [
      { word: '約束', furigana: 'やくそく', romaji: 'yakusoku', categories: ['nom', 'verbe -suru'] },
      { word: '川', furigana: 'かわ', romaji: 'kawa', categories: ['nom'] },
    ];

    const puts: Array<{ path: string; content: string }> = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (method === 'GET' && url.endsWith('/contents/source')) {
          return new Response(
            JSON.stringify([
              { name: 'jlptn5.json', path: 'source/jlptn5.json', sha: 's5', size: 100, type: 'file' },
              { name: 'jlptn4.json', path: 'source/jlptn4.json', sha: 's4', size: 100, type: 'file' },
            ]),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work')) {
          return new Response(
            JSON.stringify([
              { name: 'jlptn5.json', path: 'work/jlptn5.json', sha: 'w5', size: 100, type: 'file' },
              { name: 'jlptn4.json', path: 'work/jlptn4.json', sha: 'w4', size: 100, type: 'file' },
              { name: 'known.json', path: 'work/known.json', sha: 'k', size: 20, type: 'file' },
              { name: 'bookmarks.json', path: 'work/bookmarks.json', sha: 'b', size: 10, type: 'file' },
            ]),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/source/jlptn5.json')) {
          return new Response(
            JSON.stringify({ sha: 's5', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(n5Objects)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/source/jlptn4.json')) {
          return new Response(
            JSON.stringify({ sha: 's4', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(n4Objects)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/jlptn5.json')) {
          // 単語12 is known; 16 remaining entries (15 countable because ＰＥＴ is excluded)
          const workN5 = n5Objects.filter((o) => o.word !== '単語12');
          return new Response(
            JSON.stringify({ sha: 'w5', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(workN5)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/jlptn4.json')) {
          const workN4 = n4Objects.filter((o) => o.word !== '約束');
          return new Response(
            JSON.stringify({ sha: 'w4', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(workN4)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/known.json')) {
          return new Response(
            JSON.stringify({ sha: 'k', encoding: 'base64', content: encodeUtf8ToBase64('["単語12","約束"]') }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/bookmarks.json')) {
          return new Response(
            JSON.stringify({ sha: 'b', encoding: 'base64', content: encodeUtf8ToBase64('{}') }),
            { status: 200 },
          );
        }
        if (method === 'PUT') {
          const body = JSON.parse(String(init?.body)) as { content: string };
          const match = url.match(/\/contents\/(.+)$/);
          puts.push({ path: match?.[1] ?? url, content: body.content });
          return new Response(JSON.stringify({ content: { sha: 'new-sha', path: match?.[1] ?? url } }), { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      }),
    );

    render(<App />);
    fireEvent.change(screen.getByLabelText(/Dépôt GitHub/i), { target: { value: 'alice/jp-vocab' } });
    fireEvent.change(screen.getByLabelText(/GitHub Fine-Grained Token/i), { target: { value: 'pat' } });
    fireEvent.click(screen.getByRole('button', { name: /Connexion au dépôt/i }));

    await waitFor(() => {
      expect(screen.getByText('問題')).toBeTruthy();
    });

    // Non-kana/kanji entry (ＰＥＴ) excluded from count: 16 entries -> 15 mots
    expect(screen.getByText('15 mots', { selector: 'span' })).toBeTruthy();

    // Furigana & romaji hidden by default; categories NOT displayed next to words
    expect(screen.queryByText('もんだい')).toBeNull();
    expect(screen.queryByText('問題 - mondai')).toBeNull();
    expect(screen.queryByText('adjectif -i')).toBeNull();

    // Dynamic AI prompt uses active deck level JLPTN5
    fireEvent.click(screen.getByRole('button', { name: 'Copier prompt IA pour 問題' }));
    expect(writeTextMock).toHaveBeenCalledWith(
      'Niveau JLPTN5 : Donne moi les utilisations les plus courantes du mot japonais « 問題 », et pour chacune des ces utilisations, illustre les moi avec une phrase utile.',
    );

    // Toggle eye button on 問題 -> reveals BOTH furigana and "問題 - mondai" together
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la lecture de 問題' }));
    expect(screen.getByText('もんだい')).toBeTruthy();
    expect(screen.getByText('問題 - mondai')).toBeTruthy();
    // Other rows remain hidden
    expect(screen.queryByText('おおきい')).toBeNull();

    // Global "Tout afficher" / "Tout masquer"
    fireEvent.click(screen.getByRole('button', { name: 'Tout afficher' }));
    expect(screen.getByText('おおきい')).toBeTruthy();
    expect(screen.getByText('大きい - ookii')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tout masquer' }));
    expect(screen.queryByText('もんだい')).toBeNull();
    expect(screen.queryByText('問題 - mondai')).toBeNull();

    // Batch pagination of 15 (16 raw entries -> 2 pages)
    fireEvent.change(screen.getByLabelText('Taille du lot'), { target: { value: '15' } });
    expect(screen.getByText('Page 1 / 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(screen.getByText('Page 2 / 2')).toBeTruthy();
    expect(screen.getByText('単語11')).toBeTruthy();

    // Back to all & test category family filter (Adjectifs whole family vs adjectif -i subcategory)
    fireEvent.change(screen.getByLabelText('Taille du lot'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: 'family:adjectif' } });
    expect(screen.getByText('大きい')).toBeTruthy();
    expect(screen.getByText('静か')).toBeTruthy();
    expect(screen.queryByText('問題')).toBeNull();

    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: 'sub:adjectif -i' } });
    expect(screen.getByText('大きい')).toBeTruthy();
    expect(screen.queryByText('静か')).toBeNull();

    // Search by romaji & furigana
    fireEvent.change(screen.getByLabelText('Catégorie'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText(/Rechercher un mot, furigana ou romaji/i), {
      target: { value: 'matchi' },
    });
    expect(screen.getByText('マッチ')).toBeTruthy();
    expect(screen.queryByText('問題')).toBeNull();

    // Switch to Connus tab: organized as deck tree with bulk restore
    fireEvent.click(screen.getByRole('button', { name: /Connus/i }));
    expect(screen.getByRole('region', { name: 'Deck JLPT N5' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Deck JLPT N4' })).toBeTruthy();
    expect(screen.getByText('単語12')).toBeTruthy();
    expect(screen.getByText('約束')).toBeTruthy();

    // Restore specific deck (JLPT N5)
    fireEvent.click(screen.getByRole('button', { name: 'Restaurer tout le deck JLPT N5' }));
    expect(screen.queryByText('単語12')).toBeNull();
    expect(screen.getByText('約束')).toBeTruthy();

    // Restore all remaining known words
    fireEvent.click(screen.getByRole('button', { name: 'Tout restaurer' }));
    expect(screen.getByText('Aucun mot dans known.json pour le moment.')).toBeTruthy();

    // Save syncs modified files to GitHub
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByText('Enregistré')).toBeTruthy();
    });
    expect(puts.map((p) => p.path).sort()).toEqual([
      'work/jlptn4.json',
      'work/jlptn5.json',
      'work/known.json',
    ]);
  });
});
