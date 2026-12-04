/* Where a command may wrap: after a space, "=" or ",", and nowhere else, so a flag such as
   --cpus-per-task=4 or a placeholder such as <job id> is never split. A component puts each part in a
   span that does not wrap, with a <wbr> between parts (SchedulerComparison, VariationCell). */
export const commandParts = (line: string): string[] => {
  const found: string[] = [];
  let current = '';
  let depth = 0;
  for (const char of line) {
    current += char;
    if (char === '<') depth += 1;
    else if (char === '>') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (char === ' ' || char === '=' || char === ',')) {
      found.push(current);
      current = '';
    }
  }
  if (current) found.push(current);
  return found;
};
