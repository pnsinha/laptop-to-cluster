import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CROSSWALK } from '../../src/content/crosswalk';

/* The home page crosswalk quotes the workflow's own lines: each numbered line is that line of the file,
   word for word (the files are unchanged since v0.1.0, the revision the panes name). */
const file = (path: string) => readFileSync(new URL(`../../../workflows/baseline-slurm-apptainer/${path}`, import.meta.url), 'utf8').split('\n');
const FILES: Record<string, string> = { sbatch: 'slurm/baseline.sbatch', coordinator: 'bin/coordinator.py' };

describe('crosswalk excerpts', () => {
  for (const pane of CROSSWALK.panes.filter(({ id }) => id in FILES)) {
    it(`quote ${FILES[pane.id]} line for line`, () => {
      const lines = file(FILES[pane.id]);
      for (const { n, text } of pane.lines) expect(lines[n! - 1], `${pane.file}:${n}`).toBe(text);
    });
  }
  it('number every script line and none of the Compose sketch', () => {
    for (const pane of CROSSWALK.panes) expect(pane.lines.every(({ n }) => (pane.id === 'compose' ? n === undefined : Number.isInteger(n))), pane.id).toBe(true);
  });
});
