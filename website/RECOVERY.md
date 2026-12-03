# Public artifact recovery

## Scope and ownership

This plan covers the canonical site, companion repository, immutable release assets, and the noncanonical Cloudflare Pages recovery deployment. Recovery is coordinated by project maintainer Parmanand Sinha at `parmanandsinha@gmail.com`.

## Unavailable-artifact notice

A notice must name the unavailable artifact, affected pages/workflows/releases, detection time, channel status, available archived or fallback location, and recovery contact. A fallback URL is temporary and must never replace the canonical origin in site metadata.

## Site outage

Block promotion when apex checks fail. Restore the current checksum-verified artifact or the previous known-good prebuilt artifact without rebuilding. If only custom-domain routing is impaired, publish the recorded `*.pages.dev` deployment as a temporary noncanonical endpoint while repairing routing.

## Repository or issue outage

Identify which source, workflow, release, or reporting functions are affected and link an archived immutable release when available. Reports move to the alternative email in `.github/SUPPORT.md`; security details remain private.

## Recovery evidence

Record artifact checksum, source commit/release, deployment identifier, outage scope, actions, validation probes, and resolution time. Recheck the canonical apex, representative deep route, repository visibility, issue channel, and fallback availability before closing the incident.

## Automated checksum-verified recovery

Run the manual `checksum-verified-recovery` workflow with the prior successful workflow run ID, full source commit, and confirmation phrase. Content recovery first checks the layout of the source commit: releases cut before the site moved into `website/` keep it at `site/dist/`, and newer ones at `website/dist/`. It then downloads the retained site directory, artifact manifest, deployment record, and current/previous recovery index; `scripts/rollback.mjs` rejects any checksum or identity mismatch before the same directory is sent through Pages Direct Upload. The recovery job contains no dependency installation, Astro command, build, output mutation, or tag rewrite.

Hostname recovery is a separate workflow mode. It validates `infrastructure/cloudflare/hostname-redirects.v1.json` and restores only the exact three permanent path/query-preserving Bulk Redirect entries under a production-recovery approval environment. It does not download or alter site content.

The deployment record’s direct `*.pages.dev` URL is the temporary noncanonical recovery endpoint while apex routing is repaired. It must remain available, retain apex canonical metadata, and remain absent from sitemap, feed, Open Graph, and public URL inventory output.

## Recovery horizon and the v0.1.0 identity

Retained release records and validated artifacts expire after 90 days, which is the repository cap; the workflows declare 90 so that they say what happens. Recovery from an artifact is therefore possible only inside that window.

| Release | Run | Commit | Recovery artifacts expire |
|---|---|---|---|
| v0.1.0 | publication.yml run 31160844556 | `ea4c7c275ae3187fff227b0524351d4cbbce0485` | expired; the run lists no artifacts as of 2026-11-05 |
| v0.2.0 | release.yml run 39504561028 (tag `v0.2.0`) | `826c29fdbd9ada2ef9c0de1d06eee610d4b06045` | 2027-01-18 |
| v0.2.1 | release.yml run 46791755950 (tag `v0.2.1`) | `7f90b29342eeaceb08c3d610614f73bf5afd66c3` | 2027-03-02 |
| v0.3.0 | release.yml run 47053385516 (tag `v0.3.0`) | `725d53adb949a9aa0e48a62494b3a017dcca4c27` | 2027-03-03 |
| v0.3.1 | release.yml run 47175356093 (tag `v0.3.1`) | `32e688f36ae76d6f52af4f0d8e186d8c6375df9e` | 2027-03-03 |

The v0.1.0 artifacts were not copied before they expired, so restoring v0.1.0 now means rebuilding it from the `v0.1.0` tag. The frozen `publication.yml` does not guard that rebuild, and the rebuilt output may not match the checksum recorded in `releases/recovery-index.json`.

Both artifacts of v0.2.0 and of v0.2.1 are attached to their GitHub Releases, so they outlive the 90-day window. Do the same for each new release on the day it deploys. For v0.2.1 (run 46791755950) it was:

```sh
gh run download 46791755950 --dir v0.2.1-artifacts
cd v0.2.1-artifacts && for d in */; do zip -qrX "${d%/}.zip" "$d"; done
shasum -a 256 *.zip > SHA256SUMS.txt
gh release create v0.2.1 --verify-tag --draft --title v0.2.1 --notes-file notes.md *.zip SHA256SUMS.txt
gh release edit v0.2.1 --draft=false
```

Create the release as a draft and check its files first: immutable releases are on, so publishing locks the files and the tag. The notes describe the two files and end with the acknowledgment and disclaimer from `website/src/content/acknowledgment.ts`. The steps to cut and approve a release are under "Releasing" in [`MAINTENANCE.md`](MAINTENANCE.md).

Settings the workflows cannot enforce:

- The `production`, `production-recovery` and `preview` environments each need a required reviewer. Create each one, with its reviewer, before the first run that uses it: GitHub creates a missing environment on first use, with no protection.
- The Cloudflare credentials belong in environment secrets, never in repository secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in all three environments, and `CLOUDFLARE_ZONE_ID` in `production`, where only the frozen `publication.yml` reads it. A job can then read them only after a reviewer approves it.
- `L2C_BOUNDARY_PATTERN` stays a repository secret, because every `ci` run needs it. If the repository moves to an organization, make it an organization secret shared only with this repository, so that only organization owners can change it, and delete the repository secret: a repository secret with the same name would take precedence.
