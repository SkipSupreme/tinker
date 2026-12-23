/** The boxes for a name stop here, and so does the server. */
export const LONGEST_NAME = 80;
/** In whole characters, because half an emoji is a question mark. */
export const shortName = (name: string): string => [...name.trim().slice(0, 2 * LONGEST_NAME)].slice(0, LONGEST_NAME).join('').trim();
