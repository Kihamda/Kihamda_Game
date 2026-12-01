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
        const old = await context.newPage();
        const today = await context.newPage();
        const errors = [];
        for (const page of [old, today]) page.on('pageerror', error => errors.push(error.message));
        await old.clock.install({ time: new Date('2026-11-02T03:00:00Z') });
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-swap.html?mode=daily` : `${base}/game.html?game=swap&mode=daily`;
        const key = mode === 'normal' ? 'kihamda-daily-swap' : `kihamda-swap-v1-${mode}-daily`;
        const read = page => page.evaluate(key => [localStorage.getItem(key), localStorage.getItem(key + '-previous')], key);
        const board = page => page.locator('#board > button').allTextContents();
        const move = async (page, a, b) => {
          await page.locator('#board > button').nth(a).click();
          await page.locator('#board > button').nth(b).click();
        };
        const open = async page => {
          await page.goto(url);
          if (mode !== 'normal') await page.locator(`[data-difficulty=${mode}]`).click();
        };
        await open(old);
        assert.match(await old.locator('#category').textContent(), /2026-11-02/, mode);
        await move(old, 0, mode === 'easy' ? 2 : 3);
        await old.clock.setFixedTime(new Date('2026-11-03T03:00:00Z'));
        await open(today);
        await move(today, 0, mode === 'easy' ? 2 : 3);
        const before = await read(today);
        const expected = await board(today);
        assert.equal(JSON.parse(before[0]).date, '2026-11-03', mode);
        assert.equal(JSON.parse(before[1]).date, '2026-11-02', mode);
        await move(old, 0, 1);
        assert.equal((await read(today))[0], before[0], `${mode}: stale move`);
        await old.locator('#restart').click();
        assert.equal((await read(today))[0], before[0], `${mode}: stale restart`);
        assert.equal(JSON.parse((await read(today))[1]).date, '2026-11-02', mode);
        await today.reload();
        if (mode !== 'normal') await today.locator(`[data-difficulty=${mode}]`).click();
        assert.equal((await read(today))[0], before[0], mode);
        assert.deepEqual(await board(today), expected, mode);
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: old tab after rollover preserves the new day's record and board on reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
