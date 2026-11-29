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
const boardState = page => page.locator('#board>button:not(.sort-undo)').evaluateAll(buttons => buttons.map(button => [button.getAttribute('aria-label'), button.textContent]));
async function play(page, mode, requireContinuation = false) {
  const move = await page.evaluate(({mode, requireContinuation}) => {
    const tubes = [...document.querySelectorAll('#board>button:not(.sort-undo)')].map(button =>
      [...button.querySelectorAll('.sort-slot')].reverse().map(slot => slot.textContent).filter(Boolean));
    function candidates(tubes) {
      const moves = [];
      for (let from = 0; from < tubes.length; from++) for (let to = 0; to < tubes.length; to++) {
        const a = tubes[from], b = tubes[to];
        if (from === to || !a.length || b.length === 3 || (b.length && b.at(-1) !== a.at(-1))) continue;
        const next = tubes.map(tube => [...tube]);
        next[to].push(next[from].pop());
        const won = ['oni','kiwami'].includes(mode)
          ? next.every((tube, index) => index === 3 ? !tube.length : tube.length === 3 && tube.every(color => color === tube[0]))
          : next.every(tube => !tube.length || (tube.length === 3 && tube.every(color => color === tube[0])));
        if (!won) moves.push({from, to, next});
      }
      return moves;
    }
    const choice = candidates(tubes).find(candidate => !requireContinuation || candidates(candidate.next).length);
    return choice && [choice.from, choice.to];
  }, {mode, requireContinuation});
  assert.ok(move, `No non-winning move for ${mode}`);
  for (const index of move) await page.locator('#board>button:not(.sort-undo)').nth(index).click();
}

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
        const id = `sort-${mode}-v${version}`, base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-sort.html?${query}` : `${base}/game.html?game=sort&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await play(page, mode, true);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        const candidate = (await snapshot(page)).find(([key]) => key === id)[1];
        const candidateBoard = await boardState(page);
        await play(page, mode);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        const changed = (await snapshot(page)).find(([key]) => key === id)[1];
        await page.evaluate(async ({id, candidate, changed}) => {
          const record = changed.find(item => item.date === todayInTokyo());
          localStorage.setItem(`kihamda-daily-${id}`, JSON.stringify(record));
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite');
            tx.objectStore('games').put(candidate, id);
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, {id, candidate, changed});
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        await page.locator('select').selectOption('versioned');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        const before = await snapshot(page), board = await boardState(page);
        assert.notDeepEqual(board, candidateBoard);
        const archive = before.find(([key]) => String(key).startsWith(`multi-backup:${id}:`));
        assert.ok(archive);
        assert.deepEqual(archive[1].database, candidate);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.getByRole('button', {name:'この記録を比較'}).first().click();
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
        assert.deepEqual(await boardState(page), board);
        await page.reload();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await snapshot(page), before);
        assert.deepEqual(await boardState(page), board);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.getByRole('button', {name:'この記録を比較'}).first().click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByText('復元したよ。画面を開き直してね。').waitFor();
        const after = await snapshot(page), added = after.filter(([key]) => !before.some(([oldKey]) => key === oldKey));
        assert.deepEqual(after.find(([key]) => key === id)[1], candidate);
        for (const [key, value] of before) if (key !== id) assert.deepEqual(after.find(([k]) => k === key)[1], value);
        assert.equal(added.length, 1);
        assert.ok(added[0][0].startsWith(`backup:${id}:`));
        assert.deepEqual(added[0][1].records, before.find(([key]) => key === id)[1]);
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        assert.deepEqual(await boardState(page), candidateBoard);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: aborted multi-format restore rolled back archive and record; reload and retry preserved both states`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
