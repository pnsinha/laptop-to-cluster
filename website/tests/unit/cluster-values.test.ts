import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { applicabilityRecordSchema, clusterValueSchema } from '../../src/content/schema';
import { recordItem } from '../../src/content/evidence';
import { CURRENT_PBS_RECORD_ID, CURRENT_RECORD_ID } from '../../src/content/current-record';
import { repoRoot, root } from './content-helpers';

/* Check 2, workflow integrity: the "What varies by center" rows parse against their schema, agree
   with the unchanged slurm/baseline.sbatch and pbs/baseline.pbs, point only at items that exist in the
   test records, and link only to published anchors. The scripts are the source of truth and are never
   written to. */
const rows = (parse(readFileSync(resolve(root, 'src/content/cluster-values.yml'), 'utf8')) as unknown[]).map((row) => clusterValueSchema.parse(row));
const workflow = resolve(repoRoot, 'workflows/baseline-slurm-apptainer');
const sbatch = readFileSync(resolve(workflow, 'slurm/baseline.sbatch'), 'utf8');
const pbs = readFileSync(resolve(workflow, 'pbs/baseline.pbs'), 'utf8');
const pbsDirectives = pbs.split('\n').filter((line) => line.startsWith('#PBS '));
const recordsDir = resolve(root, 'src/content/applicability');
const records = readdirSync(recordsDir).filter((name) => name.endsWith('.yml')).map((name) => applicabilityRecordSchema.parse(parse(readFileSync(resolve(recordsDir, name), 'utf8'))));
const anchors = JSON.parse(readFileSync(resolve(root, 'tests/built/anchors.json'), 'utf8')) as Record<string, string[]>;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('cluster-values.yml schema', () => {
  const valid = rows[0];
  it('accepts every row in the file, with unique ids and orders', () => {
    expect(rows.length).toBeGreaterThanOrEqual(9);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    expect(new Set(rows.map(({ order }) => order)).size).toBe(rows.length);
  });
  it('covers the run settings and the three center-policy rows', () => {
    expect(rows.map(({ id }) => id)).toEqual(expect.arrayContaining(['account', 'partition', 'wall-time', 'memory', 'scratch-root', 'apptainer', 'build-privileges', 'network-policy', 'gpu']));
  });
  it.each([
    ['an unknown key', { ...valid, status: 'Tested' }],
    ['an empty Slurm form', { ...valid, slurm: { form: ' ' } }],
    ['a scheduler form with neither a form nor a note', { ...valid, slurm: { flag: '--account' } }],
    ['a link to an unpublished anchor', { ...valid, why: { text: 'x', href: '/start/#nowhere' } }],
    ['an Anvil pointer without an index', { ...valid, anvil_from: ['assumptions'] }],
    ['a script binding of an unknown kind', { ...valid, script: { kind: 'guess' } }],
    ['a variable name that is not an environment variable', { ...valid, script: { kind: 'variable', name: 'scratch' } }],
    ['a missing PBS form', { ...valid, pbs: undefined }],
    ['a submit-time value with no PBS flag', { ...valid, script: { kind: 'submit-time', flag: '--account' } }],
    ['a directive with no PBS directive', { ...valid, script: { kind: 'directive', directive: '--time=00:10:00' } }],
    ['a shared form beside scheduler forms', { ...valid, both: { form: 'x' } }],
    ['a shared form for a value a script sets', { ...valid, slurm: undefined, pbs: undefined, both: { form: 'x' } }],
  ])('rejects %s', (_name, row) => {
    expect(clusterValueSchema.safeParse(row).success).toBe(false);
  });
});

describe('cluster-values.yml against slurm/baseline.sbatch and pbs/baseline.pbs', () => {
  for (const row of rows) {
    it(`${row.id}: both scripts agree`, () => {
      const { script } = row;
      if (script.kind === 'directive') {
        expect(sbatch).toContain(`#SBATCH ${script.directive}`);
        expect(row.slurm!.form).toBe(`#SBATCH ${script.directive}`);
        expect(pbsDirectives).toContain(`#PBS ${script.pbs}`);
        expect(row.pbs!.form).toBe(`#PBS ${script.pbs}`);
      } else if (script.kind === 'variable') {
        const assignment = `\${${script.name}:-${script.default ?? ''}`;
        for (const template of [sbatch, pbs]) expect(template).toContain(script.default ? `${assignment}}` : assignment);
        expect(row.slurm!.flag).toBe(script.name);
        expect(row.pbs!.flag).toBe(script.name);
        expect(row.slurm!.form).toMatch(new RegExp(`^sbatch --export=ALL,${script.name}=<[a-z ]+>$`));
        expect(row.pbs!.form).toMatch(new RegExp(`^qsub -v ${script.name}=<[a-z ]+>$`));
      } else if (script.kind === 'submit-time') {
        // Chosen at submission, so neither script may hard-code it.
        expect(sbatch).not.toContain(`#SBATCH ${script.flag}`);
        expect(row.slurm!.flag).toBe(script.flag);
        expect(pbsDirectives.filter((line) => new RegExp(`^#PBS ${escape(script.pbs)}(?:\\s|$)`).test(line))).toEqual([]);
        expect(row.pbs!.flag).toBe(script.pbs);
        expect(row.pbs!.form).toMatch(new RegExp(`^qsub ${escape(script.pbs)} <[a-z]+>$`));
      } else {
        const flag = row.slurm?.flag;
        if (flag?.startsWith('--')) expect(sbatch).not.toContain(`#SBATCH ${flag}`);
        const resource = row.pbs?.flag;
        if (resource) expect(pbsDirectives.filter((line) => line.includes(`${resource}=`))).toEqual([]);
      }
    });
  }
  it('the scratch order the page describes is the script’s: variable, then SLURM_TMPDIR, then TMPDIR', () => {
    expect(sbatch.indexOf('BSSW_SCRATCH_ROOT')).toBeLessThan(sbatch.indexOf('SLURM_TMPDIR'));
    expect(sbatch.indexOf('SLURM_TMPDIR')).toBeLessThan(sbatch.indexOf('TMPDIR:-/tmp'));
  });
  it('the PBS template asks for what Module 4 says: bash as the job shell, one chunk of four CPUs for ten minutes, joined output, no account or queue', () => {
    expect(pbsDirectives).toEqual(['#PBS -N bssw-baseline', '#PBS -S /bin/bash', '#PBS -l select=1:ncpus=4', '#PBS -l walltime=00:10:00', '#PBS -j oe']);
  });
});

describe('cluster-values.yml against the test records and the site', () => {
  it('every Anvil pointer resolves in the current record', () => {
    const current = records.filter(({ id }) => id === CURRENT_RECORD_ID);
    expect(current).toHaveLength(1);
    for (const row of rows) for (const ref of row.anvil_from) for (const record of current) expect(recordItem(record, ref), `${row.id} ${ref} in ${record.id}`).toBeTruthy();
  });
  it('every PBS pointer resolves in the PBS record', () => {
    const pbs = records.filter(({ id }) => id === CURRENT_PBS_RECORD_ID);
    expect(pbs).toHaveLength(1);
    for (const row of rows) for (const ref of row.pbs_from) expect(recordItem(pbs[0], ref), `${row.id} ${ref} in ${pbs[0].id}`).toBeTruthy();
  });
  it('holds no tested claim of its own', () => {
    expect(readFileSync(resolve(root, 'src/content/cluster-values.yml'), 'utf8')).not.toMatch(/\bTested\b|Shim-tested|validated/);
  });
  it('every why link lands on a published anchor', () => {
    for (const row of rows) {
      const [path, id] = row.why.href.split('#');
      expect(anchors[path!], `${row.id}: ${path}`).toContain(id);
    }
  });
});
