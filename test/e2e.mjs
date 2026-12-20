// 브라우저 두 개로 방 만들기 → 입장 → 대전 → 결과 → 대기실 복귀까지 실제로 돌려 보는 테스트.
// 실행: node test/e2e.mjs [스크린샷 폴더]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createServer } from '../server/index.js';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}

const shots = process.argv[2] || null;
const U = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = await createServer({ port: 0 });
const base = `http://localhost:${server.port}`;
const browser = await chromium.launch();
const errors = [];

async function open(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  return page;
}
const me = (page) => page.evaluate(() => {
  const g = window.__mp.state.game;
  const p = g.players.get(g.myId);
  return { x: g.pred.x, y: g.pred.y, state: p.state, sx: p.sx, sy: p.sy };
});
const other = (page, id) => page.evaluate((pid) => {
  const p = window.__mp.state.game.players.get(pid);
  return { x: p.x, y: p.y, state: p.state };
}, id);

try {
  const a = await open('A');
  const b = await open('B');

  await a.goto(base);
  await a.fill('#name', '하나');
  await a.click('#create');
  await a.waitForSelector('#lobby:not(.hidden)');
  const code = await a.textContent('#room-code');
  assert.match(code, /^\d{4}$/);

  await b.goto(`${base}/?room=${code}`);
  assert.equal(await b.inputValue('#code'), code, '초대 링크로 방 번호가 채워짐');
  await b.fill('#name', '두리');
  await b.click('#join');
  await b.waitForSelector('#lobby:not(.hidden)');
  await a.waitForFunction(() => window.__mp.state.room.players.length === 2);
  assert.equal(await b.isVisible('#start'), false, '방장이 아니면 시작 버튼 없음');

  await a.click('#maps button[data-map="sugar"]');
  await b.click('#chars button[data-char="5"]');
  await a.waitForFunction(() => window.__mp.state.room.players[1].char === 5 && window.__mp.state.room.map === 'sugar');
  if (shots) await a.screenshot({ path: path.join(shots, 'lobby.png') });

  assert.equal(await a.isDisabled('#start'), true, '준비 전에는 시작할 수 없음');
  await b.click('#ready');
  await a.waitForFunction(() => window.__mp.state.room.players[1].ready === true);
  await a.click('#start');
  await a.waitForSelector('#play:not(.hidden)');
  await b.waitForSelector('#play:not(.hidden)');
  await a.waitForFunction(() => window.__mp.state.room.phase === 'play', null, { timeout: 8000 });
  await sleep(300);

  // A가 왼쪽 위에서 시작했는지 오른쪽 아래에서 시작했는지에 따라 방향을 뒤집는다
  const start = await me(a);
  const flip = start.x !== 0;
  const K = flip ? { fwd: 'ArrowLeft', back: 'ArrowRight', side: 'ArrowUp' } : { fwd: 'ArrowRight', back: 'ArrowLeft', side: 'ArrowDown' };
  const cell = (cx, cy) => (flip ? { x: (14 - cx) * U, y: (12 - cy) * U } : { x: cx * U, y: cy * U });
  const aId = await a.evaluate(() => window.__mp.state.myId);

  // 이동: 블록 앞에서 멈추고, 상대 화면에도 같은 위치로 보인다
  await a.keyboard.down(K.fwd);
  await sleep(700);
  await a.keyboard.up(K.fwd);
  await sleep(300);
  let pos = await me(a);
  assert.deepEqual({ x: pos.x, y: pos.y }, cell(1, 0), '한 칸 가서 블록 앞에 멈춤');
  assert.deepEqual({ x: pos.sx, y: pos.sy }, cell(1, 0), '서버 위치와 예측 위치 일치');
  const seen = await other(b, aId);
  assert.deepEqual({ x: Math.round(seen.x), y: Math.round(seen.y) }, cell(1, 0), '상대 화면에서도 같은 위치');

  // 폭탄: 놓고 모퉁이로 피하면 블록만 부서지고 나는 무사
  await a.keyboard.press('Space');
  await a.keyboard.down(K.back);
  await sleep(500);
  await a.keyboard.up(K.back);
  await a.keyboard.down(K.side);
  await sleep(500);
  await a.keyboard.up(K.side);
  pos = await me(a);
  assert.deepEqual({ x: pos.x, y: pos.y }, cell(0, 1), '모퉁이로 피함');
  if (shots) await a.screenshot({ path: path.join(shots, 'play-bomb.png') });
  const blockIdx = flip ? 12 * 15 + 12 : 2;
  await a.waitForFunction((i) => window.__mp.state.game.grid[i] === 0, blockIdx, { timeout: 6000 });
  if (shots) await a.screenshot({ path: path.join(shots, 'play-boom.png') });
  await sleep(700);
  pos = await me(a);
  assert.equal(pos.state, 0, '폭발을 피해 생존');
  assert.equal(await b.evaluate((i) => window.__mp.state.game.grid[i], blockIdx), 0, '상대 화면에서도 블록이 부서짐');

  // 자기 폭탄에 맞으면 갇히고, 시간이 지나면 탈락 → 상대 승리
  await a.keyboard.press('Space');
  await a.waitForFunction(() => window.__mp.state.game.me.state === 1, null, { timeout: 6000 });
  if (shots) await a.screenshot({ path: path.join(shots, 'play-stuck.png') });
  await b.waitForSelector('#overlay .banner', { timeout: 12000 });
  assert.match(await b.textContent('#overlay .banner h3'), /두리 승리/);
  if (shots) await b.screenshot({ path: path.join(shots, 'result.png') });

  // 결과 뒤 대기실로 돌아오고 승수가 기록된다
  await a.waitForSelector('#lobby:not(.hidden)', { timeout: 10000 });
  await b.waitForSelector('#lobby:not(.hidden)', { timeout: 10000 });
  const wins = await a.evaluate(() => window.__mp.state.room.players.map((p) => [p.name, p.wins]));
  assert.deepEqual(wins, [['하나', 0], ['두리', 1]]);

  // 한 명이 나가면 남은 사람이 방장
  await a.click('#leave');
  await b.waitForFunction(() => window.__mp.state.room.players.length === 1 && window.__mp.state.room.host === window.__mp.state.myId);

  assert.deepEqual(errors, [], '브라우저 콘솔 오류 없음');
  console.log('E2E 통과');
} finally {
  await browser.close();
  await server.close();
}
