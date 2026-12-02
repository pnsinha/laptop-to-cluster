import { describe, expect, it } from 'vitest';
import { read } from './content-helpers';

/* Module 4 walks through pbs/baseline.pbs by quoting lines from it and from slurm/baseline.sbatch.
   Each quoted block starts with a "# slurm/baseline.sbatch" or "# pbs/baseline.pbs" line; every line
   under it must be a whole line of that file, so the page cannot drift from the templates. */
const page = read('src/content/docs/guide/slurm-and-pbs-templates.mdx');
const FILES: Record<string, string> = {
  'slurm/baseline.sbatch': 'workflows/baseline-slurm-apptainer/slurm/baseline.sbatch',
  'pbs/baseline.pbs': 'workflows/baseline-slurm-apptainer/pbs/baseline.pbs',
};
const lines = (path: string) => new Set(read(path).split('\n').map((line) => line.trimEnd()));
const templates = Object.fromEntries(Object.entries(FILES).map(([name, path]) => [name, lines(path)]));

const walkthrough = page.slice(page.indexOf('## Walk through the PBS template'), page.indexOf('## Submit under PBS'));
const quotes: { file: string; line: string }[] = [];
for (const [, block] of walkthrough.matchAll(/```sh\n([\s\S]*?)```/g)) {
  let file = '';
  for (const raw of block.split('\n')) {
    const line = raw.trimEnd();
    const header = /^# (slurm\/baseline\.sbatch|pbs\/baseline\.pbs)$/.exec(line);
    if (header) { file = header[1]; continue; }
    if (line) quotes.push({ file, line });
  }
}

describe('Module 4 walk-through', () => {
  it('quotes both templates in six numbered changes', () => {
    expect([...walkthrough.matchAll(/^### \d\. /gm)]).toHaveLength(6);
    expect(new Set(quotes.map(({ file }) => file))).toEqual(new Set(Object.keys(FILES)));
  });
  it('quotes only whole lines that exist in the named template', () => {
    const missing = quotes.filter(({ file, line }) => !file || !templates[file].has(line));
    expect(missing).toEqual([]);
  });
});
