const {chromium} = require('playwright');
const {execFileSync} = require('node:child_process');
const oldScript = execFileSync('git', ['show', 'aae5968:site/game.js']);
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  if (name === '/old/game.js') return response.writeHead(200, {'Content-Type':'text/javascript'}).end(oldScript);
  const old = name.startsWith('/old/');
  if (old) name = name.slice(4);
  const base = old ? path.resolve('site') : root;
  const file = path.resolve(base, '.' + name);
  if (!file.startsWith(base + path.sep)) return response.writeHead(400).end();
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
      tx.oncomplete = () => { db.close(); resolve(keys.result.map((key, index) => [key, values.result[index]])); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    });
  });
}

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
    for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), older = await context.newPage(), errors = [];
        for (const p of [page, older]) {
          p.on('pageerror', error => errors.push(error.message));
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        }
        const version = 2, id = `sort-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        await page.goto(fixed ? `${base}/play-sort.html?${query}` : `${base}/game.html?game=sort&${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await play(page, mode, true);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        await play(page, mode);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        await page.evaluate(async id => {
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games'), request = store.get(id);
            request.onsuccess = () => {
              const archive = {game:id, records:request.result, legacy:null, createdAt:new Date().toISOString()};
              store.put(archive, `backup:${id}:single-race-a`);
              store.put(archive, `backup:${id}:single-race-b`);
            };
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, id);
        const before = await snapshot(page);
        const archives = before.filter(([key]) => String(key).startsWith(`backup:${id}:single-race-`));
        assert.equal(archives.length, 2);
        const legacyKey = `kihamda-daily-${id}`;
        await older.goto(`${base}/old/game.html?game=sort&${query}`);
        await older.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator('button[data-archive-id=single-race-a][data-source=database]').click();
        await page.getByRole('button', {name:'この退避を整理'}).click();
        await page.evaluate(archiveKey => {
          const original = IDBObjectStore.prototype.delete;
          IDBObjectStore.prototype.delete = function(key) {
            const request = original.call(this, key);
            if (key === archiveKey) {
              window.raceCompleted = false;
              this.transaction.addEventListener('complete', () => { window.raceCompleted = true; });
              localStorage.setItem('race-signal', 'delete-requested');
              const store = this;
              function pump() { const next = store.get(key); next.onsuccess = () => { if (localStorage.getItem('race-release') !== 'yes') pump(); }; }
              pump();
            }
            return request;
          };
        }, archives[0][0]);
        await page.getByRole('button', {name:'この退避を削除', exact:true}).click();
        await older.waitForFunction(() => localStorage.getItem('race-signal') === 'delete-requested');
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        await play(older, mode);
        await older.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.actions?.length === 1, legacyKey);
        const legacy = await older.evaluate(key => localStorage.getItem(key), legacyKey);
        assert.equal(JSON.parse(legacy).date, '2026-10-30');
        await page.getByText('記録が変わったよ。画面を開き直してね。').waitFor();
        assert.equal(await page.evaluate(() => window.raceCompleted), false);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        await older.evaluate(() => localStorage.setItem('race-release', 'yes'));
        await page.waitForFunction(() => window.raceCompleted === true);
        await page.getByText('選んだ退避を削除したよ。', {exact:false}).waitFor();
        const remaining = before.filter(([key]) => key !== archives[0][0]);
        assert.deepEqual(await snapshot(page), remaining);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('.sum-recovery button:enabled, .sum-recovery select:enabled').count(), 0);
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        assert.deepEqual(await snapshot(page), remaining);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        await page.locator('.sum-recovery select').selectOption('versioned');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手'));
        const selected = (await snapshot(page)).find(([key]) => key === id)[1];
        assert.deepEqual(selected[0].actions, JSON.parse(legacy).actions);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator('button[data-source=database]').first().click();
        await page.getByRole('button', {name:'この記録を復元'}).click();
        await page.getByRole('button', {name:'復元した記録を開く'}).click();
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手'));
        const restored = (await snapshot(page)).find(([key]) => key === id)[1];
        assert.deepEqual(restored, remaining.find(([key]) => key === id)[1]);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: in-flight single-format archive deletion, same-day legacy update, conflict notice, record selection and database restore passed`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
