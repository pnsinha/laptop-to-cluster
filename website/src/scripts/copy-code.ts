/* A Copy button for each code block in page text. Optional: every block stays complete and
   selectable without this file, and browsers without the Clipboard API get no buttons. The button
   sits in a bar above the block, outside the box that scrolls sideways, so it never scrolls away.
   It copies the block's text without a trailing newline, so the last pasted line waits for Enter.
   One shared status line tells screen readers what happened. Blocks inside .not-content
   (the home-page crosswalk and the figures) have their own controls and get no button. */
const blocks = [...document.querySelectorAll<HTMLPreElement>('.sl-markdown-content pre')].filter((pre) => !pre.closest('.not-content'));
if (blocks.length && navigator.clipboard?.writeText) {
  const status = document.createElement('p');
  status.className = 'code-copy__status';
  status.setAttribute('role', 'status');
  document.body.append(status);
  const timers = new WeakMap<HTMLButtonElement, number>();
  for (const pre of blocks) {
    const wrap = document.createElement('div');
    wrap.className = 'code-copy';
    wrap.innerHTML = '<div class="code-copy__bar"><button type="button" class="code-copy__button">Copy</button></div>';
    pre.before(wrap);
    wrap.append(pre);
    const button = wrap.querySelector('button')!;
    button.addEventListener('click', async () => {
      const text = (pre.querySelector('code') ?? pre).textContent!.replace(/\n+$/, '');
      let said: string;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
        said = 'Copied to the clipboard';
      } catch {
        said = 'Could not copy. Select the text and copy it instead.';
      }
      // Clear first, so the same message is announced again on a second copy.
      status.textContent = '';
      window.setTimeout(() => { status.textContent = said; }, 100);
      clearTimeout(timers.get(button));
      timers.set(button, window.setTimeout(() => { button.textContent = 'Copy'; }, 2000));
    });
  }
}
