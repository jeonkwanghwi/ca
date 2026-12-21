// 개발·테스트용 봇. 실제 플레이어처럼 서버에 접속해 돌아다니며 폭탄을 놓는다.
// 사용: node tools/bots.mjs <서버주소> <방번호|new> <봇 수> [ffa|team] [판 수]
//  예) node tools/bots.mjs http://localhost:3000 1234 7
//      node tools/bots.mjs http://localhost:3000 new 8 team 3   (봇끼리 방을 만들어 3판 진행)
import WebSocket from 'ws';
import { COLS, ROWS, U, CELL, DX, DY, PSTATE, ITEM, CMD_BOMB, TICK_MS, slotFlag } from '../shared/constants.js';
import { idxOf, inBounds, cellOf } from '../shared/sim.js';

export class Bot {
  constructor(url, name, { onRoom, onOver } = {}) {
    this.name = name;
    this.onRoom = onRoom;
    this.onOver = onOver;
    this.ws = new WebSocket(url.replace(/^http/, 'ws') + '/ws');
    this.id = 0;
    this.code = null;
    this.room = null;
    this.game = null;
    this.seq = 0;
    this.path = [];
    this.wait = 0;
    this.ready = new Promise((res, rej) => {
      this.ws.on('open', res);
      this.ws.on('error', rej);
    });
    this.ws.on('message', (raw) => this.onMessage(JSON.parse(raw.toString())));
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  send(obj) {
    if (this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  close() {
    clearInterval(this.timer);
    this.ws.close();
  }

  onMessage(msg) {
    if (msg.t === 'welcome') {
      this.id = msg.id;
      this.code = msg.code;
    } else if (msg.t === 'room') {
      this.room = msg;
      if (msg.phase === 'lobby') {
        this.game = null;
        const me = msg.players.find((p) => p.id === this.id);
        if (me && !me.ready && msg.host !== this.id) this.send({ t: 'ready', on: true });
      }
      if (this.onRoom) this.onRoom(msg, this);
    } else if (msg.t === 'start') {
      this.game = { grid: Uint8Array.from(msg.grid, Number), players: new Map(), bombs: [], flames: new Set(), me: null };
      this.path = [];
      if (msg.snap) this.applySnap(msg.snap);
    } else if (msg.t === 's' && this.game) {
      this.applySnap(msg);
    } else if (msg.t === 'over') {
      if (this.onOver) this.onOver(msg, this);
    } else if (msg.t === 'err') {
      this.lastError = msg.msg;
    }
  }

  applySnap(s) {
    const g = this.game;
    if (s.g) g.grid = Uint8Array.from(s.g, Number);
    for (const e of s.p) {
      g.players.set(e[0], { id: e[0], x: e[1], y: e[2], state: e[4], bombs: e[6], range: e[7], slots: e[9] });
    }
    g.me = g.players.get(this.id) || null;
    g.bombs = s.b.map(([id, cx, cy, t, owner, pass]) => ({ cx, cy, t, owner, pass }));
    g.flames = new Set(s.f);
  }

  dangerMap(extra) {
    const g = this.game;
    const danger = new Set(g.flames);
    const bombs = extra ? [...g.bombs, extra] : g.bombs;
    for (const b of bombs) {
      const owner = g.players.get(b.owner);
      const range = owner ? owner.range : 2;
      danger.add(idxOf(b.cx, b.cy));
      for (let d = 1; d <= 4; d++) {
        for (let i = 1; i <= range; i++) {
          const cx = b.cx + DX[d] * i;
          const cy = b.cy + DY[d] * i;
          if (!inBounds(cx, cy)) break;
          const cell = g.grid[idxOf(cx, cy)];
          if (cell === CELL.WALL || cell === CELL.BLOCK) break; // 물 위로는 줄기가 지나간다
          danger.add(idxOf(cx, cy));
        }
      }
    }
    return danger;
  }

  walkable(cx, cy, from, extraBomb) {
    const g = this.game;
    if (!inBounds(cx, cy)) return false;
    const idx = idxOf(cx, cy);
    if (g.grid[idx] !== CELL.EMPTY) return false;
    if (idx === from) return true;
    if (extraBomb && extraBomb.cx === cx && extraBomb.cy === cy) return false;
    return !g.bombs.some((b) => b.cx === cx && b.cy === cy);
  }

  /** 지금 칸에서 조건을 만족하는 가장 가까운 칸까지의 경로(방향 목록) */
  bfs(sx, sy, goal, extraBomb, limit = 40) {
    const from = idxOf(sx, sy);
    const prev = new Map([[from, null]]);
    const queue = [[sx, sy, 0]];
    while (queue.length) {
      const [cx, cy, n] = queue.shift();
      const idx = idxOf(cx, cy);
      if (goal(idx, cx, cy) && idx !== from) {
        const path = [];
        let cur = idx;
        while (prev.get(cur)) {
          const [p, d] = prev.get(cur);
          path.unshift({ dir: d, cx: cur % COLS, cy: Math.floor(cur / COLS) });
          cur = p;
        }
        return path;
      }
      if (n >= limit) continue;
      for (let d = 1; d <= 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        const ni = idxOf(nx, ny);
        if (!this.walkable(nx, ny, from, extraBomb) || prev.has(ni)) continue;
        prev.set(ni, [idx, d]);
        queue.push([nx, ny, n + 1]);
      }
    }
    return null;
  }

  tick() {
    const g = this.game;
    if (!g || !g.me || !this.room || (this.room.phase !== 'play' && this.room.phase !== 'result')) return;
    const me = g.me;
    if (me.state === PSTATE.OUT) return;
    if (me.state === PSTATE.STUCK) {
      const i = me.slots.indexOf(ITEM.SODA);
      if (i >= 0) this.send({ t: 'in', c: [[++this.seq, 0, slotFlag(i + 1)]] });
      else {
        // 소다가 없으면 ←→ 연타로 버둥거린다 (사람 손 빠르기쯤: 초당 7번쯤 방향을 바꾼다)
        this.mash = ((this.mash || 0) + 1) % 17;
        this.send({ t: 'in', c: [[++this.seq, this.mash < 8 ? 3 : 4, 0]] });
      }
      return;
    }
    const cx = cellOf(me.x);
    const cy = cellOf(me.y);
    const here = idxOf(cx, cy);
    const aligned = me.x % U === 0 && me.y % U === 0;
    let flags = 0;

    while (this.path.length && this.path[0].cx === cx && this.path[0].cy === cy && aligned) this.path.shift();

    if (aligned && !this.path.length) {
      const danger = this.dangerMap();
      // 갇힌 사람이 가까이 있으면 먼저 달려가 터뜨린다(팀전에서 같은 편이면 구출)
      const prey = new Set();
      for (const p of g.players.values()) {
        if (p.id !== this.id && p.state === PSTATE.STUCK) prey.add(idxOf(cellOf(p.x), cellOf(p.y)));
      }
      const hunt = prey.size && !danger.has(here) ? this.bfs(cx, cy, (idx) => prey.has(idx), null, 12) : null;
      if (danger.has(here)) {
        this.path = this.bfs(cx, cy, (idx) => !danger.has(idx)) || [];
      } else if (hunt && !hunt.some((s) => danger.has(idxOf(s.cx, s.cy)))) {
        this.path = hunt;
      } else if (this.wait > 0) {
        this.wait--;
      } else {
        // 옆에 블록이나 다른 플레이어가 있고, 놓은 뒤 도망칠 곳이 있으면 폭탄을 놓는다
        const active = g.bombs.filter((b) => b.owner === this.id).length;
        let target = false;
        for (let d = 1; d <= 4; d++) {
          const nx = cx + DX[d];
          const ny = cy + DY[d];
          if (inBounds(nx, ny) && g.grid[idxOf(nx, ny)] === CELL.BLOCK) target = true;
        }
        for (const p of g.players.values()) {
          if (p.id !== this.id && p.state !== PSTATE.OUT && Math.abs(p.x - me.x) + Math.abs(p.y - me.y) < 2.5 * U) target = true;
        }
        if (target && active < me.bombs && Math.random() < 0.5) {
          const bomb = { cx, cy, owner: this.id };
          const after = this.dangerMap(bomb);
          const escape = this.bfs(cx, cy, (idx) => !after.has(idx), null, 6);
          if (escape) {
            flags |= CMD_BOMB;
            this.path = escape;
            this.wait = 20 + Math.floor(Math.random() * 40);
          }
        }
        if (!this.path.length && !flags) {
          // 안전한 곳 중 아무 데나 골라 걸어간다 (블록 옆을 선호)
          const goalIdx = [];
          for (let i = 0; i < 6; i++) goalIdx.push(Math.floor(Math.random() * COLS * ROWS));
          const want = new Set(goalIdx);
          this.path = this.bfs(cx, cy, (idx) => want.has(idx) && !danger.has(idx), null, 30) || [];
          const safe = this.path.findIndex((s) => danger.has(idxOf(s.cx, s.cy)));
          if (safe >= 0) this.path.length = safe;
          if (!this.path.length) this.wait = 10;
        }
      }
    }

    const dir = this.path.length ? this.path[0].dir : 0;
    if (dir || flags) this.send({ t: 'in', c: [[++this.seq, dir, flags]] });
  }
}

// ───────── 명령줄 실행 ─────────
if (process.argv[1] && process.argv[1].endsWith('bots.mjs')) {
  const [url = 'http://localhost:3000', code = 'new', count = '4', mode = 'ffa', rounds = '0'] = process.argv.slice(2);
  const n = Math.max(1, Math.min(8, Number(count)));
  const names = ['봇-가', '봇-나', '봇-다', '봇-라', '봇-마', '봇-바', '봇-사', '봇-아'];
  const bots = [];
  let played = 0;
  const first = new Bot(url, names[0], {
    onRoom: (room, bot) => {
      if (code !== 'new' || room.host !== bot.id || room.phase !== 'lobby') return;
      if (room.players.length >= n && bots.length === n) {
        if (Number(rounds) && played >= Number(rounds)) {
          console.log('끝');
          bots.forEach((b) => b.close());
          return;
        }
        setTimeout(() => bot.send({ t: 'start' }), 300);
      }
    },
    onOver: (msg) => {
      played++;
      console.log(`${played}판 결과:`, JSON.stringify(msg.result));
    },
  });
  bots.push(first);
  await first.ready;
  first.send(code === 'new' ? { t: 'create', name: first.name } : { t: 'join', name: first.name, code });
  await new Promise((r) => setTimeout(r, 300));
  const roomCode = code === 'new' ? first.code : code;
  if (code === 'new') {
    first.send({ t: 'cfg', mode });
    console.log('방 번호:', roomCode);
  }
  for (let i = 1; i < n; i++) {
    const b = new Bot(url, names[i]);
    await b.ready;
    b.send({ t: 'join', name: b.name, code: roomCode });
    bots.push(b);
    await new Promise((r) => setTimeout(r, 80));
  }
  if (code === 'new') first.send({ t: 'cfg', mode }); // 다 모인 뒤 방 상태를 한 번 더 받아 시작
}
