# Laptop to Cluster

A guide and runnable examples for moving a Docker Compose stack onto a Slurm cluster with Apptainer. The Slurm template was tested on Purdue Anvil. A PBS template is included: it is Shim-tested, and on a PBS cluster it is Designed, not run.

## What's here

- [`workflows/`](workflows/): run these.
- [`evidence/`](evidence/): the recorded runs that back the guide's claims.
- [`website/`](website/): the guide, live at [laptop-to-cluster.org](https://laptop-to-cluster.org).

## Quick start

```sh
git clone https://github.com/hpc-native/laptop-to-cluster.git
cd laptop-to-cluster/workflows/baseline-slurm-apptainer
```

Then follow that directory's README.

## Contributing

See [`.github/CONTRIBUTING.md`](.github/CONTRIBUTING.md).

## License

- Code is Apache-2.0 ([`LICENSE`](LICENSE)).
- Guide text, documentation and evidence write-ups are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts are under the SIL OFL 1.1; their licence files sit beside the fonts in `website/public/fonts/`.

## Acknowledgment

This work was supported by the Better Scientific Software Fellowship Program, a collaborative effort of the U.S. Department of Energy (DOE), Office of Advanced Scientific Research via ANL under Contract DE-AC02-06CH11357 and the National Nuclear Security Administration Advanced Simulation and Computing Program via LLNL under Contract DE-AC52-07NA27344; and by the National Science Foundation (NSF) via SHI under Grant No. 2435328.

Any opinions, findings, and conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the DOE or NSF.

This work used Anvil at Purdue University through an allocation from the Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support (ACCESS) program, which is supported by U.S. National Science Foundation grants #2138259, #2138286, #2138307, #2137603, and #2138296.

ACCESS and Purdue also ask for these citations:

- Timothy J. Boerner, Stephen Deems, Thomas R. Furlani, Shelley L. Knuth, and John Towns. 2023. ACCESS: Advancing Innovation: NSF’s Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support. “In Practice and Experience in Advanced Research Computing (PEARC ’23)”, July 23–27, 2023, Portland, OR, USA. ACM, New York, NY, USA, 4 pages. https://doi.org/10.1145/3569951.3597559.
- X. Carol Song, Preston Smith, Rajesh Kalyanam, Xiao Zhu, Eric Adams, Kevin Colby, Patrick Finnegan, Erik Gough, Elizabett Hillery, Rick Irvine, Amiya Maji, and Jason St. John. 2022. Anvil - System Architecture and Experiences from Deployment and Early User Operations. In Practice and Experience in Advanced Research Computing (PEARC '22). Association for Computing Machinery, New York, NY, USA, Article 23, 1–9. https://doi.org/10.1145/3491418.3530766
