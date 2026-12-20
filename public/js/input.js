// 키보드 입력. e.code(물리 키)를 써서 한글 입력 상태에서도 WASD가 동작한다.
import { DIR, CMD_BOMB, SLOTS, slotFlag } from '/shared/constants.js';

const DIR_KEYS = {
  ArrowUp: DIR.UP, KeyW: DIR.UP,
  ArrowDown: DIR.DOWN, KeyS: DIR.DOWN,
  ArrowLeft: DIR.LEFT, KeyA: DIR.LEFT,
  ArrowRight: DIR.RIGHT, KeyD: DIR.RIGHT,
};
const BOMB_KEYS = new Set(['Space']);
// 아이템 칸: 숫자 1~6 (키보드 위쪽 숫자, 키패드 숫자)
const SLOT_KEYS = {};
for (let n = 1; n <= SLOTS; n++) {
  SLOT_KEYS[`Digit${n}`] = n;
  SLOT_KEYS[`Numpad${n}`] = n;
}

export class Input {
  constructor() {
    this.enabled = false;
    this.held = []; // 누른 순서대로 쌓인 방향키 코드. 마지막에 누른 방향이 우선.
    this.bomb = false;
    this.tapBomb = false; // 한 프레임보다 짧게 눌러도 놓치지 않도록 기억해 둔다
    this.tapSlot = 0; // 이번에 쓸 아이템 칸 번호(누를 때 한 번만)
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.reset());
  }

  reset() {
    this.held.length = 0;
    this.bomb = false;
    this.tapBomb = false;
    this.tapSlot = 0;
  }

  onKey(e, down) {
    if (!this.enabled) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const code = e.code;
    if (code in DIR_KEYS) {
      const i = this.held.indexOf(code);
      if (i >= 0) this.held.splice(i, 1);
      if (down) this.held.push(code);
    } else if (BOMB_KEYS.has(code)) {
      this.bomb = down;
      if (down) this.tapBomb = true;
    } else if (code in SLOT_KEYS) {
      if (down && !e.repeat) this.tapSlot = SLOT_KEYS[code];
    } else {
      return;
    }
    e.preventDefault();
  }

  dir() {
    return this.held.length ? DIR_KEYS[this.held[this.held.length - 1]] : DIR.NONE;
  }

  /** 이번 틱의 버튼 상태. 짧게 누른 입력은 한 번 읽으면 지워진다. */
  flags() {
    const f = (this.bomb || this.tapBomb ? CMD_BOMB : 0) | slotFlag(this.tapSlot);
    this.tapBomb = false;
    this.tapSlot = 0;
    return f;
  }
}
