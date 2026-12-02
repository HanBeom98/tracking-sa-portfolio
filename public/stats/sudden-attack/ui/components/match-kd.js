// The list, detail scoreboard and league use the same displayed KD bands.
export function getMatchKdClass(value) {
  const normalized = typeof value === 'string' ? value.trim().replace(/%$/, '') : value;
  if (normalized == null || normalized === '') return '';
  const percent = Number(normalized);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) return '';
  if (percent >= 67) return 'kd-god';
  if (percent >= 60) return 'kd-pro';
  if (percent >= 50) return 'kd-high';
  return '';
}

export const MATCH_KD_STYLES = `
  .kd-god { --match-kd-color: #ff00ff; color: var(--match-kd-color); font-weight: bold; text-shadow: 0 0 8px rgba(255,0,255,.4); }
  .kd-pro { --match-kd-color: var(--gold); color: var(--match-kd-color); font-weight: bold; }
  .kd-high { --match-kd-color: var(--primary); color: var(--match-kd-color); }
  html:not(.dark-mode) .kd-god { --match-kd-color: #b000b5; text-shadow: none; }
`;
