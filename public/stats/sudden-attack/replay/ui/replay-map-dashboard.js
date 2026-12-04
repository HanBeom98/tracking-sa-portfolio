import { escapeHtml } from '../../../../shared/html.js?v=d181848c5b3c';
import { buildReplayPlayback } from '../domain/replay-playback.js?v=53e10d781d2a';
import { buildReplaySpatial, getReplaySpatialFrame, getReplaySpatialEffects } from '../domain/replay-spatial.js?v=5c891f90de87';
import { renderReplayPlayback, mountReplayPlayback } from './replay-playback.js?v=34e66acebbf0';

export function mountReplayMapDashboard(root, parsed, { playerId = '', playbackModel, spatialModel, isSample = false } = {}) {
  const spatial = spatialModel ?? buildReplaySpatial(parsed), model = playbackModel ?? buildReplayPlayback(parsed);
  const players = parsed.replay_info.replayCharacterSummaryInfo;
  const selected = players.find(player => String(player.nexonSN) === String(playerId)) || players[0];
  const focusId = String(selected?.nexonSN || '');
  const controls = new AbortController();
  const stylesheet = new URL('./replay-map-dashboard.css', import.meta.url);
  // Keep the renderer's build version: the plain CSS URL can stay cached for hours.
  stylesheet.search = new URL(import.meta.url).search;
  const css = stylesheet.href;
  if (!document.querySelector('link[data-replay-map-dashboard-style]')) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = css; link.dataset.replayMapDashboardStyle = ''; document.head.append(link);
  }
  root.classList.add('tracked-replay-dashboard');
  for (const key of ['showDirections', 'showThrows', 'showBomb']) root.dataset[key] = 'true';
  root.dataset.showNames = 'false';
  const people = new Map();
  for (const tracks of spatial?.rounds.values() || []) for (const player of tracks) people.set(player.id, player);
  const markers = [...people.values()].map(player => `<g data-spatial-player="${escapeHtml(player.id)}" data-team="${player.team}" data-focus="${player.id === focusId}" visibility="hidden"><title>${escapeHtml(player.name)}</title><g class="spatial-facing" data-spatial-direction visibility="hidden"><path class="spatial-facing-cone" d="M0 0 L-38 -76 L38 -76 Z"/><path class="spatial-facing-tip" d="M-8 -18 L0 -35 L8 -18 Z"/></g><circle r="13"/><text class="spatial-player-number" text-anchor="middle" dy="5">${escapeHtml(player.no)}</text><text class="spatial-player-name" text-anchor="middle" y="-21">${escapeHtml(player.name)}</text></g>`).join('');
  const jumps = [];
  for (const [roundNo, events] of spatial?.effects || []) {
    for (const [key, label, localMs] of [['throw', '첫 투척 장면', events.throws[0] && Math.max(0, events.throws[0].endMs - 500)], ['plant', 'C4 설치 장면', events.bombs.find(event => event.state === 'planted')?.timeMs]]) {
      if (localMs === undefined || localMs === false || !model.rounds?.find(round => round.no === roundNo)?.aliveVerified || jumps.some(jump => jump.key === key)) continue;
      jumps.push({ key, label, roundNo, localMs: Math.round(localMs) });
    }
  }
  root.innerHTML = `<div class="tracked-replay-heading"><div><span>TRACKING SA · MATCH REPLAY</span><h2>전장과 경기 흐름을 한 화면에</h2><p>같은 재생 시점으로 맵과 그래프를 함께 확인하세요.</p></div><span class="tracked-replay-source">${isSample ? '샘플 체험 · 가상의 경기' : '불러온 경기 JSON'}</span></div>
    <div class="tracked-replay-grid"><section class="tracked-replay-map-panel" aria-label="선수 위치 재생"><div class="tracked-replay-map-heading"><h3>${escapeHtml(spatial?.mapName || '좌표 재생')}</h3><output data-spatial-time aria-live="off">재생 준비</output></div>
    ${spatial ? `<div class="spatial-overlays" role="group" aria-label="맵 표시 항목"><label><input type="checkbox" data-spatial-toggle="directions" checked>방향 삼각형</label><label><input type="checkbox" data-spatial-toggle="throws" checked>투척 참고선</label><label><input type="checkbox" data-spatial-toggle="bomb" checked>C4</label></div><div class="tracked-replay-map"><svg viewBox="0 0 1000 1000" role="img" aria-label="${escapeHtml(spatial.mapName)} 선수 위치 지도"><image width="1000" height="1000" href="${escapeHtml(spatial.imageUrl)}"/><g data-spatial-throws></g><g data-spatial-markers>${markers}</g><g data-spatial-bomb visibility="hidden"><circle r="28"/><rect x="-20" y="-14" width="40" height="28" rx="5"/><text text-anchor="middle" dy="6">C4</text><text class="spatial-bomb-label" data-spatial-bomb-label text-anchor="middle" y="-35"></text></g></svg><p data-spatial-image-error hidden>맵 이미지를 불러오지 못했습니다. 오른쪽 그래프와 재생 조작은 계속 사용할 수 있습니다.</p></div>` : '<p class="tracked-replay-map-empty">맵 좌표가 없는 파일입니다. 경기 흐름 그래프는 계속 이용할 수 있습니다.</p>'}
    <div class="spatial-event-tools"><output data-spatial-bomb-state>C4 설치 기록 없음</output>${jumps.map(jump => `<button type="button" data-spatial-jump data-round="${jump.roundNo}" data-local-ms="${jump.localMs}">${jump.label}</button>`).join('')}</div>
    <details class="spatial-map-details"><summary>선수 정보 · 지도 표시 기준</summary><label class="spatial-name-toggle"><input type="checkbox" data-spatial-toggle="names">전체 닉네임 표시</label><div class="tracked-replay-map-legend"><span><i data-team="0"></i>A팀</span><span><i data-team="1"></i>B팀</span><span><i data-team="focus"></i>분석 선수</span><span>× 사망 · 좌표 없는 구간은 표시 보류</span></div>
    <div class="tracked-replay-player"><div><span>분석 선수</span><strong>${escapeHtml(selected?.nickName || '')}</strong></div><div><span>처치 / 사망 / 도움</span><strong>${Number(selected?.kill || 0)} / ${Number(selected?.death || 0)} / ${Number(selected?.assist || 0)}</strong></div><div><span>피해량</span><strong>${Number(selected?.damage || 0).toLocaleString('ko-KR')}</strong></div></div><p class="tracked-replay-map-note">위치·방향은 기록 사이를 보간합니다. 삼각형은 방향 표시이며 실제 시야 범위가 아닙니다. 투척은 기록된 시작·도착점을 연결하고, 도착 2초 전부터 표시하는 참고 궤적입니다. 실제 비행 시간·반사·피해 범위는 재현하지 않습니다.</p></details></section>
    <div class="tracked-replay-analytics">${renderReplayPlayback(model)}</div></div>`;
  // Keep map, transport and graph inside the existing playback controller so
  // responsive ordering never creates a second clock or duplicate controls.
  const playerRoot = root.querySelector('#replayPlayback');
  const main = playerRoot.querySelector('.playback-main');
  if (main) {
    main.prepend(root.querySelector('.tracked-replay-map-panel'));
    const records = document.createElement('details'); records.className = 'spatial-records';
    records.innerHTML = '<summary>장면 설명 · 주요 변화</summary>';
    playerRoot.querySelector('.playback-workspace').append(records);
    records.append(playerRoot.querySelector('.playback-aside'));
    const live = document.createElement('aside'); live.className = 'spatial-live-records';
    live.setAttribute('aria-label', '재생 시점 선수·사건 기록');
    live.innerHTML = '<div class="spatial-live-heading"><h3>선수 · 사건 기록</h3><span>재생 시점 기준</span></div>';
    const detail = playerRoot.querySelector('.playback-detail');
    live.append(playerRoot.querySelector('.playback-scene-teams'), ...detail.querySelector('.playback-detail-content').children);
    detail.remove();
    live.querySelector('.playback-events>div').append(live.querySelector('.playback-event-filter'));
    live.querySelector('[data-playback-player-filter]').title = live.querySelector('#playback-event-filter-help').textContent;
    const more = document.createElement('button'); more.type = 'button'; more.dataset.playbackEventsExpand = '';
    more.textContent = '최근 12건 보기'; more.setAttribute('aria-expanded', 'false'); more.hidden = true;
    live.querySelector('.playback-events').append(more);
    main.append(live);
  }
  const nodes = new Map([...root.querySelectorAll('[data-spatial-player]')].map(node => [node.dataset.spatialPlayer, node]));
  const image = root.querySelector('image');
  image?.addEventListener('error', () => {
    const warning = root.querySelector('[data-spatial-image-error]');
    if (warning) warning.hidden = false;
  }, { once: true, signal: controls.signal });
  let playback;
  const bombLabels = { none:'C4 설치 기록 없음', planted:'C4 설치', defused:'C4 해제', exploded:'C4 폭파', dropped:'C4 드롭', unknown:'C4 상태 확인 보류' };
  const svgNode = (tag, attributes) => { const node = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value)); return node; };
  playback = mountReplayPlayback(root.querySelector('#replayPlayback'), model, { onFrame(frame) {
    if (!root.isConnected) { playback?.dispose(); return; }
    root.dataset.round = String(frame.round.no); root.dataset.localMs = String(frame.localMs);
    root.querySelector('[data-spatial-time]').textContent = `${frame.round.no}R · ${(frame.localMs / 1000).toFixed(1)}초`;
    for (const node of nodes.values()) node.setAttribute('visibility', 'hidden');
    for (const person of getReplaySpatialFrame(spatial, frame.round.no, frame.localMs)) {
      if (frame.pendingIds.includes(person.id) || frame.waitingIds.includes(person.id)) continue;
      const node = nodes.get(person.id); if (!node) continue;
      node.setAttribute('visibility', 'visible'); node.setAttribute('transform', `translate(${person.x.toFixed(2)} ${person.y.toFixed(2)})`);
      node.dataset.state = person.state === 2 ? 'dead' : 'alive';
      const direction = node.querySelector('[data-spatial-direction]');
      direction.setAttribute('visibility', person.degree === null ? 'hidden' : 'visible');
      if (person.degree !== null) direction.setAttribute('transform', `rotate(${person.degree.toFixed(2)})`);
      node.querySelector('.spatial-player-number').textContent = person.state === 2 ? '×' : person.no;
    }
    const effects = getReplaySpatialEffects(spatial, frame.round.no, frame.localMs);
    const throwLayer = root.querySelector('[data-spatial-throws]');
    if (throwLayer) {
      const fragment = document.createDocumentFragment();
      for (const event of effects.throws) {
        const group = svgNode('g', {'data-spatial-throw':event.id,'data-phase':event.phase,'data-team':event.team ?? 'unknown'});
        const title = svgNode('title', {}); title.textContent = `${event.actor} · ${event.name} · 시작·도착점 기준 참고 궤적`; group.append(title);
        group.append(svgNode('line', {x1:event.from.x,y1:event.from.y,x2:event.to.x,y2:event.to.y}));
        group.append(svgNode('circle', {cx:event.x,cy:event.y,r:event.phase === 'flight' ? 7 : 11}));
        if (event.phase === 'explosion') group.append(svgNode('path', {d:'M-19 0H-12 M12 0H19 M0 -19V-12 M0 12V19 M-14 -14L-9 -9 M9 9L14 14 M14 -14L9 -9 M-9 9L-14 14',transform:`translate(${event.to.x} ${event.to.y})`}));
        fragment.append(group);
      }
      throwLayer.replaceChildren(fragment);
    }
    const bomb = root.querySelector('[data-spatial-bomb]');
    root.querySelector('[data-spatial-bomb-state]').textContent = bombLabels[frame.bomb] || bombLabels.unknown;
    if (bomb) {
      const position = effects.bomb.state === frame.bomb ? effects.bomb.position : null;
      bomb.setAttribute('visibility', position ? 'visible' : 'hidden');
      bomb.dataset.state = frame.bomb;
      if (position) bomb.setAttribute('transform', `translate(${position.x.toFixed(2)} ${position.y.toFixed(2)})`);
      root.querySelector('[data-spatial-bomb-label]').textContent = bombLabels[frame.bomb] || '';
    }
  } });
  root.addEventListener('change', event => { const toggle = event.target.closest('[data-spatial-toggle]'); if (toggle) root.dataset[`show${toggle.dataset.spatialToggle[0].toUpperCase()}${toggle.dataset.spatialToggle.slice(1)}`] = String(toggle.checked); }, {signal:controls.signal});
  root.addEventListener('click', event => {
    const jump = event.target.closest('[data-spatial-jump]');
    if (jump && playback.seekToScene({roundNo:Number(jump.dataset.round),localMs:Number(jump.dataset.localMs)})) {
      root.querySelector('.tracked-replay-grid').scrollIntoView({block:'start',behavior:'instant'});
    }
  }, {signal:controls.signal});
  return { ...playback, dispose: () => { controls.abort(); playback.dispose(); root.replaceChildren(); root.classList.remove('tracked-replay-dashboard'); } };
}
