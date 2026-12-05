/* The four ideas that change meaning between Compose and a cluster. Each keeps one colour and
   one shape across the site; the concept map, the crosswalk and the timeline read them from here.
   `note` is trusted, hand-authored HTML (text and glossary links only). */
export type ConceptKey = 'step' | 'gate' | 'scratch' | 'net';
/* `article` is what the home page's "<Compose idea> becomes <cluster form>" puts before the form, if anything. */
export interface Concept { key: ConceptKey; label: string; was: string; mark: '■' | '◆' | '▲' | '●'; note: string; article?: 'a' }

export const CONCEPTS: readonly Concept[] = [
  { key: 'step', label: 'Job step', was: 'a Compose service', mark: '■', article: 'a',
    note: 'A program the scheduler launches and tracks inside your allocation (a <a href="/about/glossary/#job-step">job step</a>).' },
  { key: 'gate', label: 'Readiness gate', was: 'healthcheck + depends_on', mark: '◆', article: 'a',
    note: 'A check that the coordinator can really serve before any worker starts (a <a href="/about/glossary/#readiness-gate">readiness gate</a>). It does not establish that results are correct.' },
  { key: 'scratch', label: 'Job-scoped scratch', was: 'a named volume', mark: '▲',
    note: 'Temporary job storage (<a href="/about/glossary/#job-scoped-scratch">job-scoped scratch</a>). The example’s cleanup never deletes it, but your center may: copy out what you need as soon as the job finishes.' },
  { key: 'net', label: 'Loopback', was: 'a published ports entry', mark: '●',
    note: 'Local-only access (<a href="/about/glossary/#loopback">loopback</a>). It is not an isolation boundary; access beyond the node requires center approval.' },
] as const;
