import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ACKNOWLEDGMENT_TEXT } from '../../src/content/acknowledgment';
import { badgeParts, recordSummary } from '../../src/content/evidence';
import { ALCF_ACKNOWLEDGMENT, RESOURCE_ACKNOWLEDGMENTS } from '../../src/content/resource-acknowledgments';
import { applicabilityRecordSchema, type ApplicabilityRecord } from '../../src/content/schema';
import {
  metadataFromPbsJob, parseQstatJson, recordRun, sanitizedPbsJobJson, validateApplicabilityAgainstManifest,
  validateEvidenceBundle, validateEvidenceRepository, evidenceManifestSchema, sha256File,
} from '../../scripts/evidence';
import { read, repoRoot, root } from './content-helpers';

/* Synthetic PBS data only: no real job, user or host appears here. */
const applicabilityDirectory = join(root, 'src/content/applicability');
const baseYaml = parse(read('src/content/applicability/m2-baseline-anvil-2026-10.yml')) as Record<string, any>;

/** A record in the shape of the October Anvil record, moved to another system and scheduler. */
function record(overrides: Record<string, any> = {}) {
  const { superseded_by: _superseded, review_extension: _extension, resource_acknowledgment: _acknowledgment, ...base } = baseYaml;
  return {
    ...base,
    id: 'synthetic-pbs',
    environment: { public_name: 'NCAR Derecho', fallback: false, operator: 'center', notes: 'Synthetic.' },
    scheduler: { family: 'PBS Pro', version: 'pbs 2024.1.1', kind: 'pbs' },
    result: { terminal_state: 'F', exit_code: 0, checks: ['scheduler job_state F exit 0'] },
    ...overrides,
  };
}
const parseRecord = (value: unknown) => applicabilityRecordSchema.safeParse(value);
const messages = (value: unknown) => { const r = parseRecord(value); return r.success ? [] : r.error.issues.map((issue) => issue.message); };
const parsed = (value: Record<string, any>): ApplicabilityRecord => applicabilityRecordSchema.parse(value);

describe('existing records are unchanged', () => {
  const files = readdirSync(applicabilityDirectory).filter((name) => name.endsWith('.yml') && name.startsWith('m'));
  for (const name of ['m1-baseline-anvil.yml', 'm2-baseline-anvil-2026-10.yml']) {
    it(`${name} still parses, as a center-run Slurm record carrying the ACCESS acknowledgment`, () => {
      expect(files).toContain(name);
      const result = parseRecord(parse(readFileSync(join(applicabilityDirectory, name), 'utf8')));
      expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
      const data = result.data!;
      expect(data.scheduler.kind).toBe('slurm');
      expect(data.environment.operator).toBe('center');
      expect(data.resource_acknowledgment).toBe('access-anvil');
    });
  }
  it('both validate against their evidence bundles', () => {
    expect(validateEvidenceRepository(repoRoot, '2026-10-15', { warn: () => {} })).toEqual([]);
  });
  it('keeps the Anvil-primary and Expanse-fallback rules', () => {
    const anvil = (fallback: boolean) => ({ public_name: 'Purdue Anvil', fallback, operator: 'center', notes: 'n' });
    const expanse = (fallback: boolean) => ({ public_name: 'SDSC Expanse', fallback, operator: 'center', notes: 'n' });
    const slurm = { family: 'Slurm', version: 'slurm 26.05.4', kind: 'slurm' };
    const slurmResult = { terminal_state: 'COMPLETED', exit_code: 0, checks: ['c'] };
    expect(messages(record({ environment: anvil(true), scheduler: slurm, result: slurmResult }))).toContain('Purdue Anvil is the primary environment');
    expect(messages(record({ environment: expanse(false), scheduler: slurm, result: slurmResult }))).toContain('SDSC Expanse must be explicitly marked fallback');
    expect(parseRecord(record({ environment: expanse(true), scheduler: slurm, result: slurmResult })).success).toBe(true);
  });
});

describe('validated rule per scheduler', () => {
  it('Slurm still needs COMPLETED and exit 0', () => {
    const slurm = { scheduler: { family: 'Slurm', version: 'slurm 26.05.4', kind: 'slurm' }, environment: { public_name: 'Purdue Anvil', fallback: false, operator: 'center', notes: 'n' }, resource_acknowledgment: 'access-anvil' };
    expect(parseRecord(record({ ...slurm, result: { terminal_state: 'COMPLETED', exit_code: 0, checks: ['c'] } })).success).toBe(true);
    expect(messages(record({ ...slurm, result: { terminal_state: 'FAILED', exit_code: 1, checks: ['c'] } })).join()).toContain('requires terminal state COMPLETED and exit code 0');
    expect(parseRecord(record({ ...slurm, result: { terminal_state: 'F', exit_code: 0, checks: ['c'] } })).success).toBe(false);
  });
  it('PBS: a finished job (F) with exit 0 validates', () => {
    expect(parseRecord(record()).success).toBe(true);
  });
  it('PBS: a nonzero exit fails validation', () => {
    expect(messages(record({ result: { terminal_state: 'F', exit_code: 271, checks: ['c'] } })).join()).toContain('job_state F');
  });
  it('PBS: an unfinished job fails validation', () => {
    for (const state of ['Q', 'R', 'E', 'H']) {
      expect(parseRecord(record({ result: { terminal_state: state, exit_code: 0, checks: ['c'] } })).success, state).toBe(false);
    }
  });
  it('PBS: the Slurm word COMPLETED does not count', () => {
    expect(parseRecord(record({ result: { terminal_state: 'COMPLETED', exit_code: 0, checks: ['c'] } })).success).toBe(false);
  });
  it('a failed PBS run can be recorded as failed, with a nonzero exit', () => {
    expect(parseRecord(record({ status: 'failed', result: { terminal_state: 'F', exit_code: 1, checks: ['c'] } })).success).toBe(true);
  });
  it('a system must be paired with its own scheduler', () => {
    expect(messages(record({ scheduler: { family: 'Slurm', version: 'slurm 1', kind: 'slurm' }, result: { terminal_state: 'COMPLETED', exit_code: 0, checks: ['c'] } })).join()).toContain('NCAR Derecho runs PBS');
  });
});

describe('systems and operators', () => {
  const polaris = { public_name: 'ALCF Polaris', fallback: false, operator: 'center', notes: 'n' };
  const vm = { public_name: 'Jetstream2 OpenPBS VM', fallback: false, operator: 'self-managed', notes: 'n' };
  it('accepts every new system with its operator', () => {
    for (const name of ['NCAR Derecho', 'NCAR Casper']) {
      expect(parseRecord(record({ environment: { public_name: name, fallback: false, operator: 'center', notes: 'n' } })).success, name).toBe(true);
    }
    expect(parseRecord(record({ environment: polaris, resource_acknowledgment: 'alcf' })).success).toBe(true);
    expect(parseRecord(record({ environment: vm, resource_acknowledgment: 'access-jetstream2' })).success).toBe(true);
  });
  it('new systems are never fallback', () => {
    expect(messages(record({ environment: { ...vm, fallback: true } })).join()).toContain('fallback must be false');
  });
  it('the Jetstream2 VM must be marked self-managed, and a center system cannot be', () => {
    expect(messages(record({ environment: { ...vm, operator: 'center' } })).join()).toContain('set operator to self-managed');
    expect(messages(record({ environment: { ...polaris, operator: 'self-managed' }, resource_acknowledgment: 'alcf' })).join()).toContain('set operator to center');
  });
  it('a self-managed run says so in the badge and the summary, never naming only a center', () => {
    const data = parsed(record({ environment: vm, resource_acknowledgment: 'access-jetstream2' }));
    const badge = badgeParts(data);
    expect(badge.sentence).toBe('Tested on a self-managed OpenPBS VM (Jetstream2) · Jul 2026'.replace('Jul', 'Oct'));
    expect(badge.context).toBe('a self-managed OpenPBS VM (Jetstream2) · Oct 2026');
    expect(badgeParts({ ...data, status: 'stale' }).sentence).toContain('a self-managed OpenPBS VM (Jetstream2)');
    expect(recordSummary(data).scope).toContain('Run on a self-managed system, not by a computing center');
  });
  it('a center run reads as before', () => {
    expect(badgeParts(parsed(record())).sentence).toBe('Tested on NCAR Derecho · Oct 2026');
    expect(recordSummary(parsed(record())).scope).not.toContain('Run on a self-managed system, not by a computing center');
  });
});

describe('resource acknowledgments', () => {
  it('holds the ALCF text exactly as its policy page gives it', () => {
    expect(ALCF_ACKNOWLEDGMENT).toBe('This research used resources of the Argonne Leadership Computing Facility, which is a U.S. Department of Energy Office of Science User Facility operated under contract DE-AC02-06CH11357.');
    expect(RESOURCE_ACKNOWLEDGMENTS.alcf.sources.map(({ url }) => url)).toEqual(['https://docs.alcf.anl.gov/policies/alcf-acknowledgement-policy/']);
  });
  it('is separate from the fellowship acknowledgment', () => {
    expect(ACKNOWLEDGMENT_TEXT).not.toContain(ALCF_ACKNOWLEDGMENT);
    expect(ALCF_ACKNOWLEDGMENT).not.toContain('Better Scientific Software');
    expect(read('src/content/acknowledgment.ts')).not.toContain('Argonne Leadership Computing Facility');
  });
  it('a run on ALCF Polaris must carry it', () => {
    const polaris = { public_name: 'ALCF Polaris', fallback: false, operator: 'center', notes: 'n' };
    expect(messages(record({ environment: polaris })).join()).toContain('must set resource_acknowledgment: alcf (Argonne Leadership Computing Facility acknowledgment)');
    expect(parseRecord(record({ environment: polaris, resource_acknowledgment: 'alcf' })).success).toBe(true);
  });
  it('another system cannot claim it', () => {
    expect(messages(record({ resource_acknowledgment: 'alcf' })).join()).toContain('does not apply to NCAR Derecho');
  });
  it('the record page renders it in its own section, apart from the fellowship text', () => {
    const page = read('src/pages/applicability/[id].astro');
    expect(page).toContain('RESOURCE_ACKNOWLEDGMENTS[record.resource_acknowledgment]');
    expect(page).toContain('<h2 id="resource-acknowledgment">Resource acknowledgment</h2>');
    expect(page).not.toContain('ACKNOWLEDGMENT_TEXT');
    expect(page).not.toContain('content/acknowledgment');
  });
});

const QSTAT_FINISHED = {
  timestamp: 1790000000, pbs_version: '2024.1.1', pbs_server: 'pbs-server.example.invalid',
  Jobs: {
    '4242.pbs-server.example.invalid': {
      Job_Name: 'l2c', Job_Owner: 'someone@login.example.invalid', job_state: 'F', queue: 'debug', server: 'pbs-server.example.invalid',
      Exit_status: 0, exec_host: 'node0001/0*8', Output_Path: '/home/someone/out.log', comment: 'Job run at ... on (node0001:ncpus=8)',
      resources_used: { walltime: '00:02:10', ncpus: 8, mem: '1024kb', cput: '00:10:00' },
      Resource_List: { select: '1:ncpus=8', walltime: '00:10:00', place: 'scatter' },
      stime: 'Wed Nov 25 10:00:00 2026', mtime: 'Wed Nov 25 10:02:15 2026', obittime: 'Wed Nov 25 10:02:12 2026',
    },
  },
};
const qstat = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...QSTAT_FINISHED, Jobs: { '4242.pbs-server.example.invalid': { ...QSTAT_FINISHED.Jobs['4242.pbs-server.example.invalid'], ...patch } } });

describe('qstat -fx -F json parsing', () => {
  it('reads a finished job', () => {
    const job = parseQstatJson(qstat());
    expect(job).toMatchObject({ jobId: '4242', jobState: 'F', exitStatus: 0 });
    expect(job.startedAt).toBeUndefined();
  });
  it('converts server-local times only when given the offset', () => {
    const job = parseQstatJson(qstat(), { utcOffset: '-06:00' });
    expect(job.startedAt).toBe('2026-11-25T10:00:00-06:00');
    expect(job.endedAt).toBe('2026-11-25T10:02:12-06:00');
  });
  it('treats a job without Exit_status as unfinished', () => {
    const { Exit_status: _removed, ...rest } = QSTAT_FINISHED.Jobs['4242.pbs-server.example.invalid'];
    const text = JSON.stringify({ Jobs: { '9.srv': { ...rest, job_state: 'R' } } });
    expect(() => metadataFromPbsJob({}, parseQstatJson(text))).toThrow(/not finished/);
  });
  it('rejects non-JSON, no jobs, and several jobs without an ID', () => {
    expect(() => parseQstatJson('Job Id: 1.srv')).toThrow(/not JSON/);
    expect(() => parseQstatJson('{"Jobs":{}}')).toThrow(/no jobs/);
    const two = JSON.stringify({ Jobs: { '1.s': { job_state: 'F' }, '2.s': { job_state: 'F' } } });
    expect(() => parseQstatJson(two)).toThrow(/pass the job ID/);
    expect(parseQstatJson(two, { jobId: '2' }).jobId).toBe('2');
  });
  it('keeps only publishable fields', () => {
    const text = sanitizedPbsJobJson(parseQstatJson(qstat()), '2024.1.1');
    expect(text).toContain('"job_state": "F"');
    for (const dropped of ['someone', 'example.invalid', 'node0001', '/home/', 'Job run at']) expect(text).not.toContain(dropped);
  });
  it('refuses metadata that disagrees with the job record', () => {
    const job = parseQstatJson(qstat(), { utcOffset: '+00:00' });
    expect(() => metadataFromPbsJob({ exitCode: 1 }, job)).toThrow(/conflicts/);
    expect(() => metadataFromPbsJob({ schedulerKind: 'slurm' }, job)).toThrow(/conflicts/);
    expect(() => metadataFromPbsJob({}, parseQstatJson(qstat()))).toThrow(/startedAt is missing/);
    expect(metadataFromPbsJob({}, job)).toMatchObject({ schedulerKind: 'pbs', submissionId: '4242', terminalState: 'F', exitCode: 0 });
  });
});

describe('recording a PBS run', () => {
  const temporary: string[] = [];
  afterEach(() => temporary.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));
  const metadata = (extra: Record<string, unknown> = {}) => ({
    schemaVersion: 1, evidenceId: 'synthetic-pbs-success', evidenceKind: 'success', workflowId: 'module-2-baseline',
    workflowRevision: 'v0.2.1', releaseCandidate: 'v0.2.1',
    environment: { publicName: 'NCAR Derecho', fallback: false, operator: 'center' },
    schedulerVersion: 'pbs 2024.1.1', runtimeVersion: 'apptainer 1.4.3',
    containerDigest: `sha256:${'a'.repeat(64)}`, nodes: 1, coordinatorCount: 1, workerCount: 2, reviewAfter: '2027-02-28',
    assumptions: ['One PBS node'], limitations: ['Single node only'], portabilityBoundaries: ['Queue and account names'], reviewer: 'Reviewer',
    redactValues: [], ...extra,
  });
  function runFixture(exit: string, state = 'F') {
    const dir = mkdtempSync(join(tmpdir(), 'pbs-evidence-'));
    temporary.push(dir);
    const run = join(dir, 'run'); mkdirSync(run);
    const events = ['job-start', 'coordinator-start', 'coordinator-ready', 'worker-start', 'verification-success']
      .map((event, index) => JSON.stringify({ event, at: `2026-11-25T16:00:0${index}Z` })).join('\n');
    writeFileSync(join(run, 'events.jsonl'), `${events}\n`);
    writeFileSync(join(run, 'versions.txt'), 'pbs=pbs 2024.1.1\n');
    writeFileSync(join(run, 'result.json'), '{"status":"success"}\n');
    writeFileSync(join(run, 'results.json'), '{"results":[]}\n');
    writeFileSync(join(dir, 'scheduler.log'), 'ok\n');
    const job = parseQstatJson(JSON.stringify({ Jobs: { '4242.srv': { ...QSTAT_FINISHED.Jobs['4242.pbs-server.example.invalid'], job_state: state, ...(exit === '' ? { Exit_status: undefined } : { Exit_status: Number(exit) }) } } }), { utcOffset: '-06:00' });
    return { dir, run, job };
  }
  const record$ = (dir: string, run: string, job: ReturnType<typeof parseQstatJson>, meta: Record<string, unknown> = {}) => {
    const schedulerJob = join(dir, 'job.json');
    writeFileSync(schedulerJob, sanitizedPbsJobJson(job, '2024.1.1'));
    return recordRun({ metadata: metadataFromPbsJob(metadata(meta), job), runDirectory: run, schedulerLog: join(dir, 'scheduler.log'), outputRoot: join(dir, 'evidence'), schedulerJob });
  };

  it('produces a valid bundle from a finished job with exit 0', () => {
    const { dir, run, job } = runFixture('0');
    const bundle = record$(dir, run, job);
    const report = validateEvidenceBundle(bundle);
    expect(report.errors).toEqual([]);
    const manifest = evidenceManifestSchema.parse(JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8')));
    expect(manifest.run).toMatchObject({ schedulerKind: 'pbs', terminalState: 'F', exitCode: 0, submissionId: '4242' });
    expect(readFileSync(join(bundle, 'scheduler-job.json'), 'utf8')).toContain('"job_state": "F"');
    expect(manifest.checks.find(({ name }) => name === 'scheduler completion')).toMatchObject({ passed: true, detail: 'F exit 0' });
  });
  it('matches a PBS applicability record, and rejects a mismatched scheduler kind', () => {
    const { dir, run, job } = runFixture('0');
    const bundle = record$(dir, run, job);
    const manifest = evidenceManifestSchema.parse(JSON.parse(readFileSync(join(bundle, 'manifest.json'), 'utf8')));
    const data = parsed(record({
      workflow_id: 'module-2-baseline', workflow_revision: 'v0.2.1', container_digest: `sha256:${'a'.repeat(64)}`, submission_id: '4242',
      execution_date: '2026-11-25', validation_date: '2026-11-25', review_after: '2027-02-28',
      scheduler: { family: 'PBS Pro', version: 'pbs 2024.1.1', kind: 'pbs' }, runtime: { name: 'Apptainer', version: 'apptainer 1.4.3' },
      evidence: { id: 'synthetic-pbs-success', path: 'evidence/synthetic-pbs-success/manifest.json', integrity: sha256File(join(bundle, 'manifest.json')) },
    }));
    const errors = validateApplicabilityAgainstManifest(data, manifest, dir, '2026-11-29');
    expect(errors).toEqual([]);
    const slurmish = { ...data, scheduler: { ...data.scheduler, kind: 'slurm' as const } };
    expect(validateApplicabilityAgainstManifest(slurmish, manifest, dir, '2026-11-29').join()).toContain('scheduler kind does not match manifest');
  });
  it('refuses a success bundle for a nonzero exit', () => {
    const { dir, run, job } = runFixture('271');
    expect(() => record$(dir, run, job)).toThrow(/finished job \(job_state F\) and Exit_status 0/);
  });
  it('refuses a job that has not finished', () => {
    const { dir, run, job } = runFixture('', 'R');
    expect(() => record$(dir, run, job)).toThrow(/not finished/);
  });
  it('refuses the Slurm state word on a PBS run', () => {
    const { dir, run, job } = runFixture('0');
    expect(() => recordRun({ metadata: metadata({ schedulerKind: 'pbs', submissionId: '1', terminalState: 'COMPLETED', exitCode: 0, startedAt: '2026-11-25T16:00:00Z', endedAt: '2026-11-25T16:05:00Z' }), runDirectory: run, schedulerLog: join(dir, 'scheduler.log'), outputRoot: join(dir, 'out2') })).toThrow(/finished job \(job_state F\)/);
    void job;
  });
  it('refuses a self-managed system recorded as center-run', () => {
    const { dir, run, job } = runFixture('0');
    expect(() => record$(dir, run, job, { environment: { publicName: 'Jetstream2 OpenPBS VM', fallback: false, operator: 'center' } })).toThrow(/set operator to self-managed/);
  });
});
