/** iOS verkleinert die Seite bei geöffneter Tastatur nicht. Deshalb die sichtbare Höhe selbst weitergeben. */
export function trackViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    if (vv.scale > 1.01) return; // Benutzer hat hineingezoomt
    document.documentElement.style.setProperty('--app-height', `${vv.height}px`);
    if (document.querySelector('.app-height')) window.scrollTo(0, 0);
  };
  vv.addEventListener('resize', update);
  update();
}
