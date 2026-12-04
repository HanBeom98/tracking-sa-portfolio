import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReplayMatchContext, officialReplayUrl } from '../../src/domains/stats/sudden-attack/replay/domain/replay-entry-context.js';

test('official playback uses only an exact 18-digit identifier on the official origin', () => {
  assert.equal(officialReplayUrl('261201173200120001'), 'https://barracks.sa.nexon.com/replayM/261201173200120001/');
  for (const invalid of ['', null, 261201173200120001, '261201173200120001/', 'https://example.com', '261201173200120001?x=1', 'current-0']) {
    assert.equal(officialReplayUrl(invalid), null);
  }
});

test('official download rounding can use its exact original filename but cannot overwrite a different exact ID', () => {
  const expected = '261201173200120001';
  const rounded = '{"replay_info":{"replayMatchSummaryInfo":{"matchID":261201173200120000}}}';
  const parsed = JSON.parse(rounded);
  assert.deepEqual(assertReplayMatchContext(rounded, parsed, expected, `${expected}.json`), { restoredFromFilename: true });
  assert.equal(parsed.replay_info.replayMatchSummaryInfo.matchID, expected);
  for (const suffix of ['1', '2', '123']) {
    assert.deepEqual(assertReplayMatchContext(rounded, JSON.parse(rounded), expected, `${expected} (${suffix}).json`), { restoredFromFilename: true });
  }
  for (const filename of ['game.json', '261201173200120002.json', '261201173200120002 (1).json', `${expected} (0).json`, `${expected} (01).json`, `${expected} (x).json`, `${expected} (1).json.exe`, '']) {
    assert.throws(() => assertReplayMatchContext(rounded, JSON.parse(rounded), expected, filename), /REPLAY_MATCH_UNVERIFIABLE/);
  }
  const exact = rounded.replace('261201173200120000', '261201173200120002');
  assert.throws(() => assertReplayMatchContext(exact, JSON.parse(exact), expected, `${expected}.json`), /REPLAY_MATCH_MISMATCH/);
  const stringId = rounded.replace('261201173200120000', '"261201173200120000"');
  assert.throws(() => assertReplayMatchContext(stringId, JSON.parse(stringId), expected, `${expected}.json`), /REPLAY_MATCH_MISMATCH/);
});

test('match attachment preserves an exact 18-digit numeric ID and rejects its rounded neighbour', () => {
  const text = '{"replay_info":{"replayMatchSummaryInfo":{"matchID":261111065811125001}}}';
  const parsed = JSON.parse(text);
  assertReplayMatchContext(text, parsed, '261111065811125001');
  assert.equal(parsed.replay_info.replayMatchSummaryInfo.matchID, '261111065811125001');
  assert.throws(() => assertReplayMatchContext(text, JSON.parse(text), '261111065811125002'), /REPLAY_MATCH_MISMATCH/);
});

test('only the summary identity can attach a replay, regardless of filenames or other IDs', () => {
  const text = '{"matchID":"expected","replay_info":{"replayMatchSummaryInfo":{"matchID":"other"}}}';
  assert.throws(() => assertReplayMatchContext(text, JSON.parse(text), 'expected'), /REPLAY_MATCH_MISMATCH/);
  const missing = '{"replay_info":{"replayMatchSummaryInfo":{}}}';
  assert.throws(() => assertReplayMatchContext(missing, JSON.parse(missing), 'expected'), /REPLAY_MATCH_UNVERIFIABLE/);
  assert.doesNotThrow(() => assertReplayMatchContext(missing, JSON.parse(missing), ''));
});
