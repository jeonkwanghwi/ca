// 캔버스 렌더러. 그림은 전부 코드로 그린 오리지널 도형이다.
import { COLS, ROWS, U, CELL, PSTATE, ITEM, BOMB_TICKS, TICK_MS, STUCK_TICKS, TEAMS } from '/shared/constants.js';
import { CHARS, drawChar } from './chars.js';

const { STUCK, OUT } = PSTATE;

export const THEMES = {
  sugar: {
    floorA: '#f3f8ff', floorB: '#e6f0fc', edge: '#c3d6ee',
    wall: { top: '#9a6a52', side: '#6f4534', hi: '#b98a72' },
    block: { top: '#ffffff', side: '#cfdcee', hi: '#eef5ff', mark: '#b9cbe4', style: 'cube' },
  },
  mint: {
    floorA: '#e6f8ec', floorB: '#d5f1df', edge: '#b4dcc2',
    wall: { top: '#7b9886', side: '#557262', hi: '#9ab8a5' },
    block: { top: '#84d79f', side: '#4dab70', hi: '#aeeac1', mark: '#3f9a61', style: 'bush' },
  },
  dusk: {
    floorA: '#e9ecfb', floorB: '#dde2f6', edge: '#b9c1e2',
    wall: { top: '#66639a', side: '#47447a', hi: '#8785bb' },
    block: { top: '#ffb983', side: '#e38a4c', hi: '#ffd6b0', mark: '#c97034', style: 'crate' },
  },
  ice: {
    floorA: '#eaf7ff', floorB: '#d9effc', edge: '#a9d3ef',
    wall: { top: '#3d6fa8', side: '#264f80', hi: '#6b97c9' },
    block: { top: '#ffffff', side: '#9fd6f5', hi: '#e8f8ff', mark: '#7fc0e6', style: 'cube' },
  },
  cloud: {
    floorA: '#dff1ff', floorB: '#cfe8fd', edge: '#9ecbf0',
    wall: { top: '#5e7fb8', side: '#425f94', hi: '#8aa6d6' },
    block: { top: '#ffffff', side: '#c9def5', hi: '#ffffff', mark: '#aac6e6', style: 'bush' },
  },
  shell: {
    floorA: '#fff9ee', floorB: '#f6edda', edge: '#e1d1b0',
    wall: { top: '#3f8fa6', side: '#2a6a7e', hi: '#6bb6cb' },
    block: { top: '#ffb7a8', side: '#ec8a7a', hi: '#ffd9cf', mark: '#d26e60', style: 'crate' },
  },
};

const JELLY = { edge: '#2f8fe8', mid: '#7fd0ff', core: '#effaff' }; // 폭발 줄기: 파랑 → 하늘색 → 흰빛
const BOMB = { body: '#6cc8ff', shade: '#2f86e0', line: '#1a5aa8' }; // 젤리 폭탄은 모두 파랑~하늘색
const ITEM_STYLE = {
  [ITEM.COUNT]: { ring: '#ff6fa8', bg: '#fff0f6' },
  [ITEM.RANGE]: { ring: '#ff9a3d', bg: '#fff5ea' },
  [ITEM.SPEED]: { ring: '#4c9dff', bg: '#eef6ff' },
  [ITEM.SODA]: { ring: '#2fc4b0', bg: '#eafcf9' },
  [ITEM.MAX]: { ring: '#f2b400', bg: '#fffbe6' },
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSolid(ctx, x, y, s, c, isWall, seed) {
  const pad = s * 0.04;
  const lift = s * 0.16;
  const r = s * (isWall ? 0.14 : 0.2);
  ctx.fillStyle = c.side;
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, r);
  ctx.fill();
  ctx.fillStyle = c.top;
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2 - lift, r);
  ctx.fill();
  const tx = x + pad;
  const ty = y + pad;
  const tw = s - pad * 2;
  const th = s - pad * 2 - lift;
  if (isWall) {
    ctx.strokeStyle = c.hi;
    ctx.lineWidth = s * 0.05;
    roundRect(ctx, tx + s * 0.13, ty + s * 0.12, tw - s * 0.26, th - s * 0.24, r * 0.5);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = c.hi;
  if (c.style === 'cube') {
    roundRect(ctx, tx + s * 0.09, ty + s * 0.08, tw - s * 0.18, th * 0.34, r * 0.6);
    ctx.fill();
    ctx.fillStyle = c.mark;
    for (const [fx, fy] of [[0.3, 0.62], [0.62, 0.5], [0.72, 0.78], [0.4, 0.84]]) {
      ctx.beginPath();
      ctx.arc(tx + tw * fx, ty + th * fy, s * 0.028, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (c.style === 'bush') {
    for (const [fx, fy, fr] of [[0.3, 0.35, 0.17], [0.66, 0.3, 0.15], [0.5, 0.62, 0.19]]) {
      ctx.beginPath();
      ctx.arc(tx + tw * fx, ty + th * fy, s * fr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = seed % 3 === 0 ? '#ff8fb1' : c.mark;
    for (const [fx, fy] of [[0.28, 0.66], [0.72, 0.6], [0.5, 0.26]]) {
      ctx.beginPath();
      ctx.arc(tx + tw * fx, ty + th * fy, s * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = c.mark;
    ctx.lineWidth = s * 0.06;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx + tw * 0.22, ty + th * 0.24);
    ctx.lineTo(tx + tw * 0.78, ty + th * 0.76);
    ctx.moveTo(tx + tw * 0.78, ty + th * 0.24);
    ctx.lineTo(tx + tw * 0.22, ty + th * 0.76);
    ctx.stroke();
    ctx.strokeStyle = c.hi;
    ctx.lineWidth = s * 0.045;
    roundRect(ctx, tx + s * 0.08, ty + s * 0.07, tw - s * 0.16, th - s * 0.14, r * 0.6);
    ctx.stroke();
  }
}

function drawItemIcon(ctx, type, x, y, s) {
  const st = ITEM_STYLE[type];
  ctx.fillStyle = 'rgba(40,30,60,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.33, s * 0.24, s * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = st.bg;
  ctx.strokeStyle = st.ring;
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.arc(x, y, s * 0.29, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = st.ring;
  ctx.strokeStyle = st.ring;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === ITEM.COUNT) {
    ctx.beginPath();
    ctx.arc(x, y + s * 0.02, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x - s * 0.05, y - s * 0.03, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === ITEM.RANGE) {
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.17, y);
    ctx.lineTo(x + s * 0.17, y);
    ctx.moveTo(x, y - s * 0.17);
    ctx.lineTo(x, y + s * 0.17);
    ctx.stroke();
  } else if (type === ITEM.SPEED) {
    ctx.beginPath();
    ctx.moveTo(x + s * 0.04, y - s * 0.19);
    ctx.lineTo(x - s * 0.12, y + s * 0.03);
    ctx.lineTo(x - s * 0.01, y + s * 0.03);
    ctx.lineTo(x - s * 0.05, y + s * 0.19);
    ctx.lineTo(x + s * 0.12, y - s * 0.04);
    ctx.lineTo(x + s * 0.01, y - s * 0.04);
    ctx.closePath();
    ctx.fill();
  } else if (type === ITEM.SODA) {
    roundRect(ctx, x - s * 0.08, y - s * 0.07, s * 0.16, s * 0.24, s * 0.05);
    ctx.fill();
    roundRect(ctx, x - s * 0.04, y - s * 0.19, s * 0.08, s * 0.1, s * 0.02);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y + s * 0.05, s * 0.03, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = s * (i % 2 ? 0.085 : 0.19);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export function paintItemIcon(canvas, type) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Number(canvas.dataset.size) || 28;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = canvas.style.height = size + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawItemIcon(ctx, type, size / 2, size / 2 - size * 0.03, size * 1.45);
}

/** 대기실의 맵 미리보기 */
export function paintMapPreview(canvas, grid, themeName) {
  const th = THEMES[themeName];
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Number(canvas.dataset.w) || 120;
  const cell = w / COLS;
  const h = cell * ROWS;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = grid[y * COLS + x];
      ctx.fillStyle = c === CELL.WALL ? th.wall.top : c === CELL.BLOCK ? th.block.side : (x + y) % 2 ? th.floorA : th.floorB;
      ctx.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
    }
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ts = 40;
    this.layer = document.createElement('canvas');
    this.layerVersion = -1;
    this.layerKey = '';
    this.fx = [];
    this.shake = 0;
    this.bubbles = new Map(); // 플레이어 id → {text, until}
  }

  say(id, text) {
    this.bubbles.set(id, { text, until: performance.now() + 3500 });
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const ts = Math.max(16, Math.floor(Math.min(box.width / COLS, box.height / ROWS)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (ts === this.ts && this.dpr === dpr && this.canvas.width === ts * COLS * dpr) return;
    this.ts = ts;
    this.dpr = dpr;
    this.canvas.width = ts * COLS * dpr;
    this.canvas.height = ts * ROWS * dpr;
    this.canvas.style.width = ts * COLS + 'px';
    this.canvas.style.height = ts * ROWS + 'px';
    this.layerVersion = -1;
  }

  buildLayer(game) {
    const { ts, dpr } = this;
    const th = THEMES[game.theme];
    const lc = this.layer;
    lc.width = ts * COLS * dpr;
    lc.height = ts * ROWS * dpr;
    const ctx = lc.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        ctx.fillStyle = (x + y) % 2 ? th.floorA : th.floorB;
        ctx.fillRect(x * ts, y * ts, ts, ts);
      }
    }
    ctx.strokeStyle = th.edge;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * ts + 0.5, 0);
      ctx.lineTo(x * ts + 0.5, ROWS * ts);
      ctx.stroke();
    }
    for (let y = 1; y < ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * ts + 0.5);
      ctx.lineTo(COLS * ts, y * ts + 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = game.grid[y * COLS + x];
        if (c === CELL.WALL) drawSolid(ctx, x * ts, y * ts, ts, th.wall, true, x * 7 + y * 13);
        else if (c === CELL.BLOCK) drawSolid(ctx, x * ts, y * ts, ts, th.block, false, x * 7 + y * 13);
      }
    }
    this.layerVersion = game.gridVersion;
    this.layerKey = game.theme;
  }

  burst(cx, cy, color, n = 8, speed = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.6 + Math.random()) * speed;
      this.fx.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6 * speed, life: 0, max: 380 + Math.random() * 220, color, size: 0.07 + Math.random() * 0.08 });
    }
  }

  ring(cx, cy, color) {
    this.fx.push({ x: cx, y: cy, ring: true, life: 0, max: 320, color });
  }

  /** 서버 이벤트를 화면 효과로 */
  onEvent(e, game) {
    const th = THEMES[game.theme];
    if (e[0] === 'brk') this.burst(e[1], e[2], th.block.top, 7, 1.1), this.burst(e[1], e[2], th.block.side, 4, 0.9);
    else if (e[0] === 'boom') {
      this.ring(e[1], e[2], JELLY.edge);
      this.shake = Math.min(1, this.shake + 0.5);
    } else if (e[0] === 'drop') {
      this.burst(e[1], e[2], th.wall.top, 6, 1.2);
      this.shake = Math.min(1, this.shake + 0.25);
    } else if (e[0] === 'item') this.burst(e[3], e[4], ITEM_STYLE[e[2]].ring, 6, 0.8);
    else if (e[0] === 'out' || e[0] === 'free' || e[0] === 'stuck') {
      const p = game.players.get(e[1]);
      if (!p) return;
      const color = e[0] === 'out' ? CHARS[p.char].body : '#8fe9dc';
      this.burst(p.x / U, p.y / U, color, e[0] === 'out' ? 16 : 9, e[0] === 'out' ? 1.6 : 1);
      if (e[0] === 'out') this.ring(p.x / U, p.y / U, CHARS[p.char].shade);
    }
  }

  draw(game, now, dt) {
    this.resize();
    if (this.layerVersion !== game.gridVersion || this.layerKey !== game.theme) this.buildLayer(game);
    const { ctx, ts, dpr } = this;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.shake *= Math.exp(-dt / 90);
    const sh = this.shake > 0.02 ? this.shake * ts * 0.07 : 0;
    ctx.save();
    if (sh) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    ctx.drawImage(this.layer, 0, 0, ts * COLS, ts * ROWS);

    // 아이템
    for (const it of game.items.values()) {
      const age = Math.max(0, now - it.born) / 1000;
      const pop = Math.min(1, 0.25 + age * 6);
      drawItemIcon(ctx, it.type, (it.cx + 0.5) * ts, (it.cy + 0.5) * ts + Math.sin(t * 4 + it.id) * ts * 0.035, ts * pop);
    }

    // 폭탄
    for (const b of game.bombs.values()) this.drawBomb(game, b, now, 1);
    for (const g of game.ghost.values()) this.drawBomb(game, { cx: g.cx, cy: g.cy, t: BOMB_TICKS, owner: game.myId, at: g.born, born: g.born }, now, 0.75);

    // 폭발
    this.drawFlames(game, now);

    // 플레이어 (아래쪽이 위에 겹치도록)
    const list = [...game.players.values()].filter((p) => p.state !== OUT).sort((a, b) => a.y - b.y);
    for (const p of list) this.drawPlayer(game, p, t);
    this.drawBubbles(game);
    for (const p of list) this.drawTag(game, p);

    // 파편, 고리
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life += dt;
      if (f.life >= f.max) {
        this.fx.splice(i, 1);
        continue;
      }
      const k = f.life / f.max;
      if (f.ring) {
        ctx.strokeStyle = f.color;
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.lineWidth = ts * 0.1 * (1 - k);
        ctx.beginPath();
        ctx.arc((f.x + 0.5) * ts, (f.y + 0.5) * ts, ts * (0.3 + k * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        f.vy += dt * 0.004;
        f.x += (f.vx * dt) / 400;
        f.y += (f.vy * dt) / 400;
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc((f.x + 0.5) * ts, (f.y + 0.5) * ts, ts * f.size * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawBomb(game, b, now, alpha) {
    const { ctx, ts } = this;
    const col = BOMB;
    const left = Math.max(0, b.t - Math.max(0, now - b.at) / TICK_MS) / BOMB_TICKS; // 1 → 0
    const age = Math.max(0, now - b.born) / 1000;
    const rate = 5 + (1 - left) * 14;
    const pulse = Math.sin(age * rate) * (0.03 + (1 - left) * 0.05);
    const pop = Math.min(1, 0.25 + age * 9);
    const x = (b.cx + 0.5) * ts;
    const y = (b.cy + 0.5) * ts + ts * 0.04;
    const rx = ts * (0.33 + pulse) * pop;
    const ry = ts * (0.31 - pulse * 0.7) * pop;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(40,30,60,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y + ts * 0.27, rx * 0.95, ts * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.35, rx * 0.1, x, y, rx * 1.05);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, col.body);
    g.addColorStop(1, col.shade);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = col.line;
    ctx.lineWidth = ts * 0.04;
    ctx.stroke();
    // 터지기 직전엔 붉게 깜빡임
    if (left < 0.35 && Math.sin(age * rate) > 0.2) {
      ctx.fillStyle = 'rgba(255, 70, 110, 0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 꼭지
    ctx.strokeStyle = col.line;
    ctx.lineWidth = ts * 0.045;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - ry);
    ctx.quadraticCurveTo(x + ts * 0.06, y - ry - ts * 0.08, x + ts * 0.1, y - ry - ts * 0.05);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawFlames(game, now) {
    const { ctx, ts } = this;
    const has = (idx) => {
      const f = game.flames.get(idx);
      return f && !f.gone;
    };
    for (const pass of [0, 1, 2]) {
      const color = pass === 0 ? JELLY.edge : pass === 1 ? JELLY.mid : JELLY.core;
      const width = pass === 0 ? 0.78 : pass === 1 ? 0.54 : 0.24;
      for (const [idx, f] of game.flames) {
        const cx = idx % COLS;
        const cy = (idx - cx) / COLS;
        const age = Math.max(0, now - f.since);
        const grow = Math.min(1, age / 70);
        const fade = f.gone ? Math.max(0, 1 - (now - f.gone) / 150) : 1;
        const wob = 1 + Math.sin(now / 45 + idx) * 0.06;
        const w = ts * width * grow * fade * wob;
        if (w <= 0.5) continue;
        const x = (cx + 0.5) * ts;
        const y = (cy + 0.5) * ts;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y, w / 2, 0, Math.PI * 2);
        ctx.fill();
        if (f.gone) continue;
        ctx.beginPath();
        if (cx + 1 < COLS && has(idx + 1)) {
          ctx.moveTo(x, y);
          ctx.lineTo(x + ts, y);
        }
        if (cy + 1 < ROWS && has(idx + COLS)) {
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + ts);
        }
        ctx.stroke();
      }
    }
  }

  drawBubbles(game) {
    const { ctx, ts } = this;
    const now = performance.now();
    ctx.font = `700 ${Math.max(11, Math.round(ts * 0.3))}px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [id, b] of this.bubbles) {
      const p = game.players.get(id);
      if (!p || now > b.until) {
        this.bubbles.delete(id);
        continue;
      }
      const text = b.text.length > 18 ? b.text.slice(0, 17) + '…' : b.text;
      const x = (p.x / U + 0.5) * ts;
      const y = (p.y / U + 0.5) * ts - ts * 1.25;
      const w = ctx.measureText(text).width + ts * 0.4;
      const h = ts * 0.5;
      ctx.globalAlpha = Math.min(1, (b.until - now) / 300);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1f3358';
      ctx.lineWidth = Math.max(1.5, ts * 0.04);
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
      ctx.moveTo(x - ts * 0.08, y + h / 2);
      ctx.lineTo(x, y + h / 2 + ts * 0.12);
      ctx.lineTo(x + ts * 0.08, y + h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1f3358';
      ctx.fillText(text, x, y + 1);
      ctx.globalAlpha = 1;
    }
  }

  drawPlayer(game, p, t) {
    const { ctx, ts } = this;
    const x = (p.x / U + 0.5) * ts;
    const y = (p.y / U + 0.5) * ts;
    const stuck = p.state === STUCK;
    const ring = game.mode === 'team' ? TEAMS[p.team].color : p.id === game.myId ? '#ffd23f' : null;
    if (p.state !== STUCK && p.t > 0 && Math.floor(t * 12) % 2) ctx.globalAlpha = 0.45; // 무적 깜빡임
    const bob = stuck ? Math.sin(t * 3 + p.id) * ts * 0.04 - ts * 0.06 : 0;
    drawChar(ctx, x, y + bob, ts, p.char, { dir: stuck ? 2 : p.dir, t: t + p.id * 0.7, moving: p.moving && !stuck, dizzy: stuck, ring });
    ctx.globalAlpha = 1;
    if (stuck) {
      const danger = p.t < STUCK_TICKS * 0.3 && Math.floor(t * 8) % 2;
      const r = ts * (0.52 + Math.sin(t * 6 + p.id) * 0.02);
      const g = ctx.createRadialGradient(x - r * 0.3, y + bob - r * 0.4, r * 0.1, x, y + bob, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)');
      g.addColorStop(0.5, danger ? 'rgba(255,120,150,0.4)' : 'rgba(130,235,220,0.38)');
      g.addColorStop(1, danger ? 'rgba(255,80,120,0.7)' : 'rgba(60,200,185,0.62)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y + bob - ts * 0.02, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = danger ? '#ff4f7c' : '#35bfae';
      ctx.lineWidth = ts * 0.04;
      ctx.stroke();
    }
  }

  drawTag(game, p) {
    const { ctx, ts } = this;
    const x = (p.x / U + 0.5) * ts;
    const y = (p.y / U + 0.5) * ts - ts * 0.56;
    const mine = p.id === game.myId;
    ctx.font = `700 ${Math.max(10, Math.round(ts * 0.26))}px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = ts * 0.09;
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeText(p.name, x, y);
    ctx.fillStyle = game.mode === 'team' ? TEAMS[p.team].color : mine ? '#d18a00' : '#4a4460';
    ctx.fillText(p.name, x, y);
    if (mine) {
      ctx.fillStyle = '#ffb703';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = ts * 0.04;
      const ay = y - ts * 0.34;
      ctx.beginPath();
      ctx.moveTo(x - ts * 0.1, ay);
      ctx.lineTo(x + ts * 0.1, ay);
      ctx.lineTo(x, ay + ts * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}
