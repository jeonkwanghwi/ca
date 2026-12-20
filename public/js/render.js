// 캔버스 렌더러. 그림은 전부 코드로 그린 오리지널 도형이다.
import { COLS, ROWS, U, CELL, PSTATE, ITEM, BOMB_TICKS, TICK_MS, STUCK_TICKS, TEAMS } from '/shared/constants.js';
import { CHARS, drawChar } from './chars.js';

const { STUCK, OUT } = PSTATE;
// 운영체제의 "동작 줄이기"가 켜져 있으면 화면 흔들림을 끈다
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
const JUMP_FX_MS = 260;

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
  maple: {
    floorA: '#f4f1e6', floorB: '#ebe5d2', edge: '#d3c8a8',
    wall: { top: '#4a86c5', side: '#2f6299', hi: '#7aaee0' },
    block: { top: '#ff9e5e', side: '#de6f35', hi: '#ffc79c', mark: '#c25a26', style: 'bush' },
  },
  market: {
    floorA: '#e8eefc', floorB: '#dbe3f7', edge: '#b4c1e3',
    wall: { top: '#3b4a8f', side: '#28336b', hi: '#6271b8' },
    block: { top: '#ffd76a', side: '#e6ac2f', hi: '#ffecaf', mark: '#c48a17', style: 'crate' },
  },
  gear: {
    floorA: '#e3e9f1', floorB: '#d5dde8', edge: '#a9b6c8',
    wall: { top: '#56657c', side: '#3b475b', hi: '#8392a8' },
    block: { top: '#9fd3ff', side: '#5aa6e6', hi: '#d4ecff', mark: '#3f86c4', style: 'cube' },
  },
  divide: {
    floorA: '#eef6ff', floorB: '#e0edfb', edge: '#b3cbe8',
    wall: { top: '#7fb6e8', side: '#4d86c0', hi: '#b5dafb' },
    block: { top: '#ffffff', side: '#c7d9ef', hi: '#f4f9ff', mark: '#a5bfdf', style: 'cube' },
  },
  whale: {
    floorA: '#e2f4fb', floorB: '#d1ecf7', edge: '#9fcfe4',
    wall: { top: '#2d5f8a', side: '#1d4466', hi: '#5c8fbb' },
    block: { top: '#b8f0e0', side: '#6fd1b6', hi: '#e2fbf4', mark: '#4fb398', style: 'bush' },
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
  [ITEM.COUNT]: { ring: '#2f86e0', bg: '#eaf5ff' },
  [ITEM.RANGE]: { ring: '#18a9c9', bg: '#e6fbff' },
  [ITEM.SPEED]: { ring: '#36b37e', bg: '#e9fbf2' },
  [ITEM.SODA]: { ring: '#8b5cf6', bg: '#f3eeff' },
  [ITEM.MAX]: { ring: '#f2a900', bg: '#fff8e1' },
  [ITEM.PUSH]: { ring: '#f06a4a', bg: '#fff0ec' },
  [ITEM.JUMP]: { ring: '#e0559b', bg: '#ffeef6' },
};

/** 아이템을 먹었을 때 띄우는 글씨 */
export const ITEM_TEXT = {
  [ITEM.COUNT]: '폭탄 +1',
  [ITEM.RANGE]: '줄기 +1',
  [ITEM.SPEED]: '속도 +1',
  [ITEM.SODA]: '탈출 소다!',
  [ITEM.MAX]: '줄기 최대!',
  [ITEM.PUSH]: '밀기 장갑!',
  [ITEM.JUMP]: '점프 +1',
};
export const ITEM_COLOR = Object.fromEntries(Object.entries(ITEM_STYLE).map(([k, v]) => [k, v.ring]));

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
  const st = ITEM_STYLE[type] || ITEM_STYLE[ITEM.COUNT];
  ctx.fillStyle = 'rgba(30,50,90,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + s * 0.33, s * 0.24, s * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = st.bg;
  ctx.strokeStyle = st.ring;
  ctx.lineWidth = s * 0.06;
  ctx.beginPath();
  ctx.arc(x, y, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = st.ring;
  ctx.strokeStyle = st.ring;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const plus = (px, py, r) => {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = st.ring;
    ctx.lineWidth = s * 0.035;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = s * 0.035;
    ctx.beginPath();
    ctx.moveTo(px - r * 0.5, py);
    ctx.lineTo(px + r * 0.5, py);
    ctx.moveTo(px, py - r * 0.5);
    ctx.lineTo(px, py + r * 0.5);
    ctx.stroke();
  };
  if (type === ITEM.COUNT) {
    // 작은 젤리 폭탄 + 더하기
    const g = ctx.createRadialGradient(x - s * 0.07, y - s * 0.05, s * 0.02, x - s * 0.03, y + s * 0.02, s * 0.16);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, '#6cc8ff');
    g.addColorStop(1, '#2f86e0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x - s * 0.03, y + s * 0.03, s * 0.15, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1a5aa8';
    ctx.lineWidth = s * 0.03;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - s * 0.03, y - s * 0.11);
    ctx.quadraticCurveTo(x, y - s * 0.17, x + s * 0.04, y - s * 0.15);
    ctx.stroke();
    plus(x + s * 0.13, y - s * 0.1, s * 0.075);
  } else if (type === ITEM.RANGE || type === ITEM.MAX) {
    // 네 방향 화살표 = 줄기가 길어짐
    ctx.lineWidth = s * 0.06;
    const r = s * 0.17;
    for (let d = 0; d < 4; d++) {
      const dx = [1, -1, 0, 0][d];
      const dy = [0, 0, 1, -1][d];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * r, y + dy * r);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + dx * (r + s * 0.05), y + dy * (r + s * 0.05));
      ctx.lineTo(x + dx * r - dy * s * 0.06 - dx * s * 0.02, y + dy * r + dx * s * 0.06 - dy * s * 0.02);
      ctx.lineTo(x + dx * r + dy * s * 0.06 - dx * s * 0.02, y + dy * r - dx * s * 0.06 - dy * s * 0.02);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (type === ITEM.MAX) {
      ctx.font = `900 ${Math.round(s * 0.13)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = s * 0.04;
      ctx.strokeStyle = '#fff';
      ctx.strokeText('MAX', x, y + s * 0.2);
      ctx.fillStyle = '#c47f00';
      ctx.fillText('MAX', x, y + s * 0.2);
    }
  } else if (type === ITEM.SPEED) {
    // 번개 + 뒤로 흐르는 속도선
    ctx.beginPath();
    ctx.moveTo(x + s * 0.08, y - s * 0.2);
    ctx.lineTo(x - s * 0.07, y + s * 0.02);
    ctx.lineTo(x + s * 0.03, y + s * 0.02);
    ctx.lineTo(x - s * 0.01, y + s * 0.2);
    ctx.lineTo(x + s * 0.15, y - s * 0.04);
    ctx.lineTo(x + s * 0.05, y - s * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = s * 0.035;
    for (const [dy, len] of [[-0.08, 0.08], [0.0, 0.11], [0.08, 0.07]]) {
      ctx.beginPath();
      ctx.moveTo(x - s * 0.12, y + s * dy);
      ctx.lineTo(x - s * (0.12 + len), y + s * dy);
      ctx.stroke();
    }
  } else if (type === ITEM.SODA) {
    roundRect(ctx, x - s * 0.09, y - s * 0.06, s * 0.18, s * 0.25, s * 0.05);
    ctx.fill();
    roundRect(ctx, x - s * 0.045, y - s * 0.19, s * 0.09, s * 0.11, s * 0.02);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (const [bx, by, br] of [[0, 0.04, 0.03], [-0.035, 0.11, 0.02], [0.035, 0.12, 0.018]]) {
      ctx.beginPath();
      ctx.arc(x + s * bx, y + s * by, s * br, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === ITEM.JUMP) {
    roundRect(ctx, x - s * 0.06, y + s * 0.02, s * 0.12, s * 0.15, s * 0.02);
    ctx.fill();
    ctx.lineWidth = s * 0.055;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.19, y + s * 0.14);
    ctx.quadraticCurveTo(x, y - s * 0.3, x + s * 0.17, y + s * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + s * 0.21, y + s * 0.15);
    ctx.lineTo(x + s * 0.08, y + s * 0.07);
    ctx.lineTo(x + s * 0.2, y + s * 0.0);
    ctx.closePath();
    ctx.fill();
  } else if (type === ITEM.PUSH) {
    // 둥근 장갑과 미는 방향 줄
    ctx.beginPath();
    ctx.ellipse(x - s * 0.02, y + s * 0.01, s * 0.13, s * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x - s * 0.14, y - s * 0.03, s * 0.05, s * 0.08, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    roundRect(ctx, x - s * 0.12, y + s * 0.1, s * 0.2, s * 0.06, s * 0.02);
    ctx.fill();
    ctx.lineWidth = s * 0.035;
    for (const dy of [-0.07, 0, 0.07]) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.15, y + s * dy);
      ctx.lineTo(x + s * 0.22, y + s * dy);
      ctx.stroke();
    }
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
export function paintMapPreview(canvas, grid, themeName, spawns = null) {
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
  if (spawns) {
    // 시작 위치: 흰 테두리 금색 점
    for (const s of spawns) {
      ctx.beginPath();
      ctx.arc((s.cx + 0.5) * cell, (s.cy + 0.5) * cell, cell * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffcf4a';
      ctx.fill();
      ctx.lineWidth = Math.max(1, cell * 0.12);
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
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
    this.jumps = new Map(); // 플레이어 id → {fx, fy, tx, ty, start} (칸 좌표)
  }

  /** 점프 연출: 출발 칸에서 도착 칸까지 포물선으로 그린다 (판정은 이미 끝난 상태) */
  jumpFx(id, from, to) {
    this.jumps.set(id, { fx: from[0], fy: from[1], tx: to[0], ty: to[1], start: performance.now() });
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

  /** 칸 좌표(cx, cy) 위로 떠오르는 글씨 */
  floatText(cx, cy, text, color, big = false) {
    this.fx.push({ x: cx, y: cy, text, color, big, life: 0, max: big ? 1400 : 1100 });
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
      if (!REDUCED_MOTION.matches) this.shake = Math.min(1, this.shake + 0.5);
    } else if (e[0] === 'drop') {
      this.burst(e[1], e[2], th.wall.top, 6, 1.2);
      if (!REDUCED_MOTION.matches) this.shake = Math.min(1, this.shake + 0.25);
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
    // 점프 중인 사람은 포물선 위치로 그린다
    const nowMs = performance.now();
    const lift = new Map();
    for (const p of list) {
      const j = this.jumps.get(p.id);
      if (!j) continue;
      const k = (nowMs - j.start) / JUMP_FX_MS;
      if (k >= 1) {
        this.jumps.delete(p.id);
        continue;
      }
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; // 가운데가 빠르고 양끝이 부드럽게
      p.x = (j.fx + (j.tx - j.fx) * e) * U;
      p.y = (j.fy + (j.ty - j.fy) * e) * U;
      lift.set(p.id, Math.sin(Math.PI * k) * ts * 0.75);
    }
    this.lift = lift;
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
      if (f.text) {
        const rise = Math.min(1, f.life / 260);
        const scale = f.life < 140 ? 0.6 + (f.life / 140) * 0.55 : 1.15 - Math.min(0.15, (f.life - 140) / 600);
        const px = (f.x + 0.5) * ts;
        const py = (f.y + 0.5) * ts - ts * (0.7 + rise * 0.45 + k * 0.35);
        const size = Math.round(ts * (f.big ? 0.5 : 0.36) * scale);
        ctx.font = `900 ${Math.max(11, size)}px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        // 맵 가장자리에서도 글씨가 잘리지 않도록 안쪽으로 밀어 넣는다
        const half = ctx.measureText(f.text).width / 2 + size * 0.3;
        const tx = Math.min(Math.max(px, half), COLS * ts - half);
        const ty = Math.max(py, size * 0.8);
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        ctx.lineWidth = Math.max(3, size * 0.28);
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText(f.text, tx, ty);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, tx, ty);
      } else if (f.ring) {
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
    const bob = stuck ? Math.sin(t * 3 + p.id) * ts * 0.04 - ts * 0.06 : -(this.lift && this.lift.get(p.id) || 0);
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
      // 남은 시간 고리: 다 줄어들면 탈락
      const k = Math.max(0, Math.min(1, p.t / STUCK_TICKS));
      ctx.strokeStyle = k < 0.3 ? '#ff4f7c' : '#2f86e0';
      ctx.lineWidth = ts * 0.07;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y + bob - ts * 0.02, r + ts * 0.08, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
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
