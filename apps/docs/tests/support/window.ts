/** Enough of a browser to run what our pages run, without a page. */
import { vi } from 'vitest';
import type { Asked, Reply } from './account';

/**
 * One browser. Each `open` is a tab with its own copy of our code, and they all
 * share one localStorage. A tab hears its own storage events here, which a real
 * one doesn't, so nothing can depend on the difference.
 */
export function makeWindow(answer: (asked: Asked) => Reply | Promise<Reply>) {
  const disk = new Map<string, string>();
  const asked: Asked[] = [];
  /** Shared by the tabs, because they all see the same storage, connection and clock. */
  const events = new EventTarget();
  const state = { visible: true, storage: 'fine' as 'fine' | 'full' | 'blocked' };
  const classes = new Set<string>();

  const tell = (key: string) => events.dispatchEvent(Object.assign(new Event('storage'), { key }));
  const check = (writing: boolean) => {
    if (state.storage === 'blocked') throw new Error('SecurityError');
    if (state.storage === 'full' && writing) throw new Error('QuotaExceededError');
  };
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (check(false), disk.get(k) ?? null),
    setItem(k: string, v: string) {
      check(true);
      if (disk.get(k) === v) return;
      disk.set(k, v);
      tell(k);
    },
    removeItem: (k: string) => (check(false), disk.delete(k) && tell(k)),
    // Real browsers have an order of their own too.
    key: (i: number) => [...disk.keys()].reverse()[i] ?? null,
    get length() {
      check(false);
      return disk.size;
    },
  });
  vi.stubGlobal('window', events);
  vi.stubGlobal('document', {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    get visibilityState() {
      return state.visible ? 'visible' : 'hidden';
    },
    documentElement: { dataset: {}, classList: { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)), contains: (name: string) => classes.has(name) } },
  });
  vi.stubGlobal('fetch', async (path: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
    const request = { method: init.method ?? 'GET', path, body: init.body && JSON.parse(init.body), as: init.headers?.['x-tinker-account'] };
    asked.push(request);
    const reply = await answer(request);
    if (reply === 'offline') throw new TypeError('Failed to fetch');
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body ?? null), { status: reply.status });
  });

  return {
    disk,
    asked,
    state,
    classes,
    online: () => void events.dispatchEvent(new Event('online')),
    leave() {
      state.visible = false;
      events.dispatchEvent(new Event('visibilitychange'));
    },
    /** A new tab, or the next page in this one. */
    async open() {
      vi.resetModules();
      const [auth, sync, work, progress, storage] = await Promise.all([
        import('../../src/lib/auth-state'),
        import('../../src/lib/sync'),
        import('../../src/lib/work'),
        import('../../src/lib/my-progress'),
        import('../../src/lib/storage'),
      ]);
      return { ...auth, ...sync, ...work, ...progress, ...storage };
    },
  };
}
