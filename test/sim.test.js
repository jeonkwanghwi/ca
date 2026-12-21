import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, ROWS, U, CELL, DIR, PSTATE, ITEM, CMD_BOMB, CMD_USE, BOMB_TICKS, FLAME_TICKS, STUCK_TICKS,
  STUCK_GRACE, ROUND_TICKS, BASE_SPEED, MAX, SLOTS, slotFlag, WIGGLE_NEED, HIT, HIT_SIDE,
} from '../shared/constants.js';
import { stepMove, idxOf, spiralOrder } from '../shared/sim.js';
import { MAPS, buildMap } from '../shared/maps.js';
import { Game } from '../server/game.js';

const { ALIVE, STUCK, OUT } = PSTATE;

function emptyGame(roster, mode = 'ffa') {
  const g = new Game({ mapId: 'sugar', mode, roster, rng: () => 0.99 }); // 0.99 → 아이템 안 나옴
  g.grid.fill(CELL.EMPTY);
  return g;
}
const roster2 = [
  { id: 1, name: 'a', char: 0, team: 0 },
  { id: 2, name: 'b', char: 1, team: 1 },
];
function place(g, id, cx, cy) {
  const p = g.players.get(id);
  p.x = cx * U;
  p.y = cy * U;
  return p;
}
let seq = 0;
function cmd(g, id, dir, flags = 0) {
  g.pushCommands(id, [[++seq, dir, flags]]);
}
const cellOfX = (p) => Math.round(p.x / U);
function run(g, n) {
  for (let i = 0; i < n; i++) g.step();
}

test('맵: 크기, 시작 위치 8곳, 벽에 갇힌 칸 없음', () => {
  for (const def of MAPS) {
    const rows = def.half || def.quad;
    assert.equal(rows.length, def.half ? ROWS : 7, def.id);
    for (const row of rows) assert.equal(row.length, 8, def.id);
    const m = buildMap(def.id);
    assert.equal(m.grid.length, COLS * ROWS);
    assert.equal(m.spawns.length, 8, def.id);
    assert.equal(m.spawns.filter((s) => s.side === 0).length, 4);

    // 벽이 아닌 모든 칸이 서로 이어져 있어야 한다 (블록은 부술 수 있으니 통과로 취급)
    const seen = new Set();
    const stack = [idxOf(m.spawns[0].cx, m.spawns[0].cy)];
    while (stack.length) {
      const i = stack.pop();
      if (seen.has(i)) continue;
      seen.add(i);
      const x = i % COLS;
      const y = (i - x) / COLS;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const c = m.grid[idxOf(nx, ny)];
        if (c !== CELL.WALL && c !== CELL.WATER) stack.push(idxOf(nx, ny));
        else if (m.divided && nx === (COLS - 1) / 2 && dy === 0) {
          // 점프: 가운데 벽 한 칸을 넘어 반대편으로
          const lx = nx + dx;
          if (lx >= 0 && lx < COLS && m.grid[idxOf(lx, ny)] !== CELL.WALL) stack.push(idxOf(lx, ny));
        }
      }
    }
    if (m.divided) {
      for (let y = 0; y < ROWS; y++) assert.equal(m.grid[idxOf((COLS - 1) / 2, y)], CELL.WALL, `${def.id}: 가운데 세로줄은 모두 벽`);
      const jumps = m.items.filter((it) => it.type === ITEM.JUMP);
      assert.ok(jumps.some((it) => it.cx < (COLS - 1) / 2) && jumps.some((it) => it.cx > (COLS - 1) / 2), `${def.id}: 양쪽에 점프 아이템`);
    }
    const open = [...m.grid].filter((c) => c !== CELL.WALL && c !== CELL.WATER).length;
    assert.equal(seen.size, open, `${def.id}: 벽으로 막힌 구역이 있음`);

    // 시작 위치 주변에 첫 폭탄을 피할 빈칸이 있어야 한다 (빈칸 3칸 이상 연결)
    for (const s of m.spawns) {
      const region = new Set();
      const st = [idxOf(s.cx, s.cy)];
      while (st.length) {
        const i = st.pop();
        if (region.has(i)) continue;
        region.add(i);
        const x = i % COLS;
        const y = (i - x) / COLS;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          if (m.grid[idxOf(nx, ny)] === CELL.EMPTY) st.push(idxOf(nx, ny));
        }
      }
      assert.ok(region.size >= 3, `${def.id}: (${s.cx},${s.cy}) 주변이 너무 좁음`);
    }
  }
});

test('이동: 빈 통로를 정해진 속도로 가고 벽 앞에서 멈춘다', () => {
  const p = { x: 0, y: 0, dir: 2, state: ALIVE, spd: 0 };
  const solid = (cx, cy) => cx < 0 || cy < 0 || cx > 3 || cy > 3;
  stepMove(p, DIR.RIGHT, solid);
  assert.equal(p.x, BASE_SPEED);
  for (let i = 0; i < 200; i++) stepMove(p, DIR.RIGHT, solid);
  assert.equal(p.x, 3 * U);
  assert.equal(stepMove(p, DIR.RIGHT, solid), false);
  assert.equal(p.dir, DIR.RIGHT);
});

test('이동: 통로에서 어긋나 있으면 중심으로 미끄러진 뒤 전진한다', () => {
  // (1,1)에 벽. 플레이어가 x=0 열에서 y=1.3 위치, 오른쪽으로 가려 함 → 가까운 행(1)은 막힘, 먼 행(2)로 미끄러짐
  const solid = (cx, cy) => cx < 0 || cy < 0 || cx > 4 || cy > 4 || (cx === 1 && cy === 1);
  const p = { x: 0, y: 1300, dir: 2, state: ALIVE, spd: 0 };
  for (let i = 0; i < 40; i++) stepMove(p, DIR.RIGHT, solid);
  assert.equal(p.y, 2 * U);
  assert.ok(p.x > 0);
});

test('이동: 빈 땅에서 →↑를 짧게 번갈아 누르면 계단식으로 올라간다', () => {
  const solid = (cx, cy) => cx < 0 || cy < 0 || cx > 14 || cy > 12;
  for (const tap of [4, 8, 12]) {
    const p = { x: 2 * U, y: 10 * U, dir: 2, state: ALIVE, spd: 0 };
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < tap; i++) stepMove(p, DIR.RIGHT, solid);
      for (let i = 0; i < tap; i++) stepMove(p, DIR.UP, solid);
    }
    const moved = 5 * tap * BASE_SPEED;
    assert.equal(p.x, 2 * U + moved, `${tap}틱씩: 오른쪽으로 누른 만큼 감`);
    assert.equal(p.y, 10 * U - moved, `${tap}틱씩: 위로 누른 만큼 감`);
  }
});

test('이동: 두 줄에 걸친 채 한 줄이 막힌 통로로 가면 열린 줄로 미끄러져 들어간다', () => {
  // (3,2)만 벽. y=2.4에서 오른쪽으로 → x=2 경계에서 2행은 막혔으니 3행으로 미끄러져 지나간다
  const solid = (cx, cy) => cx < 0 || cy < 0 || cx > 6 || cy > 6 || (cx === 3 && cy === 2);
  const p = { x: 2 * U, y: 2400, dir: 4, state: ALIVE, spd: 0 };
  for (let i = 0; i < 90; i++) stepMove(p, DIR.RIGHT, solid);
  assert.equal(p.y, 3 * U);
  assert.equal(p.x, 6 * U);
});

test('물: 걸어 들어갈 수 없지만 폭발 줄기는 넘어간다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 5, 5);
  const b = place(g, 2, 8, 5);
  a.range = 3;
  g.grid[idxOf(6, 5)] = CELL.WATER;
  g.grid[idxOf(7, 5)] = CELL.WATER;
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  place(g, 1, 5, 9);
  run(g, BOMB_TICKS);
  assert.ok(g.flames.has(idxOf(8, 5)), '물 두 칸 건너편까지 줄기가 닿음');
  assert.equal(b.state, STUCK, '물 건너편 사람이 갇힘');

  const p = { x: 5 * U, y: 5 * U, dir: 4, state: ALIVE, spd: 0 };
  for (let i = 0; i < 30; i++) stepMove(p, DIR.RIGHT, (cx, cy) => g.solid(cx, cy, p));
  assert.equal(p.x, 5 * U, '물 앞에서 멈춤');
});

test('폭탄: 범위만큼 십자로 터지고 블록에서 멈춘다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 5, 5);
  place(g, 2, 14, 12);
  a.range = 3;
  g.grid[idxOf(7, 5)] = CELL.BLOCK;
  g.grid[idxOf(5, 4)] = CELL.WALL;
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  assert.equal(g.bombs.size, 1);
  place(g, 1, 0, 12);
  run(g, BOMB_TICKS);
  assert.equal(g.bombs.size, 0);
  const f = (x, y) => g.flames.has(idxOf(x, y));
  assert.ok(f(5, 5) && f(6, 5) && f(2, 5) && f(5, 8));
  assert.ok(!f(1, 5) && !f(5, 9), '범위 밖');
  assert.ok(!f(5, 4) && !f(5, 3), '벽 뒤');
  assert.ok(!f(8, 5), '블록 뒤');
  assert.equal(g.grid[idxOf(7, 5)], CELL.EMPTY, '블록 파괴');
  assert.equal(a.active, 0);
  run(g, FLAME_TICKS + 1);
  assert.equal(g.flames.size, 0);
});

test('폭탄: 블록을 부순 줄기는 부서진 자리로 들어온 사람을 가두지 않는다', () => {
  // [폭탄][블록][사람] → 폭발 직후 사람이 왼쪽(부서진 자리)으로 들어간다
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  const b = place(g, 2, 5, 3);
  g.grid[idxOf(4, 3)] = CELL.BLOCK;
  a.range = 3;
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  place(g, 1, 3, 0); // 폭탄 주인은 멀리
  run(g, BOMB_TICKS);
  assert.equal(g.grid[idxOf(4, 3)], CELL.EMPTY, '블록이 부서짐');
  assert.equal(b.state, ALIVE, '블록 뒤에 있던 사람은 안전');
  for (let i = 0; i < 20; i++) {
    cmd(g, 2, DIR.LEFT);
    g.step();
  }
  assert.ok(b.x <= 4 * U, '부서진 자리로 들어감');
  assert.equal(b.state, ALIVE, '이미 블록을 부순 줄기에는 맞지 않음');
});

test('폭탄: 블록이 있어도 블록 앞까지 뻗은 줄기는 그대로 사람을 가둔다', () => {
  // [폭탄][사람][빈칸][블록] → 블록 앞 칸에 서 있던 사람은 맞는다
  const g1 = emptyGame(roster2);
  const a1 = place(g1, 1, 2, 3);
  const b1 = place(g1, 2, 3, 3);
  g1.grid[idxOf(5, 3)] = CELL.BLOCK;
  a1.range = 4;
  cmd(g1, 1, 0, CMD_BOMB);
  g1.step();
  place(g1, 1, 2, 0);
  b1.x = 3 * U; // 폭탄 위에서 시작하지 않도록 옆 칸에 그대로 둔다
  run(g1, BOMB_TICKS);
  assert.equal(g1.grid[idxOf(5, 3)], CELL.EMPTY, '블록이 부서짐');
  assert.equal(b1.state, STUCK, '블록 앞 줄기에 맞음');

  // [폭탄][빈칸][빈칸][블록][사람] → 폭발 직후 블록 앞 빈칸(줄기가 남은 칸)으로 들어가면 맞는다
  const g2 = emptyGame(roster2);
  const a2 = place(g2, 1, 2, 3);
  const b2 = place(g2, 2, 6, 3);
  g2.grid[idxOf(5, 3)] = CELL.BLOCK;
  a2.range = 4;
  cmd(g2, 1, 0, CMD_BOMB);
  g2.step();
  place(g2, 1, 2, 0);
  run(g2, BOMB_TICKS);
  assert.equal(b2.state, ALIVE, '블록 뒤에서는 안전');
  for (let i = 0; i < 25 && b2.state === ALIVE; i++) {
    cmd(g2, 2, DIR.LEFT);
    g2.step();
  }
  assert.equal(b2.state, STUCK, '부서진 자리를 지나 줄기가 남은 칸에 닿으면 맞음');
  assert.ok(b2.x < 5 * U, '부서진 자리(5,3)에서는 맞지 않고 그 너머에서 맞음');
});

test('폭탄: 다른 폭탄을 연쇄로 터뜨린다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  place(g, 2, 14, 12);
  a.bombs = 2;
  a.range = 2;
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  place(g, 1, 5, 3);
  run(g, 60);
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  place(g, 1, 0, 12);
  assert.equal(g.bombs.size, 2);
  run(g, BOMB_TICKS - 61);
  assert.equal(g.bombs.size, 0, '두 번째 폭탄도 같이 터져야 함');
  assert.ok(g.flames.has(idxOf(7, 3)));
});

test('폭탄: 놓은 사람은 빠져나올 수 있지만 다시 들어갈 수 없다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  place(g, 2, 14, 12);
  cmd(g, 1, 0, CMD_BOMB);
  g.step();
  for (let i = 0; i < 30; i++) {
    cmd(g, 1, DIR.RIGHT);
    g.step();
  }
  assert.ok(a.x >= 4 * U, '폭탄 위에서 빠져나옴');
  for (let i = 0; i < 60; i++) {
    cmd(g, 1, DIR.LEFT);
    g.step();
  }
  assert.equal(a.x, 4 * U, '폭탄 칸으로 못 돌아감');
});

test('개인전: 폭발에 맞으면 갇히고, 시간이 지나면 탈락해 상대가 이긴다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  place(g, 2, 14, 12);
  cmd(g, 1, 0, CMD_BOMB);
  run(g, BOMB_TICKS + 1);
  assert.equal(a.state, STUCK);
  assert.equal(g.over, false);
  run(g, STUCK_TICKS + 1);
  assert.equal(a.state, OUT);
  assert.equal(g.over, true);
  assert.deepEqual(g.result, { type: 'player', id: 2 });
  assert.deepEqual(g.winners(), [2]);
});

test('버둥 탈출: 갇힌 채 ←→를 번갈아 누르면 빠져나온다. 같은 방향을 계속 누르거나 갇힌 직후엔 소용없다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  place(g, 2, 12, 10);
  a.state = STUCK;
  a.t = STUCK_TICKS;
  for (let i = 0; i < STUCK_GRACE - 2; i++) {
    cmd(g, 1, i % 2 ? DIR.LEFT : DIR.RIGHT);
    g.step();
  }
  assert.equal(a.wiggle, 0, '갇힌 직후 버둥거림은 세지 않음');
  for (let i = 0; i < 60; i++) {
    cmd(g, 1, DIR.LEFT);
    g.step();
  }
  assert.ok(a.wiggle <= 1, '같은 방향을 누르고 있으면 한 번만 셈');
  for (let i = 0; i < WIGGLE_NEED * 2 && a.state === STUCK; i++) {
    cmd(g, 1, i % 2 ? DIR.LEFT : DIR.RIGHT);
    g.step();
  }
  assert.equal(a.state, ALIVE, '빠져나옴');
  assert.ok(a.inv > 0, '빠져나온 직후 무적');
  assert.ok(g.events.some((e) => e[0] === 'free' && e[1] === 1 && e[2] === 1));
  // 두 번째 탈출은 더 많이 버둥거려야 한다
  a.state = STUCK;
  a.t = STUCK_TICKS;
  a.wiggle = 0;
  let n = 0;
  for (let i = 0; i < STUCK_GRACE; i++) g.step();
  while (a.state === STUCK && n < 200) {
    cmd(g, 1, n % 2 ? DIR.LEFT : DIR.RIGHT);
    g.step();
    n++;
  }
  assert.ok(n > WIGGLE_NEED + 5, `두 번째 탈출은 ${n}번 만에 (첫 번째보다 많이)`);
});

test('폭발 판정: 몸이 절반 넘게 불길에 들어가야 맞는다', () => {
  for (const [dx, hit] of [[HIT - 1, true], [HIT, false], [500, true], [600, false]]) {
    const g = emptyGame(roster2);
    const a = place(g, 1, 5, 5);
    place(g, 2, 12, 10);
    a.x = 5 * U + dx; // 5번 칸 중심에서 오른쪽으로 dx만큼
    g.flames.set(idxOf(5, 5), { t: 10, owner: 2 });
    g.step();
    assert.equal(a.state === STUCK, hit, `칸 중심에서 ${dx} 떨어지면 ${hit ? '맞음' : '안 맞음'}`);
  }
});

test('선 걸치기: 가로 물줄기 옆에 걸친 건 봐주고, 줄기 끝으로 들어가거나 가로지르면 맞는다', () => {
  const cases = [
    // [x 위치, y 위치, 맞는지] — 줄기는 (4,5)~(6,5) 가로
    [5 * U, 5 * U + HIT_SIDE + 50, false], // 아래쪽 옆면에 걸침: 봐줌
    [5 * U, 5 * U - HIT_SIDE - 50, false], // 위쪽 옆면에 걸침: 봐줌
    [5 * U, 5 * U + HIT_SIDE - 50, true], // 많이 들어감: 맞음
    [6 * U + HIT - 50, 5 * U, true], // 줄기 끝으로 들어감: 그대로 맞음
  ];
  for (const [x, y, hit] of cases) {
    const g = emptyGame(roster2);
    const a = place(g, 1, 5, 5);
    place(g, 2, 12, 10);
    a.x = x;
    a.y = y;
    for (const cx of [4, 5, 6]) g.flames.set(idxOf(cx, 5), { t: 10, owner: 2 });
    g.step();
    assert.equal(a.state === STUCK, hit, `(${x}, ${y}) ${hit ? '맞음' : '안 맞음'}`);
  }
});

test('개인전: 갇힌 상대를 건드리면 바로 탈락시킨다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  const b = place(g, 2, 9, 9);
  cmd(g, 1, 0, CMD_BOMB);
  run(g, BOMB_TICKS + 1);
  assert.equal(a.state, STUCK);
  run(g, FLAME_TICKS + STUCK_GRACE);
  place(g, 2, 3, 3);
  g.step();
  assert.equal(a.state, OUT);
  assert.equal(b.kills, 1);
  assert.deepEqual(g.result, { type: 'player', id: 2 });
});

test('팀전: 같은 편이 닿으면 구출, 상대가 닿으면 탈락', () => {
  const roster = [
    { id: 1, name: 'a', char: 0, team: 0 },
    { id: 2, name: 'b', char: 1, team: 0 },
    { id: 3, name: 'c', char: 2, team: 1 },
  ];
  const g = emptyGame(roster, 'team');
  const a = place(g, 1, 3, 3);
  place(g, 2, 9, 9);
  place(g, 3, 14, 12);
  cmd(g, 1, 0, CMD_BOMB);
  run(g, BOMB_TICKS + 1);
  assert.equal(a.state, STUCK);
  run(g, FLAME_TICKS + STUCK_GRACE);
  place(g, 2, 3, 3);
  g.step();
  assert.equal(a.state, ALIVE, '구출됨');
  assert.ok(a.inv > 0, '구출 직후 무적');

  // 다시 갇히게 한 뒤 상대가 닿으면 탈락
  place(g, 2, 9, 9);
  run(g, 100);
  cmd(g, 1, 0, CMD_BOMB);
  run(g, BOMB_TICKS + 1);
  assert.equal(a.state, STUCK);
  run(g, FLAME_TICKS + STUCK_GRACE);
  place(g, 3, 3, 3);
  g.step();
  assert.equal(a.state, OUT);
  assert.equal(g.over, false, '0번 팀에 한 명 남음');
  g.removePlayer(2);
  assert.equal(g.over, true);
  assert.deepEqual(g.result, { type: 'team', team: 1 });
  assert.deepEqual(g.winners(), [3]);
});

test('아이템: 주우면 능력치가 오르고, 소다로 스스로 탈출한다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 3, 3);
  place(g, 2, 14, 12);
  const drop = (type, cx, cy) => g.items.set(idxOf(cx, cy), { id: 99, idx: idxOf(cx, cy), cx, cy, type, protect: 0 });
  drop(ITEM.COUNT, 3, 3);
  g.step();
  assert.equal(a.bombs, 2);
  drop(ITEM.MAX, 3, 3);
  g.step();
  assert.equal(a.range, MAX.range);
  drop(ITEM.SODA, 3, 3);
  g.step();
  assert.deepEqual(a.slots, [ITEM.SODA], '소다는 1번 칸에 들어감');
  a.state = STUCK;
  a.t = 100;
  cmd(g, 1, 0, CMD_USE);
  g.step();
  assert.equal(a.state, ALIVE);
  assert.deepEqual(a.slots, []);
});

test('서든데스: 시간이 지나면 바깥부터 벽이 떨어지고 결국 판이 끝난다', () => {
  const g = emptyGame(roster2);
  place(g, 1, 0, 0);
  place(g, 2, 7, 6);
  g.tick = ROUND_TICKS - 1;
  g.step();
  assert.equal(g.grid[idxOf(0, 0)], CELL.WALL);
  assert.equal(g.players.get(1).state, OUT);
  assert.equal(g.over, true);
  assert.equal(spiralOrder().length, COLS * ROWS);
  assert.equal(new Set(spiralOrder()).size, COLS * ROWS);
});

test('밀기 장갑: 폭탄 앞에서 밀면 막힐 때까지 미끄러지고, 장갑이 없으면 안 밀린다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 2, 3);
  place(g, 2, 14, 12);
  g.grid[idxOf(9, 3)] = CELL.WALL;
  // 상대 폭탄을 오른쪽 칸에 둔다
  const other = g.players.get(2);
  other.x = 3 * U;
  other.y = 3 * U;
  g.placeBomb(other);
  place(g, 2, 14, 12);
  g.bombs.get(idxOf(3, 3)).pass.clear();

  for (let i = 0; i < 5; i++) {
    cmd(g, 1, DIR.RIGHT);
    g.step();
  }
  assert.ok(g.bombs.has(idxOf(3, 3)), '장갑이 없으면 그대로');

  a.push = 1;
  cmd(g, 1, DIR.RIGHT);
  g.step();
  run(g, 40);
  assert.ok(g.bombs.has(idxOf(8, 3)), '벽 앞까지 미끄러짐');
  assert.equal(g.bombs.size, 1);
});

test('점프: 한 칸(벽)을 넘어 두 칸 앞 빈칸에 내려앉고, 아이템을 하나 쓴다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 2, 3);
  place(g, 2, 14, 12);
  g.grid[idxOf(3, 3)] = CELL.WALL;
  a.slots = [ITEM.JUMP, ITEM.JUMP];
  a.dir = DIR.RIGHT;

  // 키를 계속 누르고 있어도 한 번만 뛴다
  for (let i = 0; i < 5; i++) {
    cmd(g, 1, 0, CMD_USE);
    g.step();
  }
  assert.equal(a.x, 4 * U);
  assert.equal(a.y, 3 * U);
  assert.deepEqual(a.slots, [ITEM.JUMP], '쓴 칸은 비고 뒤 칸이 앞으로');

  // 내려앉을 칸이 벽이면 뛰지 않는다
  g.grid[idxOf(6, 3)] = CELL.WALL;
  run(g, 30);
  cmd(g, 1, DIR.RIGHT, CMD_USE);
  g.step();
  assert.ok(a.x < 6 * U, '벽 위로는 못 내려앉음');
  assert.deepEqual(a.slots, [ITEM.JUMP], '실패한 점프는 아이템을 쓰지 않음');
});

test('아이템 칸: 숫자 키로 그 칸을 쓰고, 지금 못 쓰는 아이템은 칸에 남는다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 2, 3);
  place(g, 2, 14, 12);
  a.slots = [ITEM.JUMP, ITEM.SODA];
  a.state = STUCK;
  a.t = STUCK_TICKS;
  cmd(g, 1, DIR.RIGHT, slotFlag(1)); // 갇혀 있을 땐 점프 못 씀
  g.step();
  assert.equal(a.state, STUCK);
  assert.deepEqual(a.slots, [ITEM.JUMP, ITEM.SODA]);
  cmd(g, 1, 0, slotFlag(2)); // 2번 소다로 탈출
  g.step();
  assert.equal(a.state, ALIVE);
  assert.deepEqual(a.slots, [ITEM.JUMP]);
  cmd(g, 1, 0, slotFlag(5)); // 빈 칸은 아무 일 없음
  g.step();
  assert.deepEqual(a.slots, [ITEM.JUMP]);

  // 칸이 다 차면 쓰는 아이템은 줍지 않고 바닥에 남긴다 (능력치 아이템은 그대로 먹음)
  a.slots = new Array(SLOTS).fill(ITEM.SODA);
  const idx = idxOf(cellOfX(a), 3);
  g.items.set(idx, { id: 999, idx, cx: idx % COLS, cy: 3, type: ITEM.JUMP, protect: 0 });
  g.step();
  assert.equal(a.slots.length, SLOTS);
  assert.ok(g.items.has(idx), '점프 아이템이 바닥에 남음');
  g.items.set(idx, { id: 1000, idx, cx: idx % COLS, cy: 3, type: ITEM.COUNT, protect: 0 });
  g.step();
  assert.equal(a.bombs, 2);
});

test('얼음 장벽 맵: 가운데가 막혀 있고 시작부터 양쪽에 점프 아이템이 있다', () => {
  const g = new Game({ mapId: 'divide', mode: 'team', roster: roster2, rng: () => 0.5 });
  const jumps = [...g.items.values()].filter((it) => it.type === ITEM.JUMP);
  assert.ok(jumps.length >= 2);
  const p1 = g.players.get(1);
  const p2 = g.players.get(2);
  assert.ok((p1.x < 7 * U) !== (p2.x < 7 * U), '팀전은 벽 양쪽에서 시작');
});

test('탈락하면 모은 아이템이 맵에 흩어진다', () => {
  const g = emptyGame(roster2);
  const a = place(g, 1, 0, 0);
  place(g, 2, 14, 12);
  a.bombs += 2;
  a.range += 1;
  a.push = 1;
  g.eliminate(a, 2);
  assert.equal(g.items.size, 4);
  const types = [...g.items.values()].map((it) => it.type).sort();
  assert.deepEqual(types, [ITEM.COUNT, ITEM.COUNT, ITEM.RANGE, ITEM.PUSH].sort());
});

test('혼자 하는 판: 바로 끝나지 않고 탈락해야 끝난다', () => {
  for (const mode of ['ffa', 'team']) {
    const g = emptyGame([{ id: 1, name: 'a', char: 0, team: 0 }], mode);
    place(g, 1, 0, 0);
    run(g, 10);
    assert.equal(g.over, false, mode);
    g.players.get(1).state = OUT;
    g.step();
    assert.equal(g.over, true, mode);
    assert.deepEqual(g.result, { type: 'draw' });
  }
});

test('팀전 시작 위치: 팀끼리 같은 쪽에서 시작한다', () => {
  const roster = [];
  for (let i = 1; i <= 8; i++) roster.push({ id: i, name: 'p' + i, char: i - 1, team: i % 2 });
  const g = new Game({ mapId: 'mint', mode: 'team', roster });
  const cells = new Set();
  for (const p of g.players.values()) {
    assert.equal(p.x < (COLS * U) / 2, p.team === 0);
    cells.add(`${p.x},${p.y}`);
  }
  assert.equal(cells.size, 8, '시작 위치가 겹치지 않음');
});
