const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const fixtures = require('./shift-five-candidates.json');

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
        await context.addInitScript(() => { Math.random = () => 0; });
        const first = await context.newPage();
        const stale = await context.newPage();
        const errors = [];
        for (const page of [first, stale]) page.on('pageerror', error => errors.push(error.message));
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-shift.html` : `${base}/game.html?game=shift`;
        for (const page of [first, stale]) {
          await page.goto(url);
          await page.locator(`[data-difficulty=${mode}]`).click();
        }
        const key = `kihamda-shift-v1-${mode}`;
        const read = page => page.evaluate(key => localStorage.getItem(key), key);
        const [axis, index] = mode === 'easy' || mode === 'normal' ? ['row', 0] : fixtures[mode][0].route[0];
        const button = (axis === 'row' ? 0 : mode === 'easy' ? 2 : 3) + index;
        await first.locator('.shift-control').nth(button).click();
        const board = page => page.locator('.shift-cell').allTextContents();
        const expectedBoard = await board(first);
        const saved = await read(first);
        assert.equal(JSON.parse(saved).state.moves.length, 1, mode);
        await stale.locator('.shift-control').nth(button).click();
        assert.match(await stale.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(stale), saved, mode);
        await stale.locator('#restart').click();
        assert.equal(await read(stale), saved, mode);
        await stale.locator('.shift-five-refresh').click();
        assert.equal(await read(stale), saved, mode);
        assert.deepEqual(await board(stale), expectedBoard, mode);
        await stale.reload();
        await stale.locator(`[data-difficulty=${mode}]`).click();
        assert.equal(await read(stale), saved, mode);
        assert.deepEqual(await board(stale), expectedBoard, mode);
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: stale move and restart preserve the saved game through refresh and reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
