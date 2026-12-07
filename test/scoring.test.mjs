import assert from 'node:assert/strict';
import { score, marks, validFrame, frameComplete, standing, turn, ranking, playerDone } from '../js/scoring.js';

const t = (name, fn) => { try { fn(); console.log('ok  ', name); } catch (e) { console.error('FAIL', name); throw e; } };
const X = 15;

t('perfect game, 10 frames = 450', () => {
  const fr = [...Array(9).fill([X]), [X, X, X]];
  assert.equal(score(fr, 10).total, 450);
  assert.deepEqual(score(fr, 10).cum.slice(0, 3), [45, 90, 135]);
});

t('all zeros', () => {
  const fr = Array(10).fill([0, 0]);
  assert.equal(score(fr, 10).total, 0);
  assert.deepEqual(marks([0, 0], false), ['-', '-']);
});

t('all spares 7/8 with bonus 7 = 10 * 22 = 220', () => {
  const fr = [...Array(9).fill([7, 8]), [7, 8, 7]];
  assert.equal(score(fr, 10).total, 220);
  assert.deepEqual(marks([7, 8], false), ['7', '/']);
});

t('strike bonus pending → cum null, running total shown', () => {
  const s = score([[X], [3]], 5);
  assert.equal(s.cum[0], null);
  assert.equal(s.total, 18);
  const s2 = score([[X], [3, 4]], 5);
  assert.deepEqual(s2.cum.slice(0, 2), [22, 29]);
});

t('two frames game', () => {
  assert.equal(score([[X], [X, X, X]], 2).total, 90);
  assert.equal(score([[5, 10], [6, 2]], 2).total, 15 + 6 + 8);
  assert.ok(playerDone([[5, 10], [6, 2]], 2));
  assert.ok(!playerDone([[5, 10], [6]], 2));
});

t('one frame game', () => {
  assert.equal(score([[X, 4, 3]], 1).total, 22);
  assert.ok(frameComplete([3, 4], true));
  assert.ok(!frameComplete([X, 4], true));
});

t('last frame marks and standing', () => {
  assert.deepEqual(marks([X, X, X], true), ['X', 'X', 'X']);
  assert.deepEqual(marks([X, 5, 10], true), ['X', '5', '/']);
  assert.deepEqual(marks([5, 10, X], true), ['5', '/', 'X']);
  assert.deepEqual(marks([0, 15, 0], true), ['-', '/', '-']);
  assert.equal(standing([X, 5], true), 10);
  assert.equal(standing([5, 10], true), 15);
  assert.equal(standing([4], false), 11);
});

t('validation', () => {
  assert.ok(validFrame([X], false));
  assert.ok(!validFrame([X, 0], false));
  assert.ok(!validFrame([10, 6], false));
  assert.ok(!validFrame([3], false));
  assert.ok(validFrame([3], false, true));
  assert.ok(validFrame([X, 5, 10], true));
  assert.ok(!validFrame([X, 5, 11], true));
  assert.ok(!validFrame([3, 4, 5], true));
  assert.ok(!validFrame([16], false));
  assert.ok(!validFrame([2.5, 1], false));
});

t('turn order: everyone plays frame 1, then frame 2', () => {
  const ps = [{ frames: [] }, { frames: [] }];
  assert.deepEqual(turn(ps, 2), { pi: 0, f: 0, roll: 0, up: 15 });
  ps[0].frames[0] = [4];
  assert.equal(turn(ps, 2).pi, 0);
  assert.equal(turn(ps, 2).up, 11);
  ps[0].frames[0] = [4, 5];
  assert.equal(turn(ps, 2).pi, 1);
  ps[1].frames[0] = [X];
  assert.deepEqual(turn(ps, 2), { pi: 0, f: 1, roll: 0, up: 15 });
  ps[0].frames[1] = [1, 1]; ps[1].frames[1] = [X, X, 3];
  assert.equal(turn(ps, 2), null);
  const r = ranking(ps, 2);
  assert.equal(r[0].total, 45 + 33);
  assert.equal(r[0].place, 1);
});

t('late joiner waits until the current player finishes the frame', () => {
  const ps = [{ frames: [[3, 4], [5]] }, { frames: [[X]] }, { frames: [] }];
  assert.deepEqual(turn(ps, 3), { pi: 0, f: 1, roll: 1, up: 10 });
  ps[0].frames[1] = [5, 1];
  assert.equal(turn(ps, 3).pi, 2);
  assert.equal(turn(ps, 3).f, 0);
});

t('ties share place', () => {
  const r = ranking([{ frames: [[1, 1]] }, { frames: [[2, 0]] }, { frames: [[0, 1]] }], 1);
  assert.deepEqual(r.map((x) => x.place), [1, 1, 3]);
});

console.log('all tests passed');
