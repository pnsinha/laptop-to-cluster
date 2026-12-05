/* The three status labels, in order, each with the one definition the site uses for it. Only the
   glossary spells the definitions out, word for word, after the label and a colon; other pages use the
   labels and link to the glossary's entry. tests/built/status-labels.test.ts holds the glossary to this
   file and the other pages to the link. The home page carries no key (Parm, Dec 4, 2026). */
export interface StatusLabel { label: string; definition: string }

export const STATUS_LABELS: readonly StatusLabel[] = [
  { label: 'Tested', definition: 'it ran on a named cluster. The test record says which cluster and when.' },
  { label: 'Shim-tested', definition: 'it ran off-cluster, against test fixtures or local Docker, never on a cluster.' },
  { label: 'Designed, not run', definition: 'it follows the same pattern, but nobody has run it yet.' },
] as const;
