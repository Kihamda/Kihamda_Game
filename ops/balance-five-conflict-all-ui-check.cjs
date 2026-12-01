const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const root = path.resolve(process.env.SITE_DIR || 'site');
const server = http.createServer ( (req, res) => {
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
        const pages = await Promise.all(Array.from({ length: 4 }, () => context.newPage()));
        const [first, staleCompare, staleAnswer, staleRestart] = pages;
        const errors = [];
        const base = `http://127.0.0.1:${server.address().port}`;
        const url = process.env.SITE_DIR ? `${base}/play-balance.html` : `${base}/game.html?game=balance`;
        for (const page of pages) {
          page.on('pageerror', error => errors.push(error.message));
          await page.goto(url);
          await page.locator(`[data-difficulty=${mode}]`).click();
        }
        const key = `kihamda-balance-v1-${mode}`;
        const read = page => page.evaluate(key => localStorage.getItem(key), key);
        const view = async page => ({
          status: await page.locator('#status').textContent(),
          history: await page.locator('.balance-history').innerText(),
          choices: await page.locator('.balance-choice').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-pressed')))
        });
        const weigh = async page => {
          await page.locator('.balance-choice').nth(0).click();
          await page.locator('.balance-choice').nth(1).click();
        };
        await weigh(first);
        const saved = await read(first);
        const expected = await view(first);
        assert.equal(JSON.parse(saved).state.count, 1, mode);
        assert.equal(await first.locator('.balance-history li').count(), 1, mode);

        await weigh(staleCompare);
        await staleAnswer.locator('.balance-mode').nth(1).click();
        await staleAnswer.locator('.balance-choice').first().click();
        await staleRestart.locator('#restart').click();
        for (const page of [staleCompare, staleAnswer, staleRestart]) {
          assert.match(await page.locator('#record').textContent(), /別のタブ/, mode);
          assert.equal(await read(page), saved, mode);
          await page.locator('#restart').click();
          assert.equal(await read(page), saved, mode);
          await page.locator('.balance-refresh').click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
          await page.reload();
          await page.locator(`[data-difficulty=${mode}]`).click();
          assert.equal(await read(page), saved, mode);
          assert.deepEqual(await view(page), expected, mode);
        }
        await staleCompare.locator('.balance-mode').nth(1).click();
        await staleCompare.locator('.balance-choice').first().click();
        assert.deepEqual(JSON.parse(await read(staleCompare)).state.answer, [0], mode);
        assert.deepEqual(errors, [], mode);
        console.log(`${mode}: stale comparison, answer and restart preserve the saved game through refresh and reload`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
