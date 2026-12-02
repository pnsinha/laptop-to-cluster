#!/usr/bin/env bash
set -uo pipefail
SCENARIO=${1:?scenario is required}
FIXTURE_DIR=$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
SLURM_FIXTURE_DIR=$(CDPATH= cd -- "${FIXTURE_DIR}/../baseline-fake-runtime" && pwd)
REPOSITORY_ROOT=$(CDPATH= cd -- "${FIXTURE_DIR}/../../../.." && pwd)
WORKFLOW_ROOT=$REPOSITORY_ROOT/workflows/baseline-slurm-apptainer
OUTPUT_ROOT=${2:-$(mktemp -d "${TMPDIR:-/tmp}/bssw-fixture-pbs.XXXXXX")}
mkdir -p "$OUTPUT_ROOT/scratch" "$OUTPUT_ROOT/spool"
printf 'fixture image: no container execution\n' > "$OUTPUT_ROOT/baseline.sif"
cp "$WORKFLOW_ROOT/inputs/tasks.json" "$OUTPUT_ROOT/input.json"
if [[ "$SCENARIO" == invalid-input ]]; then
  printf '{"schemaVersion":1,"tasks":[]}\n' > "$OUTPUT_ROOT/input.json"
fi
"$SLURM_FIXTURE_DIR/bin/fixture-sha256" "$OUTPUT_ROOT/input.json" > "$OUTPUT_ROOT/input.sha256"
"$SLURM_FIXTURE_DIR/bin/fixture-sha256" "$OUTPUT_ROOT/baseline.sif" > "$OUTPUT_ROOT/image.sha256"
if [[ "$SCENARIO" == checksum-mismatch ]]; then
  printf '%064d  input.json\n' 0 > "$OUTPUT_ROOT/input.sha256"
fi
# PBS runs a spooled copy of the script, not the file in the repository.
cp "$WORKFLOW_ROOT/pbs/baseline.pbs" "$OUTPUT_ROOT/spool/job.SC"
# A PBS node has no Slurm. PATH gets this fixture's tools first (a fake qstat, and srun
# and scontrol stubs that fail as a missing command does), then only the fake Apptainer,
# kill and checksum tools of the Slurm fixture, never its pass-through srun or scontrol.
mkdir -p "$OUTPUT_ROOT/bin"
for tool in apptainer fake-kill fixture-sha256; do
  ln -s "$SLURM_FIXTURE_DIR/bin/$tool" "$OUTPUT_ROOT/bin/$tool"
done
export PATH="$FIXTURE_DIR/bin:$OUTPUT_ROOT/bin:$PATH"
case "$SCENARIO" in
  missing-pbs-jobid) unset PBS_JOBID ;;
  invalid-pbs-jobid) export PBS_JOBID='not-a-job' ;;
  *) export PBS_JOBID=4242.fakeserver ;;
esac
# unknown-workflow-folder: neither PBS_O_WORKDIR nor BSSW_WORKFLOW_ROOT is set, so the script
# cannot derive EXPECTED_PATH and must stop with a named error instead of guessing a path.
if [[ "$SCENARIO" == unknown-workflow-folder ]]; then
  unset PBS_O_WORKDIR
else
  export PBS_O_WORKDIR="$WORKFLOW_ROOT"
fi
export TMPDIR="$OUTPUT_ROOT/scratch"
export BSSW_APPTAINER_CMD=apptainer
export BSSW_PBS_VERSION_CMD=qstat
export BSSW_KILL_CMD="$SLURM_FIXTURE_DIR/bin/fake-kill"
export BSSW_SHA256_CMD="$SLURM_FIXTURE_DIR/bin/fixture-sha256"
export BSSW_APP_ROOT="$WORKFLOW_ROOT/bin"
export BSSW_FAKE_RUNTIME_DIR="$OUTPUT_ROOT/scratch/bssw-4242.fakeserver"
export BSSW_FIXTURE_SCENARIO="$SCENARIO"
export BSSW_FIXTURE_SECRET=SECRET_FIXTURE_VALUE
export IMAGE_PATH="$OUTPUT_ROOT/baseline.sif"
export IMAGE_SHA256_FILE="$OUTPUT_ROOT/image.sha256"
export INPUT_PATH="$OUTPUT_ROOT/input.json"
export INPUT_SHA256_FILE="$OUTPUT_ROOT/input.sha256"
# EXPECTED_PATH is left unset on purpose: the script derives it from PBS_O_WORKDIR.
unset EXPECTED_PATH BSSW_WORKFLOW_ROOT BSSW_SCRATCH_ROOT
export WORKER_COUNT=2 TASK_COUNT=4 READINESS_TIMEOUT=3 CLEANUP_TIMEOUT=1
bash "$OUTPUT_ROOT/spool/job.SC"
status=$?
printf 'FIXTURE_RUNTIME=%s\n' "$BSSW_FAKE_RUNTIME_DIR"
exit "$status"
