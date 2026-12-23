import { describe, expect, it } from 'vitest';
import { returnPath } from './return-path';

const to = (raw: string | null) => returnPath(raw, 'https://learntinker.com', '/lessons');

describe('returnPath', () => {
  it.each([
    ['/lessons/vectors/', '/lessons/vectors/'],
    ['/lessons#m12', '/lessons#m12'],
    ['/me?saved=1', '/me?saved=1'],
    ['review', '/review'],
    ['/authors', '/authors'],
    ['/lessons/../me', '/me'],
  ])('keeps %s', (raw, path) => expect(to(raw)).toBe(path));

  it.each([null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/.//evil.com', '/%2e//evil.com', '/..//evil.com', '/a/..//evil.com', './/evil.com', '/auth', '/auth/', '\\\\evil.com', 'javascript:alert(1)', 'data:text/html,hi', 'https://learntinker.com.evil.com/', '/auth?mode=signin', 'http://[bad'])(
    'refuses %s',
    (raw) => expect(to(raw)).toBe('/lessons'),
  );
});
