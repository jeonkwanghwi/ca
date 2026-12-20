import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_MAX } from '../shared/constants.js';
import { Room } from '../server/room.js';

function fakeWs() {
  return { readyState: 1, sent: [], send(data) { this.sent.push(JSON.parse(data)); } };
}
const last = (ws, t) => ws.sent.filter((m) => m.t === t).at(-1);

test('대기실: 모두 준비해야 방장이 시작할 수 있고, 판이 끝나면 준비가 풀린다', () => {
  const room = new Room('1234', { minPlayers: 2 });
  const wa = fakeWs();
  const wb = fakeWs();
  const a = room.add(wa, 'a');
  const b = room.add(wb, 'b');

  room.onMessage(a, { t: 'start' });
  assert.equal(room.phase, 'lobby');
  assert.match(last(wa, 'err').msg, /준비/);

  room.onMessage(a, { t: 'ready', on: true }); // 방장은 준비할 필요 없음
  assert.equal(a.ready, false);
  room.onMessage(b, { t: 'ready', on: true });
  assert.equal(last(wa, 'room').players[1].ready, true);

  room.onMessage(a, { t: 'start' });
  assert.equal(room.phase, 'countdown');
  room.onMessage(b, { t: 'ready', on: false }); // 진행 중엔 바뀌지 않음
  assert.equal(b.ready, true);

  room.game.over = true;
  room.phase = 'result';
  room.phaseEnds = 0;
  room.update(0, 1);
  assert.equal(room.phase, 'lobby');
  assert.equal(b.ready, false);
});

test('채팅: 모두에게 전달하고, 길이를 자르고, 너무 빠른 연속 입력은 무시한다', () => {
  const room = new Room('1234');
  const wa = fakeWs();
  const wb = fakeWs();
  const a = room.add(wa, 'a');
  room.add(wb, 'b');

  room.onMessage(a, { t: 'chat', text: '  안녕 <b>\n' });
  assert.deepEqual(last(wb, 'chat'), { t: 'chat', id: a.id, name: 'a', text: '안녕 <b>' });

  room.onMessage(a, { t: 'chat', text: '도배' });
  assert.equal(wb.sent.filter((m) => m.t === 'chat').length, 1);

  a.chatAt = 0;
  room.onMessage(a, { t: 'chat', text: 'x'.repeat(200) });
  assert.equal(last(wb, 'chat').text.length, CHAT_MAX);

  a.chatAt = 0;
  room.onMessage(a, { t: 'chat', text: '   ' });
  assert.equal(wb.sent.filter((m) => m.t === 'chat').length, 2);
});
