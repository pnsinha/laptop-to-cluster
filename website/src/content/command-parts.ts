/* Where a command may wrap: after a space, "=" or ",", and nowhere else, so a flag such as
   --cpus-per-task=4 or a placeholder such as <job id> is never split. A placeholder is "<" and a letter
   up to the next ">"; a "<" or ">" outside one (a shell redirect such as `< job.pbs` or `2>&1`) changes
   nothing. A component puts each part in a span that does not wrap, with a <wbr> between parts
   (SchedulerComparison, VariationCell). */
export const commandParts = (line: string): string[] => {
  const inPlaceholder = new Set<number>();
  for (const match of line.matchAll(/<[A-Za-z][^<>]*>/g)) {
    for (let index = match.index; index < match.index + match[0].length; index += 1) inPlaceholder.add(index);
  }
  const found: string[] = [];
  let start = 0;
  for (let index = 0; index < line.length; index += 1) {
    if (!inPlaceholder.has(index) && (line[index] === ' ' || line[index] === '=' || line[index] === ',')) {
      found.push(line.slice(start, index + 1));
      start = index + 1;
    }
  }
  if (start < line.length) found.push(line.slice(start));
  return found;
};
