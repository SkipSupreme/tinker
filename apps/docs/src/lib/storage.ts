/**
 * localStorage that never throws. Safari does when site data is blocked, and
 * every browser does when it is full. What it won't keep lasts as long as the
 * page does, and `isKept` is how a page finds out, so that it can say so.
 */
const refused = new Map<string, string>();

export function readStored(key: string): string | null {
  const here = refused.get(key);
  if (here !== undefined) return here;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Null removes it. False means that it won't outlive the page. */
export function store(key: string, value: string | null): boolean {
  refused.delete(key);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    if (value !== null) refused.set(key, value);
    return false;
  }
}

let works = false;
function canWrite(): boolean {
  try {
    localStorage.setItem('tinker:try', '1');
    localStorage.removeItem('tinker:try');
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether what is written here will still be there tomorrow. It tries, so a
 * page can say so before anyone has something to lose.
 */
export function isKept(): boolean {
  works ||= canWrite();
  return works && refused.size === 0;
}

export function storedKeys(): string[] {
  const here = [...refused.keys()];
  try {
    return [...new Set([...Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? ''), ...here])];
  } catch {
    return here;
  }
}

/** Null for anything that isn't JSON. */
export function parseStored(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
}
