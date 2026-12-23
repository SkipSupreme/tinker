/** Each module's place in the course (m1 is 1), read once per worker. */
import { getCollection } from 'astro:content';

let order: Promise<Map<string, number>> | null = null;

export function loadModuleOrder(): Promise<Map<string, number>> {
  return (order ??= getCollection('modules').then((modules) => new Map(modules.map((m) => [m.id, m.data.order]))).catch((e) => {
    // Or this would go on failing for as long as the Worker lives.
    order = null;
    throw e;
  }));
}
