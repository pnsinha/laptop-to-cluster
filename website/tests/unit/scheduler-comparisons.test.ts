import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCHEDULER_VALUES, SLURM_PBS_CROSSWALK, type SchedulerCell, type SchedulerRow } from '../../src/content/scheduler-comparisons';
import { repoRoot, root } from './content-helpers';

/* The Slurm-and-PBS comparisons (Module 4's crosswalk, the scheduler values on Run the example) quote
   the templates' directives exactly, every cell says something, and every link lands on a published
   anchor. The templates are the source of truth and are never written to. */
const workflow = resolve(repoRoot, 'workflows/baseline-slurm-apptainer');
const sbatch = readFileSync(resolve(workflow, 'slurm/baseline.sbatch'), 'utf8').split('\n');
const pbs = readFileSync(resolve(workflow, 'pbs/baseline.pbs'), 'utf8').split('\n');
const anchors = JSON.parse(readFileSync(resolve(root, 'tests/built/anchors.json'), 'utf8')) as Record<string, string[]>;
const lines = (cell: SchedulerCell) => (cell.code === undefined ? [] : typeof cell.code === 'string' ? [cell.code] : [...cell.code]);
const texts = (row: SchedulerRow) => [row.task, row.about ?? '', row.slurm.note ?? '', row.pbs.note ?? ''];
const tables: [string, readonly SchedulerRow[]][] = [['crosswalk', SLURM_PBS_CROSSWALK], ['scheduler values', SCHEDULER_VALUES]];

describe('Slurm and PBS comparisons', () => {
  it.each(tables)('%s: every row has a task and says something under each scheduler', (_name, rows) => {
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.task.trim()).not.toBe('');
      for (const cell of [row.slurm, row.pbs]) expect(lines(cell).length + (cell.note?.trim() ? 1 : 0)).toBeGreaterThan(0);
    }
  });

  it('crosswalk: every directive is a line of the matching template', () => {
    for (const row of SLURM_PBS_CROSSWALK) {
      for (const line of lines(row.slurm).filter((value) => value.startsWith('#'))) expect(sbatch, `${row.task}: ${line}`).toContain(line);
      for (const line of lines(row.pbs).filter((value) => value.startsWith('#'))) expect(pbs, `${row.task}: ${line}`).toContain(line);
    }
  });

  it('crosswalk: covers resources, wall time, output, status and the wall-time stop', () => {
    expect(SLURM_PBS_CROSSWALK.map(({ task }) => task)).toEqual(expect.arrayContaining(['Ask for one node and four CPUs', 'Set the wall time', 'Collect the output', 'Check status', 'Cancel', 'Stop at the wall-time limit']));
  });

  it('scheduler values: the wall times quoted in the notes are the templates\' own', () => {
    const wall = SCHEDULER_VALUES.find(({ task }) => task === 'Wall time')!;
    const quoted = (note = '') => [...note.matchAll(/`([^`]+)`/g)].map((match) => match[1]).filter((value) => value.startsWith('#'));
    for (const line of quoted(wall.slurm.note)) expect(sbatch).toContain(line);
    for (const line of quoted(wall.pbs.note)) expect(pbs).toContain(line);
    expect(quoted(wall.slurm.note).length + quoted(wall.pbs.note).length).toBe(2);
  });

  it.each(tables)('%s: every link lands on a published anchor', (_name, rows) => {
    for (const row of rows) {
      for (const [, href] of texts(row).flatMap((text) => [...text.matchAll(/\]\(([^)\s]+)\)/g)])) {
        const [path, id] = href.split('#');
        expect(anchors[path], href).toBeDefined();
        if (id) expect(anchors[path], href).toContain(id);
      }
    }
  });

  it.each(tables)('%s: backticks and link brackets are balanced', (_name, rows) => {
    for (const text of rows.flatMap(texts)) {
      expect((text.match(/`/g) ?? []).length % 2, text).toBe(0);
      expect((text.match(/\[/g) ?? []).length, text).toBe((text.match(/\]/g) ?? []).length);
    }
  });
});
