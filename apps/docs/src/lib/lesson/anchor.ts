/**
 * What a step is called in the address of a lesson, as in /lessons/vectors/#adding-arrows.
 * A question has a name in its id, and that one stays the same for life.
 */
export const anchorOf = ({ id, title = '' }: { id?: string; title?: string }): string =>
  id?.split('#')[1] ?? title.normalize('NFKD').toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-');
