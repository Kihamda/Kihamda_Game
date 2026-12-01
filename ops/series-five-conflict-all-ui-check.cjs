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
        const pages = await Promise.all([context.newPage(), context.newPage(), context.newPage(), context.newPage()]);
        const [first, stale, staleRestart, staleHint] = pages;
        const errors = [];
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-series.html` : `${base}/game.html?game=series`;
        for (const page of pages) {
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(url);
          await page.locator(`[data-difficulty=${mode}]`).click();
        }
        const key = `kihamda-series-v1-${mode}`;
        const read = page => page.evaluate(key => localStorage.getItem(key), key);
        const view = async page => ({
          status: await page.locator('#status').textContent(),
          board: await page.locator('#board').innerText(),
          record: await page.locator('#record').textContent(),
          recordHidden: await page.locator('#record').isHidden()
        });
        await first.locator('.series-choice').first().click();
        const saved = await read(first);
        const expected = await view(first);
        assert.equal(JSON.parse(saved).answers.length, 1, mode);
        assert.match(expected.board, /答えは/, mode);

        await stale.locator('.series-choice').first().click();
        assert.match(await stale.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(stale), saved, mode);
        await staleRestart.locator('#restart').click();
        assert.match(await staleRestart.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(staleRestart), saved, mode);
        await stale.locator('#restart').click();
        assert.equal(await read(stale), saved, mode);
        await staleHint.locator('.series-five-hint').click();
        assert.match(await staleHint.locator('#record').textContent(), /別のタブ/, mode);
        assert.equal(await read(staleHint), saved, mode);

        for (const page of [stale, staleRestart, staleHint]) {
          await page.locator('.series-five-refresh').click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
          await page.reload();
          await page.locator(`[data-difficulty=${mode}]`).click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
        }
        await stale.locator('.series-next').click();
        assert.match(await stale.locator('#status').textContent(), /2問目/, mode);
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: stale answer, restart and hint preserve the saved game through refresh and reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
