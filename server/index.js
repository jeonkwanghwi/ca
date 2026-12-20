// HTTP(정적 파일) + WebSocket 서버. 포트 하나로 둘 다 처리한다.
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_MS, MIN_PLAYERS } from '../shared/constants.js';
import { Room } from './room.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};
const MAX_ROOMS = 500;

/** 이 컴퓨터의 내부 네트워크 IPv4 주소들 (같은 와이파이의 친구가 접속할 주소) */
export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
    }
  }
  // 흔한 공유기 대역(192.168.x.x, 10.x.x.x)을 앞으로
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

// lag(ms)은 개발용: 지연이 있는 환경을 흉내 내기 위해 주고받는 메시지를 늦춘다.
// publicUrl: 배포나 터널을 쓸 때 친구들이 들어올 주소 (예: https://mallangpang.example.com)
export function createServer({ port = 0, minPlayers = MIN_PLAYERS, lag = 0, publicUrl = '' } = {}) {
  const rooms = new Map();

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    if (pathname === '/info') {
      // 초대 링크를 만들 때 쓴다
      const body = JSON.stringify({ publicUrl: publicUrl || null, lan: lanAddresses(), port: server.address().port });
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-cache' }).end(body);
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    const base = pathname.startsWith('/shared/') ? ROOT : path.join(ROOT, 'public');
    const file = path.join(base, pathname);
    const allowed = pathname.startsWith('/shared/') ? path.join(ROOT, 'shared') : path.join(ROOT, 'public');
    if (!file.startsWith(allowed + path.sep) || !MIME[path.extname(file)]) {
      res.writeHead(404).end('not found');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)], 'cache-control': 'no-cache' }).end(data);
    });
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024 });

  function newCode() {
    for (let i = 0; i < 200; i++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      if (!rooms.has(code)) return code;
    }
    return null;
  }

  wss.on('connection', (ws) => {
    let room = null;
    let member = null;
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    if (lag > 0) {
      const rawSend = ws.send.bind(ws);
      ws.send = (data) => setTimeout(() => ws.readyState === 1 && rawSend(data), lag);
    }

    ws.on('message', (raw) => {
      if (lag > 0) setTimeout(() => handle(raw), lag);
      else handle(raw);
    });

    function handle(raw) {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;

      if (!room) {
        if (msg.t === 'create') {
          const code = rooms.size < MAX_ROOMS ? newCode() : null;
          if (!code) {
            ws.send(JSON.stringify({ t: 'err', msg: '지금은 방을 더 만들 수 없어요.', fatal: true }));
            return;
          }
          room = new Room(code, { minPlayers });
          rooms.set(code, room);
          member = room.add(ws, msg.name);
        } else if (msg.t === 'join') {
          const found = rooms.get(String(msg.code ?? '').trim());
          if (!found) {
            ws.send(JSON.stringify({ t: 'err', msg: '그 번호의 방이 없어요.', fatal: true }));
            return;
          }
          const m = found.add(ws, msg.name);
          if (!m) {
            ws.send(JSON.stringify({ t: 'err', msg: '방이 가득 찼어요. (최대 8명)', fatal: true }));
            return;
          }
          room = found;
          member = m;
        }
        return;
      }
      try {
        room.onMessage(member, msg);
      } catch (err) {
        console.error('message error', err);
      }
    }

    ws.on('close', () => {
      if (!room) return;
      room.remove(member);
      if (room.size === 0) rooms.delete(room.code);
      room = null;
    });
    ws.on('error', () => {});
  });

  let last = performance.now();
  const loop = setInterval(() => {
    const now = performance.now();
    const dt = now - last;
    last = now;
    const wall = Date.now();
    for (const room of rooms.values()) {
      try {
        room.update(dt, wall);
      } catch (err) {
        console.error('room error', room.code, err);
      }
    }
  }, Math.floor(TICK_MS / 2));

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 15000);

  return new Promise((resolve) => {
    server.listen(port, () => {
      resolve({
        port: server.address().port,
        rooms,
        close: () =>
          new Promise((done) => {
            clearInterval(loop);
            clearInterval(heartbeat);
            for (const ws of wss.clients) ws.terminate();
            wss.close(() => server.close(() => done()));
          }),
      });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const minPlayers = Number(process.env.MIN_PLAYERS) || MIN_PLAYERS;
  const lag = Number(process.env.LAG_MS) || 0;
  const publicUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
  createServer({ port, minPlayers, lag, publicUrl }).then((s) => {
    console.log(`말랑팡 서버 실행 중: http://localhost:${s.port}`);
    for (const ip of lanAddresses()) console.log(`  같은 와이파이의 친구: http://${ip}:${s.port}`);
    if (publicUrl) console.log(`  공개 주소: ${publicUrl}`);
  });
}
