/** KaTeX's fonts, and what in a formula needs them. The main one comes with the page. */
const FONTS: Record<string, string> = {
  '.mathnormal': 'italic 1em KaTeX_Math',
  '.mathbf, .textbf': 'bold 1em KaTeX_Main',
  '.mathit, .textit': 'italic 1em KaTeX_Main',
  '.mathbb, .amsrm': '1em KaTeX_AMS',
  '.size1, .delim-size1, .small-op': '1em KaTeX_Size1',
  '.size2, .large-op': '1em KaTeX_Size2',
  '.size3': '1em KaTeX_Size3',
  '.size4, .delim-size4': '1em KaTeX_Size4',
};

/**
 * A browser only fetches a font when text in it shows, and the later steps of a
 * lesson are hidden. So their formulas would have gaps when they open, and a
 * printed lesson would keep them.
 */
export function loadFormulaFonts(lesson: HTMLElement): void {
  for (const [parts, font] of Object.entries(FONTS)) {
    if (lesson.querySelector(`.katex :is(${parts})`)) void document.fonts.load(font);
  }
}
