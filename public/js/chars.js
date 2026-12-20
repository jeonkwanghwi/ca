// 말랑팡 오리지널 캐릭터 "말랑이" 8종. 큰 머리에 작은 몸(2등신), 저마다 다른 후드를 쓴다.
// 전부 캔버스 도형으로 그린다. body/shade/line은 후드·옷 색이고 render.js와 대기실에서도 쓴다.
export const CHARS = [
  { name: '모찌', body: '#ffe7ee', shade: '#f6b9cb', line: '#c97f96', hood: 'bear', hair: '#8a5a44' },
  { name: '민초', body: '#96e8cf', shade: '#58c4a5', line: '#2f8f74', hood: 'sprout', hair: '#3b3350' },
  { name: '레몽', body: '#ffe46b', shade: '#f3bd36', line: '#b98510', hood: 'lemon', hair: '#d0692a' },
  { name: '포포', body: '#bca4ff', shade: '#8d6fe3', line: '#5d43ad', hood: 'dragon', hair: '#f4f0ff' },
  { name: '코코', body: '#cf9468', shade: '#a2683f', line: '#6f4424', hood: 'cream', hair: '#2f2230' },
  { name: '소다', body: '#86cdff', shade: '#459fe8', line: '#22689f', hood: 'antenna', hair: '#ffd36b' },
  { name: '당당', body: '#ffab6b', shade: '#ea7a30', line: '#a94f12', hood: 'tangerine', hair: '#5a3423' },
  { name: '먹먹', body: '#686d85', shade: '#444860', line: '#25283a', hood: 'cat', hair: '#ff9db5' },
];

const SKIN = '#ffe3cf';
const SKIN_LINE = '#d99f86';
const INK = '#2b2440';

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function tri(ctx, ax, ay, bx, by, cx, cy) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
}

// 후드 위 장식. 머리(후드) 뒤에 그릴 것(back=true)과 앞에 그릴 것을 나눈다.
function drawHoodDeco(ctx, c, hx, hy, r, s, t, behind) {
  const bob = Math.sin(t * 5) * s * 0.012;
  ctx.lineWidth = s * 0.03;
  ctx.strokeStyle = c.line;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  switch (c.hood) {
    case 'bear': // 동그란 곰 귀
      if (!behind) break;
      for (const side of [-1, 1]) {
        ctx.fillStyle = c.body;
        circle(ctx, hx + side * r * 0.72, hy - r * 0.72, r * 0.32);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c.shade;
        circle(ctx, hx + side * r * 0.72, hy - r * 0.72, r * 0.16);
        ctx.fill();
      }
      break;
    case 'cat': // 뾰족 고양이 귀
      if (!behind) break;
      for (const side of [-1, 1]) {
        ctx.fillStyle = c.body;
        tri(ctx, hx + side * r * 0.25, hy - r * 0.9, hx + side * r * 0.85, hy - r * 1.25, hx + side * r * 0.92, hy - r * 0.45);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff9db5';
        tri(ctx, hx + side * r * 0.45, hy - r * 0.85, hx + side * r * 0.8, hy - r * 1.05, hx + side * r * 0.82, hy - r * 0.62);
        ctx.fill();
      }
      break;
    case 'dragon': // 작은 뿔 두 개 + 등 가시
      if (behind) {
        ctx.fillStyle = '#fff3c4';
        for (const side of [-1, 1]) {
          tri(ctx, hx + side * r * 0.3, hy - r * 0.85, hx + side * r * 0.62, hy - r * 1.38, hx + side * r * 0.75, hy - r * 0.68);
          ctx.fill();
          ctx.stroke();
        }
      }
      break;
    case 'sprout': // 새싹 한 쌍
      if (behind) break;
      ctx.strokeStyle = '#2f8f4e';
      ctx.beginPath();
      ctx.moveTo(hx, hy - r * 1.02);
      ctx.lineTo(hx, hy - r * 1.35 + bob);
      ctx.stroke();
      ctx.fillStyle = '#5fd07a';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hx + side * s * 0.065, hy - r * 1.42 + bob, s * 0.07, s * 0.036, side * -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case 'lemon': // 레몬 꼭지와 잎
      if (behind) break;
      ctx.fillStyle = c.shade;
      ctx.beginPath();
      ctx.ellipse(hx, hy - r * 1.05, r * 0.16, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5fd07a';
      ctx.strokeStyle = '#2f8f4e';
      ctx.beginPath();
      ctx.ellipse(hx + r * 0.3, hy - r * 1.18 + bob, r * 0.26, r * 0.11, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'tangerine': // 귤 꼭지와 잎 두 장
      if (behind) break;
      ctx.fillStyle = '#62c467';
      ctx.strokeStyle = '#2f8a3b';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hx + side * r * 0.24, hy - r * 1.08 + bob, r * 0.24, r * 0.1, side * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#7a4a22';
      circle(ctx, hx, hy - r * 1.02, r * 0.08);
      ctx.fill();
      break;
    case 'cream': // 크림 모자 (두 단 + 체리)
      if (behind) break;
      ctx.fillStyle = '#fff1dc';
      ctx.beginPath();
      ctx.ellipse(hx, hy - r * 0.95, r * 0.5, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(hx, hy - r * 1.15, r * 0.32, r * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5a6e';
      ctx.strokeStyle = '#b02c45';
      circle(ctx, hx + r * 0.05, hy - r * 1.36 + bob, r * 0.12);
      ctx.fill();
      ctx.stroke();
      break;
    case 'antenna': // 비눗방울 더듬이
      if (behind) break;
      ctx.beginPath();
      ctx.moveTo(hx + r * 0.1, hy - r * 1.0);
      ctx.quadraticCurveTo(hx + r * 0.3, hy - r * 1.3, hx + r * 0.18, hy - r * 1.5 + bob);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      circle(ctx, hx + r * 0.18, hy - r * 1.58 + bob, r * 0.15);
      ctx.fill();
      ctx.stroke();
      break;
  }
}

function drawFace(ctx, c, hx, hy, r, s, t, dir, dizzy) {
  const shift = dir === 3 ? -r * 0.22 : dir === 4 ? r * 0.22 : 0;
  const fx = hx + shift;
  const fy = hy + r * 0.12;

  // 얼굴(후드 구멍)
  ctx.fillStyle = SKIN;
  ctx.strokeStyle = SKIN_LINE;
  ctx.lineWidth = s * 0.02;
  ctx.beginPath();
  ctx.ellipse(fx, fy, r * 0.74, r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 앞머리
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.moveTo(fx - r * 0.74, fy - r * 0.05);
  ctx.quadraticCurveTo(fx - r * 0.7, fy - r * 0.72, fx, fy - r * 0.68);
  ctx.quadraticCurveTo(fx + r * 0.7, fy - r * 0.72, fx + r * 0.74, fy - r * 0.05);
  ctx.quadraticCurveTo(fx + r * 0.5, fy - r * 0.3, fx + r * 0.3, fy - r * 0.22);
  ctx.quadraticCurveTo(fx + r * 0.15, fy - r * 0.42, fx, fy - r * 0.3);
  ctx.quadraticCurveTo(fx - r * 0.2, fy - r * 0.45, fx - r * 0.4, fy - r * 0.25);
  ctx.quadraticCurveTo(fx - r * 0.6, fy - r * 0.32, fx - r * 0.74, fy - r * 0.05);
  ctx.fill();

  const ey = fy + r * 0.08;
  const gap = r * 0.32;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = s * 0.03;
  ctx.lineCap = 'round';
  if (dizzy) {
    for (const side of [-1, 1]) {
      const ex = fx + side * gap;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.13, t * 8, t * 8 + Math.PI * 1.6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(fx, ey + r * 0.32, r * 0.08, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const blink = t % 3.4 < 0.12;
  for (const side of [-1, 1]) {
    const ex = fx + side * gap;
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.12, ey);
      ctx.lineTo(ex + r * 0.12, ey);
      ctx.stroke();
      continue;
    }
    // 큰 눈동자 + 반짝이 두 개
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.13, r * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    circle(ctx, ex + r * 0.04, ey - r * 0.07, r * 0.06);
    ctx.fill();
    circle(ctx, ex - r * 0.05, ey + r * 0.08, r * 0.03);
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(fx, ey + r * 0.2, r * 0.1, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 110, 140, 0.45)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + side * r * 0.5, ey + r * 0.22, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * @param ctx
 * @param cx, cy  칸 중심 (px)
 * @param s       칸 크기 (px)
 * @param index   캐릭터 번호
 * @param o       {dir, t, moving, dizzy, ring}
 */
export function drawChar(ctx, cx, cy, s, index, o = {}) {
  const c = CHARS[index] || CHARS[0];
  const t = o.t || 0;
  const dir = o.dir || 2;
  const back = dir === 1;
  const hop = o.moving ? Math.abs(Math.sin(t * 16)) * s * 0.04 : Math.sin(t * 3) * s * 0.008;
  const squash = o.moving ? 1 + Math.sin(t * 16) * 0.04 : 1;
  const baseY = cy + s * 0.36;
  const r = s * 0.29; // 머리 반지름
  const hx = cx;
  const hy = baseY - s * 0.5 - hop;

  // 그림자 / 팀 표시
  ctx.fillStyle = o.ring || 'rgba(40, 30, 60, 0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + s * 0.01, s * 0.3, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  if (o.ring) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = s * 0.025;
    ctx.stroke();
  }

  // 발
  const step = o.moving ? Math.sin(t * 16) * s * 0.03 : 0;
  ctx.fillStyle = c.line;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * s * 0.09, baseY - s * 0.02 + side * step, s * 0.07, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 몸(후드 옷)
  const by = baseY - s * 0.04 - hop * 0.5;
  const bw = s * 0.17 * squash;
  ctx.fillStyle = c.body;
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.03;
  ctx.beginPath();
  ctx.moveTo(cx - bw, by);
  ctx.quadraticCurveTo(cx - bw * 1.15, by - s * 0.2, cx - bw * 0.6, by - s * 0.24);
  ctx.lineTo(cx + bw * 0.6, by - s * 0.24);
  ctx.quadraticCurveTo(cx + bw * 1.15, by - s * 0.2, cx + bw, by);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!back) {
    // 배 주머니
    ctx.fillStyle = c.shade;
    ctx.beginPath();
    ctx.ellipse(cx, by - s * 0.07, bw * 0.5, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 팔 (걸을 때 흔들림)
  const swing = o.moving ? Math.sin(t * 16) * 0.5 : 0;
  ctx.fillStyle = c.body;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + side * bw * 0.95, by - s * 0.17);
    ctx.rotate(side * (0.5 + swing * side));
    ctx.beginPath();
    ctx.ellipse(0, s * 0.06, s * 0.045, s * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 머리(후드)
  drawHoodDeco(ctx, c, hx, hy, r, s, t, true);
  circle(ctx, hx, hy, r);
  ctx.fillStyle = c.body;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c.shade;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(hx + r * 0.3, hy + r * 0.75, r * 1.2, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  circle(ctx, hx, hy, r);
  ctx.strokeStyle = c.line;
  ctx.lineWidth = s * 0.035;
  ctx.stroke();
  if (back && c.hood === 'dragon') {
    ctx.fillStyle = '#fff3c4';
    ctx.lineWidth = s * 0.025;
    for (let i = 0; i < 3; i++) {
      const yy = hy - r * 0.3 + i * r * 0.4;
      tri(ctx, hx - r * 0.12, yy, hx, yy - r * 0.25, hx + r * 0.12, yy);
      ctx.fill();
      ctx.stroke();
    }
  }
  drawHoodDeco(ctx, c, hx, hy, r, s, t, false);

  // 하이라이트
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(hx - r * 0.55, hy - r * 0.5, r * 0.16, r * 0.09, -0.7, 0, Math.PI * 2);
  ctx.fill();

  if (!back) drawFace(ctx, c, hx, hy, r, s, t, dir, o.dizzy);
}

/** 대기실 등에서 쓰는 정지 아바타 */
export function paintAvatar(canvas, index, ring) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth || Number(canvas.dataset.size) || 64;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);
  drawChar(ctx, size / 2, size / 2 + size * 0.1, size * 0.95, index, { dir: 2, t: 1, ring });
}
