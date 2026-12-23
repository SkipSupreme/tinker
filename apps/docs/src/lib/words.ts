/** Sentences with a number in them that more than one page says. */
export const readyToReview = (due: number): string => (due === 1 ? 'One question is ready to review' : `${due} questions are ready to review`);
export const remembered = (answers: number): string => `If we asked you today, you would probably remember ${answers === 1 ? 'one answer' : `${answers} answers`}.`;
