import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearStoredSession,
  loadStoredSession,
  SESSION_STORAGE_KEY,
  saveStoredSession,
} from '../utils/sessionStorage';

describe('sessionStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, and explicitly clears a valid session', () => {
    expect(loadStoredSession()).toBeNull();
    saveStoredSession({ owner: 'alice', repo: 'jp-vocab', token: 'github_pat_abc' });
    expect(loadStoredSession()).toEqual({
      owner: 'alice',
      repo: 'jp-vocab',
      token: 'github_pat_abc',
    });

    clearStoredSession();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(loadStoredSession()).toBeNull();
  });

  it('clears corrupted or incomplete stored session data', () => {
    window.localStorage.setItem(SESSION_STORAGE_KEY, '{not-json');
    expect(loadStoredSession()).toBeNull();

    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ owner: 'alice', repo: '', token: 'x' }),
    );
    expect(loadStoredSession()).toBeNull();
    expect(window.localStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
