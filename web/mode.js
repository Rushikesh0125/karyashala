// Dark or light. Runs before the page is drawn, so the wrong one never flashes. Dark is the house style.
(() => {
  const root = document.documentElement;
  const saved = () => { try { return localStorage.getItem('mode'); } catch { return null; } };
  const icon = {
    light: '<circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.500v2.600M12 18.900v2.600M2.500 12h2.600M18.900 12h2.600M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    dark: '<path d="M20 14.500A8.300 8.300 0 0 1 9.500 4a8.300 8.300 0 1 0 10.500 10.500z" fill="currentColor"/>',
  };
  let button;
  const set = (mode) => {
    root.dataset.mode = mode;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'light' ? '#ffffff' : '#121214');
    if (!button) return;
    const other = mode === 'light' ? 'dark' : 'light';
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon[other]}</svg>`;
    button.ariaLabel = button.title = `Switch to ${other}`;
  };
  set(saved() === 'light' ? 'light' : 'dark');
  addEventListener('DOMContentLoaded', () => {
    button = document.createElement('button');
    button.id = 'mode';
    button.type = 'button';
    button.onclick = () => {
      const next = root.dataset.mode === 'light' ? 'dark' : 'light';
      try { localStorage.setItem('mode', next); } catch { /* private window: it lasts until the page closes */ }
      set(next);
    };
    document.querySelector('#nav .barend').append(button);
    set(root.dataset.mode);
  });
  addEventListener('storage', (e) => { if (e.key === 'mode') set(e.newValue === 'light' ? 'light' : 'dark'); }); // other open tabs follow
})();
