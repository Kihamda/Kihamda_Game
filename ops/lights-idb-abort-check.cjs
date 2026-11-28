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
async function readRecord(page, id) {
  return page.evaluate(async id => {
    const db = await openDailyDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('games'), request = tx.objectStore('games').get(id);
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    });
  }, id);
}
async function abortWrites(page, id) {
  await page.evaluate(id => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, key) {
      const request = original.call(this, value, key);
      if (key === id) request.addEventListener('success', () => {
        window.injectedAborts = (window.injectedAborts || 0) + 1;
        request.transaction.abort();
      }, {once:true});
      return request;
    };
  }, id);
}
async function play(page) {
  const index = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('#board button')], size = Math.sqrt(buttons.length);
    const cells = buttons.map(button => button.classList.contains('on'));
    return cells.findIndex((_, index) => {
      const x = index % size, y = Math.floor(index / size), next = [...cells];
      for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
        const a = x + dx, b = y + dy;
        if (a >= 0 && a < size && b >= 0 && b < size) next[b * size + a] = !next[b * size + a];
      }
      return next.some(Boolean);
    });
  });
  assert.notEqual(index, -1, 'Expected a non-winning move');
  await page.locator('#board button').nth(index).click();
}

const boardLabels = page => page.locator('#board button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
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
        const version = 2, id = `lights-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-lights.html?${query}` : `${base}/game.html?game=lights&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board button').length && !document.querySelector('#restart').disabled);
        await play(page);
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
        const previous = await readRecord(page, id);
        assert.ok(previous.some(record => record.date === '2026-11-28' && record.moves === 1));
        await page.clock.setSystemTime(new Date('2026-11-29T03:00:00Z'));
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('0手') && !document.querySelector('#restart').disabled);
        const initial = await readRecord(page, id), initialBoard = await boardLabels(page);
        assert.deepEqual(initial, previous);
        await abortWrites(page, id);
        await play(page);
        await page.waitForFunction(() => window.injectedAborts === 1 && document.querySelector('#status').textContent.includes('保存できなかった'));
        assert.deepEqual(await readRecord(page, id), initial);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('0手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await boardLabels(page), initialBoard);
        assert.deepEqual(await readRecord(page, id), initial);
        await play(page);
        await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
        const saved = await readRecord(page, id), board = await boardLabels(page);
        assert.ok(saved.some(record => record.date === '2026-11-29' && record.moves === 1));
        assert.ok(saved.some(record => record.date === '2026-11-28' && record.moves === 1));
        assert.notDeepEqual(board, initialBoard);
        for (const action of ['second move', 'restart']) {
          await abortWrites(page, id);
          if (action === 'restart') await page.locator('#restart').click();
          else await play(page);
          await page.waitForFunction(() => window.injectedAborts === 1 && document.querySelector('#status').textContent.includes('保存できなかった'));
          assert.deepEqual(await readRecord(page, id), saved);
          assert.equal(await page.locator('#board button:enabled').count(), 0);
          await page.reload();
          await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('1手') && !document.querySelector('#restart').disabled);
          assert.deepEqual(await boardLabels(page), board);
          assert.deepEqual(await readRecord(page, id), saved);
        }
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: first move, second move and restart abort preserve both days and reload state`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
