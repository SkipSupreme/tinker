/** Stands in for Astro's own module. A test puts in the lessons and modules it needs. */
export const collections: Record<string, { id: string; data: Record<string, unknown> }[]> = {};
export const getCollection = async (name: string, keep: (entry: { id: string; data: Record<string, unknown> }) => boolean = () => true) => (collections[name] ?? []).filter(keep);
