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
});
