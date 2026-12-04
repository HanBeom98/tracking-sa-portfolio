// Mount the canonical replay UI once per page. Files never leave browser memory.
export function createReplayAppLoader(mount) {
  let app = null, preparing = null, stylesheet = null;

  function loadStylesheet(href) {
    return new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = href; link.media = 'not all';
      const timer = setTimeout(() => { link.remove(); reject(new Error('STYLE_TIMEOUT')); }, 10000);
      link.onload = () => { clearTimeout(timer); stylesheet = link; resolve(); };
      link.onerror = () => { clearTimeout(timer); link.remove(); reject(new Error('STYLE_LOAD_FAILED')); };
      document.head.append(link);
    });
  }

  async function prepare() {
    if (app) return app;
    if (preparing) return preparing;
    preparing = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/stats/sudden-attack/replay/', { signal: controller.signal, cache: 'no-cache' });
        if (!response.ok || new URL(response.url).origin !== location.origin) throw new Error('REPLAY_PAGE_UNAVAILABLE');
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const shell = html.querySelector('main.replay-shell');
        const css = [...html.querySelectorAll('link[rel="stylesheet"]')].find(link =>
          new URL(link.getAttribute('href'), response.url).pathname === '/stats/sudden-attack/replay/style.css');
        if (!shell?.querySelector('#replayFile') || !shell.querySelector('#replayComparison') || !css
          || shell.querySelector('script,iframe,object,embed')) throw new Error('REPLAY_PAGE_INVALID');
        const content = document.createElement('div');
        content.className = shell.className;
        content.inert = true;
        content.append(...Array.from(shell.childNodes));
        mount.replaceChildren(content);
        await loadStylesheet(new URL(css.getAttribute('href'), response.url).href);
        app = await import('../main.js?v=5472895589c6');
        content.inert = false;
        return app;
      } finally { clearTimeout(timer); }
    })().catch(error => {
      if (!app) { mount.replaceChildren(); stylesheet?.remove(); stylesheet = null; }
      throw error;
    }).finally(() => { preparing = null; });
    return preparing;
  }

  function setVisible(visible) {
    if (stylesheet) stylesheet.media = visible ? 'all' : 'not all';
    if (!visible) app?.pauseReplayPlayback();
  }
  return { prepare, setVisible };
}
