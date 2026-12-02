import { escapeHtml } from '../../../../shared/html.js?v=d181848c5b3c';

const percent = value => value === null ? '집계 불가' : `${value.toFixed(1)}%`;
const readout = group => `${group.label} · 승률 ${percent(group.win)} · 킬뎃 ${percent(group.kd)}`;
const y = value => 200 - value * 1.8;
function segments(groups, metric) {
  const paths = []; let points = [];
  for (const group of groups) {
    if (group[metric] === null) { if (points.length) paths.push(points); points = []; }
    else points.push(`${group.x * 8},${y(group[metric])}`);
  }
  if (points.length) paths.push(points);
  return paths.map(points => `<polyline points="${points.join(' ')}" class="sa-trend-path sa-trend-${metric}-line"/>`).join('');
}

export function renderPublicFormTrend(trend, { hasBaseline, winDelta, kdDelta }) {
  if (trend.total < 5 || !trend.currentCount) return '';
  const signed = value => `${value > 0 ? '+' : ''}${value.toFixed(1)}%p`;
  const latest = trend.groups.at(-1), area = trend.boundary * 8;
  return `<figure class="sa-form-chart sa-form-trend" aria-label="경쟁 모드 최근 ${trend.total}경기 승률과 킬뎃 추이">
    <div class="sa-trend-summary">${hasBaseline ? `<span>이전 구간 대비</span><span>승률 차이 <strong>${signed(winDelta)}</strong></span><span>킬뎃 차이 <strong>${signed(kdDelta)}</strong></span>` : '<span>구간 비교 표본 부족</span>'}</div>
    <div class="sa-trend-toolbar"><div class="sa-trend-legend"><span class="sa-trend-win">승률</span><span class="sa-trend-kd">킬뎃</span></div><output class="sa-trend-readout" aria-live="polite" aria-atomic="true">${escapeHtml(readout(latest))}</output></div>
    <div class="sa-trend-periods" style="grid-template-columns:${trend.previousCount ? `${trend.previousCount}fr ${trend.currentCount}fr` : '1fr'}">${trend.previousCount ? `<span>이전 ${trend.previousCount}경기</span>` : ''}<span>최근 ${trend.currentCount}경기</span></div>
    <div class="sa-trend-chart" role="group" aria-label="경기 구간 선택">
      <div class="sa-trend-scale" aria-hidden="true"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
      <div class="sa-trend-plot">
        <svg viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden="true">
          ${[0,25,50,75,100].map(value => `<line x1="0" x2="800" y1="${y(value)}" y2="${y(value)}" class="sa-trend-grid"/>`).join('')}
          <rect x="${area}" y="0" width="${800 - area}" height="220" class="sa-trend-recent"/>
          ${trend.previousCount ? `<line x1="${area}" x2="${area}" y1="0" y2="220" class="sa-trend-boundary"/>` : ''}
          ${segments(trend.groups, 'win')}${segments(trend.groups, 'kd')}
          <line class="sa-trend-cursor" x1="${latest.x * 8}" x2="${latest.x * 8}" y1="0" y2="220"/>
        </svg>
        <div class="sa-trend-points" aria-hidden="true">${trend.groups.map(group => ['win','kd'].map(metric => group[metric] === null ? '' : `<i class="sa-trend-point sa-trend-${metric}-point" style="left:${group.x}%;top:${y(group[metric]) / 2.2}%"></i>`).join('')).join('')}</div>
        <div class="sa-trend-targets">${trend.groups.map((group,index) => `<button type="button" data-trend-index="${index}" data-trend-x="${group.x * 8}" style="left:${group.left}%;width:${group.width}%" aria-label="${escapeHtml(readout(group))}" aria-pressed="${index === trend.groups.length - 1}"></button>`).join('')}</div>
      </div>
    </div>
    <div class="sa-trend-timeline" aria-hidden="true"><span>${trend.total}경기 전</span>${trend.previousCount ? `<span style="left:${trend.boundary}%">${trend.currentCount}경기 전</span>` : ''}<span>최신 경기</span></div>
    <figcaption>5경기씩 묶은 추이 · 점을 선택해 구간별 수치 확인</figcaption>
  </figure>`;
}

export function bindPublicFormTrend(section) {
  const chart = section?.querySelector?.('.sa-form-trend');
  if (!chart) return;
  const buttons = [...chart.querySelectorAll('[data-trend-index]')];
  const select = button => {
    chart.querySelector('.sa-trend-readout').textContent = button.getAttribute('aria-label');
    const cursor = chart.querySelector('.sa-trend-cursor');
    cursor.setAttribute('x1', button.dataset.trendX); cursor.setAttribute('x2', button.dataset.trendX);
    for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
  };
  buttons.forEach((button, index) => {
    for (const event of ['click','focus','pointerenter']) button.addEventListener(event, () => select(button));
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length;
      buttons[next].focus();
    });
  });
}
