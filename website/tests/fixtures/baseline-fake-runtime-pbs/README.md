# Deterministic PBS baseline fake runtime

`run-scenario.sh` runs a spooled copy of `pbs/baseline.pbs` under bash with
`PBS_JOBID=4242.fakeserver`, `PBS_O_WORKDIR` and `TMPDIR` set. It links only the fake
Apptainer, process and checksum tools from `../baseline-fake-runtime` into a per-run
`bin` folder, never that fixture's pass-through `srun` or `scontrol`. Its own `bin`
comes first on `PATH`: a fake `qstat` that answers `--version`, and `srun` and
`scontrol` stubs that fail as a missing command does, as on a PBS node. It never starts
a container or a PBS server and cannot support a validated-environment claim.

Scenarios are those of the Slurm fixture plus `missing-pbs-jobid`, `invalid-pbs-jobid`
and `unknown-workflow-folder` (no `PBS_O_WORKDIR` and no `BSSW_WORKFLOW_ROOT`).
