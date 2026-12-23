import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { encodeUtf8ToBase64 } from '../utils/encoding';
import { SESSION_STORAGE_KEY } from '../utils/sessionStorage';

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
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('persists session in localStorage, handles shortcuts, Ctrl+Delete, undo, focus mode, Ctrl+S save, and purges token on logout', async () => {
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

    // Token saved in localStorage
    const stored = JSON.parse(
      window.localStorage.getItem(SESSION_STORAGE_KEY) ?? '{}',
    ) as Record<string, string>;
    expect(stored).toEqual({
      owner: 'alice',
      repo: 'jp-vocab',
      token: 'github_pat_test',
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

    // Mark current word known with Ctrl+Delete, then undo
    fireEvent.keyDown(window, { key: 'Delete', ctrlKey: true });
    expect(screen.queryByText('学校')).toBeNull();
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.getByText('学校')).toBeTruthy();

    // Open shortcuts modal with '?' and verify updated entries
    fireEvent.keyDown(window, { key: '?' });
    const dialog = screen.getByRole('dialog', { name: 'Raccourcis clavier' });
    expect(within(dialog).getByText(/Ctrl \+ Suppr/)).toBeTruthy();
    expect(within(dialog).getByText(/0 – 9/)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Raccourcis clavier' })).toBeNull();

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

    // Disconnect explicitly purges token from localStorage
    fireEvent.click(screen.getByRole('button', { name: 'Déconnexion' }));
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(screen.getByLabelText(/GitHub Fine-Grained Token/i)).toBeTruthy();
  });

  it('auto-restores session from localStorage and clears token on 401', async () => {
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ owner: 'alice', repo: 'jp-vocab', token: 'expired_pat' }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 }),
      ),
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(
      (screen.getByLabelText(/Dépôt GitHub/i) as HTMLInputElement).value,
    ).toBe('alice/jp-vocab');
  });

  it('supports translations schema, click/Enter mode toggle, reverse mode, dark hierarchical filters, Focus romaji wrapping, and deck-isolated known state', async () => {
    const openSpy = vi.fn();
    vi.stubGlobal('open', openSpy);
    const writeTextMock = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const n5Objects = [
      {
        word: '寝る',
        furigana: 'ねる',
        romaji: 'neru',
        categories: ['verbe -ru'],
        translations: [
          { rank: 2, en: 'to go to bed', approx_weight_pct: 21.9 },
          { rank: 1, en: 'to sleep (lying down)', approx_weight_pct: 43.8 },
        ],
      },
      {
        word: '辛い',
        furigana: 'からい',
        romaji: 'karai',
        categories: ['adjectif -i'],
        translations: [{ rank: 1, en: 'spicy', approx_weight_pct: 100 }],
      },
      {
        word: '静か',
        furigana: 'しずか',
        romaji: 'shizuka',
        categories: ['adjectif -na'],
        translations: [{ rank: 1, en: 'quiet' }],
      },
      {
        word: '展覧会',
        furigana: 'てんらんかい',
        romaji: 'tenrankai',
        categories: ['nom'],
        translations: [{ rank: 1, en: 'exhibition' }],
      },
      {
        word: 'ＰＥＴ',
        furigana: '',
        romaji: 'ＰＥＴ',
        categories: ['nom'],
      },
      ...Array.from({ length: 12 }, (_, i) => ({
        word: `単語${i + 1}`,
        furigana: `たんご${i + 1}`,
        romaji: `tango${i + 1}`,
        categories: ['nom'],
      })),
    ];

    const n3Objects = [
      {
        word: '辛い',
        furigana: 'つらい',
        romaji: 'tsurai',
        categories: ['adjectif -i'],
        translations: [{ rank: 1, en: 'painful; bitter' }],
      },
      {
        word: '約束',
        furigana: 'やくそく',
        romaji: 'yakusoku',
        categories: ['nom', 'verbe -suru'],
      },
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
              { name: 'jlptn3.json', path: 'source/jlptn3.json', sha: 's3', size: 100, type: 'file' },
            ]),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work')) {
          return new Response(
            JSON.stringify([
              { name: 'jlptn5.json', path: 'work/jlptn5.json', sha: 'w5', size: 100, type: 'file' },
              { name: 'jlptn3.json', path: 'work/jlptn3.json', sha: 'w3', size: 100, type: 'file' },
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
        if (method === 'GET' && url.endsWith('/contents/source/jlptn3.json')) {
          return new Response(
            JSON.stringify({ sha: 's3', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(n3Objects)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/jlptn5.json')) {
          return new Response(
            JSON.stringify({ sha: 'w5', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(n5Objects)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/jlptn3.json')) {
          return new Response(
            JSON.stringify({ sha: 'w3', encoding: 'base64', content: encodeUtf8ToBase64(JSON.stringify(n3Objects)) }),
            { status: 200 },
          );
        }
        if (method === 'GET' && url.endsWith('/contents/work/known.json')) {
          return new Response(
            JSON.stringify({ sha: 'k', encoding: 'base64', content: encodeUtf8ToBase64('[]') }),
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

    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText(/Dépôt GitHub/i), { target: { value: 'alice/jp-vocab' } });
    fireEvent.change(screen.getByLabelText(/GitHub Fine-Grained Token/i), { target: { value: 'pat' } });
    fireEvent.click(screen.getByRole('button', { name: /Connexion au dépôt/i }));

    await waitFor(() => {
      expect(screen.getByText('寝る')).toBeTruthy();
    });

    // Zero native <select> or <optgroup>
    expect(container.querySelector('select')).toBeNull();
    expect(container.querySelector('optgroup')).toBeNull();

    // Non-kana/kanji entry (ＰＥＴ) excluded from count: 17 entries -> 16 mots
    expect(screen.getByText('16 mots', { selector: 'span' })).toBeTruthy();

    // Default click/Enter mode is Jisho
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(openSpy).toHaveBeenCalledWith(
      'https://jisho.org/search/%E5%AF%9D%E3%82%8B',
      'jisho_lookup',
    );
    openSpy.mockClear();

    // Switch click/Enter mode to Traductions
    fireEvent.click(screen.getByRole('button', { name: 'Traductions' }));
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(openSpy).not.toHaveBeenCalled();
    expect(screen.getByText('to sleep (lying down)')).toBeTruthy();
    expect(screen.getByText('43.8%')).toBeTruthy();
    expect(screen.getByText('to go to bed')).toBeTruthy();

    // Jisho icon button on the right STILL opens Jisho
    fireEvent.click(screen.getByRole('button', { name: 'Rechercher 寝る sur Jisho' }));
    expect(openSpy).toHaveBeenCalledWith(
      'https://jisho.org/search/%E5%AF%9D%E3%82%8B',
      'jisho_lookup',
    );

    // Reverse mode: translations first, Japanese word hidden until revealed
    fireEvent.click(screen.getByRole('button', { name: 'Reverse' }));
    expect(screen.queryByText('寝る')).toBeNull();
    expect(screen.getByText('spicy')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'r' });
    expect(screen.getByText('ねる')).toBeTruthy();
    expect(screen.getByText('寝る - neru')).toBeTruthy();
    // Turn reverse mode back off
    fireEvent.click(screen.getByRole('button', { name: 'Reverse' }));

    // Custom DarkSelect batch pagination
    fireEvent.click(screen.getByRole('button', { name: 'Taille du lot' }));
    fireEvent.click(screen.getByRole('option', { name: '15 mots' }));
    expect(screen.getByText('Page 1 / 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Page suivante' }));
    expect(screen.getByText('Page 2 / 2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Taille du lot' }));
    fireEvent.click(screen.getByRole('option', { name: 'Tout' }));

    // Hierarchical checkbox category filter with indeterminate state
    fireEvent.click(screen.getByRole('button', { name: 'Catégorie' }));
    const adjParent = screen.getByRole('checkbox', { name: 'Adjectifs' }) as HTMLInputElement;
    const adjI = screen.getByRole('checkbox', { name: 'adjectif -i' }) as HTMLInputElement;
    const adjNa = screen.getByRole('checkbox', { name: 'adjectif -na' }) as HTMLInputElement;

    fireEvent.click(adjI);
    expect(adjI.checked).toBe(true);
    expect(adjNa.checked).toBe(false);
    expect(adjParent.indeterminate).toBe(true);
    expect(screen.getByText('辛い')).toBeTruthy();
    expect(screen.queryByText('静か')).toBeNull();

    // Checking parent checks ALL subcategories
    fireEvent.click(adjParent);
    expect(adjI.checked).toBe(true);
    expect(adjNa.checked).toBe(true);
    expect(adjParent.indeterminate).toBe(false);
    expect(screen.getByText('静か')).toBeTruthy();

    // Unchecking parent clears filter
    fireEvent.click(adjParent);
    expect(screen.getByText('寝る')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Focus view: romaji tenrankai must NOT have break-all
    fireEvent.change(screen.getByLabelText(/Rechercher un mot, furigana ou romaji/i), {
      target: { value: 'tenrankai' },
    });
    expect(screen.getByText('展覧会')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Focus/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la lecture de 展覧会' }));
    const romajiEl = screen.getByText('tenrankai');
    expect(romajiEl.closest('.break-all')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Liste' }));
    fireEvent.change(screen.getByLabelText(/Rechercher un mot, furigana ou romaji/i), {
      target: { value: '' },
    });

    // No cross-deck propagation: mark 辛い known in JLPT N5 -> stays in JLPT N3!
    fireEvent.click(screen.getByRole('button', { name: 'Marquer 辛い comme connu' }));
    expect(screen.queryByText('辛い')).toBeNull();

    // Switch to JLPT N3 tab -> 辛い MUST STILL BE THERE with N3 reading!
    fireEvent.click(screen.getByRole('button', { name: /JLPT N3/i }));
    expect(screen.getByText('辛い')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la lecture de 辛い' }));
    expect(screen.getByText('つらい')).toBeTruthy();
    expect(screen.getByText('辛い - tsurai')).toBeTruthy();

    // Switch to Connus tab -> 辛い shown ONLY under JLPT N5 with N5 reading (からい)!
    fireEvent.click(screen.getByRole('button', { name: /Connus/i }));
    expect(screen.getByRole('region', { name: 'Deck JLPT N5' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Deck JLPT N3' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Afficher la lecture de 辛い' }));
    expect(screen.getByText('からい')).toBeTruthy();
    expect(screen.queryByText('つらい')).toBeNull();

    // Restore 辛い in JLPT N5 only -> known.json empty, N3 untouched
    fireEvent.click(screen.getByRole('button', { name: 'Restaurer' }));
    expect(screen.getByText('Aucun mot dans known.json pour le moment.')).toBeTruthy();

    // Save check (no modifications left relative to initial load!)
    expect(screen.getByText('Enregistré')).toBeTruthy();
    expect(puts.length).toBe(0);
  });

  it('supports multi-digit numeric star input with debounce, dirtyState, and single-step Ctrl+Z undo', async () => {
    setupMockGitHubFetch();
    render(<App />);

    fireEvent.change(screen.getByLabelText(/Dépôt GitHub/i), { target: { value: 'alice/jp-vocab' } });
    fireEvent.change(screen.getByLabelText(/GitHub Fine-Grained Token/i), { target: { value: 'pat' } });
    fireEvent.click(screen.getByRole('button', { name: /Connexion au dépôt/i }));

    await waitFor(() => {
      expect(screen.getByText('学校')).toBeTruthy();
    });

    vi.useFakeTimers();

    // Type '4' then '2' rapidly -> buffers '42_'
    fireEvent.keyDown(window, { key: '4' });
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByText('42_')).toBeTruthy();

    // After debounce, star count commits to *×42 and marks dirty
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByText('*×42')).toBeTruthy();
    expect(screen.getByText('● Non enregistré')).toBeTruthy();

    // Single Ctrl+Z reverts 42 back to 0 in one undo step
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true });
    expect(screen.queryByText('*×42')).toBeNull();
    expect(screen.getByText('Enregistré')).toBeTruthy();
  });
});
