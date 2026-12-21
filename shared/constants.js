// 서버와 클라이언트가 함께 쓰는 상수.
// 위치는 전부 정수 단위(U = 타일 한 칸)로 계산해서 양쪽 결과가 정확히 같게 한다.

export const COLS = 15;
export const ROWS = 13;
export const U = 1000;

export const TICK_HZ = 60;
export const TICK_MS = 1000 / TICK_HZ;
export const SNAP_EVERY = 2; // 30Hz 스냅샷

// WATER: 물·낭떠러지. 걸어서 못 들어가지만 폭발 줄기는 그 위를 지나가고, 점프로 넘을 수 있다
export const CELL = { EMPTY: 0, WALL: 1, BLOCK: 2, WATER: 3 };
export const DIR = { NONE: 0, UP: 1, DOWN: 2, LEFT: 3, RIGHT: 4 };
export const DX = [0, 0, 0, -1, 1];
export const DY = [0, -1, 1, 0, 0];
export const PSTATE = { ALIVE: 0, STUCK: 1, OUT: 2 };
export const ITEM = { COUNT: 1, RANGE: 2, SPEED: 3, SODA: 4, MAX: 5, PUSH: 6, JUMP: 7 };

export const CMD_BOMB = 1;
// 입력 flags: 1번 비트 = 폭탄, 2~4번 비트 = 쓸 아이템 칸 번호(1~6, 0이면 없음)
export const CMD_SLOT_SHIFT = 1;
export const CMD_SLOT_MASK = 7;
export const CMD_USE = 1 << CMD_SLOT_SHIFT; // 1번 칸 쓰기
export const slotFlag = (n) => n << CMD_SLOT_SHIFT;
export const SLOTS = 6; // 쓰는 아이템(소다, 점프)을 담는 칸 수
export const USABLE = new Set([ITEM.SODA, ITEM.JUMP]); // 먹으면 칸에 들어가고 숫자 키로 쓴다

export const BOMB_TICKS = 168; // 2.8초 뒤 터짐
export const FLAME_TICKS = 30; // 폭발이 남아 있는 시간 0.5초
export const SPENT_FLAME_TICKS = 8; // 블록을 부순 칸의 잔상: 보이기만 하고 피해는 없다
export const STUCK_TICKS = 390; // 젤리에 갇혀 있는 시간 6.5초
export const STUCK_GRACE = 36; // 갇힌 직후 0.6초는 건드려도 반응 없음
export const WIGGLE_NEED = 24; // 갇혔을 때 방향을 이만큼 바꿔 누르면(←→ 연타, 3초쯤) 스스로 빠져나온다
export const WIGGLE_MORE = 12; // 한 판에서 버둥 탈출할 때마다 다음 탈출에 더 필요한 횟수
export const INVULN_TICKS = 72; // 구출 직후 무적 1.2초
export const ROUND_TICKS = 150 * TICK_HZ; // 2분 30초 뒤 서든데스
export const SHRINK_EVERY = 18; // 서든데스 때 벽이 떨어지는 간격
export const COUNTDOWN_MS = 3000;
export const RESULT_MS = 6000;

export const START = { bombs: 1, range: 1, spd: 0 };
export const MAX = { bombs: 8, range: 8, spd: 6 };
export const BASE_SPEED = 62; // 틱당 이동량 (약 3.7칸/초)
export const SPEED_STEP = 8;
export const STUCK_SPEED = 12;

export const HIT = 550; // 폭발 판정: 칸 중심에서 이 거리 안이면 맞음 (몸이 절반쯤 불길에 들어가야 맞는다)
export const HIT_SIDE = 400; // 물줄기 옆면 판정: 줄기 옆에 걸친 건 몸이 60% 넘게 들어가야 맞는다(선 걸치기)
export const CRUSH = 600; // 서든데스 벽에 깔리는 판정
export const TOUCH = 620; // 플레이어끼리 닿는 판정

export const ITEM_CHANCE = 0.46;
export const ITEM_WEIGHTS = [
  [ITEM.COUNT, 30],
  [ITEM.RANGE, 30],
  [ITEM.SPEED, 24],
  [ITEM.SODA, 11],
  [ITEM.MAX, 5],
  [ITEM.PUSH, 7],
  [ITEM.JUMP, 6],
];
export const JUMP_COOLDOWN = 20; // 점프 뒤 다시 점프할 수 있을 때까지의 입력 수(약 0.33초)
export const SLIDE_TICKS = 4; // 밀린 폭탄이 한 칸 미끄러지는 데 걸리는 틱
export const SPILL_MAX = 5; // 탈락하면 모은 아이템 중 이만큼까지 맵에 흩뿌린다

export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 2;
export const NAME_MAX = 10;
export const CHAT_MAX = 60; // 채팅 한 줄 최대 글자 수
export const CHAT_GAP_MS = 600; // 채팅 도배 방지 간격

export const CMD_RATE = 1.25; // 틱당 처리할 수 있는 입력 수(밀린 입력을 조금씩 따라잡도록 1보다 약간 크게)
export const CMD_BURST = 10; // 지연으로 몰려온 입력을 한꺼번에 따라잡는 한도
export const CMD_PER_TICK = 4;
export const CMD_QUEUE_MAX = 40;

export const TEAMS = [
  { name: '딸기팀', color: '#ff5d7a' },
  { name: '블루베리팀', color: '#5b8cff' },
];
