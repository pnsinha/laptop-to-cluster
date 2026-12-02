import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync,
  statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { z } from 'astro/zod';
import { REPOSITORY_ALIASES, REPOSITORY_URL } from '../src/content/repository.mjs';
import { parse as parseYaml } from 'yaml';
import { applicabilityRecordSchema, type ApplicabilityRecord } from '../src/content/schema.js';
import {
  OPERATORS, SCHEDULER_KINDS, SYSTEM_NAMES, TERMINAL_STATE_HELP, isSuccessfulRun, systemRuleErrors,
} from '../src/content/systems.js';

/* The workflow prints a few diagnostic IDs under an older spelling than the one the evidence
   records use; both name the same diagnostic. */
const CANONICAL_BY_PRINTED: Readonly<Record<string, string>> = {
  'BSSW-PREQ-SLURM': 'BSSW-PREREQ-SLURM',
  'BSSW-PREQ-APPTAINER': 'BSSW-PREREQ-APPTAINER',
  'BSSW-PREQ-STORAGE': 'BSSW-STORAGE-UNAVAILABLE',
  'BSSW-READY-TIMEOUT': 'BSSW-READINESS-TIMEOUT',
};
export function canonicalDiagnosticId(identifier: string): string {
  const normalized = identifier.trim().toUpperCase();
  return CANONICAL_BY_PRINTED[normalized] ?? normalized;
}
const isReadinessTimeoutDiagnostic = (identifier: string | undefined): boolean =>
  identifier !== undefined && canonicalDiagnosticId(identifier) === 'BSSW-READINESS-TIMEOUT';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoDateTime = z.string().datetime({ offset: true });
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const revision = z.string().regex(/^(?:[a-f0-9]{40}|v?\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)$/i);
const safeRelativePath = z.string().min(1).refine((value) => {
  const normalized = value.replaceAll('\\', '/');
  return !normalized.startsWith('/') && !normalized.split('/').includes('..');
}, 'must be a safe relative path');

export const evidenceProfileSchema = z.enum(['baseline-service-workers', 'layered-install-trees']);
export type EvidenceProfile = z.infer<typeof evidenceProfileSchema>;

export const layeredSubmissionRoleSchema = z.enum([
  'provider-build', 'specialized-build', 'apptainer-compose-gpu',
  'charliecloud-compose', 'charliecloud-gpu', 'startup-cost',
]);
export type LayeredSubmissionRole = z.infer<typeof layeredSubmissionRoleSchema>;

const layeredSubmissionSchema = z.object({
  jobId: z.string().min(1), role: layeredSubmissionRoleSchema,
  schedulerLog: z.string().min(1),
  terminalState: z.string().min(1), exitCode: z.number().int(),
  startedAt: isoDateTime.optional(), endedAt: isoDateTime.optional(),
}).strict();

const layeredManifestSubmissionSchema = layeredSubmissionSchema.extend({
  schedulerLog: safeRelativePath,
}).strict();

const layeredGateNames = ['spack-reuse', 'no-unresolved-symbols', 'gpu-checksum', 'runtime-replication'] as const;

export const layeredGateSchema = z.object({
  name: z.enum(['spack-reuse', 'no-unresolved-symbols', 'gpu-checksum', 'runtime-replication']),
  jobId: z.string().min(1),
  artifact: safeRelativePath, artifactSecondary: safeRelativePath.optional(),
  passed: z.boolean(), detail: z.string().min(1),
  expected: z.object({
    reused: z.number().int().nonnegative(), built: z.number().int().nonnegative(),
  }).strict().optional(),
  allowedUnresolved: z.array(z.string().min(1)).optional(),
  reason: z.string().min(1).optional(),
}).strict();
export type LayeredGate = z.infer<typeof layeredGateSchema>;

export const recordRunMetadataSchema = z.object({
  schemaVersion: z.literal(1),
  profile: evidenceProfileSchema.default('baseline-service-workers'),
  evidenceId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  /* The scheduler that ran the job. PBS success is job_state F with Exit_status 0 (see systems.ts). */
  schedulerKind: z.enum(SCHEDULER_KINDS).default('slurm'),
  evidenceKind: z.enum(['success', 'readiness-timeout']),
  workflowId: z.string().min(1), workflowRevision: revision, releaseCandidate: z.string().min(1),
  environment: z.object({
    publicName: z.enum(SYSTEM_NAMES), fallback: z.boolean(), operator: z.enum(OPERATORS).default('center'),
    primaryUnavailableReason: z.string().min(1).optional(),
  }).strict(),
  schedulerVersion: z.string().min(1), runtimeVersion: z.string().min(1), containerDigest: digest,
  secondaryRuntimeVersion: z.string().min(1).optional(),
  submissionId: z.string().min(1), startedAt: isoDateTime, endedAt: isoDateTime,
  nodes: z.literal(1).optional(), coordinatorCount: z.literal(1).optional(),
  workerCount: z.number().int().min(1).max(16).optional(),
  terminalState: z.string().min(1), exitCode: z.number().int(), reviewAfter: isoDate,
  submissions: z.array(layeredSubmissionSchema).min(1).optional(),
  gates: z.array(layeredGateSchema).min(4).optional(),
  artifacts: z.array(z.object({ source: z.string().min(1), target: safeRelativePath }).strict()).optional(),
  assumptions: z.array(z.string().min(1)).min(1), limitations: z.array(z.string().min(1)).min(1),
  portabilityBoundaries: z.array(z.string().min(1)).min(1), reviewer: z.string().min(1),
  redactValues: z.array(z.string().min(1)).default([]),
}).strict().superRefine((metadata, context) => {
  const issue = (path: string, message: string) => context.addIssue({ code: 'custom', path: path.split('.'), message });
  for (const message of systemRuleErrors({ ...metadata.environment, scheduler: metadata.schedulerKind })) issue('environment', message);
  if (metadata.environment.publicName === 'SDSC Expanse' && !metadata.environment.primaryUnavailableReason) {
    issue('environment', 'Expanse requires fallback true and a primary-unavailable reason');
  }
  if (metadata.profile === 'layered-install-trees' && metadata.schedulerKind !== 'slurm') {
    issue('schedulerKind', 'the layered-install-trees profile records Slurm jobs only');
  }
  if (metadata.profile === 'baseline-service-workers') {
    for (const key of ['nodes', 'coordinatorCount', 'workerCount'] as const) {
      if (metadata[key] === undefined) issue(key, 'is required for the baseline-service-workers profile');
    }
    for (const key of ['submissions', 'gates', 'artifacts', 'secondaryRuntimeVersion'] as const) {
      if (metadata[key] !== undefined) issue(key, 'is only valid for the layered-install-trees profile');
    }
  } else {
    if (metadata.evidenceKind !== 'success') issue('evidenceKind', 'layered-install-trees profile supports success evidence only');
    if (!metadata.submissions) issue('submissions', 'is required for the layered-install-trees profile');
    if (!metadata.gates) issue('gates', 'is required for the layered-install-trees profile');
    if (!metadata.secondaryRuntimeVersion) issue('secondaryRuntimeVersion', 'is required for the layered-install-trees profile');
    const submissions = metadata.submissions ?? [];
    const roles = new Set<LayeredSubmissionRole>();
    for (const submission of submissions) {
      if (roles.has(submission.role)) issue('submissions', `duplicate submission role ${submission.role}`);
      roles.add(submission.role);
    }
    const primary = submissions.find((submission) => submission.role === 'apptainer-compose-gpu');
    if (!primary) issue('submissions', 'requires an apptainer-compose-gpu submission');
    else if (primary.jobId !== metadata.submissionId) {
      issue('submissionId', 'must equal the apptainer-compose-gpu submission jobId');
    }
    const gateNames = (metadata.gates ?? []).map((gate) => gate.name);
    if (metadata.gates && (new Set(gateNames).size !== 4
      || !layeredGateNames.every((name) => gateNames.includes(name)))) {
      issue('gates', `must name each of ${layeredGateNames.join(', ')} exactly once`);
    }
  }
});
export type RecordRunMetadata = z.infer<typeof recordRunMetadataSchema>;

const evidenceEventSchema = z.object({
  sequence: z.number().int().nonnegative(), at: isoDateTime,
  type: z.enum([
    'coordinator-started', 'ready', 'workers-started', 'verified', 'failed',
    'provider-built', 'specialized-built', 'composed', 'gpu-verified', 'runtime-replicated',
  ]),
  code: z.string().regex(/^BSSW-[A-Z0-9-]+$/).transform(canonicalDiagnosticId).optional(),
  detail: z.string().min(1).optional(),
}).strict();

export const evidenceManifestSchema = z.object({
  schemaVersion: z.literal(1), evidenceId: z.string().min(1),
  profile: evidenceProfileSchema.default('baseline-service-workers'),
  evidenceKind: z.enum(['success', 'readiness-timeout']), workflowId: z.string().min(1),
  workflowRevision: revision, releaseCandidate: z.string().min(1),
  representativeEnvironment: z.object({
    publicName: z.enum(SYSTEM_NAMES), fallback: z.boolean(), operator: z.enum(OPERATORS).default('center'),
    primaryUnavailableReason: z.string().min(1).optional(),
  }).strict(),
  run: z.object({
    schedulerKind: z.enum(SCHEDULER_KINDS).default('slurm'),
    schedulerVersion: z.string().min(1), runtimeVersion: z.string().min(1), containerDigest: digest,
    secondaryRuntimeVersion: z.string().min(1).optional(),
    submissionId: z.string().min(1), startedAt: isoDateTime, endedAt: isoDateTime,
    nodes: z.literal(1).optional(), coordinatorCount: z.literal(1).optional(),
    workerCount: z.number().int().min(1).max(16).optional(),
    terminalState: z.string().min(1), exitCode: z.number().int(),
    submissions: z.array(layeredManifestSubmissionSchema).min(1).optional(),
  }).strict(),
  events: z.array(evidenceEventSchema).min(1),
  gates: z.array(layeredGateSchema).min(4).optional(),
  checks: z.array(z.object({ name: z.string().min(1), passed: z.boolean(), detail: z.string().min(1) }).strict()).min(1),
  artifacts: z.array(z.object({ path: safeRelativePath, sha256: digest, mediaType: z.string().min(1) }).strict()).min(1),
  redactions: z.array(z.string().min(1)).min(1), assumptions: z.array(z.string().min(1)).min(1),
  limitations: z.array(z.string().min(1)).min(1), portabilityBoundaries: z.array(z.string().min(1)).min(1),
  reviewer: z.string().min(1), reviewAfter: isoDate,
}).strict().superRefine((manifest, context) => {
  const issue = (path: string, message: string) => context.addIssue({ code: 'custom', path: path.split('.'), message });
  for (const message of systemRuleErrors({ ...manifest.representativeEnvironment, scheduler: manifest.run.schedulerKind })) issue('representativeEnvironment', message);
  if (manifest.representativeEnvironment.publicName === 'SDSC Expanse' && !manifest.representativeEnvironment.primaryUnavailableReason) {
    issue('representativeEnvironment', 'Expanse evidence requires fallback designation and primary-unavailable reason');
  }
  if (manifest.profile === 'layered-install-trees' && manifest.run.schedulerKind !== 'slurm') {
    issue('run.schedulerKind', 'the layered-install-trees profile records Slurm jobs only');
  }
  if (manifest.profile === 'baseline-service-workers') {
    for (const key of ['nodes', 'coordinatorCount', 'workerCount'] as const) {
      if (manifest.run[key] === undefined) issue(`run.${key}`, 'is required for the baseline-service-workers profile');
    }
  } else {
    if (manifest.evidenceKind !== 'success') issue('evidenceKind', 'layered-install-trees profile supports success evidence only');
    if (!manifest.gates) issue('gates', 'is required for the layered-install-trees profile');
    if (!manifest.run.submissions) issue('run.submissions', 'is required for the layered-install-trees profile');
    if (!manifest.run.secondaryRuntimeVersion) issue('run.secondaryRuntimeVersion', 'is required for the layered-install-trees profile');
    const submissions = manifest.run.submissions ?? [];
    const roles = new Set<string>();
    for (const submission of submissions) {
      if (roles.has(submission.role)) issue('run.submissions', `duplicate submission role ${submission.role}`);
      roles.add(submission.role);
    }
    const primary = submissions.find((submission) => submission.role === 'apptainer-compose-gpu');
    if (!primary) issue('run.submissions', 'requires an apptainer-compose-gpu submission');
    else if (primary.jobId !== manifest.run.submissionId) {
      issue('run.submissionId', 'must equal the apptainer-compose-gpu submission jobId');
    }
    const gateNames = (manifest.gates ?? []).map((gate) => gate.name);
    if (manifest.gates && (new Set(gateNames).size !== 4
      || !layeredGateNames.every((name) => gateNames.includes(name)))) {
      issue('gates', `must name each of ${layeredGateNames.join(', ')} exactly once`);
    }
  }
});
export type EvidenceManifest = z.infer<typeof evidenceManifestSchema>;

export interface EvidenceValidationReport {
  valid: boolean;
  evidenceId?: string;
  kind?: EvidenceManifest['evidenceKind'];
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  errors: string[];
}

/* PBS Pro and OpenPBS print a finished job with `qstat -fx -F json <jobid>`:
   { "pbs_version": "...", "Jobs": { "<id>.<server>": { "job_state": "F", "Exit_status": 0, "stime": "...", ... } } }.
   Success is job_state F with Exit_status 0. A job that has not finished has no Exit_status. */
export interface PbsJob {
  /** The job ID without the server suffix ("12345.server" becomes "12345"). */
  jobId: string;
  jobState: string;
  exitStatus?: number;
  /** ISO times, present only when the caller gave the server's UTC offset (PBS prints server-local times without a zone). */
  startedAt?: string;
  endedAt?: string;
  fields: Record<string, unknown>;
}

const PBS_TIME = /^[A-Z][a-z]{2} ([A-Z][a-z]{2}) {1,2}(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Wed Nov 25 10:00:00 2026" in a server whose offset from UTC is `utcOffset` ("+00:00", "-06:00") becomes an ISO time with that offset. */
export function pbsTimeToIso(value: string, utcOffset: string): string {
  const match = PBS_TIME.exec(value.trim());
  if (!match) throw new Error(`unrecognized PBS time ${JSON.stringify(value)}`);
  if (!/^[+-]\d{2}:\d{2}$/.test(utcOffset)) throw new Error(`UTC offset must look like +00:00 or -06:00, got ${JSON.stringify(utcOffset)}`);
  const [, month, day, hour, minute, second, year] = match;
  const index = MONTHS.indexOf(month);
  if (index < 0) throw new Error(`unrecognized PBS month in ${JSON.stringify(value)}`);
  return `${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}T${hour}:${minute}:${second}${utcOffset}`;
}

export function parseQstatJson(text: string, options: { jobId?: string; utcOffset?: string } = {}): PbsJob {
  let document: { Jobs?: Record<string, Record<string, unknown>> };
  try { document = JSON.parse(text); } catch { throw new Error('qstat output is not JSON; run qstat -fx -F json <jobid>'); }
  const jobs = Object.entries(document.Jobs ?? {});
  if (jobs.length === 0) throw new Error('qstat JSON holds no jobs (finished jobs need qstat -x)');
  const matches = options.jobId ? jobs.filter(([key]) => key === options.jobId || key.split('.')[0] === options.jobId) : jobs;
  if (matches.length !== 1) throw new Error(options.jobId ? `qstat JSON does not hold exactly one job ${options.jobId}` : `qstat JSON holds ${jobs.length} jobs; pass the job ID`);
  const [key, fields] = matches[0];
  const jobState = fields.job_state;
  if (typeof jobState !== 'string' || !jobState) throw new Error(`job ${key} has no job_state`);
  const rawExit = fields.Exit_status;
  if (rawExit !== undefined && !Number.isInteger(rawExit)) throw new Error(`job ${key} has a non-integer Exit_status`);
  const time = (name: string): string | undefined => {
    const value = fields[name];
    if (typeof value !== 'string' || !options.utcOffset) return undefined;
    return pbsTimeToIso(value, options.utcOffset);
  };
  return {
    jobId: key.split('.')[0], jobState, ...(rawExit !== undefined ? { exitStatus: rawExit as number } : {}),
    ...(time('stime') ? { startedAt: time('stime') } : {}),
    ...((time('obittime') ?? time('mtime')) ? { endedAt: time('obittime') ?? time('mtime') } : {}),
    fields,
  };
}

const PBS_JOB_FIELDS = ['job_state', 'substate', 'Exit_status', 'queue', 'ctime', 'qtime', 'etime', 'stime', 'mtime', 'obittime'] as const;
const PBS_RESOURCE_FIELDS = ['walltime', 'ncpus', 'ngpus', 'mem', 'cput', 'nodect', 'select', 'place'] as const;

/** The publishable projection of a PBS job: state, exit status, times, queue and resource totals. Owner, hosts, paths, environment and comments are dropped. */
export function sanitizedPbsJobJson(job: PbsJob, pbsVersion?: string): string {
  const pick = (source: unknown, names: readonly string[]) => {
    const out: Record<string, unknown> = {};
    if (source && typeof source === 'object') for (const name of names) if ((source as Record<string, unknown>)[name] !== undefined) out[name] = (source as Record<string, unknown>)[name];
    return out;
  };
  const projection = {
    scheduler: 'pbs', ...(pbsVersion ? { pbs_version: pbsVersion } : {}), Job_Id: job.jobId,
    ...pick(job.fields, PBS_JOB_FIELDS),
    resources_used: pick(job.fields.resources_used, PBS_RESOURCE_FIELDS),
    Resource_List: pick(job.fields.Resource_List, PBS_RESOURCE_FIELDS),
  };
  return `${JSON.stringify(projection, null, 2)}\n`;
}

/** Fill the scheduler-derived fields of record-run metadata from a PBS job, refusing any metadata value that disagrees with it. */
export function metadataFromPbsJob(metadata: Record<string, unknown>, job: PbsJob): Record<string, unknown> {
  if (job.exitStatus === undefined) throw new Error(`PBS job ${job.jobId} is not finished (job_state ${job.jobState}, no Exit_status); record a run only after it ends`);
  if (metadata.schedulerKind !== undefined && metadata.schedulerKind !== 'pbs') throw new Error(`metadata schedulerKind ${String(metadata.schedulerKind)} conflicts with a PBS job record`);
  const derived: Record<string, unknown> = { schedulerKind: 'pbs', submissionId: job.jobId, terminalState: job.jobState, exitCode: job.exitStatus };
  for (const key of ['submissionId', 'terminalState', 'exitCode'] as const) {
    if (metadata[key] !== undefined && metadata[key] !== derived[key]) throw new Error(`metadata ${key} ${JSON.stringify(metadata[key])} conflicts with the PBS job record (${JSON.stringify(derived[key])})`);
  }
  for (const [key, value] of [['startedAt', job.startedAt], ['endedAt', job.endedAt]] as const) {
    if (metadata[key] === undefined && value === undefined) throw new Error(`${key} is missing: put it in the metadata or pass --qstat-utc-offset so PBS's server-local times can be converted`);
    if (metadata[key] === undefined) derived[key] = value;
  }
  return { ...metadata, ...derived };
}

export function sha256File(path: string): string {
  const hash = createHash('sha256');
  const content = readFileSync(path);
  hash.update(content);
  return `sha256:${hash.digest('hex')}`;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o644, flag: 'wx' });
}

function redactionRules(values: string[]): Array<{ name: string; pattern: RegExp; replacement: string }> {
  const escapedValues = values.map((value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean);
  return [
    ...(escapedValues.length ? [{ name: 'configured sensitive values', pattern: new RegExp(escapedValues.join('|'), 'g'), replacement: '[REDACTED-VALUE]' }] : []),
    { name: 'credentials and allocation identifiers', pattern: /\b(token|password|secret|account|allocation)(\s*[:=]\s*)([^\s,"}]+)/gi, replacement: '$1$2[REDACTED-VALUE]' },
    { name: 'host identifiers', pattern: /\b(host|hostname|nodelist)(\s*[:=]\s*)([^\s,"}]+)/gi, replacement: '$1$2[REDACTED-HOST]' },
    { name: 'user-qualified hosts', pattern: /\b[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\b/g, replacement: '[REDACTED-USER]@[REDACTED-HOST]' },
    { name: 'email addresses', pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[REDACTED-EMAIL]' },
    { name: 'user filesystem paths', pattern: /\/(home|users|scratch|work)\/[A-Za-z0-9._-]+(?=\/|\b)/g, replacement: '/$1/[REDACTED-USER]' },
  ];
}

export function redactText(text: string, values: string[] = []): { text: string; applied: string[] } {
  const applied = new Set<string>();
  let redacted = text;
  for (const rule of redactionRules(values)) {
    const next = redacted.replace(rule.pattern, (...args) => {
      applied.add(rule.name);
      return rule.replacement.replace(/\$(\d)/g, (_, index) => args[Number(index)] ?? '');
    });
    redacted = next;
  }
  return { text: redacted, applied: [...applied].sort() };
}

function eventType(source: string): EvidenceManifest['events'][number]['type'] | undefined {
  return ({
    'coordinator-start': 'coordinator-started',
    'coordinator-ready': 'ready',
    'worker-start': 'workers-started',
    'verification-success': 'verified',
    failure: 'failed',
  } as const)[source as 'coordinator-start'];
}

function parseEvents(path: string): EvidenceManifest['events'] {
  return readFileSync(path, 'utf8').split(/\r?\n/).filter(Boolean).flatMap((line, sequence) => {
    const source = JSON.parse(line) as { event?: string; at?: string; diagnosticId?: string };
    const type = source.event ? eventType(source.event) : undefined;
    if (!type) return [];
    return [evidenceEventSchema.parse({ sequence, at: source.at, type, ...(source.diagnosticId ? { code: source.diagnosticId } : {}) })];
  });
}

function mediaType(path: string): string {
  if (path.endsWith('.json')) return 'application/json';
  if (path.endsWith('.jsonl')) return 'application/x-ndjson';
  return 'text/plain';
}

const layeredRoleEvent: Record<LayeredSubmissionRole, EvidenceManifest['events'][number]['type'] | undefined> = {
  'provider-build': 'provider-built',
  'specialized-build': 'specialized-built',
  'apptainer-compose-gpu': 'composed',
  'charliecloud-compose': 'runtime-replicated',
  'charliecloud-gpu': 'gpu-verified',
  'startup-cost': undefined,
};

function layeredSubmissionTarget(role: LayeredSubmissionRole, jobId: string): string {
  return `scheduler/${role}-${jobId}.log`;
}

function collectSourceFiles(runDirectory: string, schedulerLog: string, metadata: RecordRunMetadata, schedulerJob?: string): Array<{ source: string; target: string }> {
  if (metadata.profile === 'layered-install-trees') {
    const files = [...(metadata.artifacts ?? []).map(({ source, target }) => ({ source, target }))];
    const submissionSources = new Set<string>();
    for (const submission of metadata.submissions ?? []) {
      const source = resolve(submission.schedulerLog);
      submissionSources.add(source);
      files.push({ source, target: layeredSubmissionTarget(submission.role, submission.jobId) });
    }
    if (!submissionSources.has(resolve(schedulerLog))) files.push({ source: schedulerLog, target: 'scheduler.log' });
    for (const file of files) {
      if (!existsSync(file.source) || !statSync(file.source).isFile()) throw new Error(`required run output is missing: ${file.source}`);
    }
    return files;
  }
  const files = [
    { source: schedulerLog, target: 'scheduler.log' },
    ...(schedulerJob ? [{ source: schedulerJob, target: 'scheduler-job.json' }] : []),
    { source: join(runDirectory, 'events.jsonl'), target: 'artifacts/events.jsonl' },
    { source: join(runDirectory, 'versions.txt'), target: 'artifacts/versions.txt' },
  ];
  const logs = join(runDirectory, 'logs');
  if (existsSync(logs)) {
    for (const name of readdirSync(logs).sort()) files.push({ source: join(logs, name), target: `logs/${name}` });
  }
  if (metadata.evidenceKind === 'success') {
    files.push({ source: join(runDirectory, 'result.json'), target: 'artifacts/result.json' });
    files.push({ source: join(runDirectory, 'results.json'), target: 'artifacts/results.json' });
  }
  for (const file of files) {
    if (!existsSync(file.source) || !statSync(file.source).isFile()) throw new Error(`required run output is missing: ${file.source}`);
  }
  return files;
}

function copyRedacted(source: string, target: string, values: string[]): string[] {
  const raw = readFileSync(source);
  if (raw.includes(0)) throw new Error(`binary evidence is not publishable: ${source}`);
  const redacted = redactText(raw.toString('utf8'), values);
  mkdirSync(dirname(target), { recursive: true, mode: 0o755 });
  writeFileSync(target, redacted.text, { encoding: 'utf8', mode: 0o644, flag: 'wx' });
  return redacted.applied;
}

function orderedIndex(events: EvidenceManifest['events'], type: EvidenceManifest['events'][number]['type']): number {
  return events.find((event) => event.type === type)?.sequence ?? -1;
}

function layeredArtifactText(bundleDirectory: string, relativePath: string): string {
  const absolute = resolve(bundleDirectory, relativePath);
  if (!absolute.startsWith(`${resolve(bundleDirectory)}${sep}`) || !existsSync(absolute)) {
    throw new Error(`gate artifact is missing or unsafe: ${relativePath}`);
  }
  return readFileSync(absolute, 'utf8');
}

export function recomputeLayeredGate(gate: LayeredGate, bundleDirectory: string): { passed: boolean; detail: string } {
  switch (gate.name) {
    case 'spack-reuse': {
      const expected = gate.expected;
      if (!expected) throw new Error('spack-reuse gate requires expected {reused, built}');
      const lines = layeredArtifactText(bundleDirectory, gate.artifact).split(/\r?\n/);
      const reused = lines.filter((line) => /^\[\^\]/.test(line)).length;
      const built = lines.filter((line) => /^ -   /.test(line)).length;
      const total = reused + built;
      const detail = `${reused} of ${total} buildable reused (${total ? ((reused / total) * 100).toFixed(1) : '0.0'}%)`;
      return reused === expected.reused && built === expected.built
        ? { passed: true, detail }
        : { passed: false, detail: `${detail}; expected ${expected.reused} reused / ${expected.built} built` };
    }
    case 'no-unresolved-symbols': {
      const lines = layeredArtifactText(bundleDirectory, gate.artifact).split(/\r?\n/);
      if (!lines.some((line) => /=> \S*\//.test(line))) {
        return { passed: false, detail: 'no ldd output found in artifact' };
      }
      const count = lines.filter((line) => /=> not found/.test(line)).length;
      return count === 0
        ? { passed: true, detail: 'zero unresolved symbols with LD_LIBRARY_PATH unset' }
        : { passed: false, detail: `${count} unresolved symbol line(s)` };
    }
    case 'gpu-checksum': {
      const log = layeredArtifactText(bundleDirectory, gate.artifact);
      return /mismatches=0/.test(log) && /^RESULT: PASS$/m.test(log)
        ? { passed: true, detail: 'RESULT: PASS with mismatches=0' }
        : { passed: false, detail: 'missing mismatches=0 or RESULT: PASS' };
    }
    case 'runtime-replication': {
      if (!gate.artifactSecondary) throw new Error('runtime-replication gate requires artifactSecondary');
      if (!/^RESULT: PASS$/m.test(layeredArtifactText(bundleDirectory, gate.artifact))) {
        return { passed: false, detail: 'secondary-runtime GPU log lacks RESULT: PASS' };
      }
      const secondaryLines = layeredArtifactText(bundleDirectory, gate.artifactSecondary).split(/\r?\n/);
      if (!secondaryLines.some((line) => /=> \S*\//.test(line))) {
        return { passed: false, detail: 'no ldd output found in artifact' };
      }
      const unresolved = secondaryLines
        .filter((line) => /=> not found/.test(line)).map((line) => line.split('=>')[0].trim());
      const allowed = new Set(gate.allowedUnresolved ?? []);
      const unexpected = unresolved.filter((library) => !allowed.has(library));
      return unexpected.length === 0
        ? { passed: true, detail: `secondary runtime PASS; unresolved limited to allowlist (${unresolved.join(', ') || 'none'})` }
        : { passed: false, detail: `unlisted unresolved libraries: ${unexpected.join(', ')}` };
    }
  }
}

function layeredSemanticErrors(manifest: EvidenceManifest, bundleDirectory: string): string[] {
  const errors: string[] = [];
  if (!isSuccessfulRun(manifest.run.schedulerKind, manifest.run.terminalState, manifest.run.exitCode)) {
    errors.push('layered success evidence requires terminal COMPLETED and exit code 0 on the primary submission');
  }
  const provider = orderedIndex(manifest.events, 'provider-built');
  const specialized = orderedIndex(manifest.events, 'specialized-built');
  const composed = orderedIndex(manifest.events, 'composed');
  const gpuVerified = orderedIndex(manifest.events, 'gpu-verified');
  const replicated = orderedIndex(manifest.events, 'runtime-replicated');
  if (!(provider >= 0 && provider < specialized && specialized < composed && composed <= gpuVerified)) {
    errors.push('layered event ordering must be provider-built < specialized-built < composed <= gpu-verified');
  }
  if (!(replicated > composed)) errors.push('runtime-replicated event must follow composed');
  const artifactPaths = new Set(manifest.artifacts.map((artifact) => artifact.path));
  const submissions = manifest.run.submissions ?? [];
  for (const submission of submissions) {
    if (!artifactPaths.has(submission.schedulerLog)) {
      errors.push(`submission ${submission.jobId} scheduler log is not listed in artifacts`);
    }
  }
  for (const gate of manifest.gates ?? []) {
    const submission = submissions.find((entry) => entry.jobId === gate.jobId);
    if (!submission) errors.push(`gate ${gate.name} jobId ${gate.jobId} is not a recorded submission`);
    for (const path of [gate.artifact, gate.artifactSecondary].filter(Boolean)) {
      if (!artifactPaths.has(path!)) errors.push(`gate ${gate.name} artifact ${path} is not listed in artifacts`);
    }
    try {
      const recomputed = recomputeLayeredGate(gate, bundleDirectory);
      if (!recomputed.passed) errors.push(`gate ${gate.name} recomputation failed: ${recomputed.detail}`);
      if (recomputed.passed !== gate.passed) errors.push(`gate ${gate.name} declared passed flag does not match recomputation`);
    } catch (error) {
      errors.push(`gate ${gate.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const checkNames = new Set(manifest.checks.map((check) => check.name));
  for (const gate of manifest.gates ?? []) {
    if (!checkNames.has(gate.name)) errors.push(`gate ${gate.name} has no matching check entry`);
  }
  if (manifest.checks.some((check) => !check.passed)) errors.push('layered evidence contains a failed check');
  return errors;
}

function semanticErrors(manifest: EvidenceManifest, bundleDirectory: string): string[] {
  const errors: string[] = [];
  if (manifest.profile === 'layered-install-trees') return layeredSemanticErrors(manifest, bundleDirectory);
  const coordinator = orderedIndex(manifest.events, 'coordinator-started');
  const ready = orderedIndex(manifest.events, 'ready');
  const worker = orderedIndex(manifest.events, 'workers-started');
  const verified = orderedIndex(manifest.events, 'verified');
  const failed = manifest.events.find((event) => event.type === 'failed');
  const resultPath = join(bundleDirectory, 'artifacts/result.json');
  if (manifest.evidenceKind === 'success') {
    if (!isSuccessfulRun(manifest.run.schedulerKind, manifest.run.terminalState, manifest.run.exitCode)) {
      errors.push(`success evidence requires ${TERMINAL_STATE_HELP[manifest.run.schedulerKind]}`);
    }
    if (!(coordinator >= 0 && coordinator < ready && ready < worker && worker < verified)) errors.push('success event ordering must be coordinator-started < ready < workers-started < verified');
    if (!existsSync(resultPath)) errors.push('success evidence requires artifacts/result.json');
    else {
      try {
        const result = JSON.parse(readFileSync(resultPath, 'utf8')) as { status?: string };
        if (result.status !== 'success') errors.push('artifacts/result.json is not a machine success marker');
      } catch { errors.push('artifacts/result.json is not valid JSON'); }
    }
    if (manifest.checks.some((check) => !check.passed)) errors.push('success evidence contains a failed output check');
  } else {
    if (manifest.run.exitCode === 0) errors.push('readiness-timeout evidence requires a nonzero exit code');
    if (worker >= 0) errors.push('readiness-timeout evidence must not contain a worker-start event');
    if (verified >= 0 || existsSync(resultPath)) errors.push('readiness-timeout evidence must not contain a success marker');
    if (coordinator < 0 || !failed || !isReadinessTimeoutDiagnostic(failed.code) || failed.sequence <= coordinator) {
      errors.push('readiness-timeout evidence requires coordinator-started followed by failed BSSW-READINESS-TIMEOUT');
    }
  }
  return errors;
}

export function recordRun(options: {
  metadata: unknown; runDirectory: string; schedulerLog: string; outputRoot: string;
  /** Path of a sanitized scheduler job record (see sanitizedPbsJobJson), stored as scheduler-job.json. */
  schedulerJob?: string;
}): string {
  const metadata = recordRunMetadataSchema.parse(options.metadata);
  const output = join(resolve(options.outputRoot), metadata.evidenceId);
  if (existsSync(output)) throw new Error(`immutable evidence already exists: ${output}`);
  const temporary = `${output}.tmp-${process.pid}`;
  if (existsSync(temporary)) rmSync(temporary, { recursive: true, force: true });
  mkdirSync(temporary, { recursive: true, mode: 0o755 });
  try {
    const redactions = new Set<string>();
    const copied = collectSourceFiles(resolve(options.runDirectory), resolve(options.schedulerLog), metadata, options.schedulerJob ? resolve(options.schedulerJob) : undefined);
    for (const file of copied) {
      for (const name of copyRedacted(file.source, join(temporary, file.target), metadata.redactValues)) redactions.add(name);
    }
    if (redactions.size === 0) redactions.add('reviewed; no sensitive values detected by configured rules');
    const layered = metadata.profile === 'layered-install-trees';
    const events = layered
      ? (metadata.submissions ?? []).filter((submission) => layeredRoleEvent[submission.role] !== undefined)
        .map((submission, sequence) => evidenceEventSchema.parse({
          sequence,
          at: submission.endedAt ?? statSync(join(temporary, layeredSubmissionTarget(submission.role, submission.jobId))).mtime.toISOString(),
          type: layeredRoleEvent[submission.role],
          detail: submission.endedAt
            ? `timestamp from submission endedAt (${submission.role}, job ${submission.jobId})`
            : `timestamp from scheduler log mtime (${submission.role}, job ${submission.jobId})`,
        }))
      : parseEvents(join(temporary, 'artifacts/events.jsonl'));
    const layeredChecks: Array<{ name: string; passed: boolean; detail: string }> = [];
    const gates = (metadata.gates ?? []).map((gate) => {
      const recomputed = recomputeLayeredGate(gate, temporary);
      if (recomputed.passed !== gate.passed) {
        throw new Error(`gate ${gate.name}: declared passed=${gate.passed} but recomputation gives ${recomputed.passed} (${recomputed.detail})`);
      }
      layeredChecks.push({ name: gate.name, passed: recomputed.passed, detail: recomputed.detail });
      return { ...gate, detail: recomputed.detail };
    });
    const checks = layered ? layeredChecks : metadata.evidenceKind === 'success' ? [
      { name: 'scheduler completion', passed: isSuccessfulRun(metadata.schedulerKind, metadata.terminalState, metadata.exitCode), detail: `${metadata.terminalState} exit ${metadata.exitCode}` },
      { name: 'success marker', passed: existsSync(join(temporary, 'artifacts/result.json')), detail: 'artifacts/result.json exists and is schema-checked' },
      { name: 'event ordering', passed: true, detail: 'coordinator readiness precedes worker start and verification' },
    ] : [
      { name: 'bounded failure', passed: metadata.exitCode !== 0, detail: `${metadata.terminalState} exit ${metadata.exitCode}` },
      { name: 'timeout diagnostic', passed: true, detail: 'BSSW-READINESS-TIMEOUT recorded after coordinator start' },
      { name: 'workers not started', passed: true, detail: 'no workers-started event is present' },
    ];
    const artifacts = copied.map(({ target }) => ({ path: target, sha256: sha256File(join(temporary, target)), mediaType: mediaType(target) }));
    const manifest = evidenceManifestSchema.parse({
      schemaVersion: 1, evidenceId: metadata.evidenceId, profile: metadata.profile, evidenceKind: metadata.evidenceKind,
      workflowId: metadata.workflowId, workflowRevision: metadata.workflowRevision,
      releaseCandidate: metadata.releaseCandidate, representativeEnvironment: metadata.environment,
      run: {
        schedulerKind: metadata.schedulerKind, schedulerVersion: metadata.schedulerVersion, runtimeVersion: metadata.runtimeVersion,
        containerDigest: metadata.containerDigest, submissionId: metadata.submissionId,
        startedAt: metadata.startedAt, endedAt: metadata.endedAt,
        ...(metadata.secondaryRuntimeVersion ? { secondaryRuntimeVersion: metadata.secondaryRuntimeVersion } : {}),
        ...(metadata.nodes !== undefined ? { nodes: metadata.nodes } : {}),
        ...(metadata.coordinatorCount !== undefined ? { coordinatorCount: metadata.coordinatorCount } : {}),
        ...(metadata.workerCount !== undefined ? { workerCount: metadata.workerCount } : {}),
        terminalState: metadata.terminalState, exitCode: metadata.exitCode,
        ...(metadata.submissions ? {
          submissions: metadata.submissions.map((submission) => ({
            ...submission, schedulerLog: layeredSubmissionTarget(submission.role, submission.jobId),
          })),
        } : {}),
      },
      events, checks, artifacts, ...(gates.length ? { gates } : {}),
      redactions: [...redactions].sort(), assumptions: metadata.assumptions,
      limitations: metadata.limitations, portabilityBoundaries: metadata.portabilityBoundaries,
      reviewer: metadata.reviewer, reviewAfter: metadata.reviewAfter,
    });
    writeJson(join(temporary, 'manifest.json'), manifest);
    const semantic = semanticErrors(manifest, temporary);
    if (semantic.length) throw new Error(semantic.join('\n'));
    writeJson(join(temporary, 'verification.json'), {
      schemaVersion: 1, evidenceId: metadata.evidenceId, verified: true,
      checks: [...checks, { name: 'redaction review', passed: true, detail: manifest.redactions.join('; ') }],
    });
    const checksummed = ['manifest.json', 'verification.json', ...artifacts.map(({ path }) => path)].sort();
    const checksumText = checksummed.map((path) => `${sha256File(join(temporary, path)).slice(7)}  ${path}`).join('\n');
    writeFileSync(join(temporary, 'checksums.sha256'), `${checksumText}\n`, { encoding: 'utf8', mode: 0o644, flag: 'wx' });
    mkdirSync(dirname(output), { recursive: true });
    renameSync(temporary, output);
    return output;
  } catch (error) {
    rmSync(temporary, { recursive: true, force: true });
    throw error;
  }
}

function bundleFiles(root: string, directory = root): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...bundleFiles(root, absolute));
    else if (entry.isFile()) files.push(relative(root, absolute).split(sep).join('/'));
  }
  return files.sort();
}

function checksumEntries(path: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match || !safeRelativePath.safeParse(match[2]).success) throw new Error(`invalid checksum line: ${line}`);
    if (entries.has(match[2])) throw new Error(`duplicate checksum path: ${match[2]}`);
    entries.set(match[2], `sha256:${match[1]}`);
  }
  return entries;
}

const residualSensitive = [
  /\b(?:token|password|secret|account|allocation)\s*[:=]\s*(?!\[REDACTED-)[^\s,"}]+/i,
  /\b(?:host|hostname|nodelist)\s*[:=]\s*(?!\[REDACTED-)[^\s,"}]+/i,
  /\/(?:home|users|scratch|work)\/(?!\[REDACTED-)[A-Za-z0-9._-]+/,
];

export function validateEvidenceBundle(bundleDirectory: string): EvidenceValidationReport {
  const checks: EvidenceValidationReport['checks'] = [];
  const errors: string[] = [];
  const check = (name: string, action: () => string) => {
    try { checks.push({ name, passed: true, detail: action() }); }
    catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      checks.push({ name, passed: false, detail }); errors.push(`${name}: ${detail}`);
    }
  };
  let manifest: EvidenceManifest | undefined;
  check('manifest schema', () => {
    manifest = evidenceManifestSchema.parse(JSON.parse(readFileSync(join(bundleDirectory, 'manifest.json'), 'utf8')));
    return `schemaVersion ${manifest.schemaVersion}`;
  });
  check('bundle checksums', () => {
    const entries = checksumEntries(join(bundleDirectory, 'checksums.sha256'));
    const expected = bundleFiles(bundleDirectory).filter((path) => path !== 'checksums.sha256');
    if (JSON.stringify([...entries.keys()].sort()) !== JSON.stringify(expected)) throw new Error('checksum inventory does not exactly match bundle files');
    for (const [path, expectedDigest] of entries) {
      if (sha256File(join(bundleDirectory, path)) !== expectedDigest) throw new Error(`checksum mismatch: ${path}`);
    }
    return `${entries.size} files verified`;
  });
  check('artifact inventory', () => {
    if (!manifest) throw new Error('manifest unavailable');
    for (const artifact of manifest.artifacts) {
      const absolute = resolve(bundleDirectory, artifact.path);
      if (!absolute.startsWith(`${resolve(bundleDirectory)}${sep}`) || !existsSync(absolute)) throw new Error(`missing or unsafe artifact ${artifact.path}`);
      if (sha256File(absolute) !== artifact.sha256) throw new Error(`artifact checksum mismatch: ${artifact.path}`);
    }
    return `${manifest.artifacts.length} artifacts verified`;
  });
  check('workflow semantics', () => {
    if (!manifest) throw new Error('manifest unavailable');
    const issues = semanticErrors(manifest, bundleDirectory);
    if (issues.length) throw new Error(issues.join('; '));
    return `${manifest.evidenceKind} invariants verified`;
  });
  check('redaction', () => {
    if (!manifest) throw new Error('manifest unavailable');
    for (const path of bundleFiles(bundleDirectory).filter((path) => path !== 'checksums.sha256')) {
      const content = readFileSync(join(bundleDirectory, path), 'utf8');
      const residual = residualSensitive.find((pattern) => pattern.test(content));
      if (residual) throw new Error(`possible sensitive value remains in ${path}`);
    }
    return manifest.redactions.join('; ');
  });
  return { valid: errors.length === 0, evidenceId: manifest?.evidenceId, kind: manifest?.evidenceKind, checks, errors };
}

/** The date after which a validated record is stale: the review extension's review_by when present, otherwise review_after. */
export function reviewDeadline(record: ApplicabilityRecord): string {
  return record.review_extension?.review_by ?? record.review_after;
}

/** Related (negative-test) bundles: integrity and semantics of the bundle, its kind, and agreement with the record's
 * workflow, revision, image digest, and environment. Run-level facts (submission, terminal state, dates, review date)
 * belong to the related run and are deliberately not compared. */
export function validateRelatedEvidence(record: ApplicabilityRecord, root: string): string[] {
  const errors: string[] = [];
  for (const [index, reference] of record.related_evidence.entries()) {
    const label = `${record.id}.related_evidence.${index}`;
    const manifestPath = resolve(root, reference.path);
    if (!existsSync(manifestPath)) { errors.push(`${label}: evidence path is missing: ${reference.path}`); continue; }
    if (basename(manifestPath) !== 'manifest.json') { errors.push(`${label}: must reference an immutable manifest.json`); continue; }
    if (sha256File(manifestPath) !== reference.integrity) errors.push(`${label}.integrity does not match manifest`);
    const report = validateEvidenceBundle(dirname(manifestPath));
    if (!report.valid) { errors.push(...report.errors.map((error) => `${label}: ${error}`)); continue; }
    const manifest = evidenceManifestSchema.parse(JSON.parse(readFileSync(manifestPath, 'utf8')));
    if (manifest.evidenceId !== reference.id) errors.push(`${label}: evidence ID does not match manifest`);
    if (manifest.evidenceKind !== 'readiness-timeout') errors.push(`${label}: a negative-test reference requires readiness-timeout evidence`);
    if (manifest.workflowId !== record.workflow_id) errors.push(`${label}: workflow ID does not match the record`);
    if (manifest.workflowRevision !== record.workflow_revision) errors.push(`${label}: workflow revision does not match the record`);
    if (manifest.run.containerDigest !== record.container_digest) errors.push(`${label}: container digest does not match the record`);
    if (manifest.representativeEnvironment.publicName !== record.environment.public_name
      || manifest.representativeEnvironment.fallback !== record.environment.fallback) {
      errors.push(`${label}: representative environment does not match the record`);
    }
  }
  return errors;
}

/** superseded_by must name another record for the same workflow that was validated no earlier. */
export function supersessionErrors(records: ApplicabilityRecord[]): string[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  return records.flatMap((record) => {
    if (!record.superseded_by) return [];
    const successor = byId.get(record.superseded_by);
    if (!successor) return [`${record.id}.superseded_by: missing applicability record ${record.superseded_by}`];
    if (successor.superseded_by === record.id) return [`${record.id}.superseded_by: ${successor.id} and ${record.id} supersede each other`];
    if (successor.workflow_id !== record.workflow_id) return [`${record.id}.superseded_by: ${successor.id} belongs to ${successor.workflow_id}`];
    if (successor.validation_date < record.validation_date) return [`${record.id}.superseded_by: ${successor.id} was validated before ${record.id}`];
    return [];
  });
}

export function validateApplicabilityAgainstManifest(record: ApplicabilityRecord, manifest: EvidenceManifest, root: string, now: string): string[] {
  const errors: string[] = [];
  const evidencePath = resolve(root, record.evidence.path);
  if (sha256File(evidencePath) !== record.evidence.integrity) errors.push(`${record.id}.evidence.integrity does not match manifest`);
  if (manifest.evidenceId !== record.evidence.id) errors.push(`${record.id}: evidence ID does not match manifest`);
  if (manifest.workflowId !== record.workflow_id) errors.push(`${record.id}: workflow ID does not match manifest`);
  if (manifest.workflowRevision !== record.workflow_revision) errors.push(`${record.id}: workflow revision does not match manifest`);
  if (manifest.run.containerDigest !== record.container_digest) errors.push(`${record.id}: container digest does not match manifest`);
  if (manifest.representativeEnvironment.publicName !== record.environment.public_name || manifest.representativeEnvironment.fallback !== record.environment.fallback
    || manifest.representativeEnvironment.operator !== record.environment.operator) {
    errors.push(`${record.id}: representative environment, operator or fallback designation does not match manifest`);
  }
  if (manifest.run.schedulerKind !== record.scheduler.kind) errors.push(`${record.id}: scheduler kind does not match manifest`);
  if (manifest.run.schedulerVersion !== record.scheduler.version || manifest.run.runtimeVersion !== record.runtime.version) errors.push(`${record.id}: scheduler/runtime versions do not match manifest`);
  if (manifest.profile === 'layered-install-trees') {
    if (!record.secondary_runtime) errors.push(`${record.id}: layered profile requires secondary_runtime`);
    else if (record.secondary_runtime.version !== manifest.run.secondaryRuntimeVersion) {
      errors.push(`${record.id}: secondary runtime version does not match manifest`);
    }
  }
  if (manifest.run.submissionId !== record.submission_id) errors.push(`${record.id}: submission ID does not match manifest`);
  if (manifest.run.startedAt.slice(0, 10) !== record.execution_date) errors.push(`${record.id}: execution date does not match manifest`);
  if (manifest.run.terminalState !== record.result.terminal_state || manifest.run.exitCode !== record.result.exit_code) errors.push(`${record.id}: terminal result does not match manifest`);
  if (record.status === 'validated' && manifest.evidenceKind !== 'success') errors.push(`${record.id}: validated status requires success evidence`);
  if (record.status === 'failed' && manifest.evidenceKind === 'success') errors.push(`${record.id}: failed status cannot reference success evidence`);
  if (record.status === 'validated' && !record.superseded_by && reviewDeadline(record) < now) {
    errors.push(`${record.id}: validated evidence is stale after ${reviewDeadline(record)}`);
  }
  if (record.review_after !== manifest.reviewAfter) errors.push(`${record.id}: review-after date does not match manifest`);
  return errors;
}

/** The public repository whose releases the provenance entries cite. */
export { REPOSITORY_URL };
const normaliseRepository = (url: string) => { try { const { hostname, pathname } = new URL(url); return `${hostname}${pathname}`.toLowerCase().replace(/\/+$/, '').replace(/\.git$/, ''); } catch { return url; } };
/** True when `value` is the canonical repository address or one of its former addresses, ignoring case, a trailing slash and `.git`. */
export const sameRepository = (value: string, addresses: readonly string[] = [REPOSITORY_URL, ...REPOSITORY_ALIASES]) =>
  addresses.some((address) => normaliseRepository(value) === normaliseRepository(address));

type RepositoryReference = { repository: string; release: string; path: string; integrity: string };
type IntegrityOptions = { root: string; ci?: boolean; warn?: (message: string) => void; addresses?: readonly string[] };

/** For every reference that cites this repository, the sha256 of `git show <release>:<path>` must equal the recorded integrity.
 * A release that is not in this checkout is an error under CI and a warning elsewhere, where tags may not have been fetched. */
function repositoryReferenceErrors(entries: Array<{ label: string; reference: RepositoryReference }>, options: IntegrityOptions): string[] {
  const { root, ci = process.env.CI === 'true', warn = (message: string) => console.warn(`WARNING: ${message}`), addresses } = options;
  const errors: string[] = [];
  for (const { label, reference } of entries) {
    if (!sameRepository(reference.repository, addresses)) {
      warn(`${label}: repository ${reference.repository} is not ${REPOSITORY_URL} or a listed alias, so its integrity was not checked; skipped`);
      continue;
    }
    const known = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${reference.release}^{commit}`], { cwd: root, encoding: 'utf8' });
    if (known.status !== 0) {
      const message = `${label}: release ${reference.release} is not available in this checkout, so ${reference.path} cannot be checked against its recorded integrity (fetch the tags: git fetch --tags)`;
      if (ci) errors.push(message); else warn(`${message}; skipped`);
      continue;
    }
    const shown = spawnSync('git', ['show', `${reference.release}:${reference.path}`], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
    if (shown.status !== 0) { errors.push(`${label}: ${reference.path} is not in ${reference.release}`); continue; }
    const actual = `sha256:${createHash('sha256').update(shown.stdout).digest('hex')}`;
    if (actual !== reference.integrity) errors.push(`${label}: integrity ${reference.integrity} does not match ${reference.release}:${reference.path}, which hashes to ${actual}`);
  }
  return errors;
}

/** An applicability record's provenance entries, checked against the files at the release each one cites. */
export function provenanceIntegrityErrors(record: ApplicabilityRecord, options: IntegrityOptions): string[] {
  return repositoryReferenceErrors(record.provenance.map(({ reference }, index) => ({ label: `${record.id}.provenance.${index}`, reference })), options);
}

export function validateEvidenceRepository(root: string, now = new Date().toISOString().slice(0, 10), options: { ci?: boolean; warn?: (message: string) => void } = {}): string[] {
  const errors: string[] = [];
  const applicabilityDirectory = join(root, 'website/src/content/applicability');
  const records: ApplicabilityRecord[] = [];
  for (const name of readdirSync(applicabilityDirectory).filter((name) => /\.ya?ml$/.test(name)).sort()) {
    try { records.push(applicabilityRecordSchema.parse(parseYaml(readFileSync(join(applicabilityDirectory, name), 'utf8')))); }
    catch (error) { errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`); }
  }
  const validRecordIds = new Set<string>();
  for (const record of records) {
    const evidencePath = resolve(root, record.evidence.path);
    errors.push(...systemRuleErrors({ publicName: record.environment.public_name, fallback: record.environment.fallback, operator: record.environment.operator, scheduler: record.scheduler.kind }).map((message) => `${record.id}: ${message}`));
    if (!existsSync(evidencePath)) { errors.push(`${record.id}: evidence path is missing: ${record.evidence.path}`); continue; }
    if (record.status === 'unvalidated') {
      if (sha256File(evidencePath) !== record.evidence.integrity) errors.push(`${record.id}: status evidence integrity mismatch`);
      continue;
    }
    if (basename(evidencePath) !== 'manifest.json') { errors.push(`${record.id}: ${record.status} status requires an immutable manifest.json`); continue; }
    const bundle = dirname(evidencePath);
    const report = validateEvidenceBundle(bundle);
    if (!report.valid) { errors.push(...report.errors.map((error) => `${record.id}: ${error}`)); continue; }
    const manifest = evidenceManifestSchema.parse(JSON.parse(readFileSync(evidencePath, 'utf8')));
    const applicabilityErrors = validateApplicabilityAgainstManifest(record, manifest, root, now);
    if (applicabilityErrors.length) errors.push(...applicabilityErrors); else validRecordIds.add(record.id);
  }
  for (const record of records) errors.push(...validateRelatedEvidence(record, root));
  for (const record of records) errors.push(...provenanceIntegrityErrors(record, { root, ...options }));
  errors.push(...supersessionErrors(records));
  return errors;
}