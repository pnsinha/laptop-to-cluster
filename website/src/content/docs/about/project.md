---
title: "About the Laptop-to-Cluster Guide"
description: "What this project is, who it serves, and what each milestone covers."
lastUpdated: 2026-12-03
l2c:
  lede: "What this project is, who it serves, and what each milestone covers."
---
<article>

## What this is

A public guide that helps scientific software practitioners translate multi-service Docker Compose stacks into scheduler-managed, rootless-container workflows on shared HPC. It is the output of the 2026 BSSw Fellowship, running April 2026 through April 2027.

## Who it is for

Practitioners adapting their own stack, educators teaching the model, and fellowship reviewers examining the published work. All content is public and requires no account.

## Milestone roadmap

| Milestone | Due | Focus | Status |
|---|---|---|---|
| [Milestone 1](/milestones/1/) | Jul 2026 | Foundation: project site and public repo, first two modules, baseline single-node workflow on Slurm + Apptainer | Delivered |
| [Milestone 2](/milestones/2/) | Dec 2026 | Portability: Slurm and PBS launch templates ([Module 4](/guide/slurm-and-pbs-templates/)), Apptainer and Charliecloud with their portability boundaries ([Module 5](/guide/apptainer-and-charliecloud/)), and community talks and posters | In progress |
| Milestone 3 | Mar 2027 | Training: reusable training packages, container-first Python guidance, and reusing one CPU software layer across GPU variants (layered install trees), moved from Milestone 2 | Planned |
| Milestone 4 | Apr 2027 | Release: adoption checklist, HPC Best Practices webinar, BSSw.io post, v1.0 tag | Planned |

Each milestone says what has actually been run and labels the rest. Milestone 2’s PBS template is Tested on ALCF Polaris, and Charliecloud with this workflow is Designed, not run. Milestone 1 is a single-node baseline; its [test record](/applicability/m1-baseline-anvil/) says where and when it ran. It does not claim one launch script runs unchanged at every center. Where a pattern has been tested on one system and not others, the module says which.

## Authority

The fellowship Statement of Work controls deliverables and dates. Official BSSw program material provides program context. Prior-fellow examples inform project-adopted practices but do not create program obligations.

</article>

<section class="reading-section related-pages" aria-labelledby="related">

## Related pages {#related}

- [Milestone 1](/milestones/1/)
- [Milestone 2](/milestones/2/)
- [Talks and papers](/about/talks-and-papers/)

</section>
