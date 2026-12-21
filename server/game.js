// 한 판의 판정을 전부 담당하는 서버 시뮬레이션.
import {
  COLS, ROWS, U, CELL, DX, DY, PSTATE, ITEM, CMD_BOMB, CMD_SLOT_SHIFT, CMD_SLOT_MASK, SLOTS, USABLE,
  BOMB_TICKS, FLAME_TICKS, SPENT_FLAME_TICKS, STUCK_TICKS, STUCK_GRACE, INVULN_TICKS, ROUND_TICKS, SHRINK_EVERY,
  START, MAX, HIT, HIT_SIDE, CRUSH, WIGGLE_NEED, WIGGLE_MORE, TOUCH, ITEM_CHANCE, ITEM_WEIGHTS, SLIDE_TICKS, SPILL_MAX, JUMP_COOLDOWN, CMD_RATE, CMD_BURST, CMD_PER_TICK, CMD_QUEUE_MAX,
} from '../shared/constants.js';
import { stepMove, jumpTarget, cellOf, idxOf, inBounds, overlapsCell, spiralOrder } from '../shared/sim.js';
import { buildMap } from '../shared/maps.js';

const { ALIVE, STUCK, OUT } = PSTATE;
const ITEM_TOTAL = ITEM_WEIGHTS.reduce((a, [, w]) => a + w, 0);

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export class Game {
  /**
   * @param opts.mapId   맵 id
   * @param opts.mode    'ffa' | 'team'
   * @param opts.roster  [{id, name, char, team}]
   * @param opts.rng     테스트용 난수
   */
  constructor({ mapId, mode, roster, rng = Math.random }) {
    const map = buildMap(mapId);
    this.mapId = map.id;
    this.mode = mode;
    this.rng = rng;
    this.grid = map.grid;
    this.tick = 0;
    this.nextId = 0;
    this.players = new Map();
    this.bombs = new Map(); // 칸 번호 -> 폭탄
    this.flames = new Map(); // 칸 번호 -> {t, owner}
    this.items = new Map(); // 칸 번호 -> 아이템
    this.events = [];
    this.gridDirty = false;
    this.over = false;
    this.result = null;
    this.spiral = spiralOrder();
    this.shrinkAt = 0;

    for (const it of map.items) {
      const idx = idxOf(it.cx, it.cy);
      this.items.set(idx, { id: ++this.nextId, idx, cx: it.cx, cy: it.cy, type: it.type, protect: 0 });
    }

    const spots = this.assignSpawns(map.spawns, roster);
    roster.forEach((r, i) => {
      const s = spots[i];
      this.players.set(r.id, {
        id: r.id, name: r.name, char: r.char, team: mode === 'team' ? r.team : -1,
        x: s.cx * U, y: s.cy * U, dir: 2, state: ALIVE, t: 0, inv: 0,
        bombs: START.bombs, range: START.range, spd: START.spd, push: 0, slots: [], jumpCd: 0, wiggle: 0, wdir: 0, escapes: 0,
        active: 0, by: 0, kills: 0, lastMove: -99,
        queue: [], budget: 0, ack: 0,
      });
    });
  }

  assignSpawns(spawns, roster) {
    const n = roster.length;
    if (this.mode !== 'team') {
      const chosen = shuffle(spawns.slice(0, n), this.rng);
      return roster.map((_, i) => chosen[i]);
    }
    // 팀전: 0번 팀은 왼쪽, 1번 팀은 오른쪽에서 시작. 자리가 모자라면 남는 곳으로.
    const pools = [0, 1].map((side) => shuffle(spawns.filter((s) => s.side === side), this.rng));
    const out = new Array(n);
    const late = [];
    roster.forEach((r, i) => {
      const pool = pools[r.team === 1 ? 1 : 0];
      if (pool.length) out[i] = pool.shift();
      else late.push(i);
    });
    const rest = [...pools[0], ...pools[1]];
    for (const i of late) out[i] = rest.shift();
    return out;
  }

  gridString() {
    return Array.from(this.grid).join('');
  }

  roster() {
    return [...this.players.values()].map((p) => [p.id, p.name, p.char, p.team, p.x, p.y]);
  }

  solid(cx, cy, p) {
    if (!inBounds(cx, cy)) return true;
    const idx = idxOf(cx, cy);
    if (this.grid[idx] !== CELL.EMPTY) return true;
    const b = this.bombs.get(idx);
    return b ? !b.pass.has(p.id) : false;
  }

  pushCommands(id, cmds) {
    const p = this.players.get(id);
    if (!p || p.state === OUT || !Array.isArray(cmds)) return;
    for (const c of cmds.slice(0, 16)) {
      if (!Array.isArray(c)) continue;
      const [seq, dir, flags] = c;
      if (!Number.isInteger(seq) || !Number.isInteger(dir) || dir < 0 || dir > 4) continue;
      p.queue.push([seq, dir, flags | 0]);
    }
    if (p.queue.length > CMD_QUEUE_MAX) p.queue.splice(0, p.queue.length - CMD_QUEUE_MAX);
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p || p.state === OUT) return;
    this.eliminate(p, 0);
    this.checkWin();
  }

  step() {
    this.tick++;

    // 1. 입력 처리
    for (const p of this.players.values()) {
      if (p.state === OUT) {
        p.queue.length = 0;
        continue;
      }
      p.budget = Math.min(p.budget + CMD_RATE, CMD_BURST);
      let n = 0;
      while (p.queue.length && p.budget >= 1 && n < CMD_PER_TICK) {
        const c = p.queue.shift();
        p.budget--;
        n++;
        this.applyCommand(p, c);
        p.ack = c[0];
      }
    }

    // 2. 아이템 줍기
    for (const it of this.items.values()) if (it.protect > 0) it.protect--;
    for (const p of this.players.values()) {
      if (p.state !== ALIVE) continue;
      const idx = idxOf(cellOf(p.x), cellOf(p.y));
      const it = this.items.get(idx);
      if (it && !(USABLE.has(it.type) && p.slots.length >= SLOTS)) {
        this.items.delete(idx);
        this.applyItem(p, it.type);
        this.events.push(['item', p.id, it.type, it.cx, it.cy]);
      }
    }

    // 3. 밀린 폭탄 미끄러짐 → 폭발 잔상 줄이기 → 폭탄 타이머
    this.slideBombs();
    for (const [idx, f] of this.flames) if (--f.t <= 0) this.flames.delete(idx);
    const due = [];
    for (const b of this.bombs.values()) if (--b.t <= 0) due.push(b);
    if (due.length) this.detonate(due);

    if (!this.over) {
      // 4. 폭발에 맞았는지
      for (const p of this.players.values()) {
        if (p.inv > 0) p.inv--;
        if (p.state !== ALIVE || p.inv > 0) continue;
        const f = this.flameHit(p);
        if (f) {
          p.state = STUCK;
          p.t = STUCK_TICKS;
          p.by = f.owner;
          p.wiggle = 0;
          p.wdir = 0;
          this.events.push(['stuck', p.id, f.owner]); // 누구 폭탄에 갇혔는지
        }
      }

      // 5. 갇힌 플레이어: 같은 편이 닿으면 구출, 상대가 닿으면 탈락, 시간이 다 되면 탈락
      for (const s of this.players.values()) {
        if (s.state !== STUCK) continue;
        s.t--;
        let toucher = null;
        if (STUCK_TICKS - s.t >= STUCK_GRACE) {
          let best = Infinity;
          for (const a of this.players.values()) {
            if (a === s || a.state !== ALIVE) continue;
            const dx = Math.abs(a.x - s.x);
            const dy = Math.abs(a.y - s.y);
            if (dx >= TOUCH || dy >= TOUCH) continue;
            const friend = this.mode === 'team' && a.team === s.team;
            const d = dx + dy - (friend ? 1 : 0); // 같은 거리면 구출이 우선
            if (d < best) {
              best = d;
              toucher = a;
            }
          }
        }
        if (toucher) {
          if (this.mode === 'team' && toucher.team === s.team) this.free(s, toucher.id);
          else this.eliminate(s, toucher.id);
        } else if (s.t <= 0) {
          this.eliminate(s, s.by);
        }
      }

      // 6. 서든데스
      if (this.tick >= ROUND_TICKS) this.shrink();

      this.checkWin();
    }
  }

  applyCommand(p, [, dir, flags]) {
    if (p.jumpCd > 0) p.jumpCd--;
    if (p.state === ALIVE && flags & CMD_BOMB) this.placeBomb(p);
    const slot = (flags >> CMD_SLOT_SHIFT) & CMD_SLOT_MASK;
    if (slot && slot <= p.slots.length && this.useSlot(p, slot - 1, dir)) return; // 점프한 입력에서는 걷지 않는다
    if (dir && p.state === STUCK) this.wiggle(p, dir);
    if (dir && p.state !== OUT) {
      if (stepMove(p, dir, (cx, cy) => this.solid(cx, cy, p))) p.lastMove = this.tick;
      else if (p.push && p.state === ALIVE) this.tryPush(p, dir);
      for (const b of this.bombs.values()) {
        if (b.pass.has(p.id) && !overlapsCell(p, b.cx, b.cy)) b.pass.delete(p.id);
      }
    }
  }

  /**
   * i번 칸의 아이템 쓰기. 지금 쓸 수 없으면(소다는 갇혔을 때만, 점프는 걸어 다닐 때만) 칸에 그대로 둔다.
   * 쓰면 뒤 칸이 앞으로 당겨진다. 점프했으면 true.
   */
  useSlot(p, i, dir) {
    const type = p.slots[i];
    if (type === ITEM.SODA && p.state === STUCK && !this.over) {
      p.slots.splice(i, 1);
      this.free(p, p.id);
      return false;
    }
    if (type === ITEM.JUMP && p.state === ALIVE && p.jumpCd === 0 && this.jump(p, dir || p.dir)) {
      p.slots.splice(i, 1);
      return true;
    }
    return false;
  }

  /** 버둥 탈출: 갇힌 채 누르는 방향이 바뀔 때마다 한 번. 다 채우면 스스로 빠져나온다 */
  wiggle(p, dir) {
    if (dir === p.wdir) return;
    p.wdir = dir;
    if (this.over || STUCK_TICKS - p.t < STUCK_GRACE) return; // 갇힌 직후에는 버둥거려도 소용없다
    if (++p.wiggle >= this.wiggleNeed(p)) {
      p.escapes++;
      this.free(p, p.id);
    }
  }

  wiggleNeed(p) {
    return WIGGLE_NEED + p.escapes * WIGGLE_MORE;
  }

  /** 점프 아이템: 한 칸을 넘어 두 칸 앞 빈칸에 내려앉는다 */
  jump(p, dir) {
    const to = jumpTarget(p, dir, (cx, cy) => this.grid[idxOf(cx, cy)] === CELL.EMPTY && !this.bombs.has(idxOf(cx, cy)));
    if (!to) return false;
    const fx = cellOf(p.x);
    const fy = cellOf(p.y);
    p.x = to[0] * U;
    p.y = to[1] * U;
    p.dir = dir;
    p.jumpCd = JUMP_COOLDOWN;
    p.lastMove = this.tick;
    for (const b of this.bombs.values()) {
      if (b.pass.has(p.id) && !overlapsCell(p, b.cx, b.cy)) b.pass.delete(p.id);
    }
    this.events.push(['jump', p.id, fx, fy, to[0], to[1]]);
    return true;
  }

  tryPush(p, dir) {
    if (p.x % U || p.y % U) return;
    const cx = p.x / U + DX[dir];
    const cy = p.y / U + DY[dir];
    if (!inBounds(cx, cy)) return;
    const b = this.bombs.get(idxOf(cx, cy));
    if (!b || b.slide || b.pass.has(p.id) || !this.canSlideTo(b, dir)) return;
    b.slide = dir;
    b.slideT = SLIDE_TICKS;
    this.events.push(['push', cx, cy, p.id]);
  }

  canSlideTo(b, dir) {
    const nx = b.cx + DX[dir];
    const ny = b.cy + DY[dir];
    if (!inBounds(nx, ny)) return false;
    const idx = idxOf(nx, ny);
    if (this.grid[idx] !== CELL.EMPTY || this.bombs.has(idx)) return false;
    for (const q of this.players.values()) if (q.state !== OUT && overlapsCell(q, nx, ny)) return false;
    return true;
  }

  slideBombs() {
    for (const b of [...this.bombs.values()]) {
      if (!b.slide || --b.slideT > 0) continue;
      if (!this.canSlideTo(b, b.slide)) {
        b.slide = 0;
        continue;
      }
      this.bombs.delete(b.idx);
      b.cx += DX[b.slide];
      b.cy += DY[b.slide];
      b.idx = idxOf(b.cx, b.cy);
      b.pass.clear();
      b.slideT = SLIDE_TICKS;
      this.bombs.set(b.idx, b);
    }
  }

  /** 탈락한 플레이어가 모은 아이템을 빈칸에 흩뿌린다 */
  spill(p) {
    const bag = [];
    for (let i = START.bombs; i < p.bombs; i++) bag.push(ITEM.COUNT);
    for (let i = START.range; i < p.range; i++) bag.push(ITEM.RANGE);
    for (let i = START.spd; i < p.spd; i++) bag.push(ITEM.SPEED);
    if (p.push) bag.push(ITEM.PUSH);
    bag.push(...p.slots);
    shuffle(bag, this.rng);
    const free = [];
    for (let idx = 0; idx < this.grid.length; idx++) {
      if (this.grid[idx] !== CELL.EMPTY || this.bombs.has(idx) || this.items.has(idx) || this.flames.has(idx)) continue;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      let taken = false;
      for (const q of this.players.values()) if (q.state !== OUT && overlapsCell(q, cx, cy)) taken = true;
      if (!taken) free.push(idx);
    }
    shuffle(free, this.rng);
    for (const type of bag.slice(0, SPILL_MAX)) {
      const idx = free.pop();
      if (idx === undefined) break;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      this.items.set(idx, { id: ++this.nextId, idx, cx, cy, type, protect: 0 });
      this.events.push(['spill', cx, cy, p.id]);
    }
  }

  placeBomb(p) {
    const cx = cellOf(p.x);
    const cy = cellOf(p.y);
    const idx = idxOf(cx, cy);
    if (p.active >= p.bombs || this.bombs.has(idx) || this.grid[idx] !== CELL.EMPTY) return false;
    const b = { id: ++this.nextId, cx, cy, idx, owner: p.id, range: p.range, t: BOMB_TICKS, pass: new Set(), slide: 0, slideT: 0 };
    for (const q of this.players.values()) {
      if (q.state !== OUT && overlapsCell(q, cx, cy)) b.pass.add(q.id);
    }
    this.bombs.set(idx, b);
    p.active++;
    this.events.push(['place', cx, cy, p.id]);
    return true;
  }

  detonate(initial) {
    const queue = [...initial];
    const burning = new Set();
    while (queue.length) {
      const b = queue.shift();
      if (this.bombs.get(b.idx) !== b) continue;
      this.bombs.delete(b.idx);
      const owner = this.players.get(b.owner);
      if (owner) owner.active = Math.max(0, owner.active - 1);
      this.events.push(['boom', b.cx, b.cy, b.range]);
      this.flameAt(b.idx, b.owner);
      for (let d = 1; d <= 4; d++) {
        for (let i = 1; i <= b.range; i++) {
          const cx = b.cx + DX[d] * i;
          const cy = b.cy + DY[d] * i;
          if (!inBounds(cx, cy)) break;
          const idx = idxOf(cx, cy);
          const cell = this.grid[idx];
          if (cell === CELL.WALL) break;
          if (cell === CELL.BLOCK) {
            // 블록을 부수는 데 힘을 다 쓴 줄기: 잠깐 보이기만 하고, 부서진 자리로 들어와도 맞지 않는다
            burning.add(idx);
            if (!this.flames.has(idx)) this.flames.set(idx, { t: SPENT_FLAME_TICKS, owner: b.owner, spent: true });
            break;
          }
          const other = this.bombs.get(idx);
          if (other) queue.push(other);
          this.flameAt(idx, b.owner);
        }
      }
    }
    for (const idx of burning) {
      this.grid[idx] = CELL.EMPTY;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      this.events.push(['brk', cx, cy]);
      if (this.rng() < ITEM_CHANCE) {
        this.items.set(idx, { id: ++this.nextId, idx, cx, cy, type: this.rollItem(), protect: FLAME_TICKS + 2 });
      }
    }
    if (burning.size) this.gridDirty = true;
  }

  flameAt(idx, owner) {
    this.flames.set(idx, { t: FLAME_TICKS, owner });
    const it = this.items.get(idx);
    if (it && it.protect <= 0) this.items.delete(idx);
  }

  rollItem() {
    let r = this.rng() * ITEM_TOTAL;
    for (const [type, w] of ITEM_WEIGHTS) {
      r -= w;
      if (r < 0) return type;
    }
    return ITEM.COUNT;
  }

  applyItem(p, type) {
    if (type === ITEM.COUNT) p.bombs = Math.min(MAX.bombs, p.bombs + 1);
    else if (type === ITEM.RANGE) p.range = Math.min(MAX.range, p.range + 1);
    else if (type === ITEM.SPEED) p.spd = Math.min(MAX.spd, p.spd + 1);
    else if (USABLE.has(type)) p.slots.push(type);
    else if (type === ITEM.MAX) p.range = MAX.range;
    else if (type === ITEM.PUSH) p.push = 1;
  }

  flameHit(p) {
    const x0 = Math.floor(p.x / U);
    const y0 = Math.floor(p.y / U);
    for (let cy = y0; cy <= y0 + 1; cy++) {
      for (let cx = x0; cx <= x0 + 1; cx++) {
        if (!inBounds(cx, cy)) continue;
        const f = this.flames.get(idxOf(cx, cy));
        if (!f || f.spent) continue;
        // 가로로만 이어진 줄기면 위아래 옆면을, 세로로만 이어진 줄기면 좌우 옆면을 봐준다.
        // 줄기 끝·가로지르기·폭탄 한가운데(가로세로 모두)는 그대로 HIT로 맞는다.
        const across = this.isFlame(cx - 1, cy) || this.isFlame(cx + 1, cy);
        const along = this.isFlame(cx, cy - 1) || this.isFlame(cx, cy + 1);
        const hx = along && !across ? HIT_SIDE : HIT;
        const hy = across && !along ? HIT_SIDE : HIT;
        if (Math.abs(p.x - cx * U) < hx && Math.abs(p.y - cy * U) < hy) return f;
      }
    }
    return null;
  }

  isFlame(cx, cy) {
    if (!inBounds(cx, cy)) return false;
    const f = this.flames.get(idxOf(cx, cy));
    return !!f && !f.spent;
  }

  free(p, by) {
    p.state = ALIVE;
    p.t = 0;
    p.inv = INVULN_TICKS;
    this.events.push(['free', p.id, by]);
  }

  eliminate(p, by) {
    p.state = OUT;
    p.t = 0;
    const killer = this.players.get(by);
    if (killer && killer !== p && !(this.mode === 'team' && killer.team === p.team)) killer.kills++;
    this.events.push(['out', p.id, by || 0]);
    if (!this.over) this.spill(p);
  }

  shrink() {
    const since = this.tick - ROUND_TICKS;
    if (since === 0) this.events.push(['sd']);
    if (since % SHRINK_EVERY !== 0) return;
    while (this.shrinkAt < this.spiral.length && this.grid[this.spiral[this.shrinkAt]] === CELL.WALL) this.shrinkAt++;
    if (this.shrinkAt >= this.spiral.length) return;
    const idx = this.spiral[this.shrinkAt++];
    const cx = idx % COLS;
    const cy = (idx - cx) / COLS;
    this.grid[idx] = CELL.WALL;
    this.gridDirty = true;
    const b = this.bombs.get(idx);
    if (b) {
      this.bombs.delete(idx);
      const owner = this.players.get(b.owner);
      if (owner) owner.active = Math.max(0, owner.active - 1);
    }
    this.items.delete(idx);
    this.flames.delete(idx);
    this.events.push(['drop', cx, cy]);
    for (const p of this.players.values()) {
      if (p.state === OUT) continue;
      if (Math.abs(p.x - cx * U) < CRUSH && Math.abs(p.y - cy * U) < CRUSH) this.eliminate(p, 0);
    }
  }

  checkWin() {
    if (this.over) return;
    const left = [...this.players.values()].filter((p) => p.state !== OUT);
    if (this.players.size === 1) {
      // 혼자 하는 연습 판: 탈락할 때까지 계속한다
      if (left.length) return;
      this.result = { type: 'draw' };
    } else if (this.mode === 'team') {
      const teams = new Set(left.map((p) => p.team));
      if (teams.size > 1) return;
      this.result = teams.size === 1 ? { type: 'team', team: [...teams][0] } : { type: 'draw' };
    } else {
      if (left.length > 1) return;
      this.result = left.length === 1 ? { type: 'player', id: left[0].id } : { type: 'draw' };
    }
    this.over = true;
  }

  winners() {
    if (!this.result) return [];
    if (this.result.type === 'player') return [this.result.id];
    if (this.result.type === 'team') {
      return [...this.players.values()].filter((p) => p.team === this.result.team).map((p) => p.id);
    }
    return [];
  }

  snapshot(full = false) {
    const msg = {
      t: 's',
      k: this.tick,
      left: ROUND_TICKS - this.tick,
      p: [...this.players.values()].map((p) => [
        p.id, p.x, p.y, p.dir, p.state, p.state === STUCK ? p.t : p.inv,
        p.bombs, p.range, p.spd, p.slots, p.ack, this.tick - p.lastMove < 5 ? 1 : 0, p.kills, p.push, p.jumpCd,
        p.state === STUCK ? Math.floor((p.wiggle * 7) / this.wiggleNeed(p)) : 0, // 방울에 간 금 0~7
      ]),
      b: [...this.bombs.values()].map((b) => [b.id, b.cx, b.cy, b.t, b.owner, [...b.pass], b.range]),
      f: [...this.flames.keys()],
      i: [...this.items.values()].map((it) => [it.id, it.cx, it.cy, it.type]),
      e: this.events,
    };
    if (this.gridDirty || full) msg.g = this.gridString();
    if (!full) {
      this.events = [];
      this.gridDirty = false;
    }
    return msg;
  }
}
