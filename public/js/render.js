// 캔버스 렌더러. 그림은 전부 코드로 그린 오리지널 도형이다.
import { COLS, ROWS, U, CELL, PSTATE, ITEM, BOMB_TICKS, TICK_MS, STUCK_TICKS, TEAMS } from '/shared/constants.js';
import { CHARS, drawChar } from './chars.js';
import { idxOf, cellOf, spiralOrder } from '/shared/sim.js';

const WARN_MS = 900; // 폭탄이 터지기 이만큼 전부터 줄기가 닿을 칸을 보여 준다
const SD_WARN = 6; // 서든데스 때 미리 보여 주는 칸 수 (벽 하나에 0.3초)
const { STUCK, OUT } = PSTATE;
// 운영체제의 "동작 줄이기"가 켜져 있으면 화면 흔들림을 끈다
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');
const JUMP_FX_MS = 260;
const DROP_MS = 520;

export const THEMES = {
  vault: {
    floor: 'tile', water: { deep: '#3a2a6a', top: '#5a4a9a', bank: '#d8c48e' }, bush: { a: '#ffd25e', b: '#e0a52a' },
    floorA: '#fbf1d6', floorB: '#f3e4bd', edge: '#d9c287',
    wall: { top: '#6a3f8f', side: '#4a2868', hi: '#9a6fc0' },
    block: { top: '#ffd25e', side: '#d99a1e', hi: '#fff0b0', mark: '#b07a10', style: 'crate' },
  },
  cave: {
    floor: 'sand', water: { deep: '#14284f', top: '#22427a', bank: '#5f5878' }, bush: { a: '#6fd1b6', b: '#3f9f86' },
    floorA: '#9a93ae', floorB: '#918aa6', edge: '#726b8c',
    wall: { top: '#4a4460', side: '#2e2944', hi: '#6c6688' },
    block: { top: '#8ff0e0', side: '#3fae9f', hi: '#d6fff8', mark: '#2f8f82', style: 'cube' },
  },
  sugar: {
    floor: 'tile', water: { deep: '#6fa8e0', top: '#9fd0ff', bank: '#b3c8e2' }, bush: { a: '#7fd6a0', b: '#4fae74' },
    floorA: '#f3f8ff', floorB: '#e6f0fc', edge: '#c3d6ee',
    wall: { top: '#9a6a52', side: '#6f4534', hi: '#b98a72' },
    block: { top: '#ffffff', side: '#cfdcee', hi: '#eef5ff', mark: '#b9cbe4', style: 'cube' },
  },
  mint: {
    floor: 'grass', water: { deep: '#3f97cf', top: '#7cc8f0', bank: '#8fbf9e' }, bush: { a: '#5cc27f', b: '#2f8a4c' },
    floorA: '#c8ecb0', floorB: '#bde6a4', edge: '#8fc47c',
    wall: { top: '#7b9886', side: '#557262', hi: '#9ab8a5' },
    block: { top: '#d1a46a', side: '#9a6c3a', hi: '#e8c48e', mark: '#7a5226', style: 'crate' },
  },
  ice: {
    floor: 'ice', water: { deep: '#2f78c0', top: '#5fa8e6', bank: '#9fc8e6' }, bush: { a: '#9fe0d0', b: '#5fb8a8' },
    floorA: '#eaf7ff', floorB: '#d9effc', edge: '#a9d3ef',
    wall: { top: '#3d6fa8', side: '#264f80', hi: '#6b97c9' },
    block: { top: '#ffffff', side: '#9fd6f5', hi: '#e8f8ff', mark: '#7fc0e6', style: 'cube' },
  },
  cloud: {
    floor: 'cloud', water: { deep: '#4f8fd8', top: '#a9d6fb', bank: '#ffffff', void: true, sky: true }, bush: { a: '#ffffff', b: '#cfe2f7' },
    floorA: '#dff1ff', floorB: '#cfe8fd', edge: '#9ecbf0',
    wall: { top: '#5e7fb8', side: '#425f94', hi: '#8aa6d6' },
    block: { top: '#ffffff', side: '#c9def5', hi: '#ffffff', mark: '#aac6e6', style: 'bush' },
  },
  market: {
    floor: 'tile', water: { deep: '#2f4f9f', top: '#5d7fd0', bank: '#9aa8d0' }, bush: { a: '#ffd76a', b: '#e0a63a' },
    floorA: '#e8eefc', floorB: '#dbe3f7', edge: '#b4c1e3',
    wall: { top: '#3b4a8f', side: '#28336b', hi: '#6271b8' },
    block: { top: '#ffd76a', side: '#e6ac2f', hi: '#ffecaf', mark: '#c48a17', style: 'crate' },
  },
  divide: {
    floor: 'ice', water: { deep: '#2f78c0', top: '#5fa8e6', bank: '#9fc0e2' }, bush: { a: '#cfeaff', b: '#9cc6ea' },
    floorA: '#eef6ff', floorB: '#e0edfb', edge: '#b3cbe8',
    wall: { top: '#7fb6e8', side: '#4d86c0', hi: '#b5dafb' },
    block: { top: '#ffffff', side: '#c7d9ef', hi: '#f4f9ff', mark: '#a5bfdf', style: 'cube' },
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
  [ITEM.JUMP]: '점프',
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

/** 칸마다 다르지만 매번 같은 값 (0~1) */
function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** 바닥 한 칸. 테마마다 무늬가 다르다: 타일, 풀밭, 나무 바닥, 얼음, 구름, 낙엽, 철판, 모래 */
function drawFloor(ctx, x, y, s, th, cx, cy) {
  const h = hash(cx, cy);
  const style = th.floor || 'tile';
  const line = Math.max(1, s * 0.03);
  ctx.fillStyle = (cx + cy) % 2 ? th.floorA : th.floorB;
  if (style === 'wood' || style === 'grass' || style === 'sand' || style === 'cloud') ctx.fillStyle = h < 0.5 ? th.floorA : th.floorB;
  ctx.fillRect(x, y, s, s);
  ctx.fillStyle = th.edge;
  ctx.strokeStyle = th.edge;
  ctx.lineCap = 'round';
  ctx.lineWidth = line;
  if (style === 'tile') {
    // 반듯한 타일: 위 밝은 선, 아래 어두운 선
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x, y, s, line * 1.3);
    ctx.fillStyle = th.edge;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x, y + s - line, s, line);
    if (h < 0.2) {
      for (const [fx, fy] of [[0.28, 0.34], [0.36, 0.42], [0.24, 0.48]]) {
        ctx.beginPath();
        ctx.arc(x + s * (fx + h), y + s * (fy + h * 0.6), s * 0.025, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'wood') {
    // 가로 널빤지 두 장, 이음매 위치는 칸마다 다르게
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + s * 0.5 - line / 2, s, line);
    ctx.fillRect(x, y + s - line, s, line);
    ctx.fillRect(x + s * (0.2 + h * 0.6), y, line, s * 0.5);
    ctx.fillRect(x + s * ((0.7 + h * 0.6) % 1), y + s * 0.5, line, s * 0.5);
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x + s * (0.3 + h * 0.4), y + s * 0.75, s * 0.04, 0, Math.PI * 2);
    ctx.stroke();
  } else if (style === 'grass') {
    // 풀 몇 포기
    ctx.globalAlpha = 0.7;
    const n = 1 + Math.floor(h * 3);
    for (let i = 0; i < n; i++) {
      const gx = x + s * (0.2 + hash(cx + i, cy * 3) * 0.6);
      const gy = y + s * (0.3 + hash(cx * 5, cy + i) * 0.55);
      ctx.beginPath();
      ctx.moveTo(gx - s * 0.06, gy - s * 0.08);
      ctx.lineTo(gx, gy);
      ctx.lineTo(gx + s * 0.02, gy - s * 0.11);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + s * 0.07, gy - s * 0.07);
      ctx.stroke();
    }
    if (h > 0.85) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(x + s * 0.7, y + s * 0.3, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(x + s * 0.7, y + s * 0.3, s * 0.018, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'ice') {
    // 매끈한 얼음: 비스듬한 반사광과 가끔 금
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(x + s * 0.15, y + s * 0.55);
    ctx.lineTo(x + s * 0.5, y + s * 0.15);
    ctx.lineTo(x + s * 0.62, y + s * 0.15);
    ctx.lineTo(x + s * 0.27, y + s * 0.55);
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = th.edge;
    ctx.fillRect(x, y + s - line, s, line);
    ctx.fillRect(x + s - line, y, line, s);
    if (h > 0.8) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.55, y + s * 0.6);
      ctx.lineTo(x + s * 0.7, y + s * 0.68);
      ctx.lineTo(x + s * 0.75, y + s * 0.85);
      ctx.moveTo(x + s * 0.7, y + s * 0.68);
      ctx.lineTo(x + s * 0.85, y + s * 0.62);
      ctx.stroke();
    }
  } else if (style === 'cloud') {
    // 몽글몽글한 구름 바닥
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (const [fx, fy, fr] of [[0.3, 0.35, 0.16], [0.55, 0.3, 0.13], [0.7 * h + 0.2, 0.7, 0.12]]) {
      ctx.beginPath();
      ctx.arc(x + s * fx, y + s * fy, s * fr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'leaf') {
    // 흙길에 떨어진 낙엽
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x, y + s - line, s, line);
    if (h < 0.45) {
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = h < 0.2 ? '#ff8a4a' : '#f2b13c';
      ctx.save();
      ctx.translate(x + s * (0.25 + h), y + s * (0.3 + h * 0.8));
      ctx.rotate(h * 12);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.09, s * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (style === 'plate') {
    // 철판: 테두리와 네 귀퉁이 나사
    ctx.globalAlpha = 0.7;
    ctx.strokeRect(x + line, y + line, s - line * 2, s - line * 2);
    ctx.fillStyle = th.edge;
    for (const [fx, fy] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) {
      ctx.beginPath();
      ctx.arc(x + s * fx, y + s * fy, s * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
    if (h > 0.7) {
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 3; i++) ctx.fillRect(x + s * (0.3 + i * 0.15), y + s * 0.3, line * 1.5, s * 0.4);
    }
  } else if (style === 'sand') {
    // 모래알과 가끔 조개
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + s * hash(cx * 3 + i, cy), y + s * hash(cx, cy * 7 + i), s * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
    if (h > 0.88) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffd0c2';
      ctx.beginPath();
      ctx.arc(x + s * 0.6, y + s * 0.6, s * 0.09, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e8998a';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.6, y + s * 0.6);
      ctx.lineTo(x + s * 0.6, y + s * 0.52);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** 물(또는 낭떠러지) 한 칸. 위쪽이 땅이면 둑을 그려 움푹 꺼져 보이게 한다 */
function drawWater(ctx, x, y, s, w, landAbove, cx, cy) {
  ctx.fillStyle = w.deep;
  ctx.fillRect(x, y, s, s);
  if (!w.void) {
    ctx.fillStyle = w.top;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + s * 0.45, s, s * 0.55);
    ctx.globalAlpha = 1;
  } else if (w.sky) {
    // 하늘 아래로 보이는 작은 구름
    if (hash(cx, cy) > 0.55) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + s * 0.5, y + s * 0.65, s * 0.25, s * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (hash(cx, cy) > 0.6) {
    // 아득한 바닥의 작은 별빛
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + s * hash(cy, cx), y + s * 0.6, Math.max(1, s * 0.04), Math.max(1, s * 0.04));
  }
  if (landAbove) {
    // 둑(땅 옆면)
    ctx.fillStyle = w.bank;
    ctx.fillRect(x, y, s, s * 0.22);
    ctx.fillStyle = 'rgba(0,0,30,0.25)';
    ctx.fillRect(x, y + s * 0.22, s, s * 0.06);
  }
}

/** 덤불: 긴 풀잎 다발 (부서지는 블록과 모양이 다르다). sway: 안에서 누가 움직이면 흔들림 */
function drawBush(ctx, x, y, s, c, sway, seed) {
  const bx = x + s / 2;
  const by = y + s * 0.92;
  for (const [col, n, h] of [[c.b, 7, 0.95], [c.a, 6, 0.78]]) {
    ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n - 0.5;
      const lean = k * 0.6 + Math.sin(seed + i) * 0.08 + sway;
      const tipX = bx + k * s * 0.9 + lean * s * 0.35;
      const tipY = by - s * h * (0.85 + ((i * 37 + seed) % 5) * 0.04);
      ctx.beginPath();
      ctx.moveTo(bx + k * s * 0.85 - s * 0.08, by);
      ctx.quadraticCurveTo(bx + k * s * 0.8, by - s * h * 0.5, tipX, tipY);
      ctx.quadraticCurveTo(bx + k * s * 0.8 + s * 0.05, by - s * h * 0.45, bx + k * s * 0.85 + s * 0.08, by);
      ctx.fill();
    }
  }
}

function drawSolid(ctx, x, y, s, c, isWall, seed) {
  const pad = s * 0.04;
  const lift = s * (isWall ? 0.24 : 0.18); // 앞면 두께: 벽이 블록보다 높아 보이게
  const r = s * (isWall ? 0.14 : 0.2);
  ctx.fillStyle = c.side;
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, r);
  ctx.fill();
  // 앞면 아래쪽은 더 어둡게 (바닥에 닿는 부분)
  ctx.fillStyle = 'rgba(20, 20, 50, 0.22)';
  roundRect(ctx, x + pad, y + s - pad - lift * 0.45, s - pad * 2, lift * 0.45, r * 0.6);
  ctx.fill();
  ctx.fillStyle = c.top;
  roundRect(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2 - lift, r);
  ctx.fill();
  const tx = x + pad;
  const ty = y + pad;
  const tw = s - pad * 2;
  const th = s - pad * 2 - lift;
  // 윗면 가장자리 빛
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, tx + r * 0.5, ty + s * 0.02, tw - r, s * 0.04, s * 0.02);
  ctx.fill();
  if (isWall) {
    ctx.strokeStyle = c.hi;
    ctx.lineWidth = s * 0.05;
    roundRect(ctx, tx + s * 0.13, ty + s * 0.11, tw - s * 0.26, th - s * 0.22, r * 0.5);
    ctx.stroke();
    // 앞면 벽돌 줄눈
    ctx.strokeStyle = 'rgba(0, 0, 30, 0.25)';
    ctx.lineWidth = Math.max(1, s * 0.025);
    const fy = ty + th + (s - pad * 2 - th) * 0.45;
    ctx.beginPath();
    ctx.moveTo(tx + tw * (seed % 2 ? 0.35 : 0.6), ty + th + s * 0.02);
    ctx.lineTo(tx + tw * (seed % 2 ? 0.35 : 0.6), fy);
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

/**
 * 첫 화면 아래 띠: 바닥 위를 캐릭터 8명이 줄지어 걷고, 길가의 젤리 폭탄이 가끔 터진다.
 * @param t 초 단위 시각. still이면 멈춘 한 장면만 그린다
 */
export function paintTitleStrip(canvas, t, still = false) {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const th = THEMES.sugar;
  const ts = Math.round(h * 0.42);
  const groundY = h - ts * 1.2;
  // 바닥 두 줄과 길가 블록
  for (let x = 0; x * ts < w; x++) {
    for (let r = 0; r < 2; r++) drawFloor(ctx, x * ts, groundY + r * ts, ts, th, x, r);
  }
  for (let x = 0; x * ts < w; x++) {
    if (hash(x, 7) < 0.3) drawSolid(ctx, x * ts, groundY - ts * 0.55, ts, hash(x, 3) < 0.4 ? th.wall : th.block, hash(x, 3) < 0.4, x);
  }
  // 걸어가는 줄: 화면 폭만큼 돌고 다시 왼쪽에서 나온다
  const loop = w + ts * 10;
  const speed = still ? 0 : ts * 1.4;
  const head = (t * speed) % loop;
  for (let i = 0; i < CHARS.length; i++) {
    const x = ((head - i * ts * 1.15) % loop + loop) % loop - ts * 2;
    drawChar(ctx, x, groundY + ts * 0.55, ts, i, { dir: 4, t: t + i * 0.3, moving: !still });
  }
  // 줄 앞의 폭탄: 4초마다 하나 놓였다가 터진다
  if (!still) {
    const cycle = t % 4;
    const bx = (Math.floor(t / 4) * 0.37 % 1) * (w - ts * 2) + ts;
    const by = groundY + ts * 0.5;
    if (cycle < 2.6) {
      const pulse = 1 + Math.sin(t * (6 + cycle * 6)) * 0.06;
      ctx.fillStyle = BOMB.body;
      ctx.strokeStyle = BOMB.line;
      ctx.lineWidth = ts * 0.04;
      ell2(ctx, bx, by, ts * 0.3 * pulse, ts * 0.28 / pulse);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ell2(ctx, bx - ts * 0.12, by - ts * 0.1, ts * 0.07, ts * 0.04);
      ctx.fill();
    } else if (cycle < 3.1) {
      const k = (cycle - 2.6) / 0.5;
      ctx.globalAlpha = 1 - k;
      for (const [col, wd] of [[JELLY.edge, 0.7], [JELLY.mid, 0.48], [JELLY.core, 0.22]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = ts * wd;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - ts * 2 * Math.min(1, k * 4), by);
        ctx.lineTo(bx + ts * 2 * Math.min(1, k * 4), by);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
}
function ell2(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

/** 대기실의 맵 미리보기 */
export function paintMapPreview(canvas, grid, themeName, spawns = null, bush = null) {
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
      ctx.fillStyle = c === CELL.WALL ? th.wall.top : c === CELL.BLOCK ? th.block.side : c === CELL.WATER ? th.water.deep
        : bush && bush[y * COLS + x] ? th.bush.b : (x + y) % 2 ? th.floorA : th.floorB;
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
    this.wigs = new Map(); // 플레이어 id → {n: 버둥 횟수, at: 마지막으로 늘어난 시각}
  }

  /** 판 시작 연출: 모두 하늘에서 차례로 떨어져 착지한다 (판마다 한 번) */
  dropIn() {
    this.dropAt = REDUCED_MOTION.matches ? 0 : performance.now();
    this.landed = new Set();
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
    // 판 테두리(양옆 6px, 위 6px·아래 12px, 바깥선 1px)만큼 빼고 칸 크기를 정한다
    const ts = Math.max(16, Math.floor(Math.min((box.width - 14) / COLS, (box.height - 20) / ROWS)));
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
        if (game.grid[y * COLS + x] !== CELL.WATER) drawFloor(ctx, x * ts, y * ts, ts, th, x, y);
        else drawWater(ctx, x * ts, y * ts, ts, th.water, y > 0 && game.grid[(y - 1) * COLS + x] !== CELL.WATER, x, y);
      }
    }
    this.waterCells = [];
    for (let i = 0; i < game.grid.length; i++) if (game.grid[i] === CELL.WATER) this.waterCells.push(i);
    // 벽·블록이 오른쪽 아래 바닥에 드리우는 그림자
    ctx.fillStyle = 'rgba(20, 30, 70, 0.16)';
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = game.grid[y * COLS + x];
        if (c !== CELL.WALL && c !== CELL.BLOCK) continue;
        roundRect(ctx, x * ts + ts * 0.2, y * ts + ts * 0.2, ts * 0.92, ts * 0.9, ts * 0.2);
        ctx.fill();
      }
    }
    // 판 가장자리 안쪽 그림자: 틀 안에 들어앉은 느낌
    ctx.fillStyle = 'rgba(20, 30, 70, 0.12)';
    ctx.fillRect(0, 0, COLS * ts, ts * 0.12);
    ctx.fillRect(0, 0, ts * 0.08, ROWS * ts);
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

  /** 승리 꽃가루: 판 위쪽에서 떨어진다 (판마다 한 번 나오는 연출) */
  confetti() {
    if (REDUCED_MOTION.matches) return;
    const colors = ['#ffcf4a', '#3ab4ff', '#3ee08f', '#ff8fb1', '#ffffff', '#4fe3d1'];
    for (let i = 0; i < 90; i++) {
      this.fx.push({
        conf: true, x: Math.random() * COLS - 0.5, y: -1 - Math.random() * 3,
        vx: (Math.random() - 0.5) * 0.6, vy: 1.6 + Math.random() * 1.6,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length], life: 0, max: 2600 + Math.random() * 1200,
      });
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
      this.fx.push({ x: e[1], y: e[2], flash: true, life: 0, max: 160 });
      this.burst(e[1], e[2], JELLY.mid, 8, 1.4);
      this.burst(e[1], e[2], '#ffffff', 4, 1.1);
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
      if (e[0] === 'out') {
        this.ring(p.x / U, p.y / U, CHARS[p.char].shade);
        this.fx.push({ ko: true, x: p.x / U, y: p.y / U, char: p.char, spin: p.x > (COLS / 2) * U ? -1 : 1, life: 0, max: 950 });
      }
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
    this.drawRipples(game, t);

    // 아이템
    for (const it of game.items.values()) {
      const age = Math.max(0, now - it.born) / 1000;
      const pop = Math.min(1, 0.25 + age * 6);
      const ix = (it.cx + 0.5) * ts;
      const iy = (it.cy + 0.5) * ts;
      const hover = (Math.sin(t * 4 + it.id) + 1) * 0.5; // 0 바닥 ~ 1 가장 높이
      // 바닥 그림자: 높이 뜰수록 작고 옅게
      ctx.fillStyle = `rgba(20, 30, 70, ${0.22 - hover * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(ix, iy + ts * 0.36, ts * (0.24 - hover * 0.04) * pop, ts * 0.06 * pop, 0, 0, Math.PI * 2);
      ctx.fill();
      drawItemIcon(ctx, it.type, ix, iy - ts * 0.04 - hover * ts * 0.07, ts * pop);
      // 가끔 반짝이는 별
      const tw = (t * 0.8 + it.id * 0.37) % 2.2;
      if (tw < 0.35) {
        const k = Math.sin((tw / 0.35) * Math.PI);
        const sx = ix + ts * 0.22;
        const sy = iy - ts * 0.3 - hover * ts * 0.07;
        const r = ts * 0.1 * k;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.quadraticCurveTo(sx, sy, sx + r, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + r);
        ctx.quadraticCurveTo(sx, sy, sx - r, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - r);
        ctx.fill();
      }
    }

    // 곧 터질 칸과 곧 벽이 떨어질 칸을 바닥에 미리 보여 준다
    this.drawWarnings(game, now, t);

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
    if (this.dropAt) {
      const order = [...game.players.keys()].sort((a, b) => a - b);
      let falling = false;
      for (const p of list) {
        const k = (nowMs - this.dropAt - order.indexOf(p.id) * 90) / DROP_MS;
        if (k >= 1) {
          if (!this.landed.has(p.id)) {
            this.landed.add(p.id);
            this.burst(p.x / U, p.y / U + 0.3, 'rgba(255,255,255,0.9)', 7, 0.7);
          }
          continue;
        }
        falling = true;
        lift.set(p.id, k < 0 ? ts * 9 : (1 - k) * (1 - k) * ts * 9); // 점점 빨라지며 떨어진다
      }
      if (!falling) this.dropAt = 0;
    }
    this.lift = lift;
    const shown = list.filter((p) => !this.hiddenInBush(game, p));
    for (const p of shown) this.drawPlayer(game, p, t);
    this.drawBushes(game, list, t);
    this.drawBubbles(game);
    for (const p of shown) this.drawTag(game, p);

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
        ctx.font = `400 ${Math.max(11, size)}px "Black Han Sans", "Malgun Gothic", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        // 맵 가장자리에서도 글씨가 잘리지 않도록 안쪽으로 밀어 넣는다
        const half = ctx.measureText(f.text).width / 2 + size * 0.3;
        const tx = Math.min(Math.max(px, half), COLS * ts - half);
        const ty = Math.max(py, size * 0.8);
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        ctx.lineWidth = Math.max(3, size * 0.22);
        ctx.strokeStyle = '#0a1730';
        ctx.strokeText(f.text, tx, ty);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, tx, ty);
      } else if (f.ko) {
        // 터진 캐릭터: 빙글 돌며 튀어 올랐다가 사라진다
        const still = REDUCED_MOTION.matches;
        const px = (f.x + 0.5 + (still ? 0 : f.spin * k * 1.2)) * ts;
        const py = (f.y + 0.5) * ts - (still ? 0 : (Math.sin(Math.min(1, k * 1.4) * Math.PI) * 1.8 + k * 0.5) * ts);
        ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
        ctx.save();
        ctx.translate(px, py);
        if (!still) ctx.rotate(f.spin * k * Math.PI * 3);
        drawChar(ctx, 0, 0, ts, f.char, { dir: 2, t: k * 3, dizzy: true });
        ctx.restore();
      } else if (f.conf) {
        f.x += (f.vx * dt) / 1000 + Math.sin(f.life / 300 + f.rot) * 0.004;
        f.y += (f.vy * dt) / 1000;
        f.rot += (f.vr * dt) / 1000;
        ctx.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
        ctx.fillStyle = f.color;
        ctx.save();
        ctx.translate((f.x + 0.5) * ts, (f.y + 0.5) * ts);
        ctx.rotate(f.rot);
        ctx.scale(1, Math.cos(f.life / 120 + f.rot)); // 뒤집히며 떨어짐
        ctx.fillRect(-ts * 0.08, -ts * 0.04, ts * 0.16, ts * 0.08);
        ctx.restore();
      } else if (f.flash) {
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.beginPath();
        ctx.arc((f.x + 0.5) * ts, (f.y + 0.5) * ts, ts * (0.45 + k * 0.35), 0, Math.PI * 2);
        ctx.fill();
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
    if (game.dark) this.drawDark(game, now);
    ctx.restore();
  }

  /** 어둠 동굴: 판 전체를 어둡게 덮고 불빛 있는 곳만 뚫는다. 탈락했거나 관전 중이거나 판이 끝나면 다 보인다 */
  drawDark(game, now) {
    const me = game.me;
    if (!me || me.state === OUT || game.over) return;
    const { ts, dpr } = this;
    if (!this.darkCv) this.darkCv = document.createElement('canvas');
    const dc = this.darkCv;
    if (dc.width !== this.canvas.width || dc.height !== this.canvas.height) {
      dc.width = this.canvas.width;
      dc.height = this.canvas.height;
    }
    const d = dc.getContext('2d');
    d.setTransform(dpr, 0, 0, dpr, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, ts * COLS, ts * ROWS);
    d.fillStyle = 'rgba(6, 8, 22, 0.88)'; // 벽 윤곽만 희미하게 보일 정도
    d.fillRect(0, 0, ts * COLS, ts * ROWS);
    d.globalCompositeOperation = 'destination-out';
    const light = (cx, cy, r) => {
      const x = (cx + 0.5) * ts;
      const y = (cy + 0.5) * ts;
      const g = d.createRadialGradient(x, y, r * ts * 0.45, x, y, r * ts);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = g;
      d.beginPath();
      d.arc(x, y, r * ts, 0, Math.PI * 2);
      d.fill();
    };
    const flicker = REDUCED_MOTION.matches ? 0 : Math.sin(now / 130) * 0.06 + Math.sin(now / 47) * 0.03;
    light(me.x / U, me.y / U, 2.7 + flicker);
    if (game.mode === 'team') {
      for (const p of game.players.values()) if (p !== me && p.team === me.team && p.state !== OUT) light(p.x / U, p.y / U, 2.1);
    }
    for (const [idx, f] of game.flames) {
      if (f.gone) continue;
      const cx = idx % COLS;
      light(cx, (idx - cx) / COLS, 1.5);
    }
    for (const b of game.bombs.values()) light(b.cx, b.cy - 0.2, 0.8 + flicker);
    for (const it of game.items.values()) light(it.cx, it.cy, 0.55);
    this.ctx.drawImage(dc, 0, 0, ts * COLS, ts * ROWS);
  }

  /** 덤불 안에 있어 나에게 안 보이는 사람인지 (나, 같은 팀, 갇힌 사람은 보인다) */
  hiddenInBush(game, p) {
    if (!game.bush || p.id === game.myId || p.state !== PSTATE.ALIVE) return false;
    if (game.mode === 'team' && game.me && game.me.team === p.team) return false;
    if (this.lift && this.lift.get(p.id)) return false; // 점프 중엔 보인다
    return game.bush[idxOf(cellOf(p.x), cellOf(p.y))] === 1;
  }

  drawBushes(game, list, t) {
    if (!game.bush) return;
    const { ctx, ts } = this;
    const th = THEMES[game.theme];
    const inside = new Map(); // 칸 → 그 안에 있는 사람들
    for (const p of list) {
      const idx = idxOf(cellOf(p.x), cellOf(p.y));
      if (!game.bush[idx]) continue;
      if (!inside.has(idx)) inside.set(idx, []);
      inside.get(idx).push(p);
    }
    for (let idx = 0; idx < game.bush.length; idx++) {
      if (!game.bush[idx] || game.grid[idx] !== CELL.EMPTY) continue;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      const who = inside.get(idx) || [];
      const moving = who.some((p) => p.moving);
      const sway = moving ? Math.sin(t * 18 + idx) * 0.12 : Math.sin(t * 1.5 + idx) * 0.03;
      // 내가 볼 수 있는 사람이 안에 있으면 덤불을 반투명하게
      ctx.globalAlpha = who.some((p) => !this.hiddenInBush(game, p)) ? 0.55 : 1;
      drawBush(ctx, cx * ts, cy * ts, ts, th.bush, sway, idx);
    }
    ctx.globalAlpha = 1;
  }

  /** 물 위 반짝이는 물결 (낭떠러지는 그리지 않음) */
  drawRipples(game, t) {
    const th = THEMES[game.theme];
    if (!this.waterCells || th.water.void) return;
    const { ctx, ts } = this;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1, ts * 0.04);
    ctx.lineCap = 'round';
    for (const idx of this.waterCells) {
      if (game.grid[idx] !== CELL.WATER) continue;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      const k = (t * 0.5 + hash(cx, cy)) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.8;
      const wx = (cx + 0.2 + k * 0.4) * ts;
      const wy = (cy + 0.5 + hash(cy, cx) * 0.3) * ts;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + ts * 0.1, wy - ts * 0.06, wx + ts * 0.2, wy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 폭발 예고: 터지기 WARN_MS 전부터 줄기가 닿을 칸을 바닥에 빨갛게 칠한다.
   * 연쇄로 먼저 터지는 폭탄도 계산한다(서버 detonate와 같은 규칙: 벽·블록에서 멈추고 물 위는 지나간다).
   * 서든데스: 다음에 벽이 떨어질 칸을 깜빡인다.
   */
  drawWarnings(game, now, t) {
    const { ctx, ts } = this;
    const bombs = [...game.bombs.values()];
    if (bombs.length) {
      const at = new Map(); // 폭탄 칸 → 남은 시간(ms)
      for (const b of bombs) at.set(idxOf(b.cx, b.cy), Math.max(0, b.t * TICK_MS - Math.max(0, now - b.at)));
      const reach = (b) => {
        const cells = [idxOf(b.cx, b.cy)];
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          for (let i = 1; i <= b.range; i++) {
            const cx = b.cx + dx * i;
            const cy = b.cy + dy * i;
            if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) break;
            const cell = game.grid[idxOf(cx, cy)];
            if (cell === CELL.WALL || cell === CELL.BLOCK) break;
            cells.push(idxOf(cx, cy));
          }
        }
        return cells;
      };
      const rays = new Map(bombs.map((b) => [idxOf(b.cx, b.cy), reach(b)]));
      // 연쇄: 먼저 터지는 폭탄의 줄기에 닿은 폭탄은 그 시각에 같이 터진다
      for (let changed = true, n = 0; changed && n < 20; n++) {
        changed = false;
        for (const [idx, cells] of rays) {
          const ms = at.get(idx);
          for (const c of cells) {
            if (c !== idx && at.has(c) && at.get(c) > ms) {
              at.set(c, ms);
              changed = true;
            }
          }
        }
      }
      const heat = new Map(); // 칸 → 가장 빨리 터지는 시각
      for (const [idx, cells] of rays) {
        const ms = at.get(idx);
        if (ms > WARN_MS) continue;
        for (const c of cells) if (!heat.has(c) || heat.get(c) > ms) heat.set(c, ms);
      }
      for (const [c, ms] of heat) {
        const k = 1 - ms / WARN_MS; // 0 → 1
        const cx = c % COLS;
        const cy = (c - cx) / COLS;
        ctx.fillStyle = `rgba(255, 64, 110, ${0.16 + k * 0.3})`;
        ctx.fillRect(cx * ts + 2, cy * ts + 2, ts - 4, ts - 4);
        ctx.strokeStyle = `rgba(230, 40, 90, ${0.35 + k * 0.4})`;
        ctx.lineWidth = Math.max(1.5, ts * 0.04);
        ctx.strokeRect(cx * ts + 3, cy * ts + 3, ts - 6, ts - 6);
      }
    }
    if (game.timeLeft <= 0 && !game.over) {
      if (!this.spiral) this.spiral = spiralOrder();
      const blink = REDUCED_MOTION.matches ? 1 : 0.8 + Math.sin(t * 18) * 0.2;
      let n = 0;
      for (const idx of this.spiral) {
        if (game.grid[idx] === CELL.WALL) continue;
        const cx = idx % COLS;
        const cy = (idx - cx) / COLS;
        const k = 1 - n / SD_WARN;
        // 떨어질 벽의 그림자: 곧 떨어질수록 진하고 크다
        const a = (0.3 + 0.7 * k) * blink;
        ctx.fillStyle = `rgba(150, 20, 60, ${0.5 * a})`;
        const m = ts * (0.18 - 0.12 * k);
        ctx.fillRect(cx * ts + m, cy * ts + m, ts - m * 2, ts - m * 2);
        ctx.strokeStyle = `rgba(230, 40, 90, ${a})`;
        ctx.lineWidth = Math.max(2, ts * 0.07);
        ctx.strokeRect(cx * ts + m, cy * ts + m, ts - m * 2, ts - m * 2);
        if (++n >= SD_WARN) break;
      }
    }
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
    // 젤리 광택
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.42, y - ry * 0.42, rx * 0.2, ry * 0.12, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - rx * 0.12, y - ry * 0.62, rx * 0.06, 0, Math.PI * 2);
    ctx.fill();
    // 꼭지 끝 불꽃: 남은 시간이 줄수록 빨리 반짝인다
    const sx = x + ts * 0.1;
    const sy = y - ry - ts * 0.05;
    const spark = ts * (0.07 + Math.abs(Math.sin(age * rate * 1.5)) * 0.05);
    ctx.fillStyle = left < 0.35 ? '#ff5a6e' : '#ffcf4a';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + age * 6;
      const rr = i % 2 ? spark * 0.4 : spark;
      ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(sx, sy, spark * 0.3, 0, Math.PI * 2);
    ctx.fill();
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
    // 젤리 속 거품: 칸마다 두 개가 위로 떠오른다
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [idx, f] of game.flames) {
      if (f.gone) continue;
      const cx = idx % COLS;
      const cy = (idx - cx) / COLS;
      for (let i = 0; i < 2; i++) {
        const k = ((now - f.since) / 420 + i * 0.5 + hash(cx, cy)) % 1;
        const bx = (cx + 0.5 + (hash(cy + i, cx) - 0.5) * 0.4) * ts;
        const by = (cy + 0.75 - k * 0.5) * ts;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.beginPath();
        ctx.arc(bx, by, ts * (0.035 + i * 0.02), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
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
    // 갇힌 채 버둥거릴 때마다 캐릭터와 방울이 함께 잠깐 흔들린다
    const wig = stuck ? p.wig || 0 : 0;
    ctx.save();
    if (stuck) {
      const last = this.wigs.get(p.id);
      const nowMs = performance.now();
      if (!last || wig !== last.n) this.wigs.set(p.id, { n: wig, at: last && wig > last.n ? nowMs : last ? last.at : 0 });
      const since = nowMs - this.wigs.get(p.id).at;
      if (since < 140 && !REDUCED_MOTION.matches) ctx.translate(Math.sin(since / 14) * ts * 0.06 * (1 - since / 140), 0);
    }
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
      // 버둥 탈출 진행: 다 채울수록 방울에 금이 많이 간다
      const cracks = Math.min(wig, 7);
      if (cracks) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = Math.max(1.5, ts * 0.035);
        ctx.beginPath();
        for (let i = 0; i < cracks; i++) {
          const a = -Math.PI / 2 + i * 2.4 + p.id;
          const cy0 = y + bob - ts * 0.02;
          const ox = x + Math.cos(a) * r;
          const oy = cy0 + Math.sin(a) * r;
          ctx.moveTo(ox, oy);
          ctx.lineTo(x + Math.cos(a + 0.25) * r * 0.62, cy0 + Math.sin(a + 0.25) * r * 0.62);
          ctx.lineTo(x + Math.cos(a - 0.1) * r * 0.38, cy0 + Math.sin(a - 0.1) * r * 0.38);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawTag(game, p) {
    const { ctx, ts } = this;
    const x = (p.x / U + 0.5) * ts;
    const up = (this.lift && this.lift.get(p.id)) || 0;
    if (up > ts * 1.5) return; // 하늘에서 떨어지는 중: 착지할 때쯤 이름표가 붙는다
    // 맨 윗줄에 서 있어도 이름표가 판 밖으로 잘리지 않게 (내 표시 화살표 자리까지)
    const y = Math.max(ts * (p.id === game.myId ? 0.52 : 0.32), (p.y / U + 0.5) * ts - ts * 0.56 - up);
    const mine = p.id === game.myId;
    ctx.font = `400 ${Math.max(11, Math.round(ts * 0.28))}px "Black Han Sans", "Malgun Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, ts * 0.07);
    ctx.strokeStyle = '#0a1730';
    ctx.strokeText(p.name, x, y);
    ctx.fillStyle = game.mode === 'team' ? TEAMS[p.team].color : mine ? '#ffcf4a' : '#ffffff';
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
