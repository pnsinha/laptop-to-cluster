/* Tabs for the home page crosswalk (src/components/Crosswalk.astro). Without this script the tab list
   stays hidden and the four idea panels stand one after another. With it, the tab list shows, each
   panel becomes a tab panel, and one panel shows at a time, starting with the first idea. Keys follow
   the tabs pattern: Left and Right move to the previous or next tab and show it, Home and End to the
   first or last. Only the selected tab is in the Tab order. */
const section = document.querySelector<HTMLElement>('.crosswalk');
const tablist = section?.querySelector<HTMLElement>('[role="tablist"]');
if (section && tablist) {
  const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls') ?? ''));
  if (panels.every((panel): panel is HTMLElement => panel !== null)) {
    for (const [index, panel] of panels.entries()) {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tabs[index].id);
    }
    const select = (chosen: number, focus: boolean) => {
      for (const [index, tab] of tabs.entries()) {
        const on = index === chosen;
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        panels[index].hidden = !on;
      }
      if (focus) tabs[chosen].focus();
    };
    tablist.hidden = false;
    select(0, false);
    tablist.addEventListener('click', ({ target }) => {
      const tab = (target as Element).closest<HTMLButtonElement>('[role="tab"]');
      if (tab) select(tabs.indexOf(tab), false);
    });
    tablist.addEventListener('keydown', (event) => {
      const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
      if (current < 0) return;
      const moves: Record<string, number> = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: tabs.length - 1 };
      if (!(event.key in moves)) return;
      event.preventDefault();
      select((moves[event.key] + tabs.length) % tabs.length, true);
    });
  }
}
