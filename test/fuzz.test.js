// 무작위 입력으로 8인 대전을 여러 판 돌려 규칙이 깨지지 않는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLS, ROWS, U, CELL, PSTATE, CMD_BOMB, CMD_USE, ROUND_TICKS, SHRINK_EVERY } from '../shared/constants.js';
import { idxOf, cellOf } from '../shared/sim.js';
import { MAP_IDS } from '../shared/maps.js';
import { Game } from '../server/game.js';

function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function check(g) {
  const owned = new Map();
  for (const b of g.bombs.values()) {
    assert.equal(g.grid[b.idx], CELL.EMPTY, '폭탄은 빈칸에만');
    owned.set(b.owner, (owned.get(b.owner) || 0) + 1);
  }
  for (const it of g.items.values()) assert.equal(g.grid[it.idx], CELL.EMPTY, '아이템은 빈칸에만');
  for (const p of g.players.values()) {
    assert.equal(p.active, owned.get(p.id) || 0, '놓은 폭탄 수가 맞음');
    if (p.state === PSTATE.OUT) continue;
    assert.ok(p.x >= 0 && p.x <= (COLS - 1) * U && p.y >= 0 && p.y <= (ROWS - 1) * U, '맵 안에 있음');
    assert.ok(p.x % U === 0 || p.y % U === 0, '한 축은 칸에 맞아 있음');
    assert.equal(g.grid[idxOf(cellOf(p.x), cellOf(p.y))], CELL.EMPTY, '벽이나 블록 속에 있지 않음');
  }
}

function play(seed, { mode, mapId, players, bombRate }) {
  const rng = mulberry32(seed);
  const roster = [];
  for (let i = 1; i <= players; i++) roster.push({ id: i, name: 'p' + i, char: i % 8, team: i % 2 });
  const g = new Game({ mapId, mode, roster, rng });
  const dirs = new Map(roster.map((r) => [r.id, 0]));
  let seq = 0;
  const limit = ROUND_TICKS + COLS * ROWS * SHRINK_EVERY + 200;
  while (!g.over && g.tick < limit) {
    for (const r of roster) {
      if (rng() < 0.06) dirs.set(r.id, Math.floor(rng() * 5));
      const flags = (rng() < bombRate ? CMD_BOMB : 0) | (rng() < 0.02 ? CMD_USE : 0);
      const dir = dirs.get(r.id);
      if (dir || flags) g.pushCommands(r.id, [[++seq, dir, flags]]);
    }
    g.step();
    if (g.tick % 7 === 0) check(g);
    if (g.tick % 2 === 0) JSON.stringify(g.snapshot());
  }
  check(g);
  assert.equal(g.over, true, `판이 끝나야 함 (seed ${seed})`);
  assert.ok(['player', 'team', 'draw'].includes(g.result.type));
  // 끝난 뒤에도 계속 돌려도 문제없어야 한다 (결과 화면 동안 서버가 계속 진행)
  for (let i = 0; i < 300; i++) g.step();
  check(g);
  return g;
}

test('무작위 8인 대전 40판: 규칙이 유지되고 반드시 끝난다', () => {
  const results = { player: 0, team: 0, draw: 0 };
  for (let seed = 1; seed <= 40; seed++) {
    const g = play(seed, {
      mode: seed % 2 ? 'ffa' : 'team',
      mapId: MAP_IDS[seed % MAP_IDS.length],
      players: 2 + (seed % 7),
      bombRate: 0.02,
    });
    results[g.result.type]++;
  }
  assert.ok(results.player + results.team > 20, JSON.stringify(results));
});

test('아무도 폭탄을 안 놓아도 서든데스로 판이 끝난다', () => {
  for (let seed = 100; seed < 104; seed++) {
    const g = play(seed, { mode: seed % 2 ? 'ffa' : 'team', mapId: MAP_IDS[seed % MAP_IDS.length], players: 8, bombRate: 0 });
    assert.ok(g.tick >= ROUND_TICKS);
  }
});
