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
 * 한 틱 이동. 몸은 한 칸 크기의 네모이고, 두 줄에 걸쳐 있어도 앞이 둘 다 열려 있으면 그대로 나아간다.
 * 그래서 빈 땅에서는 →↑→↑ 계단식으로 자연스럽게 움직인다.
 * 칸 경계에서 앞이 한 줄만 막혔으면(모서리에 걸림) 열린 줄 쪽으로 미끄러져 들어간 뒤 전진한다(코너 보정).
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

  while (budget > 0) {
    const m = main % U;
    const off = perp % U;
    const lo = (perp - off) / U;
    const lanes = off ? [lo, lo + 1] : [lo]; // 몸이 걸친 줄
    if (m === 0) {
      const front = main / U + sgn;
      const blocked = lanes.filter((q) => isSolid(front, q));
      if (blocked.length === lanes.length) break;
      if (blocked.length) {
        // 모서리에 걸림: 열린 줄의 중심으로 미끄러진다
        const target = blocked[0] === lo ? lo + 1 : lo;
        const d = target * U - perp;
        const step = Math.min(budget, Math.abs(d));
        perp += d > 0 ? step : -step;
        budget -= step;
        continue;
      }
      const step = Math.min(budget, U);
      main += sgn * step;
      budget -= step;
    } else {
      // 칸 사이를 지나는 중: 지금 들어가고 있는 칸이 그새 막혔는지(폭탄)만 본다
      const base = (main - m) / U;
      const front = sgn > 0 ? base + 1 : base;
      if (lanes.some((q) => isSolid(front, q))) break;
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
