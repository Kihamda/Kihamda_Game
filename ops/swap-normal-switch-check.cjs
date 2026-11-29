const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { candidates, easyCandidates } = require('./swap-five-test-api.cjs');
const hardFixtures = require('./swap-five-hard-fixtures.json');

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
    const context = await browser.newContext(), page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entry = process.env.SITE_DIR ? 'play-swap.html' : 'game.html?game=swap';
    await page.goto(`http://127.0.0.1:${server.address().port}/${entry}`);
    const cells = page.locator('#board > button'), key = 'kihamda-swap-normal-v1';
    const swap = async (a, b) => { await cells.nth(a).click(); await cells.nth(b).click(); };
    const goal = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).goal, key);
    for (let i = 0; i < 9; i++) {
      const values = (await cells.allTextContents()).map(Number);
      if (values[i] !== goal[i]) await swap(i, values.indexOf(goal[i]));
      if ((await page.locator('#status').textContent()).includes('クリア')) break;
    }
    assert.match(await page.locator('#record').textContent(), /クリア 1回/);
    await page.locator('#restart').click();
    const pair = await page.evaluate(key => {
      const { values, goal } = JSON.parse(localStorage.getItem(key));
      const targets = swapSums(goal);
      for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) {
        const moved = [...values];
        [moved[a], moved[b]] = [moved[b], moved[a]];
        if (!swapSums(moved).every((sum, i) => sum === targets[i])) return [a, b];
      }
      throw Error('No non-winning swap');
    }, key);
    await swap(...pair);
    const snapshot = await page.evaluate(key => localStorage.getItem(key), key);
    const board = await cells.allTextContents();
    const record = await page.locator('#record').textContent();
    const status = await page.locator('#status').textContent();
    assert.match(status, /1回/);
    async function checkNormal() {
      assert.deepEqual(await cells.allTextContents(), board);
      assert.equal(await page.locator('#record').textContent(), record);
      assert.equal(await page.locator('#status').textContent(), status);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), key), snapshot);
    }
    for (const mode of ['easy', 'hard', 'oni', 'kiwami']) {
      await page.locator(`[data-difficulty="${mode}"]`).click();
      const puzzle = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).puzzle, `kihamda-swap-v1-${mode}`);
      let route;
      if (mode === 'easy') route = [easyCandidates.find(x => JSON.stringify(x.p) === JSON.stringify(puzzle)).route];
      else if (mode === 'hard') route = hardFixtures.find(x => x.start === puzzle.start.join('')).route;
      else if (mode === 'oni') route = [[0, 1], [1, 2], [0, 1], [6, 7], [7, 8], [6, 7]];
      else route = candidates.find(x => JSON.stringify(x.start) === JSON.stringify(puzzle.start) && JSON.stringify(x.targets) === JSON.stringify(puzzle.targets)).route;
      for (const [a, b] of route) {
        await swap(a, b);
        if ((await page.locator('#status').textContent()).includes('クリア')) break;
      }
      assert.match(await page.locator('#status').textContent(), /クリア/);
      await page.locator('[data-difficulty="normal"]').click();
      await checkNormal();
      await page.reload();
      await checkNormal();
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log('Normal swap progress and result survive completing each other difficulty and reload');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
