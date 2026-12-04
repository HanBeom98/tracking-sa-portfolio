// Run explicitly against local originals; no network, telemetry or raw-file copies.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { buildReplaySpatial, getReplaySpatialFrame, getReplaySpatialEffects } from '../src/domains/stats/sudden-attack/replay/domain/replay-spatial.js';
import { buildReplayPlayback, getPlaybackFrame } from '../src/domains/stats/sudden-attack/replay/domain/replay-playback.js';

const paths = process.argv.slice(2);
if (!paths.length || paths.length > 10) throw new Error('Usage: node scripts/audit-replay-originals.mjs <1-10 local JSON files>');
const oracle = spawnSync('python', [fileURLToPath(new URL('./replay-reference.py', import.meta.url)), ...paths],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
if (oracle.error || oracle.status !== 0) throw new Error(oracle.error?.message || oracle.stderr);
const references = JSON.parse(oracle.stdout);
const reports = [];
for (const [index, expected] of references.entries()) {
  const parsed = JSON.parse(fs.readFileSync(paths[index], 'utf8'));
  const spatial = buildReplaySpatial(parsed), playback = buildReplayPlayback(parsed);
  const failures = [];
  let maxCoordinateError = 0, maxAngleError = 0, deathChecks = 0, graphDeathChecks = 0, graphDeathUnknown = 0;
  const fail = (type, round, time) => { if (failures.length < 20) failures.push({ type, round, time }); };
  const cached = new Map();
  const frameAt = (round, t) => {
    const key = `${round}:${t}`;
    if (!cached.has(key)) cached.set(key, new Map(getReplaySpatialFrame(spatial, round, t).map(p => [p.id, p])));
    return cached.get(key);
  };
  for (const [round, id, t, value] of expected.checks) {
    const actual = frameAt(round, t).get(id);
    if (!value) { if (actual) fail('expected-hidden', round, t); continue; }
    if (!actual || actual.state !== value[0]) { fail('sample-state', round, t); continue; }
    const coordinateError = Math.max(Math.abs(actual.x - value[1]), Math.abs(actual.y - value[2]));
    maxCoordinateError = Math.max(maxCoordinateError, coordinateError);
    if (coordinateError > 1e-7) fail('coordinate', round, t);
    if (value[3] === null) { if (actual.degree !== null) fail('unknown-angle', round, t); }
    else if (actual.degree === null) fail('missing-angle', round, t);
    else {
      const error = Math.abs(((actual.degree - value[3] + 540) % 360) - 180);
      maxAngleError = Math.max(maxAngleError, error);
      if (error > 1e-7) fail('angle', round, t);
    }
  }
  for (const [round, id, t] of expected.deaths) {
    const p = playback.rounds.find(r => r.no === round);
    for (const offset of [0, 50]) {
      deathChecks++;
      if (frameAt(round, t + offset).get(id)?.state === 1) fail('alive-after-kill', round, t + offset);
      const graph = getPlaybackFrame(playback, Math.min(p.endMs, p.startMs + t + offset), round);
      if (graph.aliveIds === null) graphDeathUnknown++;
      else { graphDeathChecks++; if (graph.aliveIds.includes(id)) fail('graph-alive-after-kill', round, t + offset); }
    }
  }
  for (const [round, t, state] of expected.bombs) {
    const p = playback.rounds.find(r => r.no === round);
    if (getReplaySpatialEffects(spatial, round, t).bomb.state !== state) fail('map-bomb', round, t);
    if (getPlaybackFrame(playback, p.startMs + t, round).bomb !== state) fail('graph-bomb', round, t);
  }
  for (const [round, t, x, y, explode] of expected.throws) {
    const matches = getReplaySpatialEffects(spatial, round, t).throws.filter(e => e.endMs === t);
    if (!matches.some(e => Math.abs(e.x - x) < 1e-7 && Math.abs(e.y - y) < 1e-7 && e.phase === (explode ? 'explosion' : 'arrival'))) fail('throw-endpoint', round, t);
  }
  let reverseSeeks = 0;
  for (const key of [...cached.keys()].reverse()) {
    const [round, t] = key.split(':').map(Number);
    const again = new Map(getReplaySpatialFrame(spatial, round, t).map(p => [p.id, p]));
    if (JSON.stringify([...again]) !== JSON.stringify([...cached.get(key)])) fail('reverse-seek', round, t);
    reverseSeeks++;
  }
  const timings = [];
  for (let run = 0; run < 12; run++) {
    const start = performance.now();
    const data = JSON.parse(fs.readFileSync(paths[index], 'utf8'));
    buildReplaySpatial(data); buildReplayPlayback(data);
    timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  reports.push({ file: expected.file, sha256: expected.sha256, bytes: expected.bytes, mapID: expected.mapID,
    rounds: expected.rounds, verifiedPlaybackRounds: playback.verifiedRounds, rawSamples: expected.rawSamples,
    conflicts: expected.conflicts, coordinateAndStateChecks: expected.checks.length,
    interpolatedChecks: expected.interpolatedChecks, maxCoordinateError, maxAngleError,
    deathChecks, graphDeathChecks, graphDeathUnknown, bombChecks: expected.bombs.length, throwChecks: expected.throws.length, reverseSeeks,
    localReadParseModelsMs: { median: +timings[6].toFixed(2), max: +timings.at(-1).toFixed(2), runs: timings.length }, failures });
}
console.log(JSON.stringify({ reference: 'Python Decimal; raw records; official calibration; 1e-7 normalized-coordinate tolerance', reports }, null, 2));
if (reports.some(r => r.failures.length)) process.exitCode = 1;
