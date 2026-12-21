// 왕복 240ms 지연을 걸어 두고 조작이 즉시 반응하는지, 위치가 튀지 않는지 확인한다.
// 실행: node test/lag.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createServer } from '../server/index.js';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const U = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = await createServer({ port: 0, lag: 120 });
const base = `http://localhost:${server.port}`;
const browser = await chromium.launch();
try {
  const pages = [];
  for (const name of ['하나', '두리']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(base);
    await page.fill('#name', name);
    if (!pages.length) {
      await page.click('#create');
      await page.waitForSelector('#lobby:not(.hidden)');
    } else {
      await page.fill('#code', await pages[0].textContent('#room-code'));
      await page.click('#join');
      await page.waitForSelector('#lobby:not(.hidden)');
    }
    pages.push(page);
  }
  const [a] = pages;
  await a.waitForFunction(() => window.__mp.state.room.players.length === 2);
  await a.click('#maps button[data-map="vault"]');
  await a.waitForFunction(() => window.__mp.state.room.map === 'vault');
  await pages[1].click('#ready');
  await a.waitForFunction(() => window.__mp.state.room.players.every((p, i) => i === 0 || p.ready));
  await a.click('#start');
  await a.waitForFunction(() => window.__mp.state.room.phase === 'play', null, { timeout: 9000 });
  await sleep(500);

  const snap = () => a.evaluate(() => {
    const g = window.__mp.state.game;
    return { x: g.pred.x, y: g.pred.y, sx: g.me.sx, sy: g.me.sy, off: Math.abs(g.offX) + Math.abs(g.offY), pending: g.pending.length };
  });
  const start = await snap();
  const flip = start.x !== 0;
  const K = flip ? { fwd: 'ArrowLeft', back: 'ArrowRight', side: 'ArrowUp' } : { fwd: 'ArrowRight', back: 'ArrowLeft', side: 'ArrowDown' };
  const cell = (cx, cy) => (flip ? { x: (14 - cx) * U, y: (12 - cy) * U } : { x: cx * U, y: cy * U });

  // 1) 키를 누르면 서버 응답(240ms)을 기다리지 않고 바로 움직인다
  await a.keyboard.down(K.fwd);
  await sleep(100);
  const early = await snap();
  assert.ok(Math.abs(early.x - start.x) > 150, `100ms 안에 움직여야 함 (이동량 ${Math.abs(early.x - start.x)})`);
  assert.equal(early.sx, start.x, '이 시점에 서버 위치는 아직 그대로');

  // 2) 달리는 동안 보정량이 작다 (위치가 튀지 않는다)
  let worst = 0;
  for (let i = 0; i < 8; i++) {
    await sleep(60);
    worst = Math.max(worst, (await snap()).off);
  }
  await a.keyboard.up(K.fwd);
  await a.keyboard.down(K.side);
  for (let i = 0; i < 8; i++) {
    await sleep(60);
    worst = Math.max(worst, (await snap()).off);
  }
  await a.keyboard.up(K.side);
  assert.ok(worst < 0.25 * U, `달리는 중 보정량 ${worst}`);

  // 3) 멈춘 뒤에는 서버 위치와 정확히 일치한다
  await sleep(600);
  let s = await snap();
  assert.deepEqual({ x: s.x, y: s.y }, cell(2, 1), '오른쪽 두 칸, 아래 한 칸');
  assert.deepEqual({ x: s.sx, y: s.sy }, { x: s.x, y: s.y });
  assert.equal(s.pending, 0);

  // 4) 폭탄을 놓고 빠져나왔다가 되돌아가도 튀지 않고 폭탄 앞에서 멈춘다
  await a.keyboard.press('Space');
  const back = flip ? 'ArrowDown' : 'ArrowUp';
  await a.keyboard.down(back);
  worst = 0;
  for (let i = 0; i < 8; i++) {
    await sleep(60);
    worst = Math.max(worst, (await snap()).off);
  }
  await a.keyboard.up(back);
  await a.keyboard.down(K.side);
  for (let i = 0; i < 6; i++) {
    await sleep(60);
    worst = Math.max(worst, (await snap()).off);
  }
  await a.keyboard.up(K.side);
  await sleep(500);
  s = await snap();
  assert.ok(worst < 0.25 * U, `폭탄 주변 보정량 ${worst}`);
  assert.deepEqual({ x: s.x, y: s.y }, cell(2, 0), '폭탄 칸으로 못 들어가고 그 앞에 멈춤');
  assert.deepEqual({ x: s.sx, y: s.sy }, { x: s.x, y: s.y });
  console.log('지연 테스트 통과 (왕복 240ms)');
} finally {
  await browser.close();
  await server.close();
}
