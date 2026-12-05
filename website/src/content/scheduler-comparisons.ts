/* Task-by-task comparisons of Slurm and PBS, shown by components/SchedulerComparison.astro: Module 4's
   crosswalk and the scheduler values on Run the example. In a note, `backticks` mark code and
   [text](href) marks a link. A command with several lines lists them in order. The directives quoted
   here are checked against slurm/baseline.sbatch and pbs/baseline.pbs in
   tests/unit/scheduler-comparisons.test.ts. */
export interface SchedulerCell {
  /** A command, directive or variable, one string per line. */
  code?: string | readonly string[];
  /** A plain sentence or two under the code. */
  note?: string;
}

export interface SchedulerRow {
  task: string;
  /** What the task or value is, shown under its name. */
  about?: string;
  slurm: SchedulerCell;
  pbs: SchedulerCell;
}

/* Module 4: how the example job does one thing under each scheduler. The Slurm forms come from the
   Slurm manual pages and the PBS forms from the PBS Professional 2022.1 guides (Module 4, Sources and
   scope). */
export const SLURM_PBS_CROSSWALK: readonly SchedulerRow[] = [
  {
    task: 'Ask for one node and four CPUs',
    slurm: { code: ['#SBATCH --nodes=1', '#SBATCH --ntasks=1', '#SBATCH --cpus-per-task=4'] },
    pbs: { code: '#PBS -l select=1:ncpus=4', note: 'One chunk (a set of resources taken from one host) with four CPUs.' },
  },
  {
    task: 'Set the wall time',
    slurm: { code: '#SBATCH --time=00:10:00' },
    pbs: { code: '#PBS -l walltime=00:10:00' },
  },
  {
    task: 'Name the account and the queue',
    slurm: { code: 'sbatch --account=<account> --partition=<partition>' },
    pbs: { code: 'qsub -A <account> -q <queue>' },
  },
  {
    task: 'Pass settings to the job',
    slurm: { code: 'sbatch --export=ALL,NAME=value', note: '`ALL` is the default: your whole environment goes with the job.' },
    pbs: { code: 'qsub -v NAME=value', note: 'Adds variables. `-V` sends your whole environment; by default only some of it goes with the job.' },
  },
  {
    task: 'Read the job id',
    slurm: { code: 'SLURM_JOB_ID', note: 'A number, such as `1234`.' },
    pbs: { code: 'PBS_JOBID', note: 'Such as `1234.server`, or `1234[5].server` for one subjob of a job array (one submission that runs many copies of a job).' },
  },
  {
    task: 'Find the folder you submitted from',
    slurm: { code: 'SLURM_SUBMIT_DIR' },
    pbs: { code: 'PBS_O_WORKDIR', note: 'The script itself starts in your home folder.' },
  },
  {
    task: 'Get job scratch',
    slurm: { note: 'Depends on the center. The template uses `BSSW_SCRATCH_ROOT`, then `SLURM_TMPDIR` if your center sets it, then `TMPDIR`, then `/tmp`.' },
    pbs: { note: 'PBS Professional makes a temporary folder for each job, sets `TMPDIR` to it and deletes it when the job finishes. The template uses `BSSW_SCRATCH_ROOT`, then `TMPDIR`, then `/tmp`.' },
  },
  {
    task: 'Start each service',
    slurm: { code: 'srun --exclusive --nodes=1 --ntasks=1 --cpus-per-task=1', note: 'A [job step](/about/glossary/#job-step), which gives the step one CPU of its own.' },
    pbs: { code: 'apptainer exec ... &', note: 'An ordinary background process. All the services share the job’s CPUs.' },
  },
  {
    task: 'Collect the output',
    slurm: { code: '#SBATCH --output=slurm-%j.out', note: 'Writes `slurm-<job id>.out` in the folder you submitted from.' },
    pbs: { code: '#PBS -j oe', note: 'Joins output and error into one file. When the job finishes, PBS copies `bssw-baseline.o<number>` to the folder you submitted from.' },
  },
  {
    task: 'Check status',
    slurm: { code: ['squeue --me', 'sacct -j <job id> --format=JobID,State,ExitCode'], note: 'The first while the job waits or runs, the second afterwards.' },
    pbs: { code: ['qstat <job id>', 'qstat -x -f <job id>'], note: 'The first while the job waits or runs, the second afterwards, if your center keeps job history. A finished job shows `job_state = F` and its `Exit_status`.' },
  },
  {
    task: 'Cancel',
    slurm: { code: 'scancel <job id>' },
    pbs: { code: 'qdel <job id>' },
  },
  {
    task: 'Stop at the wall-time limit',
    slurm: { note: 'Each task of each job step gets SIGTERM (a request to stop, which the script catches to clean up), then SIGKILL (an immediate stop that cannot be caught) after `KillWait`, a center setting that is 30 seconds by default. `--signal` can ask for a warning first; by default there is none.' },
    pbs: { note: 'Every process in the job gets SIGTERM, unless the center runs its own termination script. The script keeps running and cleans up; SIGKILL follows once the queue’s `kill_delay` has passed, 10 seconds by default. PBS can notice the limit a minute or two late. By default there is no warning signal.' },
  },
];

/* Run the example: the values the scheduler needs, and how to find each one under each scheduler. The
   PBS commands for finding them, and the PBS memory form, come from the PBS Professional
   documentation; the page says they are Designed, not run. */
export const SCHEDULER_VALUES: readonly SchedulerRow[] = [
  {
    task: 'Account or project',
    about: 'The name your center charges your jobs to (see [account](/about/glossary/#account)).',
    slurm: { code: 'sacctmgr show associations user=$USER format=Account,Partition', note: 'Or your center’s account page.' },
    pbs: { note: 'Your center’s documentation says which account to use. You pass it with `qsub -A`.' },
  },
  {
    task: 'Partition or queue',
    about: 'The group of nodes your job runs on (see [partition](/about/glossary/#partition)).',
    slurm: { code: 'sinfo -s', note: 'Lists the partitions. Your center’s guide says which ones you may use.' },
    pbs: { code: ['qstat -Q', 'pbsnodes -a'], note: 'The first lists queues, the second nodes.' },
  },
  {
    task: 'Wall time',
    about: 'The longest the job may run.',
    slurm: { code: 'scontrol show partition <name>', note: 'Shows the partition’s limit. The script asks for 10 minutes (`#SBATCH --time=00:10:00`).' },
    pbs: { code: 'qstat -Qf <queue>', note: 'Shows the queue’s limits. The template asks for 10 minutes (`#PBS -l walltime=00:10:00`).' },
  },
  {
    task: 'CPUs and memory',
    about: 'What the job asks for on its one node.',
    slurm: { code: '#SBATCH --mem=<size>', note: 'Add this if your center requires a memory request. The script asks for 4 CPUs (`--cpus-per-task=4`) and sets no memory, so your partition’s default applies.' },
    pbs: { code: '#PBS -l select=1:ncpus=4:mem=<size>', note: 'Use this form if your center requires a memory request. The template asks for 4 CPUs and sets no memory, so your queue’s default applies.' },
  },
];
