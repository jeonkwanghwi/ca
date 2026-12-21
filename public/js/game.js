// 클라이언트 쪽 게임 상태: 서버 스냅샷 반영, 내 캐릭터 예측 이동, 다른 플레이어 보간
import {
  COLS, U, CELL, PSTATE, ITEM, CMD_BOMB, CMD_SLOT_SHIFT, CMD_SLOT_MASK, TICK_MS, ROUND_TICKS, JUMP_COOLDOWN,
} from '/shared/constants.js';
import { stepMove, jumpTarget, cellOf, idxOf, inBounds, overlapsCell } from '/shared/sim.js';
import { getMap, buildMap } from '/shared/maps.js';

const { ALIVE, OUT } = PSTATE;
const INTERP_MS = 90;
const GHOST_MS = 450;

export class ClientGame {
  constructor(start, myId) {
    const map = getMap(start.map);
    this.myId = myId;
    this.mode = start.mode;
    this.mapName = map.name;
    this.theme = map.theme;
    const built = buildMap(map.id);
    this.bush = built.bush; // 덤불 칸 (그리기와 숨기 전용)
    this.dark = built.dark; // 어둠 동굴: 내 주변만 보임
    this.grid = Uint8Array.from(start.grid, Number);
    this.gridVersion = 1;
    this.players = new Map();
    for (const [id, name, char, team, x, y] of start.players) {
      this.players.set(id, {
        id, name, char, team, x, y, sx: x, sy: y, dir: 2, state: ALIVE, t: 0,
        bombs: 1, range: 1, spd: 0, push: 0, slots: [], jumpCd: 0, moving: 0, kills: 0, buf: [],
      });
    }
    this.me = this.players.get(myId) || null;
    this.pred = this.me ? { x: this.me.x, y: this.me.y, dir: 2, state: ALIVE, spd: 0, slots: [], jumpCd: 0 } : null;
    this.pending = [];
    this.seq = 0;
    this.bombs = new Map();
    this.flames = new Map(); // idx -> {since, gone}
    this.items = new Map();
    this.ghost = new Map(); // 서버 확인 전에 미리 보여주는 내 폭탄
    this.left = new Set(); // 내가 이미 빠져나온 폭탄 칸
    this.offX = 0;
    this.offY = 0;
    this.timeOffset = null;
    this.timeLeft = ROUND_TICKS;
    this.lastMoveAt = -1e9;
    this.over = false;
    this.solid = this.solid.bind(this);
    if (start.snap) this.onSnapshot(start.snap, performance.now());
  }

  solid(cx, cy) {
    if (!inBounds(cx, cy)) return true;
    const idx = idxOf(cx, cy);
    if (this.grid[idx] !== CELL.EMPTY) return true;
    const b = this.bombs.get(idx);
    if (b) return !b.pass.includes(this.myId) || this.left.has(idx);
    if (this.ghost.has(idx)) return this.left.has(idx);
    return false;
  }

  myActiveBombs() {
    let n = 0;
    for (const b of this.bombs.values()) if (b.owner === this.myId) n++;
    return n;
  }

  /** 한 틱의 내 입력. 서버로 보낼 명령을 돌려준다(없으면 null). */
  localStep(dir, flags, now) {
    const me = this.pred;
    if (!me || me.state === OUT || (!dir && !flags)) return null;
    const cmd = [++this.seq, dir, flags];
    let placed = false;
    if (flags & CMD_BOMB && me.state === ALIVE) placed = this.tryGhost(now);
    const jumped = this.applyLocal(cmd, now);
    this.pending.push(cmd);
    if (this.pending.length > 240) this.pending.shift();
    return { cmd, placed, jumped };
  }

  tryGhost(now) {
    const me = this.pred;
    const cx = cellOf(me.x);
    const cy = cellOf(me.y);
    const idx = idxOf(cx, cy);
    if (this.grid[idx] !== CELL.EMPTY || this.bombs.has(idx) || this.ghost.has(idx)) return false;
    if (this.myActiveBombs() + this.ghost.size >= this.me.bombs) return false;
    this.ghost.set(idx, { cx, cy, until: now + GHOST_MS, born: now });
    return true;
  }

  /** 내 입력 하나를 예측으로 적용한다. 점프했으면 [출발 칸, 도착 칸]을 돌려준다. */
  applyLocal(cmd, now) {
    const me = this.pred;
    if (me.jumpCd > 0) me.jumpCd--;
    // 아이템 칸: 점프만 미리 보여 준다(소다는 갇힘이 풀리는 서버 판정을 기다린다)
    const slot = (cmd[2] >> CMD_SLOT_SHIFT) & CMD_SLOT_MASK;
    if (slot && me.slots[slot - 1] === ITEM.JUMP && me.state === ALIVE && me.jumpCd === 0) {
      const dir = cmd[1] || me.dir;
      const to = jumpTarget(me, dir, (cx, cy) => {
        const idx = idxOf(cx, cy);
        return this.grid[idx] === CELL.EMPTY && !this.bombs.has(idx) && !this.ghost.has(idx);
      });
      if (to) {
        const from = [cellOf(me.x), cellOf(me.y)];
        me.x = to[0] * U;
        me.y = to[1] * U;
        me.dir = dir;
        me.slots.splice(slot - 1, 1);
        me.jumpCd = JUMP_COOLDOWN;
        this.lastMoveAt = now;
        this.markLeft();
        return [from, to];
      }
    }
    if (!cmd[1]) return null;
    if (stepMove(me, cmd[1], this.solid)) this.lastMoveAt = now;
    this.markLeft();
    return null;
  }

  /** 내가 빠져나온 폭탄 칸 기억하기 (다시 못 들어가게) */
  markLeft() {
    const me = this.pred;
    for (const [idx, b] of this.bombs) {
      if (b.pass.includes(this.myId) && !overlapsCell(me, b.cx, b.cy)) this.left.add(idx);
    }
    for (const [idx, g] of this.ghost) {
      if (!overlapsCell(me, g.cx, g.cy)) this.left.add(idx);
    }
  }

  onSnapshot(msg, now) {
    const st = msg.k * TICK_MS;
    const est = now - st;
    this.timeOffset = this.timeOffset === null ? est : Math.min(est, this.timeOffset + 1);
    this.timeLeft = msg.left;

    if (msg.g) {
      this.grid = Uint8Array.from(msg.g, Number);
      this.gridVersion++;
    }

    for (const e of msg.p) {
      const p = this.players.get(e[0]);
      if (!p) continue;
      p.sx = e[1];
      p.sy = e[2];
      p.state = e[4];
      p.t = e[5];
      p.bombs = e[6];
      p.range = e[7];
      p.spd = e[8];
      p.slots = e[9];
      p.kills = e[12];
      p.push = e[13];
      p.jumpCd = e[14];
      p.wig = e[15] || 0; // 갇혔을 때 버둥거려 방울에 간 금 0~7
      if (p.id === this.myId) {
        this.reconcile(p, e[10], now);
      } else {
        p.buf.push({ st, x: e[1], y: e[2], dir: e[3], moving: e[11] });
        if (p.buf.length > 20) p.buf.shift();
      }
    }

    const bombs = new Map();
    for (const [id, cx, cy, t, owner, pass, range] of msg.b) {
      const idx = idxOf(cx, cy);
      const prev = this.bombs.get(idx);
      const ghost = this.ghost.get(idx);
      bombs.set(idx, { id, cx, cy, t, owner, pass, range: range || 1, at: now, born: prev && prev.id === id ? prev.born : ghost ? ghost.born : now });
    }
    this.bombs = bombs;
    for (const [idx, g] of this.ghost) if (bombs.has(idx) || now > g.until) this.ghost.delete(idx);
    for (const idx of this.left) if (!bombs.has(idx) && !this.ghost.has(idx)) this.left.delete(idx);

    const live = new Set(msg.f);
    for (const idx of live) {
      const f = this.flames.get(idx);
      if (!f || f.gone) this.flames.set(idx, { since: now, gone: 0 });
    }
    for (const [idx, f] of this.flames) {
      if (!live.has(idx) && !f.gone) f.gone = now;
      else if (f.gone && now - f.gone > 160) this.flames.delete(idx);
    }

    const items = new Map();
    for (const [id, cx, cy, type] of msg.i) {
      const prev = this.items.get(id);
      items.set(id, { id, cx, cy, type, born: prev ? prev.born : now });
    }
    this.items = items;

    return msg.e || [];
  }

  reconcile(p, ack, now) {
    const me = this.pred;
    const ox = me.x;
    const oy = me.y;
    me.x = p.sx;
    me.y = p.sy;
    me.state = p.state;
    me.spd = p.spd;
    me.slots = p.slots.slice();
    me.jumpCd = p.jumpCd;
    let i = 0;
    while (i < this.pending.length && this.pending[i][0] <= ack) i++;
    if (i) this.pending.splice(0, i);
    for (const cmd of this.pending) this.applyLocal(cmd, now);
    const ex = ox - me.x;
    const ey = oy - me.y;
    if (Math.abs(ex) + Math.abs(ey) < 2 * U) {
      this.offX += ex;
      this.offY += ey;
    } else {
      this.offX = 0;
      this.offY = 0;
    }
  }

  /** 그리기 직전에 호출: 화면에 보일 위치를 계산한다. */
  update(now, dt) {
    const k = Math.exp(-dt / 70);
    this.offX *= k;
    this.offY *= k;
    if (Math.abs(this.offX) < 1) this.offX = 0;
    if (Math.abs(this.offY) < 1) this.offY = 0;

    const renderSt = this.timeOffset === null ? 0 : now - this.timeOffset - INTERP_MS;
    for (const p of this.players.values()) {
      if (p.id === this.myId && this.pred) {
        p.x = this.pred.x + this.offX;
        p.y = this.pred.y + this.offY;
        p.dir = this.pred.dir;
        p.moving = now - this.lastMoveAt < 90 ? 1 : 0;
        continue;
      }
      const buf = p.buf;
      if (!buf.length) continue;
      while (buf.length > 2 && buf[1].st <= renderSt) buf.shift();
      const a = buf[0];
      const b = buf[1];
      if (!b || renderSt <= a.st) {
        p.x = a.x;
        p.y = a.y;
        p.dir = a.dir;
        p.moving = a.moving;
      } else {
        const f = Math.min(1, (renderSt - a.st) / (b.st - a.st));
        p.x = a.x + (b.x - a.x) * f;
        p.y = a.y + (b.y - a.y) * f;
        p.dir = b.dir;
        p.moving = b.moving;
      }
    }
  }

  cellCenter(idx) {
    const cx = idx % COLS;
    return [cx, (idx - cx) / COLS];
  }
}
