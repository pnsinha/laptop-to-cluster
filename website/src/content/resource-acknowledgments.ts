/* Acknowledgments that a computing resource's organizations ask for (the program that allocated the time,
   and the center that runs the system), kept apart from the Better Scientific Software Fellowship
   acknowledgment (acknowledgment.ts), which they never join or modify. A test record on a system that
   needs one must carry its key (systems.ts, requiredAcknowledgment); the record page prints it in its own
   section, and the attribution page lists each one a record uses. Each text is the organization's own
   wording, copied from its policy page. Never retype or paraphrase it. The one change the project makes
   is to leave out allocation numbers (project decision, 2026-11-30); the entry's `note` says so. */

/** A publication the provider asks users to cite, exactly as the provider prints it. The comment above
    each text names the page that asks for it. */
export interface ResourceCitation {
  readonly text: string;
  /** The DOI link inside the text, which the site makes clickable. */
  readonly url: string;
}

/** A page the wording comes from, linked by its own title. */
export interface ResourceSource {
  readonly title: string;
  readonly url: string;
}

export interface ResourceAcknowledgment {
  readonly heading: string;
  readonly text: string;
  /** Who requires the text and the citations, and how the text differs from theirs. Printed under the text. */
  readonly note: string;
  readonly citations: readonly ResourceCitation[];
  /** Printed above the citations, naming who asks for them. Needed when there are citations. */
  readonly citationsIntro?: string;
  readonly sources: readonly ResourceSource[];
}

/* ALCF Acknowledgement Policy, section "Non-INCITE, Non-ALCC ALCF Acknowledgement" (for Director's
   Discretionary, Early Science Program and other allocations outside INCITE and ALCC):
   https://docs.alcf.anl.gov/policies/alcf-acknowledgement-policy/ (page last updated 2025-11-11,
   read 2026-11-29). ALCF's own copy of the policy is https://www.alcf.anl.gov/user-guides/alcf-acknowledgement-policy
   (it refused automated fetches). INCITE and ALCC allocations use different wording; do not use this
   text for them. */
export const ALCF_ACKNOWLEDGMENT =
  'This research used resources of the Argonne Leadership Computing Facility, which is a U.S. Department of Energy Office of Science User Facility operated under contract DE-AC02-06CH11357.';

/* "Acknowledging and Citing ACCESS", https://access-ci.org/about/acknowledging-access/ (modified 2026-08-03,
   read 2026-11-30). Under "Acknowledge the contribution of individual resource providers and cite this
   publication:" it gives this template and the citation below. An older copy on support.access-ci.org
   reads "National Science Foundation" without "U.S."; the page above is the current one. */
export const ACCESS_ACKNOWLEDGMENT_TEMPLATE =
  'This work used [resource-name] at [resource provider] through allocation [allocation number] from the Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support (ACCESS) program, which is supported by U.S. National Science Foundation grants #2138259, #2138286, #2138307, #2137603, and #2138296.';

/* The template for Anvil at Purdue University. "through allocation [allocation number]" reads "through an
   allocation", because the site leaves out the allocation number; every other character is ACCESS's. */
export const ACCESS_ANVIL_ACKNOWLEDGMENT =
  'This work used Anvil at Purdue University through an allocation from the Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support (ACCESS) program, which is supported by U.S. National Science Foundation grants #2138259, #2138286, #2138307, #2137603, and #2138296.';

/* The publication the same ACCESS page asks users to cite, as printed there (curly quotes, en dash, and a
   period after the DOI). */
export const ACCESS_CITATION =
  'Timothy J. Boerner, Stephen Deems, Thomas R. Furlani, Shelley L. Knuth, and John Towns. 2023. ACCESS: Advancing Innovation: NSF’s Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support. “In Practice and Experience in Advanced Research Computing (PEARC ’23)”, July 23–27, 2023, Portland, OR, USA. ACM, New York, NY, USA, 4 pages. https://doi.org/10.1145/3569951.3597559.';

/* Purdue's "How to Cite Anvil", https://www.rcac.purdue.edu/anvil#citation (the Anvil user guide FAQ,
   https://docs.rcac.purdue.edu/userguides/anvil/faqs/#how-to-cite-anvil, prints the same text; read
   2026-11-30): "To acknowledge the use of Anvil for papers, presentations, or other publications, please use
   the following citation". Purdue gives no acknowledgment sentence of its own for ACCESS allocations. */
export const ANVIL_CITATION =
  "X. Carol Song, Preston Smith, Rajesh Kalyanam, Xiao Zhu, Eric Adams, Kevin Colby, Patrick Finnegan, Erik Gough, Elizabett Hillery, Rick Irvine, Amiya Maji, and Jason St. John. 2022. Anvil - System Architecture and Experiences from Deployment and Early User Operations. In Practice and Experience in Advanced Research Computing (PEARC '22). Association for Computing Machinery, New York, NY, USA, Article 23, 1–9. https://doi.org/10.1145/3491418.3530766";

/* The template for Jetstream2 at Indiana University, made the same way as Anvil's: "through allocation
   [allocation number]" reads "through an allocation", every other character is ACCESS's. */
export const ACCESS_JETSTREAM2_ACKNOWLEDGMENT =
  'This work used Jetstream2 at Indiana University through an allocation from the Advanced Cyberinfrastructure Coordination Ecosystem: Services & Support (ACCESS) program, which is supported by U.S. National Science Foundation grants #2138259, #2138286, #2138307, #2137603, and #2138296.';

/* The Jetstream2 paper, as printed under "Jetstream2" on "Research: Jetstream2: Indiana University"
   (the page's <title>), https://jetstream-cloud.org/research/index.html#cite-jetstream, section "How to cite
   Jetstream, Jetstream2, and related services" (read 2026-11-30): "please cite them as indicated on this page".
   The page links the DOI through dl.acm.org, and the text keeps that link. The same page also asks for the
   ACCESS paper (ACCESS_CITATION above) and prints an older copy of the ACCESS sentence, with "National
   Science Foundation" and no final period; ACCESS's own page is the current one. */
export const JETSTREAM2_CITATION =
  'David Y. Hancock, Jeremy Fischer, John Michael Lowe, Winona Snapp-Childs, Marlon Pierce, Suresh Marru, J. Eric Coulter, Matthew Vaughn, Brian Beck, Nirav Merchant, Edwin Skidmore, and Gwen Jacobs. 2021. “Jetstream2: Accelerating cloud computing via Jetstream.” In Practice and Experience in Advanced Research Computing (PEARC ’21). Association for Computing Machinery, New York, NY, USA, Article 11, 1–8. DOI: https://dl.acm.org/doi/10.1145/3437359.3465565';

const ACKNOWLEDGMENTS = {
  alcf: {
    heading: 'Argonne Leadership Computing Facility acknowledgment',
    text: ALCF_ACKNOWLEDGMENT,
    note: 'ALCF requires this sentence.',
    citations: [],
    sources: [{ title: 'ALCF Acknowledgement Policy', url: 'https://docs.alcf.anl.gov/policies/alcf-acknowledgement-policy/' }],
  },
  'access-anvil': {
    heading: 'ACCESS acknowledgment for Purdue Anvil',
    text: ACCESS_ANVIL_ACKNOWLEDGMENT,
    note: 'ACCESS, which allocated the time, requires this sentence and a citation of its paper; Purdue asks for a citation of its Anvil paper. The sentence is ACCESS’s, with the allocation number left out.',
    citations: [
      { text: ACCESS_CITATION, url: 'https://doi.org/10.1145/3569951.3597559' },
      { text: ANVIL_CITATION, url: 'https://doi.org/10.1145/3491418.3530766' },
    ],
    citationsIntro: 'ACCESS and Purdue also ask for these citations:',
    sources: [
      { title: 'Acknowledging and Citing ACCESS', url: 'https://access-ci.org/about/acknowledging-access/' },
      { title: 'How to Cite Anvil', url: 'https://www.rcac.purdue.edu/anvil#citation' },
    ],
  },
  'access-jetstream2': {
    heading: 'ACCESS acknowledgment for Jetstream2',
    text: ACCESS_JETSTREAM2_ACKNOWLEDGMENT,
    note: 'ACCESS, which allocated the time, requires this sentence and a citation of its paper; Jetstream2 asks for a citation of its own paper as well. The sentence is ACCESS’s, with the allocation number left out.',
    citations: [
      { text: ACCESS_CITATION, url: 'https://doi.org/10.1145/3569951.3597559' },
      { text: JETSTREAM2_CITATION, url: 'https://dl.acm.org/doi/10.1145/3437359.3465565' },
    ],
    citationsIntro: 'ACCESS and Jetstream2 also ask for these citations:',
    sources: [
      { title: 'Acknowledging and Citing ACCESS', url: 'https://access-ci.org/about/acknowledging-access/' },
      { title: 'How to cite Jetstream, Jetstream2, and related services', url: 'https://jetstream-cloud.org/research/index.html#cite-jetstream' },
    ],
  },
} satisfies Record<string, ResourceAcknowledgment>;

export type ResourceAcknowledgmentKey = keyof typeof ACKNOWLEDGMENTS;
export const RESOURCE_ACKNOWLEDGMENTS: Readonly<Record<ResourceAcknowledgmentKey, ResourceAcknowledgment>> = ACKNOWLEDGMENTS;
/** The keys a record may name, for the record schema. */
export const RESOURCE_ACKNOWLEDGMENT_KEYS = Object.keys(ACKNOWLEDGMENTS) as [ResourceAcknowledgmentKey, ...ResourceAcknowledgmentKey[]];
