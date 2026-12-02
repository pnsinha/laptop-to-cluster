import { mkdtempSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const workflow = resolve(root, '../workflows/baseline-slurm-apptainer');
const runner = join(root, 'tests/fixtures/baseline-fake-runtime-pbs/run-scenario.sh');
/* The scenarios and their IDs are the package's own list; only the exit codes are written here. */
const mappings = (JSON.parse(readFileSync(join(workflow, 'diagnostics.json'), 'utf8')) as { diagnostics: Record<string, string> }).diagnostics;
const exitCodes: Record<string, number> = {
  'invalid-input': 73,
  'early-coordinator-exit': 74,
  'worker-failure': 76,
  'checksum-mismatch': 70,
  'verification-failure': 77,
  'cleanup-failure': 79,
  'readiness-timeout': 75,
  'missing-pbs-jobid': 64,
  'invalid-pbs-jobid': 64,
};
const template = readFileSync(join(workflow, 'pbs/baseline.pbs'), 'utf8');

function run(scenario: string) {
  const output = mkdtempSync(join(tmpdir(), `bssw-${scenario}-`));
  const process = spawnSync('bash', [runner, scenario, output], { encoding: 'utf8' });
  return {
    ...process,
    combined: `${process.stdout}${process.stderr}`,
    runtime: join(output, 'scratch/bssw-4242.fakeserver'),
  };
}

describe('the PBS template uses no Slurm tool', () => {
  it('never calls srun or scontrol, and reads no SLURM_ variable, outside its comments', () => {
    const code = template.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
    expect(code).not.toMatch(/\bsrun\b|\bscontrol\b|SLURM_/);
  });
});

describe('single-node PBS baseline deterministic fixtures', () => {
  it('covers every scenario of the package diagnostics list', () => {
    expect(Object.keys(exitCodes).sort()).toEqual(Object.keys(mappings).sort());
  });

  it('produces one verified unique result per task after readiness', () => {
    const execution = run('success');
    expect(execution.status, execution.combined).toBe(0);
    const result = JSON.parse(readFileSync(join(execution.runtime, 'result.json'), 'utf8'));
    expect(result).toMatchObject({ schemaVersion: 1, status: 'success', taskCount: 4 });
    expect(new Set(result.results.map((item: { taskId: string }) => item.taskId)).size).toBe(4);
    const versions = readFileSync(join(execution.runtime, 'versions.txt'), 'utf8');
    expect(versions).toContain('job_id=4242.fakeserver');
    expect(versions).toContain('pbs=pbs_version = 23.06.06-fixture');
    expect(versions).not.toMatch(/^slurm=/m);
    const events = readFileSync(join(execution.runtime, 'events.jsonl'), 'utf8');
    expect(events.indexOf('coordinator-ready')).toBeLessThan(events.indexOf('worker-start'));
    for (const name of ['coordinator.log', 'readiness.log', 'worker-01.log', 'worker-02.log', 'verification.log']) {
      expect(statSync(join(execution.runtime, 'logs', name)).isFile()).toBe(true);
    }
  });

  for (const [scenario, diagnostic] of Object.entries(mappings)) {
    it(`maps ${scenario} to ${diagnostic} without a success marker`, () => {
      const execution = run(scenario);
      expect(execution.status).toBe(exitCodes[scenario]);
      expect(execution.combined).toContain(`\"diagnosticId\":\"${diagnostic}\"`);
      expect(existsSync(join(execution.runtime, 'result.json'))).toBe(false);
      expect(execution.combined).not.toContain('SECRET_FIXTURE_VALUE');
      if (scenario === 'readiness-timeout' && existsSync(join(execution.runtime, 'events.jsonl'))) {
        expect(readFileSync(join(execution.runtime, 'events.jsonl'), 'utf8')).not.toContain('worker-start');
      }
    });
  }

  it('stops with a named error, not a guessed path, when the workflow folder is unknown', () => {
    const execution = run('unknown-workflow-folder');
    expect(execution.status).toBe(69);
    expect(execution.combined).toContain('"diagnosticId":"BSSW-PREQ-INPUT","message":"the workflow folder is unknown: set BSSW_WORKFLOW_ROOT or run qsub from it"');
    expect(existsSync(execution.runtime)).toBe(false);
  });
});
