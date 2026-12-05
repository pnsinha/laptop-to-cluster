import { describe, expect, it } from 'vitest';
import { keepHyphensTogether } from '../../plugins/code-line-breaks.mjs';

/* Inline code never breaks at a hyphen: a short code that has one does not wrap at all, and a long one
   wraps only after a space, "/", "=" or ",", with each hyphenated part, and each placeholder that holds
   a space, kept whole. Code blocks, code
   that already holds markup, and code with no hyphen are left as they are. */
describe('inline code line breaks', () => {
  it('keeps a short hyphenated code on one line, adding the class beside its other attributes', () => {
    expect(keepHyphensTogether('<p>Run <code translate="no">--cpus-per-task=4</code>.</p>'))
      .toBe('<p>Run <code translate="no" class="code-nobr">--cpus-per-task=4</code>.</p>');
    expect(keepHyphensTogether('<h2 id="x"><code class="id">BSSW-PREQ-SLURM</code></h2>'))
      .toBe('<h2 id="x"><code class="id code-nobr">BSSW-PREQ-SLURM</code></h2>');
  });

  it('lets a long code wrap only between its parts, keeping each hyphenated part whole', () => {
    expect(keepHyphensTogether('<code>workflows/baseline-slurm-apptainer/container/acquire.sh</code>'))
      .toBe('<code>workflows/<wbr><span class="code-nobr">baseline-slurm-apptainer/</span><wbr>container/<wbr>acquire.sh</code>');
    expect(keepHyphensTogether('<code>&lt;scratch root&gt;/bssw-&lt;job id&gt;/logs/diagnostic.log</code>'))
      .toBe('<code><span class="code-nobr">&lt;scratch root&gt;/</span><wbr><span class="code-nobr">bssw-&lt;job id&gt;/</span><wbr>logs/<wbr>diagnostic.log</code>');
  });

  it('never splits a placeholder', () => {
    expect(keepHyphensTogether('<code>sacct -j &lt;job id&gt; --format=JobID,State,Elapsed,Timelimit</code>'))
      .toBe('<code>sacct <span class="code-nobr">-j</span> <span class="code-nobr">&lt;job id&gt;</span> <span class="code-nobr">--format=</span><wbr>JobID,<wbr>State,<wbr>Elapsed,<wbr>Timelimit</code>');
  });

  it('leaves code blocks, code holding markup and code without a hyphen alone', () => {
    const untouched = ['<pre class="x"><code>a-b c-d</code></pre>', '<pre><code>git clone --branch x</code></pre>', '<code><span class="vt__part">--account=</span></code>', '<code>sha256:abc</code>'];
    for (const html of untouched) expect(keepHyphensTogether(html)).toBe(html);
  });

  it('puts back the two hyphens that smart punctuation turned into a dash at the start of a flag', () => {
    expect(keepHyphensTogether('<li>directives, <code translate="no">\u2013export</code> and <code>\u2013cleanenv</code></li>'))
      .toBe('<li>directives, <code translate="no" class="code-nobr">--export</code> and <code class="code-nobr">--cleanenv</code></li>');
    expect(keepHyphensTogether('<code>2026\u20132027</code>')).toBe('<code>2026\u20132027</code>');
  });

  it('changes no text', () => {
    const html = '<p><code>ch-run --unset-env=\'*\' --set-env --bind &lt;job folder&gt;:/work &lt;image&gt; -- &lt;command&gt;</code></p>';
    const text = (value: string) => value.replace(/<[^>]+>/g, '');
    expect(text(keepHyphensTogether(html))).toBe(text(html));
  });
});
