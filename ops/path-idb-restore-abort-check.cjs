const {chromium} = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  const file = path.resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
  if (!file.startsWith(root + path.sep)) return response.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? response.writeHead(404).end() : response.writeHead(200, {
    'Content-Type': {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'text/plain'
  }).end(data));
});
async function snapshot(page) {
  return page.evaluate(async () => {
    const db = await openDailyDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('games'), store = tx.objectStore('games');
      const keys = store.getAllKeys(), values = store.getAll();
      tx.oncomplete = () => { db.close(); resolve(keys.result.map((key, i) => [key, values.result[i]])); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    });
  });
}
async function play(page, mode, steps = []) {
  const index = await page.evaluate(({mode, steps}) => {
    const puzzle = generateFivePath(mode, todayInTokyo()), size = puzzle.size || 5;
    const start = validPathSteps(puzzle, steps).trail.at(-1);
    const neighbors = [start-size, start+size, ...(start%size ? [start-1] : []), ...(start%size<size-1 ? [start+1] : [])];
    return neighbors.find(i => {
      if (i < 0 || i >= size*size) return false;
      const portals = puzzle.portal || [], step = portals.includes(i) ? [i, portals[portals.indexOf(i)^1]] : [i];
      return validPathSteps(puzzle, [...steps, step]);
    });
  }, {mode, steps});
  assert.notEqual(index, undefined, 'Expected a valid move');
  await page.locator('#board button').nth(index).click();
}

const boardState = page => page.locator('#board button').evaluateAll(buttons => buttons.map(b => b.getAttribute('aria-label')));
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const mode of ['easy','normal','hard','oni','kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.clock.install({time:new Date('2026-11-28T03:00:00Z')});
        const version = 2;
        const id = `path-${mode}-v${version}`, base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-path.html?${query}` : `${base}/game.html?game=path&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board button').length && !document.querySelector('#restart').disabled);
        await play(page, mode);
        await page.waitForFunction(() => !document.querySelector('.path-undo').disabled && !document.querySelector('#restart').disabled);
        const candidate = (await snapshot(page)).find(([key]) => key === id)[1];
        const candidateBoard = await boardState(page);
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games'), request = store.get(id);
            request.onsuccess = () => store.put({game:id, records:request.result, legacy:null, createdAt:new Date().toISOString()}, `backup:${id}:restore-abort`);
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        await play(page, mode, candidate.find(record => record.date === '2026-11-28').steps);
        await page.waitForFunction(previous => !document.querySelector('#restart').disabled && [...document.querySelectorAll('#board button')].some((button, i) => button.getAttribute('aria-label') !== previous[i]), candidateBoard);
        const before = await snapshot(page), board = await boardState(page);
        assert.notDeepEqual(board, candidateBoard);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator('button[data-archive-id="restore-abort"][data-source="database"]').click();
        await page.evaluate(id => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (key === id) request.addEventListener('success', () => {
              window.injectedAbort = true;
              request.transaction.abort();
            }, {once:true});
            return request;
          };
        }, id);
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByText('保存できなかったよ。空き容量を確認してね。').waitFor();
        assert.equal(await page.evaluate(() => window.injectedAbort), true);
        assert.deepEqual(await snapshot(page), before);
        await page.reload();
        await page.waitForFunction(previous => !document.querySelector('#restart').disabled && [...document.querySelectorAll('#board button')].some((button, i) => button.getAttribute('aria-label') !== previous[i]), candidateBoard);
        assert.deepEqual(await snapshot(page), before);
        assert.deepEqual(await boardState(page), board);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator('button[data-archive-id="restore-abort"][data-source="database"]').click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByText('復元したよ。画面を開き直してね。').waitFor();
        const after = await snapshot(page), added = after.filter(([key]) => !before.some(([oldKey]) => key === oldKey));
        assert.deepEqual(after.find(([key]) => key === id)[1], candidate);
        for (const [key, value] of before) if (key !== id) assert.deepEqual(after.find(([k]) => k === key)[1], value);
        assert.equal(added.length, 1);
        assert.ok(added[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(added[0][1].records, before.find(([key]) => key === id)[1]);
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        await page.waitForFunction(() => !document.querySelector('.path-undo').disabled && !document.querySelector('#restart').disabled);
        assert.deepEqual(await boardState(page), candidateBoard);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: aborted restore rolled back archive and record; reload and retry preserved both states`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
