// 말랑팡 오리지널 캐릭터 8종. 몸 모양·표정·움직이는 버릇이 저마다 다르다.
// 전부 캔버스 도형으로 그린다. body/shade/line은 캐릭터 대표 색이고 render.js(파편 색)와 대기실에서도 쓴다.
export const CHARS = [
  { name: '모찌', kind: 'mochi', body: '#ffeef2', shade: '#f6b9cb', line: '#c97f96', desc: '말랑한 찹쌀떡. 걸을 때마다 출렁출렁' },
  { name: '민초', kind: 'sprout', body: '#96e8cf', shade: '#58c4a5', line: '#2f8f74', desc: '민트초코 새싹. 머리 잎이 프로펠러처럼 돈다' },
  { name: '레몽', kind: 'lemon', body: '#ffe46b', shade: '#f3bd36', line: '#b98510', desc: '새콤한 레몬. 달리면 시어서 눈을 질끈' },
  { name: '포포', kind: 'dragon', body: '#bca4ff', shade: '#8d6fe3', line: '#5d43ad', desc: '꼬마 용. 날개를 파닥이며 꼬리를 흔든다' },
  { name: '코코', kind: 'pudding', body: '#cf9468', shade: '#a2683f', line: '#6f4424', desc: '안경 쓴 초코 푸딩. 접시째 흔들흔들' },
  { name: '소다', kind: 'astro', body: '#86cdff', shade: '#459fe8', line: '#22689f', desc: '꼬마 우주인. 발밑에서 제트 연기가 뿜어진다' },
  { name: '당당', kind: 'orange', body: '#ffab6b', shade: '#ea7a30', line: '#a94f12', desc: '선글라스 낀 귤. 늘 어깨를 흔들며 걷는다' },
  { name: '먹먹', kind: 'ghost', body: '#686d85', shade: '#444860', line: '#25283a', desc: '먹물 유령 고양이. 땅에서 살짝 떠다닌다' },
];

const INK = '#2b2440';
const SKIN = '#ffe3cf';
const SKIN_LINE = '#d99f86';
const LEAF = '#5fd07a';
const LEAF_LINE = '#2f8f4e';
const BLUSH = 'rgba(255, 110, 140, 0.45)';
const TAU = Math.PI * 2;

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}
function ell(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}
function paint(ctx, fill, line, lw) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}
function shine(ctx, x, y, rx, ry, rot = -0.6) {
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ell(ctx, x, y, rx, ry, rot);
  ctx.fill();
}

/**
 * 얼굴. o.eyes: dot 작은 점 / big 큰 눈 / sleepy 졸린 눈 / happy 웃는 눈(^^) / sour 달리면 질끈(><) / glow 빛나는 고양이 눈 / shades 선글라스
 * o.mouth: w(ω) / smile / o / fang 송곳니 / grin 활짝 / pucker 오므림
 */
function face(ctx, k, x, y, r, o) {
  const { t, dir, dizzy, moving, s } = k;
  const fx = x + (dir === 3 ? -r * 0.28 : dir === 4 ? r * 0.28 : 0);
  const gap = r * (o.gap || 0.38);
  const ink = o.ink || INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.028;
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  if (o.blush) {
    ctx.fillStyle = o.blush;
    for (const side of [-1, 1]) {
      ell(ctx, fx + side * gap * 1.4, y + r * 0.3, r * 0.17, r * 0.1);
      ctx.fill();
    }
  }
  const my = y + r * (o.my || 0.34);
  if (dizzy) {
    // 갇히면 모두 눈이 빙글빙글
    ctx.strokeStyle = ink;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(fx + side * gap, y, r * 0.14, t * 8, t * 8 + Math.PI * 1.6);
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    ell(ctx, fx, my, r * 0.08, r * 0.11);
    ctx.fill();
    return;
  }
  const blink = (t + (o.seed || 0)) % 3.4 < 0.12;
  const eyes = o.eyes === 'sour' ? (moving ? 'squint' : 'big') : o.eyes;
  if (eyes === 'shades') {
    ctx.fillStyle = '#1d1b2e';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(fx + side * gap - r * 0.26, y - r * 0.15, r * 0.52, r * 0.32, r * 0.12);
      ctx.fill();
    }
    ctx.strokeStyle = '#1d1b2e';
    ctx.beginPath();
    ctx.moveTo(fx - gap + r * 0.24, y - r * 0.06);
    ctx.lineTo(fx + gap - r * 0.24, y - r * 0.06);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx + side * gap - r * 0.14, y + r * 0.06);
      ctx.lineTo(fx + side * gap - r * 0.02, y - r * 0.07);
      ctx.stroke();
    }
  } else {
    for (const side of [-1, 1]) {
      const ex = fx + side * gap;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      if (blink && eyes !== 'squint') {
        ctx.strokeStyle = eyes === 'glow' ? '#ffe066' : ink;
        ctx.beginPath();
        ctx.moveTo(ex - r * 0.12, y);
        ctx.lineTo(ex + r * 0.12, y);
        ctx.stroke();
        continue;
      }
      if (eyes === 'dot') {
        circle(ctx, ex, y, r * 0.1);
        ctx.fill();
        ctx.fillStyle = '#fff';
        circle(ctx, ex + r * 0.03, y - r * 0.04, r * 0.035);
        ctx.fill();
      } else if (eyes === 'big') {
        ell(ctx, ex, y, r * 0.14, r * 0.2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        circle(ctx, ex + r * 0.04, y - r * 0.07, r * 0.06);
        ctx.fill();
        circle(ctx, ex - r * 0.05, y + r * 0.08, r * 0.03);
        ctx.fill();
      } else if (eyes === 'sleepy') {
        ctx.beginPath();
        ctx.ellipse(ex, y, r * 0.13, r * 0.15, 0, 0, Math.PI);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ex - r * 0.17, y);
        ctx.lineTo(ex + r * 0.17, y);
        ctx.stroke();
      } else if (eyes === 'happy') {
        ctx.beginPath();
        ctx.arc(ex, y + r * 0.05, r * 0.12, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else if (eyes === 'squint') {
        ctx.beginPath();
        ctx.moveTo(ex + side * r * 0.11, y - r * 0.11);
        ctx.lineTo(ex - side * r * 0.08, y);
        ctx.lineTo(ex + side * r * 0.11, y + r * 0.11);
        ctx.stroke();
      } else if (eyes === 'glow') {
        ctx.fillStyle = '#ffe066';
        ell(ctx, ex, y, r * 0.18, r * 0.13, side * 0.25);
        ctx.fill();
        ctx.fillStyle = '#1d1b2e';
        ell(ctx, ex, y, r * 0.035, r * 0.11);
        ctx.fill();
      }
    }
    if (o.glasses) {
      ctx.strokeStyle = '#3b2a20';
      ctx.lineWidth = s * 0.022;
      for (const side of [-1, 1]) {
        circle(ctx, fx + side * gap, y, r * 0.25);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(fx - gap + r * 0.25, y);
      ctx.quadraticCurveTo(fx, y - r * 0.08, fx + gap - r * 0.25, y);
      ctx.stroke();
      ctx.lineWidth = s * 0.028;
    }
  }
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  switch (o.mouth) {
    case 'w':
      ctx.beginPath();
      ctx.arc(fx - r * 0.07, my, r * 0.07, 0, Math.PI);
      ctx.arc(fx + r * 0.07, my, r * 0.07, 0, Math.PI);
      ctx.stroke();
      break;
    case 'o':
      ell(ctx, fx, my, r * 0.06, r * 0.08);
      ctx.fill();
      break;
    case 'pucker':
      circle(ctx, fx, my, r * 0.055);
      ctx.stroke();
      break;
    case 'fang':
      ctx.beginPath();
      ctx.arc(fx, my - r * 0.1, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(fx + r * 0.04, my + r * 0.04);
      ctx.lineTo(fx + r * 0.12, my + r * 0.02);
      ctx.lineTo(fx + r * 0.08, my + r * 0.14);
      ctx.closePath();
      ctx.fill();
      break;
    case 'grin':
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.2, my - r * 0.05);
      ctx.quadraticCurveTo(fx, my + r * 0.26, fx + r * 0.2, my - r * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(fx - r * 0.14, my - r * 0.04, r * 0.28, r * 0.06);
      break;
    default: // smile
      ctx.beginPath();
      ctx.arc(fx, my - r * 0.08, r * 0.12, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
  }
}

function feet(ctx, k, color, spread = 0.1, size = 0.07) {
  const { cx, baseY, s, t, moving } = k;
  const step = moving ? Math.sin(t * 16) * s * 0.03 : 0;
  ctx.fillStyle = color;
  for (const side of [-1, 1]) {
    ell(ctx, cx + side * s * spread, baseY - s * 0.02 + side * step, s * size, s * size * 0.65);
    ctx.fill();
  }
}

// ───────── 캐릭터별 그림 ─────────

/** 모찌: 납작한 찹쌀떡. 다리 없이 미끄러지고 걸을 때 크게 찌그러진다 */
function mochi(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const sq = moving ? 1 + Math.sin(t * 16) * 0.1 : 1 + Math.sin(t * 2.5) * 0.025;
  const w = s * 0.37 * sq;
  const h = s * 0.62 / sq;
  const top = baseY - h * 0.72;
  const lw = s * 0.03;
  for (const side of [-1, 1]) {
    ell(ctx, cx + side * w * 0.55, top + s * 0.03, s * 0.075, s * 0.07);
    paint(ctx, c.body, c.line, lw);
    ell(ctx, cx + side * w * 0.55, top + s * 0.035, s * 0.035, s * 0.032);
    ctx.fillStyle = c.shade;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx - w, baseY - s * 0.02);
  ctx.bezierCurveTo(cx - w * 1.1, baseY - h * 0.96, cx + w * 1.1, baseY - h * 0.96, cx + w, baseY - s * 0.02);
  ctx.quadraticCurveTo(cx, baseY + s * 0.05, cx - w, baseY - s * 0.02);
  ctx.closePath();
  paint(ctx, c.body, c.line, lw);
  // 아래쪽 그늘과 쌀가루
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c.shade;
  ctx.globalAlpha = 0.45;
  ell(ctx, cx, baseY + s * 0.02, w * 1.1, s * 0.1);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  for (const [fx, fy] of [[-0.55, 0.5], [0.6, 0.62], [0.2, 0.82]]) {
    circle(ctx, cx + w * fx, top + (baseY - top) * fy, s * 0.016);
    ctx.fill();
  }
  shine(ctx, cx - w * 0.5, top + s * 0.1, s * 0.07, s * 0.035);
  if (!back) face(ctx, k, cx, baseY - h * 0.36, s * 0.26, { eyes: 'dot', mouth: 'w', blush: 'rgba(255,120,150,0.55)', gap: 0.42 });
}

/** 민초: 눈물방울 모양 민트 몸에 초코칩, 머리 잎이 걸을 때 프로펠러처럼 돈다 */
function sprout(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const hop = moving ? Math.abs(Math.sin(t * 16)) * s * 0.04 : 0;
  feet(ctx, k, c.line, 0.09, 0.06);
  const w = s * 0.28;
  const top = baseY - s * 0.68 - hop;
  const bot = baseY - s * 0.04 - hop * 0.5;
  // 머리 잎 (몸 뒤에서 줄기가 나온다)
  const spin = moving ? t * 24 : Math.sin(t * 2) * 0.4;
  ctx.strokeStyle = LEAF_LINE;
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.moveTo(cx, top + s * 0.04);
  ctx.lineTo(cx, top - s * 0.08);
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, top - s * 0.09);
  ctx.scale(moving ? Math.cos(spin) : 1, 1);
  if (!moving) ctx.rotate(spin * 0.3);
  for (const side of [-1, 1]) {
    ell(ctx, side * s * 0.1, 0, s * 0.1, s * 0.045, side * -0.25);
    paint(ctx, LEAF, LEAF_LINE, s * 0.025);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.bezierCurveTo(cx + w * 0.45, top + s * 0.16, cx + w * 1.35, bot - s * 0.28, cx + w * 0.95, bot);
  ctx.quadraticCurveTo(cx, bot + s * 0.05, cx - w * 0.95, bot);
  ctx.bezierCurveTo(cx - w * 1.35, bot - s * 0.28, cx - w * 0.45, top + s * 0.16, cx, top);
  ctx.closePath();
  paint(ctx, c.body, c.line, s * 0.03);
  ctx.fillStyle = '#5a3a2a'; // 초코칩
  for (const [fx, fy, rr] of [[-0.55, 0.62, 0.03], [0.5, 0.5, 0.025], [0.15, 0.85, 0.028], [-0.2, 0.32, 0.02], [0.62, 0.8, 0.02]]) {
    ell(ctx, cx + w * fx, top + (bot - top) * fy, s * rr, s * rr * 0.75, fx);
    ctx.fill();
  }
  shine(ctx, cx - w * 0.35, top + s * 0.18, s * 0.05, s * 0.025);
  if (!back) face(ctx, k, cx, bot - s * 0.26, s * 0.24, { eyes: 'happy', mouth: 'smile', blush: BLUSH, seed: 1.1 });
}

/** 레몽: 가로로 긴 레몬. 달리면 시어서 눈을 질끈 감고 땀이 튄다 */
function lemon(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const hop = moving ? Math.abs(Math.sin(t * 16)) * s * 0.05 : 0;
  feet(ctx, k, c.line, 0.1, 0.06);
  const w = s * 0.36;
  const h = s * 0.27;
  const y = baseY - s * 0.3 - hop;
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(moving ? Math.sin(t * 16) * 0.09 : 0);
  // 양 끝 꼭지
  for (const side of [-1, 1]) {
    ell(ctx, side * (w + s * 0.02), 0, s * 0.06, s * 0.05);
    paint(ctx, c.body, c.line, s * 0.03);
  }
  ell(ctx, 0, 0, w, h);
  paint(ctx, c.body, c.line, s * 0.03);
  ctx.fillStyle = c.shade;
  for (const [fx, fy] of [[-0.6, 0.3], [0.55, -0.35], [0.7, 0.4], [-0.3, -0.55], [0.1, 0.6]]) {
    circle(ctx, w * fx, h * fy, s * 0.014);
    ctx.fill();
  }
  // 잎
  ell(ctx, s * 0.08, -h - s * 0.03, s * 0.09, s * 0.04, -0.4);
  paint(ctx, LEAF, LEAF_LINE, s * 0.025);
  shine(ctx, -w * 0.5, -h * 0.5, s * 0.08, s * 0.035, -0.3);
  ctx.restore();
  if (!back) face(ctx, k, cx, y - s * 0.01, s * 0.24, { eyes: 'sour', mouth: moving ? 'pucker' : 'smile', blush: BLUSH, gap: 0.5, seed: 2.3 });
  if (moving) {
    // 새콤해서 튀는 땀방울
    const k2 = (t * 3) % 1;
    ctx.globalAlpha *= 1 - k2;
    ctx.fillStyle = '#8fd8ff';
    ell(ctx, cx + w * 0.9 + k2 * s * 0.12, y - h - k2 * s * 0.1, s * 0.03, s * 0.045, 0.5);
    ctx.fill();
    ctx.globalAlpha = k.alpha;
  }
}

/** 포포: 꼬마 용. 날개는 파닥, 꼬리는 살랑, 송곳니 하나 */
function dragon(ctx, k) {
  const { c, cx, baseY, s, t, moving, back, dir } = k;
  const hop = moving ? Math.abs(Math.sin(t * 16)) * s * 0.04 : 0;
  const lw = s * 0.03;
  // 꼬리: 바라보는 반대쪽
  const ts = dir === 4 ? -1 : 1;
  const wag = Math.sin(t * (moving ? 12 : 4)) * s * 0.04;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + ts * s * 0.1, baseY - s * 0.1);
  ctx.quadraticCurveTo(cx + ts * s * 0.34, baseY - s * 0.04, cx + ts * s * 0.38, baseY - s * 0.22 + wag);
  ctx.stroke();
  ctx.strokeStyle = c.body;
  ctx.lineWidth = s * 0.055;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(cx + ts * s * 0.33, baseY - s * 0.24 + wag);
  ctx.lineTo(cx + ts * s * 0.42, baseY - s * 0.32 + wag);
  ctx.lineTo(cx + ts * s * 0.43, baseY - s * 0.2 + wag);
  ctx.closePath();
  ctx.fill();
  // 날개
  const flap = moving ? Math.sin(t * 26) * 0.5 : Math.sin(t * 3) * 0.15;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * s * 0.13, baseY - s * 0.3 - hop);
    ctx.rotate(side * (0.3 + flap));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * s * 0.16, -s * 0.2, side * s * 0.26, -s * 0.12);
    ctx.quadraticCurveTo(side * s * 0.2, -s * 0.06, side * s * 0.22, s * 0.02);
    ctx.quadraticCurveTo(side * s * 0.12, -s * 0.02, 0, s * 0.04);
    ctx.closePath();
    paint(ctx, c.shade, c.line, s * 0.025);
    ctx.restore();
  }
  feet(ctx, k, c.line, 0.1, 0.07);
  // 몸통과 배
  ell(ctx, cx, baseY - s * 0.17 - hop * 0.5, s * 0.2, s * 0.17);
  paint(ctx, c.body, c.line, lw);
  if (!back) {
    ell(ctx, cx, baseY - s * 0.14 - hop * 0.5, s * 0.12, s * 0.11);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
  }
  // 머리와 뿔
  const hy = baseY - s * 0.5 - hop;
  const r = s * 0.25;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * r * 0.3, hy - r * 0.8);
    ctx.lineTo(cx + side * r * 0.62, hy - r * 1.4);
    ctx.lineTo(cx + side * r * 0.78, hy - r * 0.6);
    ctx.closePath();
    paint(ctx, '#fff3c4', c.line, s * 0.025);
  }
  circle(ctx, cx, hy, r);
  paint(ctx, c.body, c.line, lw);
  if (back) {
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < 3; i++) {
      const yy = hy - r * 0.3 + i * r * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.12, yy);
      ctx.lineTo(cx, yy - r * 0.25);
      ctx.lineTo(cx + r * 0.12, yy);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  shine(ctx, cx - r * 0.55, hy - r * 0.5, r * 0.16, r * 0.09);
  // 콧구멍
  const fx = cx + (dir === 3 ? -r * 0.28 : dir === 4 ? r * 0.28 : 0);
  ctx.fillStyle = c.line;
  for (const side of [-1, 1]) {
    circle(ctx, fx + side * r * 0.1, hy + r * 0.38, r * 0.035);
    ctx.fill();
  }
  face(ctx, k, cx, hy - r * 0.05, r, { eyes: 'big', mouth: 'fang', blush: BLUSH, my: 0.6, seed: 0.7 });
}

/** 코코: 접시 위 초코 푸딩. 안경을 쓰고 젤리처럼 좌우로 흔들린다 */
function pudding(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const wob = moving ? Math.sin(t * 14) * 0.16 : Math.sin(t * 2.2) * 0.035;
  // 접시
  ell(ctx, cx, baseY - s * 0.01, s * 0.38, s * 0.07);
  paint(ctx, '#f4f8ff', '#b8c4dc', s * 0.025);
  ctx.save();
  ctx.translate(cx, baseY - s * 0.03);
  ctx.transform(1, 0, -wob, 1, 0, 0); // 아래는 고정, 위로 갈수록 기울어짐
  const bw = s * 0.34;
  const tw = s * 0.24;
  const h = s * 0.56;
  ctx.beginPath();
  ctx.moveTo(-bw, 0);
  ctx.lineTo(-tw, -h + s * 0.06);
  ctx.quadraticCurveTo(-tw, -h, -tw + s * 0.06, -h);
  ctx.lineTo(tw - s * 0.06, -h);
  ctx.quadraticCurveTo(tw, -h, tw, -h + s * 0.06);
  ctx.lineTo(bw, 0);
  ctx.closePath();
  paint(ctx, c.body, c.line, s * 0.03);
  // 위에 흘러내린 초코 시럽
  ctx.beginPath();
  ctx.moveTo(-tw - s * 0.005, -h + s * 0.05);
  ctx.lineTo(-tw, -h + s * 0.03);
  ctx.lineTo(tw, -h + s * 0.03);
  ctx.lineTo(tw + s * 0.01, -h + s * 0.1);
  ctx.quadraticCurveTo(tw * 0.6, -h + s * 0.08, tw * 0.5, -h + s * 0.17);
  ctx.quadraticCurveTo(tw * 0.35, -h + s * 0.08, 0, -h + s * 0.1);
  ctx.quadraticCurveTo(-tw * 0.4, -h + s * 0.2, -tw * 0.55, -h + s * 0.09);
  ctx.closePath();
  ctx.fillStyle = '#5b2e14';
  ctx.fill();
  // 생크림과 체리
  ctx.fillStyle = '#fff6ea';
  ctx.strokeStyle = '#d9c6ad';
  ctx.lineWidth = s * 0.02;
  for (const [fx, fr] of [[-0.09, 0.07], [0.09, 0.07], [0, 0.085]]) {
    circle(ctx, fx * s, -h - s * 0.02 - (fr - 0.07) * s, fr * s);
    ctx.fill();
    ctx.stroke();
  }
  circle(ctx, s * 0.02, -h - s * 0.15, s * 0.055);
  paint(ctx, '#ff4f6a', '#a8263c', s * 0.02);
  ctx.strokeStyle = '#3f7a2f';
  ctx.beginPath();
  ctx.moveTo(s * 0.03, -h - s * 0.2);
  ctx.quadraticCurveTo(s * 0.06, -h - s * 0.28, s * 0.1, -h - s * 0.27);
  ctx.stroke();
  shine(ctx, -bw * 0.62, -h * 0.4, s * 0.025, s * 0.09, 0.3);
  if (!back) face(ctx, k, 0, -h * 0.42, s * 0.23, { eyes: 'big', mouth: 'smile', blush: BLUSH, glasses: true, gap: 0.42, seed: 1.7 });
  ctx.restore();
}

/** 소다: 유리 헬멧을 쓴 꼬마 우주인. 걸으면 발밑에서 제트 연기가 나온다 */
function astro(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const hop = moving ? Math.abs(Math.sin(t * 16)) * s * 0.035 : 0;
  if (moving) {
    for (let i = 0; i < 3; i++) {
      const k2 = (t * 4 + i / 3) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - k2)})`;
      circle(ctx, cx + (i - 1) * s * 0.08, baseY + s * 0.02 + k2 * s * 0.06, s * (0.03 + k2 * 0.04));
      ctx.fill();
    }
  }
  feet(ctx, k, '#e8f2ff', 0.1, 0.075);
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.02;
  for (const side of [-1, 1]) {
    ell(ctx, cx + side * s * 0.1, baseY - s * 0.02, s * 0.075, s * 0.05);
    ctx.stroke();
  }
  // 우주복
  const by = baseY - s * 0.05 - hop * 0.5;
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.18, by - s * 0.26, s * 0.36, s * 0.27, s * 0.1);
  paint(ctx, c.body, c.line, s * 0.03);
  if (!back) {
    ctx.beginPath();
    ctx.roundRect(cx - s * 0.08, by - s * 0.18, s * 0.16, s * 0.09, s * 0.02);
    paint(ctx, '#e8f2ff', c.line, s * 0.018);
    for (const [fx, col] of [[-0.035, '#ff5a6e'], [0, '#ffcf4a'], [0.035, '#3ee08f']]) {
      circle(ctx, cx + fx * s, by - s * 0.135, s * 0.014);
      ctx.fillStyle = col;
      ctx.fill();
    }
  }
  // 팔
  const swing = moving ? Math.sin(t * 16) * 0.5 : 0;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * s * 0.17, by - s * 0.2);
    ctx.rotate(side * (0.5 + swing * side));
    ell(ctx, 0, s * 0.06, s * 0.045, s * 0.08);
    paint(ctx, c.body, c.line, s * 0.025);
    ctx.restore();
  }
  // 헬멧 속 얼굴
  const hy = baseY - s * 0.52 - hop;
  const r = s * 0.29;
  circle(ctx, cx, hy, r);
  ctx.fillStyle = '#16304f';
  ctx.fill();
  ctx.save();
  circle(ctx, cx, hy, r * 0.92);
  ctx.clip();
  if (!back) {
    circle(ctx, cx, hy + r * 0.12, r * 0.68);
    paint(ctx, SKIN, SKIN_LINE, s * 0.02);
    ctx.fillStyle = '#ffd36b'; // 앞머리
    ctx.beginPath();
    ctx.ellipse(cx, hy - r * 0.38, r * 0.66, r * 0.34, 0, Math.PI, TAU);
    ctx.fill();
    face(ctx, k, cx, hy + r * 0.12, r * 0.95, { eyes: 'big', mouth: 'smile', blush: BLUSH, gap: 0.3, seed: 2.9 });
  } else {
    circle(ctx, cx, hy + r * 0.08, r * 0.7);
    ctx.fillStyle = '#ffd36b';
    ctx.fill();
  }
  ctx.restore();
  // 유리: 테두리와 반사
  circle(ctx, cx, hy, r);
  ctx.fillStyle = 'rgba(190, 230, 255, 0.18)';
  ctx.fill();
  ctx.strokeStyle = '#dff3ff';
  ctx.lineWidth = s * 0.045;
  ctx.stroke();
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.018;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.arc(cx, hy, r * 0.75, Math.PI * 1.1, Math.PI * 1.4);
  ctx.stroke();
  // 더듬이
  const bob = Math.sin(t * 5) * s * 0.012;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.025;
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.3, hy - r * 0.95);
  ctx.quadraticCurveTo(cx + r * 0.5, hy - r * 1.25, cx + r * 0.38, hy - r * 1.4 + bob);
  ctx.stroke();
  circle(ctx, cx + r * 0.38, hy - r * 1.48 + bob, r * 0.12);
  paint(ctx, '#ffcf4a', c.line, s * 0.02);
}

/** 당당: 선글라스 낀 귤. 어깨를 흔들며 거들먹거리고 걷는다 */
function orange(ctx, k) {
  const { c, cx, baseY, s, t, moving, back } = k;
  const hop = moving ? Math.abs(Math.sin(t * 8)) * s * 0.03 : 0;
  feet(ctx, k, '#5a3423', 0.11, 0.075);
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(moving ? Math.sin(t * 8) * 0.13 : Math.sin(t * 1.5) * 0.03);
  const r = s * 0.33;
  const y = -s * 0.37 - hop;
  // 짧은 팔: 걸을 때 크게 휘두른다
  const swing = moving ? Math.sin(t * 8) * 0.7 : 0.2;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.92, y + r * 0.2);
    ctx.rotate(side * (0.6 + swing * side));
    ell(ctx, 0, s * 0.06, s * 0.045, s * 0.08);
    paint(ctx, c.body, c.line, s * 0.025);
    ctx.restore();
  }
  circle(ctx, 0, y, r);
  paint(ctx, c.body, c.line, s * 0.03);
  ctx.fillStyle = c.shade;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39;
    circle(ctx, Math.cos(a) * r * 0.7 * ((i % 3) / 3 + 0.4), y + Math.sin(a) * r * 0.7 * ((i % 3) / 3 + 0.4), s * 0.012);
    ctx.fill();
  }
  // 꼭지와 잎
  ctx.fillStyle = '#7a4a22';
  circle(ctx, 0, y - r * 0.97, s * 0.03);
  ctx.fill();
  ell(ctx, s * 0.07, y - r - s * 0.02, s * 0.08, s * 0.035, -0.35);
  paint(ctx, LEAF, LEAF_LINE, s * 0.022);
  shine(ctx, -r * 0.5, y - r * 0.5, s * 0.07, s * 0.035);
  if (!back) face(ctx, k, 0, y - r * 0.05, s * 0.27, { eyes: 'shades', mouth: 'grin', gap: 0.36, my: 0.45 });
  ctx.restore();
}

/** 먹먹: 먹물 유령 고양이. 땅에서 떠다니고 아랫자락이 물결친다 */
function ghost(ctx, k) {
  const { c, cx, baseY, s, t, moving, back, dir } = k;
  const float = Math.sin(t * 3) * s * 0.035;
  const lean = moving ? (dir === 3 ? 1 : dir === 4 ? -1 : 0) * s * 0.06 : 0;
  const bot = baseY - s * 0.08 + float;
  const r = s * 0.29;
  const top = bot - s * 0.62;
  // 꼬리 연기
  ctx.strokeStyle = c.body;
  ctx.lineWidth = s * 0.06;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.6, bot - s * 0.12);
  ctx.quadraticCurveTo(cx + r * 1.3, bot - s * 0.2, cx + r * 1.15, bot - s * 0.42 + Math.sin(t * 4) * s * 0.03);
  ctx.stroke();
  // 귀
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + lean + side * r * 0.25, top + r * 0.25);
    ctx.lineTo(cx + lean + side * r * 0.75, top - r * 0.25);
    ctx.lineTo(cx + lean + side * r * 0.95, top + r * 0.5);
    ctx.closePath();
    paint(ctx, c.body, c.line, s * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx + lean + side * r * 0.45, top + r * 0.25);
    ctx.lineTo(cx + lean + side * r * 0.72, top - r * 0.05);
    ctx.lineTo(cx + lean + side * r * 0.82, top + r * 0.4);
    ctx.closePath();
    ctx.fillStyle = '#ff9db5';
    ctx.fill();
  }
  // 몸: 둥근 머리에서 물결치는 아랫자락으로
  ctx.beginPath();
  ctx.arc(cx + lean, top + r, r, Math.PI, 0);
  ctx.quadraticCurveTo(cx + r * 1.02, bot - s * 0.2, cx + r, bot);
  const waves = 4;
  for (let i = 0; i < waves; i++) {
    const x0 = cx + r - (i + 0.5) * (2 * r / waves);
    const x1 = cx + r - (i + 1) * (2 * r / waves);
    const dip = Math.sin(t * 7 + i * 1.7) * s * 0.03;
    ctx.quadraticCurveTo(x0, bot + s * 0.07 + dip, x1, bot);
  }
  ctx.quadraticCurveTo(cx - r * 1.02, bot - s * 0.2, cx + lean - r, top + r);
  ctx.closePath();
  paint(ctx, c.body, c.line, s * 0.03);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c.shade;
  ell(ctx, cx + r * 0.4, bot, r * 1.1, s * 0.18);
  ctx.fill();
  ctx.restore();
  shine(ctx, cx + lean - r * 0.5, top + r * 0.45, s * 0.05, s * 0.025);
  if (!back) face(ctx, k, cx + lean, top + r * 1.05, s * 0.26, { eyes: 'glow', mouth: 'w', ink: '#ffd3e0', blush: 'rgba(255,140,180,0.35)', seed: 0.4 });
}

const DRAW = { mochi, sprout, lemon, dragon, pudding, astro, orange, ghost };

/**
 * @param ctx
 * @param cx, cy  칸 중심 (px)
 * @param s       칸 크기 (px)
 * @param index   캐릭터 번호
 * @param o       {dir, t, moving, dizzy, ring}
 */
export function drawChar(ctx, cx, cy, s, index, o = {}) {
  const c = CHARS[index] || CHARS[0];
  const baseY = cy + s * 0.36;
  // 그림자 / 팀 표시 (떠다니는 먹먹은 그림자가 작다)
  const small = c.kind === 'ghost' ? 0.75 : 1;
  ctx.fillStyle = o.ring || 'rgba(40, 30, 60, 0.18)';
  ell(ctx, cx, baseY + s * 0.01, s * 0.3 * small, s * 0.1 * small);
  ctx.fill();
  if (o.ring) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = s * 0.025;
    ctx.stroke();
  }
  const dir = o.dir || 2;
  const k = { c, cx, baseY, s, t: o.t || 0, dir, back: dir === 1, moving: !!o.moving, dizzy: !!o.dizzy, alpha: ctx.globalAlpha };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  DRAW[c.kind](ctx, k);
  ctx.restore();
}

/**
 * 대기실 등에서 쓰는 아바타. t를 넘기면 그 시각의 움직임으로 그린다 (대기실에서 살아 움직이게)
 * @param o {t, moving}
 */
export function paintAvatar(canvas, index, ring, o = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth || Number(canvas.dataset.size) || 64;
  if (canvas.width !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  drawChar(ctx, size / 2, size / 2 + size * 0.12, size * 0.9, index, { dir: 2, t: o.t == null ? 1 : o.t, moving: !!o.moving, ring });
}
