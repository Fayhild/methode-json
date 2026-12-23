import type { RepoSession } from '../types';

export const SESSION_STORAGE_KEY = 'jp_vocab_github_session_v1';

export function loadStoredSession(): RepoSession | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      clearStoredSession();
      return null;
    }
    const record = parsed as Record<string, unknown>;
    const owner = typeof record.owner === 'string' ? record.owner.trim() : '';
    const repo = typeof record.repo === 'string' ? record.repo.trim() : '';
    const token = typeof record.token === 'string' ? record.token.trim() : '';
    if (!owner || !repo || !token) {
      clearStoredSession();
      return null;
    }
    return { owner, repo, token };
  } catch {
    return null;
  }
}

export function saveStoredSession(session: RepoSession): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const payload: RepoSession = {
      owner: session.owner.trim(),
      repo: session.repo.trim(),
      token: session.token.trim(),
    };
    if (!payload.owner || !payload.repo || !payload.token) {
      return;
    }
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

export function clearStoredSession(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}
