// 방 하나: 대기실 → 카운트다운 → 대전 → 결과 → 대기실
import {
  MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, SNAP_EVERY, COUNTDOWN_MS, RESULT_MS, TICK_MS,
} from '../shared/constants.js';
import { MAP_IDS } from '../shared/maps.js';
import { Game } from './game.js';

const CHAR_COUNT = 8;

export function cleanName(raw) {
  const s = String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX);
  return s || '말랑이';
}

export class Room {
  constructor(code, { minPlayers = MIN_PLAYERS } = {}) {
    this.code = code;
    this.minPlayers = minPlayers;
    this.members = new Map();
    this.nextId = 0;
    this.hostId = 0;
    this.mode = 'ffa';
    this.mapId = 'random';
    this.phase = 'lobby';
    this.game = null;
    this.phaseEnds = 0;
    this.acc = 0;
  }

  get size() {
    return this.members.size;
  }

  add(ws, name) {
    if (this.members.size >= MAX_PLAYERS) return null;
    const used = new Set([...this.members.values()].map((m) => m.char));
    let char = 0;
    while (used.has(char) && char < CHAR_COUNT - 1) char++;
    const counts = [0, 0];
    for (const m of this.members.values()) counts[m.team]++;
    const member = {
      id: ++this.nextId, ws, name: cleanName(name), char,
      team: counts[1] < counts[0] ? 1 : 0, wins: 0,
    };
    this.members.set(member.id, member);
    if (!this.hostId) this.hostId = member.id;
    this.send(member, { t: 'welcome', id: member.id, code: this.code });
    this.broadcastRoom();
    if (this.game && this.phase !== 'lobby') {
      // 진행 중에 들어오면 이번 판은 관전
      this.send(member, this.startMessage(Math.max(0, this.phaseEnds - Date.now()), true));
    }
    return member;
  }

  remove(member) {
    if (!this.members.delete(member.id)) return;
    if (this.game) this.game.removePlayer(member.id);
    if (this.hostId === member.id) this.hostId = this.members.keys().next().value || 0;
    this.broadcastRoom();
  }

  send(member, msg) {
    if (member.ws.readyState === 1) member.ws.send(JSON.stringify(msg));
  }

  broadcast(msg) {
    const data = JSON.stringify(msg);
    for (const m of this.members.values()) if (m.ws.readyState === 1) m.ws.send(data);
  }

  broadcastRoom() {
    const playing = this.game ? new Set(this.game.players.keys()) : new Set();
    this.broadcast({
      t: 'room',
      code: this.code,
      host: this.hostId,
      mode: this.mode,
      map: this.mapId,
      phase: this.phase,
      min: this.minPlayers,
      players: [...this.members.values()].map((m) => ({
        id: m.id, name: m.name, char: m.char, team: m.team, wins: m.wins,
        playing: this.phase !== 'lobby' && playing.has(m.id),
      })),
    });
  }

  startMessage(cd, late = false) {
    return {
      t: 'start',
      map: this.game.mapId,
      mode: this.game.mode,
      grid: this.game.gridString(),
      players: this.game.roster(),
      cd,
      late,
      snap: late ? this.game.snapshot(true) : null,
    };
  }

  onMessage(member, msg) {
    switch (msg.t) {
      case 'set':
        if (this.phase !== 'lobby') return;
        if (Number.isInteger(msg.char) && msg.char >= 0 && msg.char < CHAR_COUNT) member.char = msg.char;
        if (msg.team === 0 || msg.team === 1) member.team = msg.team;
        this.broadcastRoom();
        break;
      case 'cfg':
        if (this.phase !== 'lobby' || member.id !== this.hostId) return;
        if (msg.mode === 'ffa' || msg.mode === 'team') this.mode = msg.mode;
        if (msg.map === 'random' || MAP_IDS.includes(msg.map)) this.mapId = msg.map;
        this.broadcastRoom();
        break;
      case 'start': {
        if (this.phase !== 'lobby' || member.id !== this.hostId) return;
        const err = this.startError();
        if (err) this.send(member, { t: 'err', msg: err });
        else this.start();
        break;
      }
      case 'in':
        if (this.game && (this.phase === 'play' || this.phase === 'result')) this.game.pushCommands(member.id, msg.c);
        break;
      case 'ping':
        this.send(member, { t: 'pong', ts: msg.ts });
        break;
    }
  }

  startError() {
    if (this.members.size < this.minPlayers) return `${this.minPlayers}명 이상 모여야 시작할 수 있어요.`;
    if (this.mode === 'team') {
      const counts = [0, 0];
      for (const m of this.members.values()) counts[m.team]++;
      if (!counts[0] || !counts[1]) return '팀전은 두 팀 모두 한 명 이상 있어야 해요.';
    }
    return null;
  }

  start() {
    const mapId = this.mapId === 'random' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : this.mapId;
    const roster = [...this.members.values()].map((m) => ({ id: m.id, name: m.name, char: m.char, team: m.team }));
    this.game = new Game({ mapId, mode: this.mode, roster });
    this.phase = 'countdown';
    this.phaseEnds = Date.now() + COUNTDOWN_MS;
    this.acc = 0;
    this.broadcastRoom();
    this.broadcast(this.startMessage(COUNTDOWN_MS));
  }

  /** 서버 루프에서 호출. dt는 지난 시간(ms). */
  update(dt, now = Date.now()) {
    if (this.phase === 'lobby') return;
    if (this.phase === 'countdown') {
      if (now >= this.phaseEnds) {
        this.phase = 'play';
        this.acc = 0;
        this.broadcastRoom();
      }
      return;
    }
    this.acc = Math.min(this.acc + dt, TICK_MS * 6);
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      this.game.step();
      if (this.game.tick % SNAP_EVERY === 0) this.broadcast(this.game.snapshot());
      if (this.phase === 'play' && this.game.over) this.finish(now);
    }
    if (this.phase === 'result' && now >= this.phaseEnds) {
      this.phase = 'lobby';
      this.game = null;
      this.broadcastRoom();
    }
  }

  finish(now) {
    this.phase = 'result';
    this.phaseEnds = now + RESULT_MS;
    const winners = this.game.winners();
    for (const id of winners) {
      const m = this.members.get(id);
      if (m) m.wins++;
    }
    this.broadcast({
      t: 'over',
      result: this.game.result,
      winners,
      kills: [...this.game.players.values()].map((p) => [p.id, p.kills]),
      ms: RESULT_MS,
    });
    this.broadcastRoom();
  }
}
