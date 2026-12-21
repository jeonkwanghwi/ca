// 오리지널 맵. 15x13을 다 그리지 않고 반쪽만 그린 뒤 뒤집어 공평하게 만든다.
//   quad: 왼쪽 위 1/4(8x7)만 그리고 좌우·상하로 뒤집는다 (네 귀퉁이가 똑같음)
//   half: 왼쪽 절반(8x13)을 그리고 좌우로만 뒤집는다 (위아래 모양이 달라도 됨)
// '#' 부서지지 않는 벽, 'o' 부서지는 블록, '.' 빈칸, '~' 물·낭떠러지(못 걷지만 줄기는 지나감),
// '*' 덤불(걸을 수 있고 안에 들어가면 다른 사람에게 안 보임), 'S' 바깥쪽 시작 위치, 's' 안쪽 시작 위치,
// 시작부터 아이템이 놓인 빈칸: 'c' 폭탄, 'r' 줄기, 'f' 속도, 'm' 줄기 최대, 'p' 밀기 장갑, 'd' 탈출 소다, 'j' 점프
// dark: true 인 맵은 내 주변과 불빛 근처만 보인다
// divided: true 인 맵은 가운데 세로줄이 통째로 벽이라 점프로만 건너간다
import { COLS, ROWS, CELL, ITEM } from './constants.js';

const ITEM_CHAR = { c: ITEM.COUNT, r: ITEM.RANGE, f: ITEM.SPEED, m: ITEM.MAX, p: ITEM.PUSH, d: ITEM.SODA, j: ITEM.JUMP };
const QW = 8;
const QH = 7;

export const MAPS = [
  {
    id: 'sugar',
    name: '설탕 공방',
    theme: 'sugar',
    tag: '기본기',
    desc: '기둥이 반듯하고 블록이 빽빽하다. 아이템을 모아 천천히 키워 가는 첫 맵',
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
    tag: '숨바꼭질',
    desc: '온통 덤불밭. 덤불 속에선 다른 사람에게 보이지 않으니 숨어서 노려라',
    half: [
      'S.**oo#*',
      '.#***o**',
      'o**#**o*',
      '*o**o***',
      '**o.s.#o',
      '#.**#o**',
      'o**o***.',
      '#.**#o**',
      '**o.s.#o',
      '*o**o***',
      'o**#**o*',
      '.#***o**',
      'S.**oo#*',
    ],
  },
  {
    id: 'ice',
    name: '얼음 호수',
    theme: 'ice',
    tag: '저격',
    desc: '가운데가 큰 호수라 둘레 길로만 다닌다. 줄기는 호수를 건너 맞은편까지 닿는다',
    half: [
      'S.o.o.o.',
      '.#o#o#o#',
      'o.o.o.o.',
      '.#o.~~~~',
      'o.s~~~~~',
      '.#.~~~~~',
      'o.o~~~~#',
      '.#.~~~~~',
      'o.s~~~~~',
      '.#o.~~~~',
      'o.o.o.o.',
      '.#o#o#o#',
      'S.o.o.o.',
    ],
  },
  {
    id: 'cloud',
    name: '구름 다리',
    theme: 'cloud',
    tag: '외나무다리',
    desc: '낭떠러지 위 좁은 다리뿐. 다리 위에서 마주치면 피할 곳이 없다',
    half: [
      'S.o..o..',
      '..~~~~o~',
      'o~~~.~.~',
      '.~~o..s.',
      'o~~.~.~~',
      '.~~o~~~~',
      '.oo.o.o.',
      '.~~o~~~~',
      'o~~.~.~~',
      '.~~o..s.',
      'o~~~.~.~',
      '..~~~~o~',
      'S.o..o..',
    ],
  },
  {
    id: 'market',
    name: '별빛 시장',
    theme: 'market',
    tag: '길목 싸움',
    desc: '긴 가판대 사이로 골목이 난 시장. 골목 입구를 막는 쪽이 이긴다',
    half: [
      'S..o.o..',
      '.###o###',
      'o..s..o.',
      '.o..o..o',
      '##.####.',
      'o.o..o.o',
      '.*o.*.o*',
      'o.o..o.o',
      '##.####.',
      '.o..o..o',
      'o..s..o.',
      '.###o###',
      'S..o.o..',
    ],
  },
  {
    id: 'divide',
    name: '얼음 장벽',
    theme: 'divide',
    tag: '점프 전용',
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
  {
    id: 'vault',
    name: '보물 창고',
    theme: 'vault',
    tag: '보물 쟁탈',
    desc: '가운데 금고에 아이템이 가득. 문을 부수고 먼저 쓸어 담는 사람이 유리하다',
    half: [
      'S..o..o.',
      '.#.o.#..',
      '..o.....',
      '.o.####o',
      '...#c.r.',
      '.s.#.p.f',
      'o..o.r.m',
      '.s.#.d.f',
      '...#c.r.',
      '.o.####o',
      '..o.....',
      '.#.o.#..',
      'S..o..o.',
    ],
  },
  {
    id: 'cave',
    name: '어둠 동굴',
    theme: 'cave',
    tag: '어둠',
    dark: true,
    desc: '내 주변만 보인다. 폭탄 불꽃과 폭발이 잠깐 주위를 밝힌다',
    half: [
      'S.oo##o.',
      '.#o.o#.o',
      'o.~~o.o#',
      '#o~#.o..',
      '.o..s#o.',
      '#.o.o.o#',
      '~~.#o.o.',
      '#.o.o.o#',
      '.o..s#o.',
      '#o~#.o..',
      'o.~~o.o#',
      '.#o.o#.o',
      'S.oo##o.',
    ],
  },
];

export const MAP_IDS = MAPS.map((m) => m.id);

export function getMap(id) {
  return MAPS.find((m) => m.id === id) || MAPS[0];
}

/** 맵 정의에서 (x, y) 칸의 글자 */
function charAt(def, x, y) {
  const qx = x < QW ? x : COLS - 1 - x;
  if (def.half) return def.half[y][qx];
  const qy = y < QH ? y : ROWS - 1 - y;
  return def.quad[qy][qx];
}

export function buildMap(id) {
  const def = getMap(id);
  const grid = new Uint8Array(COLS * ROWS);
  const bush = new Uint8Array(COLS * ROWS); // 1이면 덤불 (바닥 위 장식, 판정에는 빈칸)
  const outer = [];
  const inner = [];
  const items = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = charAt(def, x, y);
      const idx = y * COLS + x;
      grid[idx] = ch === '#' ? CELL.WALL : ch === 'o' ? CELL.BLOCK : ch === '~' ? CELL.WATER : CELL.EMPTY;
      if (ch === '*') bush[idx] = 1;
      if (ITEM_CHAR[ch]) items.push({ cx: x, cy: y, type: ITEM_CHAR[ch] });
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
    id: def.id, name: def.name, desc: def.desc, tag: def.tag, theme: def.theme, divided: !!def.divided, dark: !!def.dark,
    grid, bush, items, spawns: [...order(outer), ...order(inner)],
  };
}
