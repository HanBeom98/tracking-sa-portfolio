import { escapeHtml } from '../../../../shared/html.js?v=d181848c5b3c';
import { renderPublicScoreboard, bindPublicScoreboards, getPublicScoreGroups, PUBLIC_MATCH_SCOREBOARD_STYLES } from '../components/public-match-scoreboard.js?v=a77627218b7e';
import { MATCH_KD_STYLES } from '../components/match-kd.js?v=924246f3b799';

const damageValue = player => player.damage == null || player.damage === ''
  || !Number.isFinite(Number(player.damage)) || Number(player.damage) < 0 ? null : Number(player.damage);

export function mountPublicReplayResult(root, match) {
  const controls = new AbortController();
  const groups = getPublicScoreGroups(match);
  const players = groups.flatMap((group, team) => group.players.map(player => ({ player, team })));
  const maxDamage = Math.max(0, ...players.map(({player}) => damageValue(player) ?? 0));
  root.innerHTML = `<style>${PUBLIC_MATCH_SCOREBOARD_STYLES}${MATCH_KD_STYLES}</style>
    <div class="replay-final-heading"><h2>경기 결과</h2><p>경기 종료 기준 · NEXON Open API 기록</p></div>
    ${renderPublicScoreboard(match)}
    ${players.length ? `<details class="replay-final-chart" aria-label="경기 종료 기준 선수별 딜량 비교"><summary>선수별 딜량 비교</summary><p>전체 참가자의 최다 딜량을 기준으로 비교합니다.</p>
      <ul class="replay-final-bars">${players.map(({player, team}) => {
        const amount = damageValue(player), name = escapeHtml(player.nickname || '이름 미확인');
        const width = amount !== null && maxDamage > 0 ? (amount / maxDamage * 100).toFixed(2) : '0';
        return `<li data-team="${Math.min(team, 2)}" data-subject="${Boolean(player.isSubject)}"><span class="replay-final-name">${name}${player.isSubject ? ' · 조회' : ''}</span><span class="replay-final-bar" aria-hidden="true"><i style="width:${width}%"></i></span><strong>${amount === null ? '—' : amount.toLocaleString('ko-KR')}</strong></li>`;
      }).join('')}</ul></details>` : ''}`;
  bindPublicScoreboards(root);
  root.querySelectorAll('[data-map-src]').forEach(image => {
    image.addEventListener('error', () => { image.hidden = true; }, {once:true, signal:controls.signal});
    image.src = image.dataset.mapSrc;
  });
  root.addEventListener('click', event => {
    const name = event.target.closest('.clickable-name')?.dataset.name;
    if (name) window.dispatchEvent(new CustomEvent('sa-request-search', {detail:{name},bubbles:true,composed:true}));
  }, {signal:controls.signal});
  return () => { controls.abort(); root.replaceChildren(); };
}
