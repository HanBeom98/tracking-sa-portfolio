// Windows arrive newest-first. Keep partial groups inside their own window.
export function buildRecentMatchTrend(currentMatches = [], previousMatches = []) {
  const seen = new Set();
  const clean = matches => {
    const rows = [];
    for (const match of Array.isArray(matches) ? matches : []) {
      if (rows.length === 20) break;
      if (!match || typeof match !== 'object') continue;
      const key = match.matchId || match;
      if (seen.has(key)) continue;
      seen.add(key); rows.push(match);
    }
    return rows;
  };
  const current = clean(currentMatches), previous = clean(previousMatches);
  const total = current.length + previous.length, groups = [];
  let offset = 0;
  const nonnegative = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '')
    && Number.isFinite(Number(value)) && Number(value) >= 0;
  for (const [window, matches] of [['previous', previous], ['current', current]]) {
    const ordered = [...matches].reverse();
    for (let start = 0; start < ordered.length; start += 5) {
      const rows = ordered.slice(start, start + 5);
      const validResults = rows.every(row => ['WIN', 'LOSE', 'DRAW'].includes(row.matchResult));
      const validCombat = rows.every(row => nonnegative(row.kill) && nonnegative(row.death));
      const kills = validCombat ? rows.reduce((sum, row) => sum + Number(row.kill), 0) : 0;
      const deaths = validCombat ? rows.reduce((sum, row) => sum + Number(row.death), 0) : 0;
      const oldestRank = total - offset, newestRank = total - offset - rows.length + 1;
      groups.push({ window, count: rows.length, oldestRank, newestRank,
        label: newestRank === 1 ? `최근 ${rows.length}경기` : `최신순 ${newestRank}~${oldestRank}번째 경기`,
        left: offset / total * 100, width: rows.length / total * 100,
        x: (offset + rows.length / 2) / total * 100,
        win: validResults ? rows.filter(row => row.matchResult === 'WIN').length / rows.length * 100 : null,
        kd: validCombat && kills + deaths > 0 ? kills / (kills + deaths) * 100 : null
      });
      offset += rows.length;
    }
  }
  return { currentCount: current.length, previousCount: previous.length, total,
    boundary: total ? previous.length / total * 100 : 0, groups };
}
