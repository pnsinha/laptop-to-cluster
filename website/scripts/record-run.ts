import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { metadataFromPbsJob, parseQstatJson, recordRun, sanitizedPbsJobJson } from './evidence.js';

function option(name: string): string {
  const value = optionalOption(name);
  if (!value) throw new Error(`missing required option ${name}`);
  return value;
}
function optionalOption(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`);
  return value;
}

/* Slurm: the scheduler state, exit code and times come from the metadata file, as before.
   PBS: pass --qstat-json <file> (the output of `qstat -fx -F json <jobid>`, PBS Pro or OpenPBS);
   state, exit status and job ID come from it, and the bundle keeps a sanitized copy. */
let scratch: string | undefined;
try {
  const metadataPath = resolve(option('--metadata'));
  let metadata = JSON.parse(readFileSync(metadataPath, 'utf8'));
  let schedulerJob: string | undefined;
  const qstat = optionalOption('--qstat-json');
  if (qstat) {
    const text = readFileSync(resolve(qstat), 'utf8');
    const job = parseQstatJson(text, { jobId: optionalOption('--job-id'), utcOffset: optionalOption('--qstat-utc-offset') });
    metadata = metadataFromPbsJob(metadata, job);
    scratch = mkdtempSync(join(tmpdir(), 'record-run-'));
    schedulerJob = join(scratch, 'scheduler-job.json');
    writeFileSync(schedulerJob, sanitizedPbsJobJson(job, (JSON.parse(text) as { pbs_version?: string }).pbs_version));
  }
  const output = recordRun({
    metadata,
    runDirectory: resolve(option('--run-dir')),
    schedulerLog: resolve(option('--scheduler-log')),
    outputRoot: resolve(option('--output-root')),
    schedulerJob,
  });
  console.log(`Recorded immutable redacted evidence at ${output}`);
} catch (error) {
  console.error(`record-run: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
}
