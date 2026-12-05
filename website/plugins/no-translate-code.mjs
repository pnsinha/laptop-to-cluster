import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { keepHyphensTogether } from './code-line-breaks.mjs';

/* Commands, file names and BSSW IDs must reach the reader exactly as written, and a reader copies
   them with the Copy button. So every <pre> and <code> in the built pages says translate="no", and
   a browser's page translation leaves them alone. The same pass keeps inline code from breaking at
   its hyphens (code-line-breaks.mjs). Run after the build, so it also covers code that components
   render. */
const filesUnder = (directory) => readdirSync(directory).flatMap((name) => {
  const path = `${directory}/${name}`;
  return statSync(path).isDirectory() ? filesUnder(path) : [path];
});

export const markCodeNoTranslate = (html) => html.replace(/<(pre|code)(?=[\s>])([^>]*)>/g, (tag, name, attributes) =>
  (/\stranslate=/.test(attributes) ? tag : `<${name} translate="no"${attributes}>`));

export default function noTranslateCode() {
  return { name: 'no-translate-code', hooks: { 'astro:build:done': ({ dir }) => {
    for (const file of filesUnder(fileURLToPath(dir)).filter((path) => path.endsWith('.html'))) {
      const content = readFileSync(file, 'utf8');
      const transformed = keepHyphensTogether(markCodeNoTranslate(content));
      if (transformed !== content) writeFileSync(file, transformed);
    }
  } } };
}
