// 오리지널 맵. 왼쪽 위 1/4(8x7)만 손으로 그리고 좌우·상하로 뒤집어 15x13을 만든다.
// '#' 부서지지 않는 벽, 'o' 부서지는 블록, '.' 빈칸, 'S' 바깥쪽 시작 위치, 's' 안쪽 시작 위치,
// 'j' 시작부터 점프 아이템이 놓인 빈칸
// divided: true 인 맵은 가운데 세로줄이 통째로 벽이라 점프로만 건너간다
import { COLS, ROWS, CELL, ITEM } from './constants.js';

const QW = 8;
const QH = 7;

export const MAPS = [
  {
    id: 'sugar',
    name: '설탕 공방',
    theme: 'sugar',
    desc: '블록이 촘촘해서 아이템을 모으며 천천히 키워 가는 기본 맵',
    quad: [
      'S.ooo#oo',
      '.#o#ooo#',
      'oooo#ooo',
      'o#o.s.o#',
      'oo#.#ooo',
      '#ooooo#.',
      'oo#oo...',
    ],
  },
  {
    id: 'mint',
    name: '민트 숲',
    theme: 'mint',
    desc: '벽이 길게 이어져 길목 싸움이 많은 숲',
    quad: [
      'S.o#ooo.',
      '.oo#o#o#',
      'o#ooo#oo',
      'o#o##ooo',
      'ooo.o#o#',
      '#o#.s.oo',
      'ooo#.o#.',
    ],
  },
  {
    id: 'dusk',
    name: '노을 옥상',
    theme: 'dusk',
    desc: '빈칸이 많아 처음부터 빠르게 부딪히는 옥상',
    quad: [
      'S..oo.o.',
      '.#.o#.o#',
      '..oo.oo.',
      'oo.#o.#o',
      'o#o.s..o',
      '.ooo.#o.',
      'o.#o..o.',
    ],
  },
  {
    id: 'ice',
    name: '얼음 호수',
    theme: 'ice',
    desc: '가운데가 넓게 비어 있어 금방 맞붙는다',
    quad: [
      'S.oooo.o',
      '.#o#o#oo',
      'oo.ooo.o',
      'o#o#.#o#',
      'oo..s..o',
      'o#o#..#.',
      '.oo.o...',
    ],
  },
  {
    id: 'cloud',
    name: '구름 다리',
    theme: 'cloud',
    desc: '가로로 긴 다리 사이를 오가는 맵',
    quad: [
      'S.o.o.o.',
      '.######o',
      'o.o.o.oo',
      'o#o###o#',
      'oo.s..oo',
      '#o#o#o#.',
      'o.o.o.o.',
    ],
  },
  {
    id: 'shell',
    name: '조개 광장',
    theme: 'shell',
    desc: '기둥이 촘촘하고 블록이 적은 빠른 맵',
    quad: [
      'S..o.o..',
      '.#.#o#.#',
      '.oo.o.oo',
      'o#.#.#o#',
      '.o.os.o.',
      'o#o#.#.#',
      '..o.o.o.',
    ],
  },
  {
    id: 'maple',
    name: '단풍 계곡',
    theme: 'maple',
    desc: '가운데 개울이 맵을 가르고, 다리 네 곳으로만 건너간다',
    quad: [
      'S.o.oo.#',
      '.#o#.#o#',
      'oo.ooo.o',
      'o#o#o#o#',
      'oo..s...',
      '.#o#o#o#',
      'o.oo.o.#',
    ],
  },
  {
    id: 'market',
    name: '별빛 시장',
    theme: 'market',
    desc: '가판대 줄 사이 골목을 누비는 맵',
    quad: [
      'S.oooo.o',
      '.##o##o.',
      'o.o.o.oo',
      'oo##o##o',
      '.o.s.o.o',
      'o##o##.o',
      'o.o.o.oo',
    ],
  },
  {
    id: 'gear',
    name: '톱니 공장',
    theme: 'gear',
    desc: '기계 사이로 꺾인 좁은 통로',
    quad: [
      'S.o#o.oo',
      '.#oooo#o',
      'oo#.#oo.',
      '#oo.soo#',
      'o#o#o#oo',
      'oo.o.o.o',
      'o#oo#o#.',
    ],
  },
  {
    id: 'whale',
    name: '고래 등',
    theme: 'whale',
    desc: '가운데 기둥을 둘러싸고 빙글빙글 도는 맵',
    quad: [
      'S..ooooo',
      '.#o#oooo',
      'oo..o#o#',
      'o#o#s..o',
      'oo.oo#.o',
      'o#o#.o#.',
      'oooo.o.#',
    ],
  },
  {
    id: 'divide',
    name: '얼음 장벽',
    theme: 'divide',
    desc: '가운데가 벽으로 완전히 막혀 있어 점프 아이템으로만 건너간다',
    divided: true,
    quad: [
      'S.ooo.o#',
      '.#o#oo.#',
      'oo.jo#o#',
      'o#o#o.o#',
      'oo.os.j#',
      '.#oo.#o#',
      'o.o#oo.#',
    ],
  },
];

export const MAP_IDS = MAPS.map((m) => m.id);

export function getMap(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

export function buildMap(id) {
  const def = getMap(id);
  const grid = new Uint8Array(COLS * ROWS);
  const outer = [];
  const inner = [];
  const items = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const qx = x < QW ? x : COLS - 1 - x;
      const qy = y < QH ? y : ROWS - 1 - y;
      const ch = def.quad[qy][qx];
      grid[y * COLS + x] = ch === '#' ? CELL.WALL : ch === 'o' ? CELL.BLOCK : CELL.EMPTY;
      if (ch === 'j') items.push({ cx: x, cy: y, type: ITEM.JUMP });
      if (ch === 'S' || ch === 's') {
        (ch === 'S' ? outer : inner).push({ cx: x, cy: y, side: x < COLS / 2 ? 0 : 1 });
      }
    }
  }
  // 인원이 적을 때 서로 멀리 떨어지도록: 대각선 순서로 바깥쪽부터
  const order = (list) => {
    const pick = (left, top) => list.find((s) => (s.cx < COLS / 2) === left && (s.cy < ROWS / 2) === top);
    return [pick(true, true), pick(false, false), pick(false, true), pick(true, false)].filter(Boolean);
  };
  return {
    id: def.id, name: def.name, desc: def.desc, theme: def.theme, divided: !!def.divided,
    grid, items, spawns: [...order(outer), ...order(inner)],
  };
}
