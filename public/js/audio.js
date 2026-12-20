// 효과음. 전부 WebAudio로 즉석 합성한다(음원 파일 없음).
let ctx = null;
let master = null;
let muted = localStorage.getItem('mp_mute') === '1';

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.32;
  master.connect(ctx.destination);
}

export function isMuted() {
  return muted;
}

export function setMuted(m) {
  muted = m;
  localStorage.setItem('mp_mute', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.32;
}

function tone(freq, dur, { type = 'sine', gain = 0.3, to = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.3, delay = 0, cutoff = 1400 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoff, t0);
  lp.frequency.exponentialRampToValueAtTime(200, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(lp).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  click: () => tone(660, 0.07, { type: 'triangle', gain: 0.18 }),
  place: () => tone(320, 0.12, { type: 'sine', gain: 0.3, to: 180 }),
  boom: () => {
    noise(0.32, { gain: 0.5, cutoff: 1800 });
    tone(150, 0.28, { type: 'sine', gain: 0.5, to: 45 });
    tone(900, 0.1, { type: 'triangle', gain: 0.12, to: 300 });
  },
  item: (type = 1) => {
    const base = 520 + type * 70; // 아이템마다 조금씩 다른 높이
    tone(base, 0.08, { type: 'triangle', gain: 0.22 });
    tone(base * 1.5, 0.08, { type: 'triangle', gain: 0.22, delay: 0.06 });
    tone(base * 2, 0.14, { type: 'triangle', gain: 0.2, delay: 0.12 });
  },
  jump: () => {
    tone(330, 0.16, { type: 'triangle', gain: 0.22, to: 760 });
    tone(520, 0.1, { type: 'sine', gain: 0.12, delay: 0.14, to: 300 });
  },
  push: () => {
    noise(0.12, { gain: 0.25, cutoff: 900 });
    tone(240, 0.16, { type: 'sine', gain: 0.25, to: 420 });
  },
  kill: (n = 1) => {
    const notes = [659, 784, 988, 1175, 1319].slice(0, Math.min(5, n + 2));
    notes.forEach((f, i) => tone(f, 0.14, { type: 'square', gain: 0.12, delay: i * 0.07 }));
  },
  stuck: () => tone(520, 0.4, { type: 'sine', gain: 0.3, to: 160 }),
  free: () => {
    tone(440, 0.09, { type: 'triangle', gain: 0.25 });
    tone(660, 0.09, { type: 'triangle', gain: 0.25, delay: 0.08 });
    tone(880, 0.14, { type: 'triangle', gain: 0.25, delay: 0.16 });
  },
  out: () => {
    noise(0.12, { gain: 0.35, cutoff: 3000 });
    tone(700, 0.25, { type: 'square', gain: 0.12, to: 90 });
  },
  tick: () => tone(520, 0.1, { type: 'triangle', gain: 0.25 }),
  go: () => tone(880, 0.3, { type: 'triangle', gain: 0.3 }),
  alarm: () => {
    tone(740, 0.14, { type: 'square', gain: 0.14 });
    tone(740, 0.14, { type: 'square', gain: 0.14, delay: 0.2 });
  },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.26, delay: i * 0.11 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.26, { type: 'sine', gain: 0.24, delay: i * 0.14 })),
};

// ───────── 배경음악 ─────────
// 말랑팡 오리지널 곡 "말랑 행진곡". 8마디(8분음표 8칸씩)를 반복한다. 숫자는 MIDI 음높이, 0은 쉼표.
const BGM_CHORDS = [53, 55, 52, 57, 53, 55, 48, 48]; // 마디별 베이스 근음 (F G Em Am F G C C)
const BGM_MELODY = [
  [72, 0, 76, 77, 79, 0, 77, 76],
  [74, 0, 71, 74, 79, 0, 77, 74],
  [76, 0, 79, 76, 83, 0, 79, 76],
  [81, 0, 79, 77, 76, 74, 72, 0],
  [77, 77, 0, 81, 79, 0, 77, 0],
  [79, 79, 0, 83, 81, 0, 79, 0],
  [84, 0, 79, 76, 72, 76, 79, 84],
  [84, 0, 0, 0, 79, 0, 72, 0],
];
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

let bgmTimer = null;
let bgmStep = 0;
let bgmNext = 0;
let bgmBpm = 150;
let bgmGain = null;

function bgmNote(freq, t0, dur, type, gain) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(bgmGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function bgmHit(t0, dur, gain, cutoff) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = cutoff;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(hp).connect(g).connect(bgmGain);
  src.start(t0);
}

function bgmSchedule() {
  const eighth = 30 / bgmBpm;
  while (bgmNext < ctx.currentTime + 0.2) {
    const bar = Math.floor(bgmStep / 8) % 8;
    const pos = bgmStep % 8;
    const t0 = bgmNext;
    const m = BGM_MELODY[bar][pos];
    if (m) bgmNote(midi(m), t0, eighth * 0.9, 'square', 0.07);
    const root = BGM_CHORDS[bar] - 12;
    bgmNote(midi(pos % 2 ? root + 12 : root), t0, eighth * 0.8, 'triangle', 0.2);
    if (pos % 4 === 0) bgmNote(110, t0, 0.12, 'sine', 0.35); // 킥
    if (pos % 4 === 2) bgmHit(t0, 0.1, 0.18, 1200); // 스네어
    bgmHit(t0, 0.03, 0.05, 6000); // 하이햇
    bgmStep++;
    bgmNext += eighth;
  }
}

export function startBgm() {
  if (!ctx) return;
  stopBgm();
  bgmGain = ctx.createGain();
  bgmGain.gain.value = 0.5;
  bgmGain.connect(master);
  bgmBpm = 150;
  bgmStep = 0;
  bgmNext = ctx.currentTime + 0.05;
  bgmTimer = setInterval(bgmSchedule, 50);
  bgmSchedule();
}

/** 서든데스 때 빠르게 */
export function speedUpBgm() {
  bgmBpm = 176;
}

export function stopBgm() {
  clearInterval(bgmTimer);
  bgmTimer = null;
  if (bgmGain) {
    const g = bgmGain;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    setTimeout(() => g.disconnect(), 600);
    bgmGain = null;
  }
}
