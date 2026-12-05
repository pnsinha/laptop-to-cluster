/* The three status labels, in order, each with the one definition the site uses for it. The pages
   that spell the labels out (the tour, the cheat sheet, Evaluate and adopt, the glossary, Module 3) use
   these definitions word for word, after the label and a colon; tests/built/status-labels.test.ts
   holds them to this file. The home page carries no key (Parm, Dec 4, 2026). */
export interface StatusLabel { label: string; definition: string }

export const STATUS_LABELS: readonly StatusLabel[] = [
  { label: 'Tested', definition: 'it ran on a named cluster. The test record says which cluster and when.' },
  { label: 'Shim-tested', definition: 'it ran off-cluster, against test fixtures or local Docker, never on a cluster.' },
  { label: 'Designed, not run', definition: 'it follows the same pattern, but nobody has run it yet.' },
] as const;
