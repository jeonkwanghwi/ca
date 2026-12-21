// 화면 전환과 전체 연결
import { TICK_MS, TICK_HZ, PSTATE, ITEM, TEAMS, MAX_PLAYERS, ROUND_TICKS, MAX, U, SLOTS, USABLE } from '/shared/constants.js';
import { MAPS, buildMap, getMap } from '/shared/maps.js';
import { Net } from './net.js';
import { Input } from './input.js';
import { ClientGame } from './game.js';
import { Renderer, paintItemIcon, paintMapPreview, paintTitleStrip, ITEM_TEXT, ITEM_COLOR } from './render.js';
import { CHARS, paintAvatar } from './chars.js';
import { initAudio, sfx, isMuted, setMuted, startBgm, speedUpBgm, stopBgm } from './audio.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const seenSlots = new Set(); // 대기실에서 이미 등장 효과를 보여 준 사람
const state = { myId: 0, room: null, game: null, screen: 'home', acc: 0, last: 0, cdTimer: null };
const input = new Input();
const renderer = new Renderer($('board'));
let net = null;

// ───────── 공통 ─────────
function show(screen) {
  state.screen = screen;
  for (const id of ['home', 'lobby', 'play']) $(id).classList.toggle('hidden', id !== screen);
  input.enabled = screen === 'play';
  if (screen !== 'play') input.reset();
}

let toastTimer = null;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

function refreshMute() {
  for (const id of ['mute-lobby', 'mute-play']) $(id).textContent = isMuted() ? '소리 꺼짐' : '소리 켜짐';
}
for (const id of ['mute-lobby', 'mute-play']) {
  $(id).addEventListener('click', (e) => {
    initAudio();
    setMuted(!isMuted());
    refreshMute();
    e.currentTarget.blur();
  });
}
refreshMute();

// ───────── 홈 ─────────
const nameInput = $('name');
const codeInput = $('code');
nameInput.value = localStorage.getItem('mp_name') || '';
const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) codeInput.value = urlRoom.slice(0, 4);

async function enter(kind) {
  initAudio();
  sfx.click();
  const name = nameInput.value.trim() || '말랑이';
  localStorage.setItem('mp_name', name);
  const code = codeInput.value.trim();
  if (kind === 'join' && !/^\d{4}$/.test(code)) {
    $('home-msg').textContent = '방 번호 4자리를 입력해 주세요.';
    return;
  }
  $('home-msg').textContent = '연결 중…';
  if (net) net.close();
  net = new Net(onMessage, onClose);
  try {
    await net.connect();
  } catch {
    $('home-msg').textContent = '서버에 연결하지 못했어요.';
    return;
  }
  net.send(kind === 'create' ? { t: 'create', name } : { t: 'join', name, code });
}
$('create').addEventListener('click', () => enter('create'));
$('join').addEventListener('click', () => enter('join'));
codeInput.addEventListener('keydown', (e) => e.key === 'Enter' && enter('join'));
nameInput.addEventListener('keydown', (e) => e.key === 'Enter' && enter(codeInput.value.trim() ? 'join' : 'create'));

function goHome(message) {
  stopBgm();
  seenSlots.clear(); // 다른 방에 들어가면 번호가 다시 1부터라 새로 보여 준다
  if (net) net.close();
  net = null;
  state.room = null;
  state.game = null;
  clearTimeout(state.cdTimer);
  history.replaceState(null, '', location.pathname);
  show('home');
  $('home-msg').textContent = message || '';
}

function onClose() {
  goHome('서버와 연결이 끊겼어요.');
}

// ───────── 서버 메시지 ─────────
function onMessage(msg) {
  switch (msg.t) {
    case 'welcome':
      state.myId = msg.id;
      history.replaceState(null, '', `?room=${msg.code}`);
      $('home-msg').textContent = '';
      break;
    case 'room':
      state.room = msg;
      if (msg.phase === 'lobby') {
        if (state.screen !== 'lobby') {
          state.game = null;
          clearTimeout(state.cdTimer);
          $('overlay').classList.add('hidden');
          show('lobby');
        }
        renderLobby();
      } else if (state.screen === 'home') {
        show('lobby'); // 곧 start 메시지가 와서 관전 화면으로 넘어간다
        renderLobby();
      }
      break;
    case 'start':
      startGame(msg);
      break;
    case 's':
      if (state.game) {
        const events = state.game.onSnapshot(msg, performance.now());
        for (const e of events) onEvent(e);
      }
      break;
    case 'over':
      showResult(msg);
      break;
    case 'chat':
      onChat(msg);
      break;
    case 'err':
      if (msg.fatal) goHome(msg.msg);
      else if (state.screen === 'lobby') $('lobby-msg').textContent = msg.msg;
      else toast(msg.msg);
      break;
  }
}

// ───────── 대기실 ─────────
// 맵 목록은 이름만, 고른(또는 마우스를 올린) 맵은 오른쪽에 크게 보여 준다
let mapViewShown = '';
function swapMapView() {
  const fig = $('map-view').parentElement;
  fig.classList.remove('swap');
  void fig.offsetWidth;
  fig.classList.add('swap');
}
function showMapView(id) {
  if (id === mapViewShown) return;
  mapViewShown = id;
  const cv = $('map-view');
  if (id === 'random') {
    const ctx = cv.getContext('2d');
    paintMapPreview(cv, new Uint8Array(buildMap(MAPS[0].id).grid.length), MAPS[0].theme);
    ctx.fillStyle = 'rgba(10, 23, 48, 0.82)';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#8ea6c9';
    ctx.font = `400 ${Math.round(cv.height * 0.45)}px "Black Han Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cv.width / 2, cv.height / 2);
    $('map-view-name').textContent = '랜덤';
    $('map-view-desc').textContent = `${MAPS.length}개 맵 중 하나가 무작위로 골라져요`;
    return;
  }
  const m = buildMap(id);
  paintMapPreview(cv, m.grid, m.theme, m.spawns, m.bush);
  swapMapView();
  $('map-view-name').replaceChildren(m.name, el('span', 'map-tag', m.tag || ''));
  $('map-view-desc').textContent = m.desc || '';
}
function buildMapButtons() {
  const box = $('maps');
  for (const def of [...MAPS, { id: 'random', name: '랜덤' }]) {
    const b = el('button', null, def.name);
    b.dataset.map = def.id;
    box.append(b);
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) {
      sfx.click();
      showMapView(b.dataset.map);
      net.send({ t: 'cfg', map: b.dataset.map });
    }
  });
  box.addEventListener('mouseover', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) showMapView(b.dataset.map);
  });
  box.addEventListener('mouseleave', () => {
    if (state.room) showMapView(state.room.map);
  });
}
function buildCharButtons() {
  const box = $('chars');
  CHARS.forEach((c, i) => {
    const b = el('button');
    b.dataset.char = i;
    const cv = el('canvas');
    cv.dataset.size = '46';
    cv.className = 'live';
    cv.dataset.char = i;
    b.title = c.desc;
    b.append(cv, el('div', null, c.name));
    box.append(b);
    paintAvatar(cv, i);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) {
      sfx.click();
      net.send({ t: 'set', char: Number(b.dataset.char) });
    }
  });
}
function buildTeamButtons() {
  const box = $('teams');
  TEAMS.forEach((t, i) => {
    const b = el('button', null, t.name);
    b.dataset.team = i;
    box.append(b);
  });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) {
      sfx.click();
      net.send({ t: 'set', team: Number(b.dataset.team) });
    }
  });
}
buildMapButtons();

// 홈: 실제 캐릭터를 보여 준다
function buildHomePreview() {
  const lineup = $('lineup');
  CHARS.forEach((c, i) => {
    const cv = el('canvas');
    cv.dataset.size = '44';
    cv.title = `${c.name}: ${c.desc}`;
    cv.className = 'live';
    cv.dataset.char = i;
    lineup.append(cv);
    paintAvatar(cv, i);
  });
}
buildHomePreview();
buildCharButtons();
buildTeamButtons();

$('modes').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && !b.disabled) {
    sfx.click();
    net.send({ t: 'cfg', mode: b.dataset.mode });
  }
});
$('start').addEventListener('click', () => {
  initAudio();
  $('lobby-msg').textContent = '';
  net.send({ t: 'start' });
});
$('ready').addEventListener('click', (e) => {
  initAudio();
  sfx.click();
  const me = state.room && state.room.players.find((p) => p.id === state.myId);
  net.send({ t: 'ready', on: !(me && me.ready) });
  e.currentTarget.blur();
});
$('leave').addEventListener('click', () => goHome(''));

// ───────── 채팅 ─────────
function addChatLine(box, name, text, cls) {
  const line = el('div', 'line' + (cls ? ' ' + cls : ''));
  if (name) line.append(el('b', null, name));
  line.append(document.createTextNode(text));
  box.append(line);
  while (box.children.length > 60) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
}
function onChat(msg) {
  const room = state.room;
  const p = room && room.players.find((q) => q.id === msg.id);
  const name = p ? p.name : msg.name;
  for (const id of ['lobby-log', 'play-log']) addChatLine($(id), name, msg.text);
  if (state.game) renderer.say(msg.id, msg.text);
  sfx.click();
}
function sendChat(input) {
  const text = input.value.trim();
  input.value = '';
  if (text && net) net.send({ t: 'chat', text });
}
$('lobby-chat').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) sendChat(e.currentTarget);
});
const playChat = $('play-chat');
function closePlayChat() {
  playChat.classList.add('hidden');
  playChat.blur();
}
playChat.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter') {
    sendChat(playChat);
    closePlayChat();
  } else if (e.key === 'Escape') {
    playChat.value = '';
    closePlayChat();
  }
  e.stopPropagation();
});
playChat.addEventListener('blur', () => playChat.classList.add('hidden'));
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (state.screen === 'play') {
    input.reset(); // 채팅하는 동안 캐릭터가 계속 걸어가지 않도록
    playChat.classList.remove('hidden');
    playChat.focus();
    e.preventDefault();
  } else if (state.screen === 'lobby') {
    $('lobby-chat').focus();
    e.preventDefault();
  }
});
// 초대 링크의 주소: 공개 주소 > (localhost로 열었으면) 이 컴퓨터의 내부 IP > 지금 주소
async function inviteBase() {
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname);
  try {
    const info = await (await fetch('/info', { cache: 'no-store' })).json();
    if (info.publicUrl) return info.publicUrl;
    if (local && info.lan.length) return `${location.protocol}//${info.lan[0]}:${location.port || info.port}`;
  } catch {
    // 정보를 못 받으면 지금 주소를 쓴다
  }
  return location.origin;
}
$('copy').addEventListener('click', async () => {
  const link = `${await inviteBase()}/?room=${state.room.code}`;
  try {
    await navigator.clipboard.writeText(link);
    toast(`초대 링크를 복사했어요: ${link}`);
  } catch {
    toast(link);
  }
});

function renderLobby() {
  const room = state.room;
  if (!room) return;
  const me = room.players.find((p) => p.id === state.myId);
  const isHost = room.host === state.myId;
  const team = room.mode === 'team';
  $('room-code').textContent = room.code;
  $('count').textContent = `${room.players.length} / ${MAX_PLAYERS}`;

  const slots = $('slots');
  slots.replaceChildren();
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = room.players[i];
    if (!p) {
      slots.append(el('div', 'slot empty', '빈 자리'));
      continue;
    }
    const s = el('div', 'slot' + (p.id === state.myId ? ' me' : '') + (p.id !== room.host && p.ready ? ' ready' : '') + (seenSlots.has(p.id) ? '' : ' joined'));
    if (!seenSlots.has(p.id)) s.style.animationDelay = `${(i % 4) * 40}ms`;
    seenSlots.add(p.id);
    const badges = el('div', 'badges');
    if (p.id === room.host) badges.append(el('span', 'badge host', '방장'));
    if (p.id === state.myId) badges.append(el('span', 'badge', '나'));
    if (p.id !== room.host && p.ready) badges.append(el('span', 'badge ready', '준비'));
    const cv = el('canvas');
    cv.dataset.size = '76';
    cv.className = 'live';
    cv.dataset.char = p.char;
    if (team) cv.dataset.ring = TEAMS[p.team].color;
    s.append(badges, cv, el('div', 'nm', p.name), el('div', 'sub', `${CHARS[p.char].name} · ${p.wins}승`));
    if (team) s.style.borderColor = TEAMS[p.team].color;
    slots.append(s);
    paintAvatar(cv, p.char, team ? TEAMS[p.team].color : null);
  }

  for (const b of $('chars').children) b.classList.toggle('on', me && Number(b.dataset.char) === me.char);
  if (me) $('char-desc').textContent = CHARS[me.char].desc;
  $('team-box').classList.toggle('hidden', !team);
  for (const b of $('teams').children) {
    const on = me && Number(b.dataset.team) === me.team;
    b.classList.toggle('on', on);
    b.style.borderColor = on ? TEAMS[b.dataset.team].color : '';
    b.style.color = on ? TEAMS[b.dataset.team].color : '';
  }
  for (const b of $('modes').children) {
    b.classList.toggle('on', b.dataset.mode === room.mode);
    b.disabled = !isHost;
  }
  for (const b of $('maps').children) {
    b.classList.toggle('on', b.dataset.map === room.map);
    b.disabled = !isHost;
  }
  if (!$('maps').matches(':hover') || !isHost) showMapView(room.map);
  $('host-note').textContent = isHost ? '' : '(방장만 변경)';
  const start = $('start');
  start.classList.toggle('hidden', !isHost);
  const notReady = room.players.filter((p) => p.id !== room.host && !p.ready).length;
  start.disabled = room.players.length < room.min || notReady > 0;
  const ready = $('ready');
  ready.classList.toggle('hidden', isHost);
  ready.textContent = me && me.ready ? '준비 취소' : '준비';
  ready.classList.toggle('on', !!(me && me.ready));
  const host = room.players.find((p) => p.id === room.host);
  const msgEl = $('lobby-msg');
  if (!isHost) msgEl.textContent = me && me.ready ? `준비 완료! ${host ? host.name : '방장'} 님이 시작하기를 기다리는 중…` : '준비 버튼을 눌러 주세요.';
  else if (room.players.length < room.min) msgEl.textContent = `${room.min}명 이상 모이면 시작할 수 있어요. 초대 링크를 보내 보세요.`;
  else if (notReady > 0) msgEl.textContent = `${notReady}명이 아직 준비하지 않았어요.`;
  else msgEl.textContent = '모두 준비 완료! 시작하세요.';
}

// ───────── 게임 ─────────
const STAT_ITEMS = [
  ['bombs', ITEM.COUNT, '폭탄'],
  ['range', ITEM.RANGE, '줄기'],
  ['spd', ITEM.SPEED, '속도'],
  ['push', ITEM.PUSH, '장갑'],
];
const SLOT_NAME = { [ITEM.SODA]: '탈출 소다', [ITEM.JUMP]: '점프' };
const statEls = {};
function buildStats() {
  const box = $('stats');
  for (const [key, type, label] of STAT_ITEMS) {
    const s = el('div', 'stat');
    const cv = el('canvas');
    cv.dataset.size = '30';
    const num = el('span', null, '0');
    s.append(cv, el('small', null, label), num);
    box.append(s);
    paintItemIcon(cv, type);
    statEls[key] = { box: s, num, last: -1 };
  }
  // 쓰는 아이템 칸 1~6: 숫자 키로 쓴다
  const bar = $('hotbar');
  for (let i = 0; i < SLOTS; i++) {
    const s = el('div', 'hslot empty');
    const cv = el('canvas');
    cv.dataset.size = '34';
    s.append(el('kbd', null, String(i + 1)), cv);
    bar.append(s);
    slotEls.push({ box: s, cv, type: -1 });
  }
}
const slotEls = [];
buildStats();

/** 아이템 칸 그리기: 바뀐 칸만 다시 그린다 */
function updateSlots(me) {
  const slots = (me && me.slots) || [];
  slotEls.forEach((s, i) => {
    const type = slots[i] || 0;
    if (s.type === type) return;
    s.type = type;
    s.box.classList.toggle('empty', !type);
    s.box.classList.remove('bump');
    s.box.title = type ? `${i + 1}번: ${SLOT_NAME[type]}` : `${i + 1}번: 빈칸`;
    const ctx = s.cv.getContext('2d');
    if (type) paintItemIcon(s.cv, type);
    else ctx.clearRect(0, 0, s.cv.width, s.cv.height);
    if (type) {
      void s.box.offsetWidth; // 다시 채워질 때 효과를 처음부터
      s.box.classList.add('bump');
    }
  });
}

const cards = new Map();
function buildRoster(game) {
  const box = $('roster');
  box.replaceChildren();
  cards.clear();
  const list = [...game.players.values()].sort((a, b) => a.team - b.team || a.id - b.id);
  for (const p of list) {
    const card = el('div', 'pcard' + (p.id === game.myId ? ' me' : ''));
    const cv = el('canvas');
    cv.dataset.size = '38';
    const info = el('div', 'info');
    const st = el('div', 'st', '');
    const nm = el('div', 'nm', p.name);
    if (game.mode === 'team') {
      const tag = el('span', 'team', TEAMS[p.team].name.replace('팀', ''));
      tag.style.background = TEAMS[p.team].color;
      nm.append(tag);
    }
    info.append(nm, st);
    card.append(cv, info);
    box.append(card);
    paintAvatar(cv, p.char);
    cards.set(p.id, { card, st, state: -1, kills: -1 });
  }
}

function startGame(msg) {
  const game = new ClientGame(msg, state.myId);
  state.game = game;
  state.acc = 0;
  renderer.fx.length = 0;
  renderer.bubbles.clear();
  if (!msg.late) renderer.dropIn();
  $('feed').replaceChildren();
  $('announce').classList.remove('show');
  streak.n = 0;
  buildRoster(game);
  $('play-code').textContent = state.room ? state.room.code : '';
  $('play-mode').textContent = game.mode === 'team' ? '팀전' : '개인전';
  $('play-map').textContent = game.mapName;
  show('play');
  const overlay = $('overlay');
  overlay.replaceChildren();
  overlay.classList.remove('hidden');
  clearTimeout(state.cdTimer);
  if (msg.late) {
    overlay.append(el('div', 'note', '이번 판은 관전 중이에요. 다음 판부터 참가합니다.'));
    return;
  }
  const ends = performance.now() + msg.cd;
  let shown = 0;
  const tick = () => {
    const left = ends - performance.now();
    const n = Math.ceil(left / 1000);
    if (left <= 0) {
      overlay.replaceChildren(el('div', 'count go', '시작!'));
      sfx.go();
      startBgm();
      state.cdTimer = setTimeout(() => {
        if (state.game === game && !game.over) overlay.classList.add('hidden');
      }, 600);
      return;
    }
    if (n !== shown) {
      // 첫 숫자와 함께 맵 이름을 보여 주고, 숫자만 바꿔 끼운다
      if (!shown) {
        const intro = el('div', 'intro');
        intro.append(el('div', 'stage-name', game.mapName), el('div', 'stage-mode', game.mode === 'team' ? '팀전' : '개인전'));
        overlay.replaceChildren(intro);
      }
      shown = n;
      const intro = overlay.querySelector('.intro');
      const old = intro && intro.querySelector('.count');
      if (old) old.remove();
      if (intro) intro.append(el('div', 'count', String(n)));
      sfx.tick();
    }
    state.cdTimer = setTimeout(tick, 50);
  };
  tick();
}

function onEvent(e) {
  const game = state.game;
  renderer.onEvent(e, game);
  switch (e[0]) {
    case 'place':
      if (e[3] !== game.myId) sfx.place();
      break;
    case 'boom':
      sfx.boom();
      break;
    case 'item': {
      const p = game.players.get(e[1]);
      const full = p && ((e[2] === ITEM.COUNT && p.bombs >= MAX.bombs) || (e[2] === ITEM.RANGE && p.range >= MAX.range) || (e[2] === ITEM.SPEED && p.spd >= MAX.spd));
      let text = full ? ITEM_TEXT[e[2]].replace('+1', '최대!') : ITEM_TEXT[e[2]];
      if (p && e[1] === game.myId && USABLE.has(e[2])) text = `${SLOT_NAME[e[2]]} → ${p.slots.lastIndexOf(e[2]) + 1}번`;
      if (p) renderer.floatText(p.x / U, p.y / U, text, ITEM_COLOR[e[2]], e[1] === game.myId);
      if (e[1] === game.myId) sfx.item(e[2]);
      break;
    }
    case 'push':
      sfx.push();
      break;
    case 'jump':
      // 내 점프는 키를 누른 순간 이미 보여 줬다
      if (e[1] !== game.myId) {
        renderer.jumpFx(e[1], [e[2], e[3]], [e[4], e[5]]);
        sfx.jump();
      }
      break;
    case 'spill':
      break;
    case 'stuck': {
      sfx.stuck();
      const p = game.players.get(e[1]);
      const soda = p && e[1] === game.myId ? p.slots.indexOf(ITEM.SODA) : -1;
      const mine = soda >= 0 ? `갇혔다! ${soda + 1}번 소다 또는 ←→ 연타` : '갇혔다! ←→ 연타!';
      // 내 폭탄으로 상대를 가뒀을 때는 금색으로 크게: 이제 가서 터뜨리면 된다
      const trapped = e[2] === game.myId && e[1] !== game.myId && !(game.mode === 'team' && p && game.me && p.team === game.me.team);
      if (p) renderer.floatText(p.x / U, p.y / U, e[1] === game.myId ? mine : trapped ? '가뒀다! 터뜨려!' : '갇힘!', trapped ? '#ffcf4a' : '#2f86e0', e[1] === game.myId || trapped);
      const owner = game.players.get(e[2]);
      if (p && e[2] === e[1]) feed([p.name, nameColor(game, p)], ' 님이 자기 폭탄에 갇혔어요');
      else if (p && owner) feed([owner.name, nameColor(game, owner)], ' 님 폭탄에 ', [p.name, nameColor(game, p)], ' 님이 갇혔어요');
      break;
    }
    case 'free': {
      sfx.free();
      const p = game.players.get(e[1]);
      const by = game.players.get(e[2]);
      if (p) renderer.floatText(p.x / U, p.y / U, e[2] === e[1] ? '탈출!' : '구출!', '#36b37e', true);
      if (p && e[2] === e[1] && e[1] !== game.myId) feed([p.name, nameColor(game, p)], ' 님이 버둥거려 탈출!');
      if (by && e[2] !== e[1]) feed([by.name, nameColor(game, by)], ' 님이 ', [p ? p.name : '?', p && nameColor(game, p)], ' 님을 구출!');
      break;
    }
    case 'out':
      sfx.out();
      onOut(game, e[1], e[2]);
      break;
    case 'sd':
      sfx.alarm();
      speedUpBgm();
      announce('서든데스!', 'warn');
      alarm();
      break;
  }
}

/** 판 테두리가 빨갛게 세 번 깜빡인다 (서든데스) */
function alarm() {
  const wrap = document.querySelector('.board-wrap');
  wrap.classList.remove('alarm');
  void wrap.offsetWidth;
  wrap.classList.add('alarm');
}

// 처치 알림: 오른쪽 위 기록 + 내가 잡았을 때 크게, 연속 처치는 더 크게
const streak = { n: 0, at: 0 };
/** parts: 문자열 또는 [이름, 색] 묶음 */
function feed(...parts) {
  const box = $('feed');
  const line = el('div', 'feed-line');
  for (const part of parts) {
    if (typeof part === 'string') {
      line.append(document.createTextNode(part));
    } else {
      const b = el('b', null, part[0]);
      if (part[1]) b.style.color = part[1];
      line.append(b);
    }
  }
  box.prepend(line);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => line.classList.add('fade'), 3500);
  setTimeout(() => line.remove(), 4200);
}
function nameColor(game, p) {
  return game.mode === 'team' ? TEAMS[p.team].color : null;
}
function onOut(game, id, by) {
  const p = game.players.get(id);
  const killer = game.players.get(by);
  if (!p) return;
  if (killer && by !== id) feed([killer.name, nameColor(game, killer)], ' 님이 ', [p.name, nameColor(game, p)], ' 님을 터뜨렸어요!');
  else feed([p.name, nameColor(game, p)], ' 님 탈락');
  if (by === game.myId && id !== game.myId) {
    const now = performance.now();
    streak.n = now - streak.at < 5000 ? streak.n + 1 : 1;
    streak.at = now;
    const label = ['처치!', '더블 처치!', '트리플 처치!', '쿼드라 처치!'][Math.min(3, streak.n - 1)];
    announce(label);
    sfx.kill(streak.n);
  }
  if (id === game.myId) announce('탈락… 관전 중', true);
}
/** kind: true 또는 'dim' 흐리게, 'warn' 빨갛게 */
function announce(text, kind = false) {
  const a = $('announce');
  a.textContent = text;
  a.classList.toggle('dim', kind === true || kind === 'dim');
  a.classList.toggle('warn', kind === 'warn');
  if (kind === 'warn') {
    a.dataset.sub = '바깥부터 벽이 떨어져요';
  } else delete a.dataset.sub;
  a.classList.remove('show');
  void a.offsetWidth; // 애니메이션 다시 시작
  a.classList.add('show');
}

function showResult(msg) {
  const game = state.game;
  if (!game) return;
  game.over = true;
  clearTimeout(state.cdTimer);
  stopBgm();
  const overlay = $('overlay');
  const won = msg.winners.includes(state.myId);
  const banner = el('div', 'banner ' + (won ? 'win' : 'lose'));
  banner.append(el('div', 'tag', msg.result.type === 'draw' ? '무승부' : won ? '승리' : game.me ? '패배' : '경기 종료'));
  let title;
  if (msg.result.type === 'draw') title = '무승부';
  else if (msg.result.type === 'team') title = `${TEAMS[msg.result.team].name} 승리!`;
  else {
    const p = game.players.get(msg.result.id);
    title = `${p ? p.name : '?'} 승리!`;
  }
  const h = el('h3', null, title);
  if (msg.result.type === 'team') h.style.color = TEAMS[msg.result.team].color;
  // 우승한 캐릭터를 크게 세운다 (팀전이면 이긴 팀 전원)
  const podium = el('div', 'podium');
  const champs = msg.winners.map((id) => game.players.get(id)).filter(Boolean).slice(0, 4);
  champs.forEach((p, i) => {
    const fig = el('figure');
    const cv = el('canvas');
    cv.dataset.size = champs.length > 1 ? '72' : '104';
    fig.style.animationDelay = `${120 + i * 50}ms`;
    fig.append(cv, el('figcaption', null, p.name));
    podium.append(fig);
  });
  banner.append(h);
  if (champs.length) banner.append(podium);
  banner.append(el('p', null, game.me ? (won ? '이겼어요! 곧 대기실로 돌아갑니다.' : '곧 대기실로 돌아갑니다.') : '곧 대기실로 돌아갑니다.'));
  const kills = new Map(msg.kills);
  const rows = [...game.players.values()].sort((a, b) =>
    msg.winners.includes(b.id) - msg.winners.includes(a.id) || (kills.get(b.id) || 0) - (kills.get(a.id) || 0));
  const table = el('table', 'result-table');
  const avatars = [];
  rows.forEach((p, i) => {
    const tr = el('tr', (msg.winners.includes(p.id) ? 'win' : '') + (p.id === state.myId ? ' mine' : ''));
    tr.style.animationDelay = `${200 + i * 40}ms`;
    const who = el('td', 'who');
    const cv = el('canvas');
    cv.dataset.size = '28';
    who.append(cv, el('span', null, p.name + (p.id === state.myId ? ' (나)' : '')));
    avatars.push([cv, p.char]);
    tr.append(el('td', 'num', `${i + 1}`), who,
      el('td', null, msg.winners.includes(p.id) ? '승리' : ''), el('td', 'num', `처치 ${kills.get(p.id) || 0}`));
    table.append(tr);
  });
  banner.append(table);
  overlay.replaceChildren(banner);
  overlay.classList.remove('hidden');
  // 캔버스는 화면에 붙은 뒤에 그려야 크기를 안다
  podium.querySelectorAll('canvas').forEach((cv, i) => paintAvatar(cv, champs[i].char, msg.result.type === 'team' ? TEAMS[champs[i].team].color : null));
  for (const [cv, ch] of avatars) paintAvatar(cv, ch);
  if (msg.result.type !== 'draw') renderer.confetti();
  if (won) sfx.win();
  else sfx.lose();
}

function updateHud(game) {
  const left = game.timeLeft;
  const timer = $('timer');
  if (left > 0) {
    const sec = Math.ceil(left / TICK_HZ);
    timer.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    timer.classList.toggle('danger', sec <= 10);
  } else {
    timer.textContent = '서든데스';
    timer.classList.add('danger');
  }
  $('ping').textContent = net ? `${net.ping}ms` : '';
  for (const p of game.players.values()) {
    const c = cards.get(p.id);
    if (!c || (c.state === p.state && c.kills === p.kills)) continue;
    c.state = p.state;
    c.kills = p.kills;
    c.card.classList.toggle('stuck', p.state === PSTATE.STUCK);
    c.card.classList.toggle('out', p.state === PSTATE.OUT);
    const status = p.state === PSTATE.STUCK ? '갇힘!' : p.state === PSTATE.OUT ? '탈락' : '생존';
    c.st.textContent = p.kills ? `${status} · 처치 ${p.kills}` : status;
  }
  const me = game.me;
  updateSlots(game.pred ? { slots: game.pred.slots } : me);
  for (const [key] of STAT_ITEMS) {
    const s = statEls[key];
    const v = me ? (key === 'spd' ? me.spd + 1 : me[key]) : 0;
    if (s.last === v) continue;
    if (s.last >= 0 && v > s.last) {
      s.box.classList.remove('bump');
      void s.box.offsetWidth;
      s.box.classList.add('bump');
    }
    s.last = v;
    s.num.textContent = v;
    s.box.classList.toggle('dim', key === 'push' && v === 0);
  }
}

// 첫 화면과 대기실의 캐릭터를 살아 움직이게: 고른 캐릭터는 제자리 걸음으로 버릇을 보여 준다
const STILL = window.matchMedia('(prefers-reduced-motion: reduce)');
let avatarAt = 0;
function animateAvatars(now) {
  if (STILL.matches) {
    if (!avatarAt && state.screen === 'home') paintTitleStrip($('title-strip'), 1, true), (avatarAt = now);
    return;
  }
  if (now - avatarAt < 33) return; // 초당 30번이면 충분
  avatarAt = now;
  if (state.screen === 'home') paintTitleStrip($('title-strip'), now / 1000);
  $(state.screen).querySelectorAll('canvas.live').forEach((cv, i) => {
    paintAvatar(cv, Number(cv.dataset.char), cv.dataset.ring || null, { t: now / 1000 + i * 0.37, moving: !!cv.closest('button.on') });
  });
}

function frame() {
  requestAnimationFrame(frame);
  // rAF가 넘겨주는 시각은 프레임 시작 시각이라 메시지 수신 시각보다 과거일 수 있다. 한 가지 시계만 쓴다.
  const now = performance.now();
  const dt = Math.min(100, now - (state.last || now));
  state.last = now;
  const game = state.game;
  if (state.screen !== 'play') animateAvatars(now);
  if (!game || state.screen !== 'play') return;
  const phase = state.room ? state.room.phase : 'lobby';
  if (phase === 'play' || phase === 'result') {
    state.acc += dt;
    if (state.acc > TICK_MS * 8) state.acc = TICK_MS * 8;
    const batch = [];
    while (state.acc >= TICK_MS) {
      state.acc -= TICK_MS;
      const r = game.localStep(input.dir(), input.flags(), now);
      if (r) {
        batch.push(r.cmd);
        if (r.placed) sfx.place();
        if (r.jumped) {
          renderer.jumpFx(game.myId, r.jumped[0], r.jumped[1]);
          sfx.jump();
        }
      }
    }
    if (batch.length) net.send({ t: 'in', c: batch });
  }
  game.update(now, dt);
  renderer.draw(game, now, dt);
  updateHud(game);
}
requestAnimationFrame(frame);
window.addEventListener('resize', () => renderer.resize());

// 자동 테스트와 디버깅용
window.__mp = { state, input, renderer, ROUND_TICKS, getMap };
