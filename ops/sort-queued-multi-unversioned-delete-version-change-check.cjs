const {chromium} = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(process.env.SITE_DIR || 'site'), fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  const base = root;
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
    for (const source of ['database', 'versioned-after']) for (const mode of ['easy', 'normal', 'hard', 'oni', 'kiwami']) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage(), older = await context.newPage(), blocker = await context.newPage(), errors = [];
        for (const p of [page, older, blocker]) {
          p.on('pageerror', error => errors.push(error.message));
          await p.clock.install({time:new Date('2026-11-08T03:00:00Z')});
        }
        const version = 2, id = `sort-${mode}-v${version}`;
        const base = `http://127.0.0.1:${server.address().port}`, query = `mode=daily&difficulty=${mode}&version=${version}`;
        const entry = fixed ? `${base}/play-sort.html?` : `${base}/game.html?game=sort&`;
        await page.goto(`${entry}mode=daily&difficulty=legacy&version=1`);
        await page.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await play(page, 'legacy');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('kihamda-daily-sort'))?.actions.length === 1);
        const unversioned = await page.evaluate(() => localStorage.getItem('kihamda-daily-sort'));
        await page.goto(`${entry}${query}`);
        await page.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        await play(page, mode, true);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手') && !document.querySelector('#restart').disabled);
        const current = (await snapshot(page)).find(([key]) => key === id)[1];
        await play(page, mode);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('2手') && !document.querySelector('#restart').disabled);
        const changed = (await snapshot(page)).find(([key]) => key === id)[1];
        const legacyRecord = changed.find(record => record.date === '2026-11-08');
        await page.evaluate(async ({id, current, legacyRecord}) => {
          localStorage.setItem(`kihamda-daily-${id}`, JSON.stringify(legacyRecord));
          const db = await openDailyDatabase();
          await new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite');
            tx.objectStore('games').put(current, id);
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
          });
          db.close();
        }, {id, current, legacyRecord});
        await page.reload();
        await page.getByText('日付ごとに記録を選んでね').waitFor();
        await page.locator('select').selectOption(source === 'database' ? 'versioned' : 'database');
        await page.getByRole('button', {name:'選択内容を確認'}).click();
        await page.getByRole('button', {name:'この内容で保存'}).click();
        await page.waitForFunction(source => document.querySelector('#status').textContent.includes(source === 'database' ? '2手' : '1手') && !document.querySelector('#restart').disabled, source);
        await blocker.goto(fixed ? `${base}/play-sort.html?${query}` : `${base}/game.html?game=sort&${query}`);
        await blocker.waitForFunction(() => document.querySelectorAll('#board>button:not(.sort-undo)').length && !document.querySelector('#restart').disabled);
        const before = await snapshot(page);
        const archives = before.filter(([key]) => String(key).startsWith(`multi-backup:${id}:`));
        assert.equal(archives.length, 1);
        const archiveId = archives[0][0].slice(`multi-backup:${id}:`.length);
        assert.deepEqual(archives[0][1].database, current);
        const legacyKey = `kihamda-daily-${id}`;
        await older.goto(`${base}/index.html`);
        await page.getByRole('button', {name:'退避した記録を見る'}).click();
        await page.locator(`button[data-kind=multi][data-source=${source}][data-archive-id="${archiveId}"][data-date="2026-11-08"]`).click();
        await page.getByRole('button', {name:'この退避を整理'}).click();
        await blocker.evaluate(async () => {
          const db = await openDailyDatabase();
          db.onversionchange = () => db.close();
          window.releaseWrite = false;
          window.lockFinished = new Promise((resolve, reject) => {
            const tx = db.transaction('games', 'readwrite'), store = tx.objectStore('games');
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onabort = () => { db.close(); reject(tx.error); };
            function keep() {
              const request = store.get('__queued_delete_check__');
              request.onsuccess = () => { window.lockHeld = true; if (!window.releaseWrite) keep(); };
            }
            keep();
          });
        });
        await blocker.waitForFunction(() => window.lockHeld === true);
        await page.evaluate(() => {
          window.queuedWrites = 0;
          const original = IDBDatabase.prototype.transaction;
          IDBDatabase.prototype.transaction = function(store, mode, ...args) {
            if (mode === 'readwrite') window.queuedWrites++;
            return original.call(this, store, mode, ...args);
          };
        });
        await page.getByRole('button', {name:'この退避を削除', exact:true}).click();
        await page.waitForFunction(() => window.queuedWrites > 0);
        assert.equal(await blocker.evaluate(() => window.releaseWrite), false);
        const legacy = await older.evaluate(key => localStorage.getItem(key), legacyKey);
        assert.deepEqual(JSON.parse(legacy), legacyRecord);
        assert.equal(await older.evaluate(() => localStorage.getItem('kihamda-daily-sort')), unversioned);
        await older.evaluate(() => {
          window.upgradeFinished = false;
          window.upgrade = new Promise((resolve, reject) => {
            const request = indexedDB.open('kihamda-games-daily', 2);
            request.onsuccess = () => { request.result.close(); window.upgradeFinished = true; resolve(); };
            request.onerror = () => reject(request.error);
          });
        });
        await page.getByText('記録が変わったよ。画面を開き直してね。').waitFor();
        assert.equal(await older.evaluate(() => window.upgradeFinished), false);
        assert.equal(await page.locator('.sum-recovery button:enabled, .sum-recovery select:enabled').count(), 0);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await blocker.evaluate(() => { window.releaseWrite = true; });
        await blocker.evaluate(() => window.lockFinished);
        await older.evaluate(() => window.upgrade);
        await page.getByText('記録が変わったよ。一覧を開き直してね。').waitFor();
        const readUpgraded = () => older.evaluate(() => new Promise((resolve, reject) => {
          const request = indexedDB.open('kihamda-games-daily', 2);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result, tx = db.transaction('games'), store = tx.objectStore('games');
            const keys = store.getAllKeys(), values = store.getAll();
            tx.oncomplete = () => { db.close(); resolve(keys.result.map((key, index) => [key, values.result[index]])); };
            tx.onabort = () => { db.close(); reject(tx.error); };
          };
        }));
        assert.deepEqual(await readUpgraded(), before);
        assert.equal(await older.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.equal(await page.locator('.sum-recovery button:enabled, .sum-recovery select:enabled').count(), 0);
        assert.equal(await page.locator('#restart').isDisabled(), true);
        assert.equal(await page.locator('#board button:enabled').count(), 0);
        await page.reload();
        await page.getByText('記録を読み込めないため、今回の進み具合は保存されないよ。').waitFor();
        await play(page, mode);
        await page.waitForFunction(() => document.querySelector('#status').textContent.includes('1手'));
        assert.deepEqual(await readUpgraded(), before);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
        assert.equal(await page.evaluate(() => localStorage.getItem('kihamda-daily-sort')), unversioned);
        assert.deepEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode} ${source}: queued multi-candidate deletion with coexisting unversioned record interrupted by database upgrade; all records retained through reload and unsaved play`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
