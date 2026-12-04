export function officialReplayUrl(matchId) {
  if (typeof matchId !== 'string') return null;
  const id = matchId;
  return /^\d{18}$/.test(id) ? `https://barracks.sa.nexon.com/replayM/${id}/` : null;
}

// Never compare an 18-digit match ID after rounding it through a JS number.
export function assertReplayMatchContext(text, parsed, expectedMatchId, filename = '') {
  if (!expectedMatchId) return;
  const exact = JSON.parse(text, (key, value, context) => {
    if (key !== 'matchID' || typeof value !== 'number') return value;
    return context?.source ?? (Number.isSafeInteger(value) ? String(value) : null);
  });
  const actual = exact?.replay_info?.replayMatchSummaryInfo?.matchID;
  if (actual == null || typeof actual === 'object') throw new Error('REPLAY_MATCH_UNVERIFIABLE');
  const expected = String(expectedMatchId);
  let identity = String(actual);
  let restoredFromFilename = false;
  if (identity !== expected) {
    // The official downloader JSON.stringifies a JS number, rounding the body
    // ID while retaining the original ID in its filename. Only accept that
    // specific numeric representation together with the exact official name.
    const numeric = parsed?.replay_info?.replayMatchSummaryInfo?.matchID;
    const rounded = typeof numeric === 'number' && !Number.isSafeInteger(numeric)
      && /^\d{18}$/.test(expected) && identity === String(Number(expected));
    if (!rounded) throw new Error('REPLAY_MATCH_MISMATCH');
    // Chrome keeps the exact ID prefix when saving another copy as "ID (1).json".
    const officialFilename = new RegExp(`^${expected}(?: \\([1-9]\\d*\\))?\\.json$`);
    if (!officialFilename.test(filename)) throw new Error('REPLAY_MATCH_UNVERIFIABLE');
    identity = expected;
    restoredFromFilename = true;
  }
  // Downstream optional lookups should receive the same exact identifier.
  parsed.replay_info.replayMatchSummaryInfo.matchID = identity;
  return { restoredFromFilename };
}
