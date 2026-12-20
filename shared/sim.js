// 이동 규칙. 서버가 판정하고, 클라이언트는 같은 함수를 돌려 내 캐릭터를 미리 움직인다.
import { U, DX, DY, PSTATE, BASE_SPEED, SPEED_STEP, STUCK_SPEED, COLS, ROWS } from './constants.js';

export const cellOf = (v) => Math.round(v / U);
export const idxOf = (cx, cy) => cy * COLS + cx;
export const inBounds = (cx, cy) => cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS;

export function speedOf(p) {
  if (p.state === PSTATE.STUCK) return STUCK_SPEED;
  return BASE_SPEED + SPEED_STEP * p.spd;
}

export function overlapsCell(p, cx, cy) {
  return Math.abs(p.x - cx * U) < U && Math.abs(p.y - cy * U) < U;
}

/**
 * 한 틱 이동. 플레이어는 항상 가로 또는 세로 한 축만 칸에서 어긋날 수 있다.
 * 진행 방향과 수직으로 어긋나 있으면 먼저 통로 중심으로 미끄러져 맞춘 뒤 전진한다(코너 보정).
 * @param p      {x, y, dir, state, spd}
 * @param dir    1 위, 2 아래, 3 왼쪽, 4 오른쪽
 * @param solid  (cx, cy) => 그 칸이 이 플레이어에게 막혀 있는지
 * @returns 실제로 움직였는지
 */
export function stepMove(p, dir, solid) {
  if (!dir) return false;
  p.dir = dir;
  let budget = speedOf(p);
  const horiz = dir >= 3;
  const sgn = horiz ? DX[dir] : DY[dir];
  let main = horiz ? p.x : p.y;
  let perp = horiz ? p.y : p.x;
  const startMain = main;
  const startPerp = perp;
  const isSolid = (m, q) => (horiz ? solid(m, q) : solid(q, m));

  const off = perp % U;
  if (off !== 0) {
    if (main % U !== 0) main = Math.round(main / U) * U;
    const mc = main / U;
    const lo = (perp - off) / U;
    const hi = lo + 1;
    const near = off * 2 <= U ? lo : hi;
    const far = near === lo ? hi : lo;
    const open = (q) => !isSolid(mc + sgn, q) && !isSolid(mc, q);
    const target = open(near) ? near : open(far) ? far : -1;
    if (target < 0) {
      budget = 0;
    } else {
      const d = target * U - perp;
      const step = Math.min(budget, Math.abs(d));
      perp += d > 0 ? step : -step;
      budget -= step;
      if (perp % U !== 0) budget = 0;
    }
  }

  while (budget > 0) {
    const m = main % U;
    const pc = perp / U;
    if (m === 0) {
      if (isSolid(main / U + sgn, pc)) break;
      const step = Math.min(budget, U);
      main += sgn * step;
      budget -= step;
    } else {
      const base = (main - m) / U;
      if (isSolid(sgn > 0 ? base + 1 : base, pc)) break;
      const step = Math.min(budget, sgn > 0 ? U - m : m);
      main += sgn * step;
      budget -= step;
    }
  }

  if (horiz) {
    p.x = main;
    p.y = perp;
  } else {
    p.y = main;
    p.x = perp;
  }
  return main !== startMain || perp !== startPerp;
}

/**
 * 점프: 지금 서 있는 칸에서 바라보는 방향으로 한 칸(벽·블록·폭탄 무엇이든)을 넘어 두 칸 앞에 내려앉는다.
 * @param canLand (cx, cy) => 그 칸에 내려앉을 수 있는지 (빈칸이고 폭탄이 없을 때)
 * @returns 내려앉을 칸 [cx, cy] 또는 null
 */
export function jumpTarget(p, dir, canLand) {
  if (!dir) return null;
  const cx = cellOf(p.x) + DX[dir] * 2;
  const cy = cellOf(p.y) + DY[dir] * 2;
  if (!inBounds(cx, cy) || !canLand(cx, cy)) return null;
  return [cx, cy];
}

/** 서든데스 때 바깥에서 안쪽으로 감아 들어오는 칸 순서 */
export function spiralOrder() {
  const out = [];
  let top = 0;
  let bottom = ROWS - 1;
  let left = 0;
  let right = COLS - 1;
  while (top <= bottom && left <= right) {
    for (let x = left; x <= right; x++) out.push(idxOf(x, top));
    for (let y = top + 1; y <= bottom; y++) out.push(idxOf(right, y));
    if (top < bottom) for (let x = right - 1; x >= left; x--) out.push(idxOf(x, bottom));
    if (left < right) for (let y = bottom - 1; y > top; y--) out.push(idxOf(left, y));
    top++;
    bottom--;
    left++;
    right--;
  }
  return out;
}
