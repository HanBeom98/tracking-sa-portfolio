export function createPublicReplayEntry({ resultsShell, profileSection, resultNavigation, resultContent, sharePanel }) {
  const workspace = document.getElementById('searchReplayWorkspace');
  if (!workspace) return null;
  const mount = workspace.querySelector('[data-search-replay-mount]');
  const heading = workspace.querySelector('[data-search-replay-title]');
  const scope = workspace.querySelector('[data-search-replay-scope]');
  const status = workspace.querySelector('[data-search-replay-status]');
  const close = workspace.querySelector('[data-search-replay-close]');
  const modes = workspace.querySelector('[data-search-replay-modes]');
  const officialButton = workspace.querySelector('[data-search-replay-official]');
  const analysisButton = workspace.querySelector('[data-search-replay-analysis]');
  const downloadButton = workspace.querySelector('[data-search-replay-download]');
  const downloadHint = workspace.querySelector('[data-search-replay-download-hint]');
  const fileInput = workspace.querySelector('[data-search-replay-file]');
  const officialPanel = workspace.querySelector('[data-search-replay-official-panel]');
  const officialLink = workspace.querySelector('[data-search-replay-official-link]');
  const frameMount = workspace.querySelector('[data-search-replay-frame]');
  const resultMount = workspace.querySelector('[data-search-replay-result]');
  let disposeResult = null;
  let loader = null, loaderPromise = null, revision = 0, returnState = null;
  let selectedContext = null, selectedUrl = null, analysisContext = null;
  let pendingFilePick = null;

  async function prepare() {
    loaderPromise ??= import('../../replay/ui/replay-app-loader.js?v=090661e91c06').then(({ createReplayAppLoader }) => {
      loader = createReplayAppLoader(mount);
      return loader;
    }).catch(error => { loaderPromise = null; throw error; });
    return (await loaderPromise).prepare();
  }

  function restore({ focus = false } = {}) {
    revision++;
    pendingFilePick = null;
    if (fileInput) fileInput.value = '';
    setDownloadView(false);
    if (downloadButton) downloadButton.hidden = true;
    loader?.setVisible(false);
    frameMount.replaceChildren();
    disposeResult?.();
    disposeResult = null;
    resultMount?.replaceChildren();
    if (resultMount) resultMount.hidden = true;
    delete workspace.dataset.replayView;
    selectedContext = null;
    selectedUrl = null;
    analysisContext = null;
    officialLink.removeAttribute('href');
    workspace.hidden = true;
    workspace.setAttribute('aria-busy', 'false');
    resultsShell.classList.remove('sa-results-replay');
    const state = returnState;
    returnState = null;
    if (!state) return;
    document.title = state.title;
    profileSection.classList.toggle('hidden', state.profileHidden);
    if (resultNavigation) resultNavigation.hidden = state.navigationHidden;
    if (resultContent) resultContent.hidden = state.contentHidden;
    sharePanel?.classList.toggle('hidden', state.shareHidden);
    if (focus) {
      state.trigger?.isConnected && state.trigger.focus({ preventScroll: true });
      window.scrollTo({ top: state.scrollY, behavior: 'instant' });
    }
  }

  function setDownloadView(open) {
    analysisButton.textContent = open ? '받은 JSON 분석하기' : 'JSON 상세 분석';
    if (downloadButton) {
      downloadButton.setAttribute('aria-expanded', String(open));
      downloadButton.textContent = open ? '맵으로 돌아가기' : 'JSON 받기';
    }
    if (downloadHint) downloadHint.hidden = !open;
    frameMount.setAttribute('aria-label', open ? '공식 리플레이 파일 다운로드' : '공식 경기 재생');
    if (open) {
      frameMount.dataset.downloadOpen = 'true';
    } else {
      frameMount.scrollTop = 0;
      delete frameMount.dataset.downloadOpen;
    }
  }

  function showOfficial() {
    if (!selectedUrl) return;
    setDownloadView(false);
    if (downloadButton) downloadButton.hidden = false;
    workspace.dataset.replayView = 'official';
    revision++;
    loader?.setVisible(false);
    mount.hidden = true;
    officialPanel.hidden = false;
    officialButton.setAttribute('aria-pressed', 'true');
    analysisButton.setAttribute('aria-pressed', 'false');
    workspace.setAttribute('aria-busy', 'false');
    status.setAttribute('role', 'status');
    status.textContent = '파일을 선택하지 않아도 공식 리플레이를 재생할 수 있습니다. 선수별 상세 분석은 JSON 상세 분석을 선택하세요.';
    if (frameMount.childElementCount) return;
    const frame = document.createElement('iframe');
    frame.title = `${selectedContext.nickname} 경기 · 병영수첩 공식 리플레이`;
    frame.referrerPolicy = 'no-referrer';
    // Show the mobile map and controls; our results follow outside the frame.
    // An internal scrollbar would change map width relative to player positions.
    frame.setAttribute('scrolling', 'no');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-downloads allow-popups');
    frame.src = selectedUrl;
    frameMount.scrollTop = 0;
    frameMount.append(frame);
  }

  async function showAnalysis({ files = [] } = {}) {
    if (!selectedContext) return;
    setDownloadView(false);
    if (downloadButton) downloadButton.hidden = true;
    workspace.dataset.replayView = 'analysis';
    if (!files.length && !mount.hidden && analysisButton.getAttribute('aria-pressed') === 'true') return;
    const context = selectedContext, current = ++revision;
    frameMount.replaceChildren();
    officialPanel.hidden = true;
    mount.hidden = false;
    officialButton.setAttribute('aria-pressed', 'false');
    analysisButton.setAttribute('aria-pressed', 'true');
    workspace.setAttribute('aria-busy', 'true');
    status.setAttribute('role', 'status');
    status.textContent = '분석 화면을 준비하고 있습니다…';
    try {
      const engine = await prepare();
      if (current !== revision) return;
      if (analysisContext !== context) {
        engine.setReplayContext(context);
        analysisContext = context;
      }
      loader.setVisible(true);
      status.textContent = files.length
        ? '경기와 선수가 확인되면 자동으로 분석합니다. 확인이 필요한 경우 아래 안내를 따라 주세요.'
        : '이 경기의 병영수첩 JSON을 선택하세요. 경기와 검색한 선수가 확인되면 바로 분석합니다.';
      if (files.length) engine.openReplayFiles(files);
      const result = mount.querySelector('#replayResults:not(.hidden)');
      const stage = result?.querySelector('.tracked-replay-grid');
      if (stage) {
        result.querySelector('#replayPlayback')?.focus({ preventScroll: true });
        stage.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    } catch {
      if (current !== revision) return;
      status.textContent = '분석 화면을 불러오지 못했습니다. 전적으로 돌아가 다시 열거나 별도 분석실을 이용해 주세요.';
      status.setAttribute('role', 'alert');
    } finally {
      if (current === revision) workspace.setAttribute('aria-busy', 'false');
    }
  }

  async function open(context, trigger) {
    if (!context?.matchId || !context.nickname) return;
    restore();
    const current = ++revision;
    selectedContext = context;
    returnState = {
      trigger, title: document.title, scrollY: window.scrollY,
      profileHidden: profileSection.classList.contains('hidden'),
      navigationHidden: resultNavigation?.hidden, contentHidden: resultContent?.hidden,
      shareHidden: sharePanel?.classList.contains('hidden'),
    };
    heading.textContent = `${context.nickname} · 경기 리플레이`;
    scope.textContent = [context.mapName, context.matchTypeName,
      context.matchDate && Number.isFinite(Date.parse(context.matchDate))
        ? new Date(context.matchDate).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : null].filter(Boolean).join(' · ');
    status.textContent = '리플레이 화면을 준비하고 있습니다…';
    status.setAttribute('role', 'status');
    workspace.dataset.replayView = context.replayView === 'analysis' ? 'analysis' : 'official';
    workspace.hidden = false;
    workspace.setAttribute('aria-busy', 'true');
    modes.hidden = true;
    officialPanel.hidden = true;
    mount.hidden = true;
    resultsShell.classList.add('sa-results-replay');
    profileSection.classList.add('hidden');
    if (resultNavigation) resultNavigation.hidden = true;
    if (resultContent) resultContent.hidden = true;
    sharePanel?.classList.add('hidden');
    document.title = `${context.nickname} · 경기 리플레이 - Tracking SA`;
    close.focus({ preventScroll: true });
    workspace.scrollIntoView({ block: 'start', behavior: 'instant' });
    try {
      const { officialReplayUrl } = await import('../../replay/domain/replay-entry-context.js?v=6b711d2ab95f');
      if (current !== revision) return;
      selectedUrl = officialReplayUrl(context.matchId);
    } catch {
      if (current !== revision) return;
      // A failed optional playback entry still allows the existing JSON loader.
      selectedUrl = null;
    }
    const record = context.matchRecord;
    if (resultMount && record && String(record.matchId) === String(context.matchId)) {
      try {
        const { mountPublicReplayResult } = await import('./public-replay-result.js?v=9b1ce5e04f3b');
        if (current !== revision) return;
        disposeResult = mountPublicReplayResult(resultMount, record);
        resultMount.hidden = false;
      } catch {
        if (current !== revision) return;
        resultMount.textContent = '경기 결과를 불러오지 못했습니다. 경기 기록으로 돌아가 확인해 주세요.';
        resultMount.hidden = false;
      }
    }
    modes.hidden = !selectedUrl;
    if (selectedUrl) {
      officialLink.href = selectedUrl;
      if (context.replayView === 'analysis') void showAnalysis();
      else showOfficial();
    } else {
      void showAnalysis();
    }
  }

  resultsShell.addEventListener('sa-request-replay', event => {
    void open(event.detail, event.target);
  });
  mount.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href^="#"]');
    if (!link || (link.target && link.target !== '_self')) return;
    const target = document.getElementById(link.getAttribute('href').slice(1));
    if (!target || !mount.contains(target)) return;
    // Fragment navigation fires popstate too, which restores the search view.
    // Keep embedded analysis navigation local to its current match and file.
    event.preventDefault();
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
  close.addEventListener('click', () => restore({ focus: true }));
  officialButton.addEventListener('click', showOfficial);
  downloadButton?.addEventListener('click', () => {
    if (officialPanel.hidden || !frameMount.childElementCount) return;
    const open = frameMount.dataset.downloadOpen !== 'true';
    setDownloadView(open);
    status.textContent = open
      ? '같은 공식 화면의 파일 다운로드 버튼을 눌러 JSON을 저장하세요. 맵으로 돌아가도 재생 위치는 유지됩니다.'
      : '맵과 재생 조작으로 돌아왔습니다.';
  });
  analysisButton.addEventListener('click', () => {
    if (fileInput && selectedContext && frameMount.dataset.downloadOpen === 'true') {
      pendingFilePick = { context: selectedContext, revision };
      fileInput.value = '';
      // Open synchronously in the user gesture, before any lazy module fetch.
      fileInput.click();
    } else void showAnalysis();
  });
  fileInput?.addEventListener('change', () => {
    const pick = pendingFilePick, files = Array.from(fileInput.files ?? []);
    pendingFilePick = null;
    fileInput.value = '';
    if (!files.length || !pick || pick.context !== selectedContext || pick.revision !== revision
      || officialPanel.hidden || frameMount.dataset.downloadOpen !== 'true') return;
    void showAnalysis({ files });
  });
  fileInput?.addEventListener('cancel', () => { pendingFilePick = null; });
  // Browser navigation and a new search must invalidate a pending lazy mount.
  window.addEventListener('popstate', () => restore());
  return { reset: restore };
}
