/* The four ideas that change meaning between Compose and a cluster. Each keeps one colour and
   one shape across the site; the concept map, the crosswalk and the timeline read them from here.
   `was` is the Compose idea and `label` the cluster form, written as "<was> → <label>"; `glossary`
   is the form's glossary entry, which its colored label links to; `note` is one plain sentence or two. */
export type ConceptKey = 'step' | 'gate' | 'scratch' | 'net';
export interface Concept { key: ConceptKey; label: string; was: string; mark: '■' | '◆' | '▲' | '●'; glossary: string; note: string }

export const CONCEPTS: readonly Concept[] = [
  { key: 'step', label: 'Job step', was: 'Compose service', mark: '■', glossary: '/about/glossary/#job-step',
    note: 'A program the scheduler launches and tracks inside your allocation.' },
  { key: 'gate', label: 'Readiness gate', was: 'healthcheck + depends_on', mark: '◆', glossary: '/about/glossary/#readiness-gate',
    note: 'A check that the coordinator can really serve before any worker starts. It does not establish that results are correct.' },
  { key: 'scratch', label: 'Job-scoped scratch', was: 'Named volume', mark: '▲', glossary: '/about/glossary/#job-scoped-scratch',
    note: 'Temporary job storage. The example’s cleanup never deletes it, but your center may: copy out what you need as soon as the job finishes.' },
  { key: 'net', label: 'Loopback', was: 'Published port', mark: '●', glossary: '/about/glossary/#loopback',
    note: 'Local-only access. It is not an isolation boundary; access beyond the node requires center approval.' },
] as const;
