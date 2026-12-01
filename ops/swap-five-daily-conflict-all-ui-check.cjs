const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const root = path.resolve(process.env.SITE_DIR || 'site');
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, {
    'Content-Type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(file)] || 'text/plain'
  }).end(data));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        const pages = await Promise.all(Array.from({ length: mode === 'normal' ? 3 : 4 }, () => context.newPage()));
        const [first, staleMove, staleRestart, staleUndo] = pages;
        for (const page of pages) await page.clock.install({ time: new Date('2026-11-03T03:00:00Z') });
        const errors = [];
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-swap.html?mode=daily` : `${base}/game.html?game=swap&mode=daily`;
        const key = mode === 'normal' ? 'kihamda-daily-swap' : `kihamda-swap-v1-${mode}-daily`;
        const read = page => page.evaluate(key => localStorage.getItem(key), key);
        const board = page => page.locator('#board > button').allTextContents();
        const move = async (page, a, b) => {
          await page.locator('#board > button').nth(a).click();
          await page.locator('#board > button').nth(b).click();
        };
        for (const page of pages) page.on('pageerror', error => errors.push(error.message));
        await first.goto(url);
        if (mode !== 'normal') await first.locator(`[data-difficulty=${mode}]`).click();
        assert.match(await first.locator('#category').textContent(), /2026-11-03/, mode);
        await move(first, 0, mode === 'easy' ? 2 : 3);
        for (const page of pages.slice(1)) {
          await page.goto(url);
          if (mode !== 'normal') await page.locator(`[data-difficulty=${mode}]`).click();
        }
        await move(first, 0, 1);
        const saved = await read(first);
        const expected = await board(first);
        assert.equal(JSON.parse(saved).date, '2026-11-03', mode);
        assert.equal(mode === 'normal' ? JSON.parse(saved).moves : JSON.parse(saved).state.moves.length, 2, mode);
        await move(staleMove, 0, 1);
        await staleRestart.locator('#restart').click();
        if (staleUndo) await staleUndo.locator('.swap-five-undo').click();
        for (const page of pages.slice(1)) {
          if (mode === 'normal') {
            assert.match(await page.locator('#status').textContent(), /別のタブ/, mode);
          } else {
            assert.match(await page.locator('#record').textContent(), /別のタブ/, mode);
            await page.locator('#restart').click();
            assert.equal(await read(page), saved, mode);
            await page.locator('.swap-five-refresh').click();
          }
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await board(page), expected, mode);
          await page.reload();
          if (mode !== 'normal') await page.locator(`[data-difficulty=${mode}]`).click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await board(page), expected, mode);
        }
        await move(staleMove, 0, mode === 'easy' ? 2 : 3);
        const resumed = JSON.parse(await read(staleMove));
        assert.equal(mode === 'normal' ? resumed.moves : resumed.state.moves.length, 3, mode);
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: daily stale move, restart${staleUndo ? ' and undo' : ''} preserve the latest game through recovery and reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
