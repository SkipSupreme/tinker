/** The one stretch of lines that differs. People add something at the end, or fix one thing. */
function change(before: readonly string[], after: readonly string[]) {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < most - start && before.at(-1 - end) === after.at(-1 - end)) end += 1;
  return { from: start, to: before.length - end, lines: after.slice(start, after.length - end) };
}

/**
 * Puts together two versions of a text that both started from `base`. Changes in
 * different places both go in. Where they touch the same lines, both versions of
 * those lines stay, because a line too many is easier to fix than a lost one.
 */
export function mergeText(base: string, mine: string, theirs: string): string {
  if (mine === base || mine === theirs) return theirs;
  if (theirs === base) return mine;
  const lines = base.split('\n');
  const [their, my] = [change(lines, theirs.split('\n')), change(lines, mine.split('\n'))];
  const [first, second] = my.from < their.from ? [my, their] : [their, my];
  if (first.to <= second.from) {
    return [...lines.slice(0, first.from), ...first.lines, ...lines.slice(first.to, second.from), ...second.lines, ...lines.slice(second.to)].join('\n');
  }
  const [from, to] = [first.from, Math.max(first.to, second.to)];
  const both = [their, my].flatMap((c) => [...lines.slice(from, c.from), ...c.lines, ...lines.slice(c.to, to)]);
  return [...lines.slice(0, from), ...both, ...lines.slice(to)].join('\n');
}
