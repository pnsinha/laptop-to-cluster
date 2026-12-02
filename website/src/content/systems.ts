/* The systems a test record can name, the scheduler each one runs, and what a finished job must
   look like for a run to count as tested. schema.ts (records), scripts/evidence.ts (bundles and
   record-run) and evidence.ts (public wording) all read this one table. */
import type { ResourceAcknowledgmentKey } from './resource-acknowledgments';

export const SCHEDULER_KINDS = ['slurm', 'pbs'] as const;
export type SchedulerKind = (typeof SCHEDULER_KINDS)[number];

export const OPERATORS = ['center', 'self-managed'] as const;
export type Operator = (typeof OPERATORS)[number];

export const SYSTEM_NAMES = [
  'Purdue Anvil', 'SDSC Expanse', 'ALCF Polaris', 'NCAR Derecho', 'NCAR Casper', 'Jetstream2 OpenPBS VM',
] as const;
export type SystemName = (typeof SYSTEM_NAMES)[number];

interface SystemRule {
  scheduler: SchedulerKind;
  operator: Operator;
  /** 'primary' and 'fallback' pin the fallback flag; null means the system is never a stand-in (fallback must be false). */
  role: 'primary' | 'fallback' | null;
  /** How public sentences name the system. Self-managed systems say so here. */
  where: string;
  /** A resource acknowledgment the provider requires for runs on the system. */
  requiredAcknowledgment?: ResourceAcknowledgmentKey;
}

export const SYSTEMS: Readonly<Record<SystemName, SystemRule>> = {
  'Purdue Anvil': { scheduler: 'slurm', operator: 'center', role: 'primary', where: 'Purdue Anvil', requiredAcknowledgment: 'access-anvil' },
  'SDSC Expanse': { scheduler: 'slurm', operator: 'center', role: 'fallback', where: 'SDSC Expanse' },
  'ALCF Polaris': { scheduler: 'pbs', operator: 'center', role: null, where: 'ALCF Polaris', requiredAcknowledgment: 'alcf' },
  'NCAR Derecho': { scheduler: 'pbs', operator: 'center', role: null, where: 'NCAR Derecho' },
  'NCAR Casper': { scheduler: 'pbs', operator: 'center', role: null, where: 'NCAR Casper' },
  'Jetstream2 OpenPBS VM': { scheduler: 'pbs', operator: 'self-managed', role: null, where: 'a self-managed OpenPBS VM (Jetstream2)', requiredAcknowledgment: 'access-jetstream2' },
};

/** How public text names the system: the center's name, or for a self-managed system a phrase that says so. */
export const systemWhere = (name: SystemName): string => SYSTEMS[name].where;

export const SCHEDULER_LABEL: Readonly<Record<SchedulerKind, string>> = { slurm: 'Slurm', pbs: 'PBS' };

/** What a finished job reports. Slurm: terminal state COMPLETED. PBS (PBS Pro and OpenPBS): job_state F (finished). */
export const SUCCESS_STATE: Readonly<Record<SchedulerKind, string>> = { slurm: 'COMPLETED', pbs: 'F' };

/** The scheduler's own state word for a run that ended. PBS reports F for every finished job, whatever its exit status. */
export const TERMINAL_STATE_HELP: Readonly<Record<SchedulerKind, string>> = {
  slurm: 'terminal state COMPLETED and exit code 0',
  pbs: 'a finished job (job_state F) and Exit_status 0',
};

/** True when the scheduler reports a successful run: Slurm COMPLETED with exit 0, or PBS job_state F with Exit_status 0. */
export function isSuccessfulRun(kind: SchedulerKind, terminalState: string, exitCode: number): boolean {
  return terminalState === SUCCESS_STATE[kind] && exitCode === 0;
}

/** Messages for a system, role, operator and scheduler that do not fit together. Empty when they do. */
export function systemRuleErrors(
  input: { publicName: SystemName; fallback: boolean; operator: Operator; scheduler: SchedulerKind },
): string[] {
  const rule = SYSTEMS[input.publicName];
  const errors: string[] = [];
  if (rule.role === 'primary' && input.fallback) errors.push(`${input.publicName} is the primary environment`);
  if (rule.role === 'fallback' && !input.fallback) errors.push(`${input.publicName} must be explicitly marked fallback`);
  if (rule.role === null && input.fallback) errors.push(`${input.publicName} is not a stand-in for the primary environment, so fallback must be false`);
  if (input.operator !== rule.operator) errors.push(`${input.publicName} is ${rule.operator === 'center' ? 'run by a center' : 'self-managed'}; set operator to ${rule.operator}`);
  if (input.scheduler !== rule.scheduler) errors.push(`${input.publicName} runs ${SCHEDULER_LABEL[rule.scheduler]}; set the scheduler to ${rule.scheduler}`);
  return errors;
}
