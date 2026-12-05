---
title: "Glossary"
description: "Definitions for the HPC and container terms used across the Laptop-to-Cluster guide."
lastUpdated: 2026-12-04
l2c:
  lede: "Definitions for the HPC and container terms used across the Laptop-to-Cluster guide."
---
<article>

<span id="ten-core-terms"></span>

## Core terms

Each entry starts in plain language. The "Compose" notes show what the idea replaces if you already know Docker Compose.

<dl>
<dt id="batch-scheduler"><strong>scheduler (batch scheduler)</strong></dt>
<dd>The program that decides who gets which part of a shared cluster, and when. Slurm and PBS are examples. On a laptop, you are the scheduler.</dd>
<dt id="login-node"><strong>login node</strong></dt>
<dd>The machine you sign in to on a cluster. You edit files and submit jobs there. Everyone signed in shares it, so heavy work does not run there.</dd>
<dt id="compute-node"><strong>compute node</strong></dt>
<dd>A machine the scheduler runs jobs on. You reach one only through a job: a batch job, or an interactive job that gives you a shell there. Its software can differ from the login node’s, so check commands such as <code>apptainer</code> on a compute node. <em>Compose:</em> the machine your containers run on; on a laptop, the laptop itself.</dd>
<dt id="allocation"><strong>allocation</strong></dt>
<dd>The share of the cluster, for a fixed amount of time, that the scheduler grants to your job. Everything you run happens inside it, and it ends when the time is up. <em>Compose:</em> the stretch between <code>docker compose up</code> and <code>down</code>.</dd>
<dt id="job-id"><strong>job id</strong></dt>
<dd>The number the scheduler gives a job when you submit it. Slurm prints it as <code>Submitted batch job 1234</code>; PBS prints an id such as <code>1234.server</code>. You use it to check on the job, cancel it, and find its output.</dd>
<dt id="job-step"><strong class="c-step">job step</strong></dt>
<dd>A program the scheduler launches and tracks inside your allocation. In Slurm, each <code>srun</code> command starts one. <em>Compose:</em> a service.</dd>
<dt id="coordinator"><strong>coordinator</strong></dt>
<dd>The one service that hands out work and collects results. It starts first, and no worker starts until the readiness gate has passed.</dd>
<dt id="worker"><strong>worker</strong></dt>
<dd>A program that asks the coordinator for tasks and sends back results. Workers start only after the readiness gate passes.</dd>
<dt id="readiness-gate"><strong class="c-gate">readiness gate</strong></dt>
<dd>A time-limited check that the coordinator gives the exact right answer before any worker starts. It proves the coordinator can serve. It does not prove that any result is right; that is verification. <em>Compose:</em> <code>healthcheck</code> plus <code>depends_on</code>.</dd>
<dt id="verification"><strong>verification</strong></dt>
<dd>Your check that every result is correct. Only a full pass writes the success marker (<code>result.json</code>). A job can pass the readiness gate and still produce wrong results; only verification catches that. It belongs to your application, so you replace it with your own definition of correct. <em>Compose:</em> no built-in equivalent; the Module 1 sketch uses a one-shot <code>verify</code> service. See also <a href="#verifier">verifier</a> and <a href="#success-marker">success marker</a>.</dd>
<dt id="job-scoped-scratch"><strong class="c-scratch">job-scoped scratch</strong></dt>
<dd>Temporary job storage: a private folder made for one job. Do not keep anything there that you need later. Whether and when it is cleared depends on your center. <em>Compose:</em> a named volume.</dd>
<dt id="loopback"><strong class="c-net">loopback</strong></dt>
<dd>Local-only access: the address (usually <code>127.0.0.1</code>) a machine uses to talk to itself. It keeps a service off the network, but other jobs on the same node can still reach it. <em>Compose:</em> replaces a published <code>ports</code> entry. Services in this pattern listen on it by default; reaching them from beyond the node needs access your center approves.</dd>
<dt id="ssh-tunnel"><strong class="c-net">SSH tunnel</strong></dt>
<dd>An approved, encrypted path from your own computer to a service on a compute node, if your center allows one. <em>Compose:</em> replaces a published port.</dd>
</dl>

## Evidence words

<dl>
<dt id="evidence-vocabulary"><strong>Tested, Shim-tested, Designed, not run</strong></dt>
<dd>Pages on this site use three words for how much proof stands behind a claim.
<ul>
<li><strong>Tested</strong>: it ran on a named cluster. The test record says which cluster and when.</li>
<li><strong>Shim-tested</strong>: it ran off-cluster, against test fixtures or local Docker, never on a cluster.</li>
<li><strong>Designed, not run</strong>: it follows the same pattern, but nobody has run it yet.</li>
</ul></dd>
</dl>

## More terms

### Scheduler and allocation

<dl>
<dt id="account"><strong>account</strong></dt>
<dd>The name your center charges your jobs to; some centers call it a project. You pass it when you submit: <code>--account</code> in Slurm, <code>-A</code> in PBS.</dd>
<dt id="job"><strong>job</strong></dt>
<dd>Submitted work that requests resources and runs inside an allocation until completion, cancellation, failure, or timeout.</dd>
<dt id="orchestration-boundary"><strong>orchestration boundary</strong></dt>
<dd>The system responsible for starting and connecting processes. Compose fills this role on a laptop; on HPC, the scheduler allocation and launch script fill it together.</dd>
<dt id="partition"><strong>partition (Slurm) or <span id="queue">queue</span> (PBS)</strong></dt>
<dd>The named group of nodes a job asks for. You pass it when you submit: <code>-p</code> or <code>--partition</code> in Slurm, <code>-q</code> in PBS.</dd>
<dt id="reclamation"><strong>reclamation</strong></dt>
<dd>The scheduler returning allocated resources to the cluster when a job ends or reaches its wall-time limit.</dd>
<dt id="terminal-state"><strong>terminal state</strong></dt>
<dd>The scheduler’s final classification of a job, such as <code>COMPLETED</code>, <code>FAILED</code>, <code>TIMEOUT</code>, or <code>CANCELLED</code>.</dd>
<dt id="wall-time"><strong>wall time</strong></dt>
<dd>The maximum duration requested for a job. The scheduler ends a job that reaches this limit.</dd>
</dl>

### Runtime and storage

<dl>
<dt id="bind"><strong>bind</strong></dt>
<dd>A host filesystem path mounted at a chosen path inside a container.</dd>
<dt id="fakeroot"><strong>fakeroot</strong></dt>
<dd>A program that makes commands believe they run as root, so that package installers work while an image is built. Apptainer may use the host’s copy when no extra user ids are set up for you.</dd>
<dt id="fuse"><strong>FUSE</strong></dt>
<dd>A way to mount a file system without administrator rights. Apptainer and Charliecloud can use it to mount an image file.</dd>
<dt id="immutable-image"><strong>immutable image</strong></dt>
<dd>A read-only container image, such as an Apptainer <code>.sif</code> file, replaced through a verified rebuild rather than edited during a run.</dd>
<dt id="module-load"><strong>module load</strong></dt>
<dd>A command that makes center-managed software available in the current environment.</dd>
<dt id="overlay"><strong>overlay (overlayfs)</strong></dt>
<dd>A writable layer over a read-only image: changes go into the layer, and the image stays as it was. overlayfs is the Linux kernel’s version; fuse-overlayfs is one built on FUSE.</dd>
<dt id="rootless-runtime"><strong>rootless runtime</strong></dt>
<dd>A container runtime, such as Apptainer or Charliecloud, that launches containers without a privileged daemon or root access.</dd>
<dt id="setuid-helper"><strong>setuid helper</strong></dt>
<dd>A program installed with administrator rights that any user may run, to do one privileged task, such as setting up extra user ids for a container.</dd>
<dt id="subuid-subgid"><strong><code>/etc/subuid</code> and <code>/etc/subgid</code></strong></dt>
<dd>The lists of extra user and group ids each user may use inside a container. An administrator writes them; the fullest rootless builds need them.</dd>
<dt id="user-namespace"><strong>user namespace</strong></dt>
<dd>A Linux kernel feature that lets an ordinary user set up a container without administrator rights. Both Apptainer and Charliecloud depend on it, and some systems keep it off until an administrator turns it on.</dd>
</dl>

### Workflow mechanics

<dl>
<dt id="checksum-sha-256"><strong>checksum (SHA-256)</strong></dt>
<dd>A short fingerprint of a file’s contents. If the file changes, so does the fingerprint, which is how the job knows the image and input match their recorded checksums.</dd>
<dt id="inert-input"><strong>inert input</strong></dt>
<dd>Input parsed as data rather than evaluated as code or shell commands.</dd>
<dt id="readiness-check"><strong>readiness check</strong></dt>
<dd>A test that confirms a service can perform its required operation before dependent work starts.</dd>
<dt id="semantic-readiness"><strong>semantic readiness</strong></dt>
<dd>A readiness check that verifies a correct service response rather than only an open port.</dd>
<dt id="success-marker"><strong>success marker</strong></dt>
<dd>The file that says a run succeeded. In the example it is <code>result.json</code>, and only the verifier writes it, after the results pass its checks.</dd>
<dt id="readiness-contract"><strong>readiness contract</strong></dt>
<dd>The specific response a service must produce before dependent work starts: the agreed meaning of “ready” that a readiness check enforces.</dd>
<dt id="verifier"><strong>verifier</strong></dt>
<dd>A program that compares workflow outputs against documented success criteria and writes the success marker only when they pass.</dd>
<dt id="workflow-package"><strong>workflow package</strong></dt>
<dd>The complete, release-pinned code that you download and submit, as opposed to the excerpts shown on the site for teaching.</dd>
<dt id="teaching-excerpt"><strong>teaching excerpt</strong></dt>
<dd>An annotated fragment of the workflow package shown on a page for explanation; it is not a replacement for the runnable source.</dd>
<dt id="applicability-record"><strong>applicability record</strong></dt>
<dd>A published record of where the workflow was tested: environment, scheduler, runtime, result, assumptions, and portability boundaries.</dd>
<dt id="release-pinned"><strong>release-pinned</strong></dt>
<dd>Referring to an immutable tagged release of the repository (such as <code>v0.1.0</code>) rather than a moving branch, so the cited code cannot drift.</dd>
<dt id="demonstrator-vs-template"><strong>demonstrator vs. template</strong></dt>
<dd>The two purposes of the reference workflow package: it demonstrates that the pattern runs (producing the test record), and it is a template you edit for your own application.</dd>
</dl>

</article>

<section class="reading-section related-pages" aria-labelledby="related">

## Related pages {#related}

- [The five-minute tour](/guide/tour/)
- [Scheduler as orchestrator](/guide/scheduler-as-orchestrator/)
- [Baseline pattern: single-node service + workers](/guide/baseline-single-node-pattern/)
- [Run the example](/start/)

</section>
