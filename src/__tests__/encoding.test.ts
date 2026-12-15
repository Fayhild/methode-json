import { describe, expect, it } from 'vitest';
import { decodeBase64ToUtf8, encodeUtf8ToBase64 } from '../utils/encoding';

describe('UTF-8 <-> Base64 encoding', () => {
  it('round-trips kanji, kana, punctuation, and surrogate pairs cleanly', () => {
    const sample = JSON.stringify(['学校****', '川', '煙草', 'コーヒー', '食べる', '𠮷野家', '「日本語」'], null, 2);
    const encoded = encodeUtf8ToBase64(sample);
    const decoded = decodeBase64ToUtf8(encoded);
    expect(decoded).toBe(sample);
  });

  it('handles GitHub API line-wrapped base64 payloads and large files', () => {
    const largeList = Array.from({ length: 5000 }, (_, i) => `単語${i}***`);
    const text = JSON.stringify(largeList, null, 2);
    const encoded = encodeUtf8ToBase64(text);
    // Simulate GitHub's 60-char newline wrapping in Contents API
    const wrapped = encoded.replace(/(.{60})/g, '$1\n');
    expect(decodeBase64ToUtf8(wrapped)).toBe(text);
  });
});
