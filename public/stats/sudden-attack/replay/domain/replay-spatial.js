const finite = value => typeof value === 'number' && Number.isFinite(value);

export function buildReplaySpatial(parsed) {
  const info = parsed?.replay_info, summary = info?.replayMatchSummaryInfo;
  if (!summary || !Number.isSafeInteger(summary.mapID) || summary.mapID <= 0 || summary.mapID > 999999
    || !['fLeft', 'fTop', 'fBottom', 'fCLeft', 'fCTop'].every(key => finite(summary[key]))) return null;
  const span = Math.abs(summary.fBottom - summary.fTop);
  if (!span) return null;
  const project = (x, y) => {
    if (!finite(x) || !finite(y)) return null;
    const point = { x: (x - summary.fLeft + summary.fCLeft) / span * 1000,
      y: (span - (y - summary.fBottom) - summary.fCTop) / span * 1000 };
    return point.x >= 0 && point.x <= 1000 && point.y >= 0 && point.y <= 1000 ? point : null;
  };
  const people = new Map((info.replayCharacterSummaryInfo || []).map(player => [String(player.nexonSN), player]));
  const rounds = new Map(), effects = new Map();
  for (const round of info.replayRoundInfo || []) {
    if (!Number.isSafeInteger(round.no) || round.no <= 0 || rounds.has(round.no)) return null;
    const tracks = [];
    const validTime = event => finite(event.timeStamp) && event.timeStamp >= 0
      && (!finite(round.playTime) || event.timeStamp * 100 <= Math.round(round.playTime * 1000));
    const killEvents = (round.replayAttackInfo || []).filter(event => event.eventType === 0 && validTime(event));
    const deaths = new Set(killEvents
      .map(event => `${event.victimNexonSN}:${event.timeStamp * 100}`));
    for (const character of round.replayCharacterInfo || []) {
      const id = String(character.nexonSN), person = people.get(id);
      if (!person || ![0, 1].includes(person.teamNo)) continue;
      const points = [], seen = new Map();
      let inactiveMs = null;
      for (const raw of character.replayCharacterStateInfo || []) {
        if (raw.state === 3 && validTime(raw)) inactiveMs = Math.min(inactiveMs ?? Infinity, raw.timeStamp * 100);
        if (!validTime(raw) || !finite(raw.posX) || !finite(raw.posY) || ![1, 2, 3].includes(raw.state)) continue;
        const point = { timeMs: raw.timeStamp * 100, state: raw.state, degree: finite(raw.degree) ? (raw.degree % 360 + 360) % 360 : null,
          x: (raw.posX - summary.fLeft + summary.fCLeft) / span * 1000,
          y: (span - (raw.posY - summary.fBottom) - summary.fCTop) / span * 1000 };
        const prior = seen.get(point.timeMs);
        if (prior && (prior.x !== point.x || prior.y !== point.y || prior.state !== point.state)) {
          // Sampling and an explicit death event can share a tick. A matching
          // kill record corroborates the dead sample without guessing order.
          if (deaths.has(`${id}:${point.timeMs}`) && prior.state === 1 && point.state === 2) Object.assign(prior, point);
          else if (!(deaths.has(`${id}:${point.timeMs}`) && prior.state === 2 && point.state === 1)) prior.state = 0;
        }
        else if (prior && prior.degree !== point.degree) prior.degree = null;
        if (!prior) { seen.set(point.timeMs, point); points.push(point); }
      }
      const recordedDeaths = new Map();
      for (const event of killEvents) {
        if (String(event.victimNexonSN) !== id) continue;
        const timeMs = event.timeStamp * 100;
        if (!recordedDeaths.has(timeMs)) recordedDeaths.set(timeMs, []);
        recordedDeaths.get(timeMs).push(project(event.victimPosX, event.victimPosY));
      }
      for (const [timeMs, positions] of recordedDeaths) {
        const prior = seen.get(timeMs);
        if (prior?.state === 2) continue;
        // Kill events can precede the next character sample by one tick.
        // Use their recorded victim position; never keep a stale alive marker
        // or invent a death position when coordinates are missing/conflicting.
        const position = positions[0];
        const confirmed = position && positions.every(p => p && p.x === position.x && p.y === position.y);
        const point = { timeMs, state: confirmed ? 2 : 0, degree: null, x: position?.x ?? 0, y: position?.y ?? 0 };
        if (prior) Object.assign(prior, point);
        else { seen.set(timeMs, point); points.push(point); }
      }
      if (!points.some(point => point.state === 1 || point.state === 2)) continue;
      points.sort((a, b) => a.timeMs - b.timeMs);
      tracks.push({ id, name: String(person.nickName || ''), team: person.teamNo, no: String(person.no || tracks.length + 1),
        inactiveMs, points });
    }
    rounds.set(round.no, tracks);
    const throws = (round.replayThrowWeaponEventInfo || []).flatMap((event, index) => {
      const from = project(event.firePosX, event.firePosY), to = project(event.posX, event.posY);
      if (!validTime(event) || !from || !to) return [];
      const person = people.get(String(event.nexonSN)), endMs = event.timeStamp * 100;
      return [{ id: `${round.no}-${index}`, from, to, endMs, startMs: Math.max(0, endMs - 2000),
        name: String(event.itemName || '투척물'), actor: String(person?.nickName || event.nickName || ''),
        team: [0, 1].includes(event.teamNo) ? event.teamNo : person?.teamNo, explode: event.bExplode === 1 }];
    });
    const bombs = (round.replayBombInfo || []).filter(validTime).map(event => ({ timeMs: event.timeStamp * 100,
      state: ['planted', 'exploded', 'defused', 'dropped'][event.bombEventType] || 'unknown',
      position: project(event.posX, event.posY) })).sort((a, b) => a.timeMs - b.timeMs);
    effects.set(round.no, { throws: throws.sort((a, b) => a.endMs - b.endMs), bombs });
  }
  if (![...rounds.values()].some(tracks => tracks.length)) return null;
  return { mapName: String(summary.mapName || ''),
    imageUrl: `https://img.sa.nexon.com/barracks/assets/images/replay/map/${summary.mapID}.jpg`, rounds, effects };
}

export function getReplaySpatialFrame(model, roundNo, localMs) {
  if (!model || !finite(localMs) || localMs < 0) return [];
  const result = [];
  for (const track of model.rounds.get(roundNo) || []) {
    if (finite(track.inactiveMs) && localMs >= track.inactiveMs) continue;
    let low = 0, high = track.points.length;
    while (low < high) { const middle = (low + high) >>> 1; if (track.points[middle].timeMs <= localMs) low = middle + 1; else high = middle; }
    const before = track.points[low - 1], after = track.points[low];
    if (!before || ![1, 2].includes(before.state) || (before.state === 1 && localMs - before.timeMs > 2000)) continue;
    let { x, y, degree } = before;
    if (before.state === 1 && after?.state === 1 && after.timeMs - before.timeMs <= 2000
      && (!finite(track.inactiveMs) || after.timeMs < track.inactiveMs)) {
      const fraction = (localMs - before.timeMs) / (after.timeMs - before.timeMs);
      x += (after.x - x) * fraction; y += (after.y - y) * fraction;
      if (degree !== null && after.degree !== null) degree = (degree + (((after.degree - degree + 540) % 360) - 180) * fraction + 360) % 360;
    }
    if (x < 0 || x > 1000 || y < 0 || y > 1000) continue;
    result.push({ id: track.id, name: track.name, team: track.team, no: track.no, x, y, degree: before.state === 1 ? degree : null, state: before.state });
  }
  return result;
}

export function getReplaySpatialEffects(model, roundNo, localMs) {
  const result = { throws: [], bomb: { state: 'none', position: null } };
  if (!finite(localMs) || localMs < 0) return result;
  const events = model?.effects?.get(roundNo);
  if (!events) return result;
  for (const event of events.throws) {
    if (localMs < event.startMs || localMs > event.endMs + 2000) continue;
    // JSON records arrival time and endpoints, not a measured flight path.
    // Match the official two-second visualization window, clearly labeled in UI.
    const progress = event.endMs === event.startMs ? 1 : Math.min(1, (localMs - event.startMs) / (event.endMs - event.startMs));
    result.throws.push({ ...event, progress, phase: localMs < event.endMs ? 'flight' : event.explode ? 'explosion' : 'arrival',
      x: event.from.x + (event.to.x - event.from.x) * progress, y: event.from.y + (event.to.y - event.from.y) * progress });
  }
  for (let index = 0; index < events.bombs.length; index++) {
    const event = events.bombs[index]; if (event.timeMs > localMs) break;
    const conflict = events.bombs[index + 1]?.timeMs === event.timeMs || events.bombs[index - 1]?.timeMs === event.timeMs;
    if (conflict) { result.bomb = { state: 'unknown', position: null }; continue; }
    const inherited = result.bomb.state === 'planted' && ['defused', 'exploded'].includes(event.state) ? result.bomb.position : null;
    result.bomb = { state: event.state, position: event.position || inherited };
  }
  return result;
}
