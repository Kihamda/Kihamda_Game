const {chromium} = require('playwright');
const {execFileSync} = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// The parent revision is the last implementation that saved these puzzles to localStorage.
const oldScript = execFileSync('git', ['show', 'aae5968:site/game.js']);
const root = path.resolve(process.env.SITE_DIR || 'site');
const oldRoot = path.resolve('site');
const fixed = process.env.RECOVERY_FIXED === '1';
const server = http.createServer((req, res) => {
  let name = new URL(req.url, 'http://localhost').pathname;
  if (name === '/old/game.js') return res.writeHead(200, {'Content-Type':'text/javascript'}).end(oldScript);
  const old = name.startsWith('/old/');
  if (old) name = name.slice(4);
  const base = old ? oldRoot : root;
  const file = path.resolve(base, '.' + name);
  if (!file.startsWith(base + path.sep)) return res.writeHead(400).end();
  fs.readFile(file, (error, data) => error ? res.writeHead(404).end() : res.writeHead(200, {'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}[path.extname(file)] || 'text/plain'}).end(data));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    for (const mode of ['easy','normal','hard','oni','kiwami']) {
      const context = await browser.newContext();
      try {
        const newer = await context.newPage(), older = await context.newPage();
        const errors = [];
        for (const page of [newer, older]) page.on('pageerror', error => errors.push(error.message));
        await newer.addInitScript(() => {
          const original = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            const request = original.call(this, value, key);
            if (window.armRace && key === window.raceId) {
              window.armRace = false;
              window.raceCompleted = false;
              this.transaction.addEventListener('complete', () => { window.raceCompleted = true; });
              localStorage.setItem('race-signal', 'put-requested');
              const store = this;
              function pump() { const next = store.get(key); next.onsuccess = () => { if (localStorage.getItem('race-release') !== 'yes') pump(); }; }
              pump();
            }
            return request;
          };
        });
        for (const page of [newer, older]) await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        const base = `http://127.0.0.1:${server.address().port}`;
        const query = `game=sort&mode=daily&difficulty=${mode}&version=2`;
        const currentUrl = fixed ? `${base}/play-sort.html?mode=daily&difficulty=${mode}&version=2` : `${base}/game.html?${query}`;
        await newer.goto(currentUrl);
        await older.goto(`${base}/old/game.html?${query}`);
        for (const page of [newer, older]) await page.waitForFunction(() => document.querySelectorAll('#board>button').length === 5 && !document.querySelector('#restart').disabled);
        const moves = await newer.evaluate(() => {
          const tubes = [...document.querySelectorAll('#board>button:not(.sort-undo)')].map(el => [...el.querySelectorAll('.sort-slot')].reverse().map(slot => slot.textContent).filter(Boolean));
          const fixed = ['oni', 'kiwami'].includes(new URLSearchParams(location.search).get('difficulty'));
          return tubes.flatMap((tube, from) => tubes.map((target, to) => {
            if (from === to || !tube.length || target.length === 3 || (target.length && target.at(-1) !== tube.at(-1))) return null;
            const next = tubes.map(t => [...t]); next[to].push(next[from].pop());
            const won = fixed ? next.every((t, i) => i === 3 ? !t.length : t.length === 3 && t.every(color => color === t[0])) : next.every(t => !t.length || (t.length === 3 && t.every(color => color === t[0])));
            return won ? null : [from, to];
          }).filter(Boolean));
        });
        assert(moves.length);
        const buttons = page => page.locator('#board>button:not(.sort-undo)');
        await newer.evaluate(id => { window.raceId = id; window.armRace = true; }, `sort-${mode}-v2`);
        await newer.locator('#restart').click();
        await older.waitForFunction(() => localStorage.getItem('race-signal') === 'put-requested');
        for (const index of moves.at(-1)) await buttons(older).nth(index).click();
        await older.waitForFunction(() => document.querySelector('#status').textContent.includes('1手'));
        const old = await older.evaluate(key => localStorage.getItem(key), `kihamda-daily-sort-${mode}-v2`);
        assert.deepStrictEqual(JSON.parse(old).actions, [moves.at(-1)]);
        await newer.getByText('記録が変わったよ。画面を開き直してね。').waitFor();
        assert.strictEqual(await newer.evaluate(() => window.raceCompleted), false);
        await older.evaluate(() => localStorage.setItem('race-release', 'yes'));
        const saved = await newer.evaluate(async id => {
          const db = await openDailyDatabase();
          return new Promise((resolve, reject) => { const tx = db.transaction('games'), req = tx.objectStore('games').get(id); tx.oncomplete = () => { db.close(); resolve(req.result); }; tx.onabort = () => reject(tx.error); });
        }, `sort-${mode}-v2`);
        assert.strictEqual(await newer.evaluate(() => window.raceCompleted), true);
        assert.deepStrictEqual(saved[0].actions, []);
        await newer.reload();
        await newer.getByText('日付ごとに記録を選んでね').waitFor();
        await newer.locator('.sum-recovery select').selectOption('versioned');
        await newer.getByRole('button', {name:'選択内容を確認'}).click();
        await newer.getByRole('button', {name:'この内容で保存'}).click();
        await newer.waitForFunction(() => document.querySelector('#status').textContent.includes('1手'));
        const selected = await newer.evaluate(async id => {
          const db = await openDailyDatabase();
          return new Promise((resolve, reject) => { const tx = db.transaction('games'), req = tx.objectStore('games').get(id); tx.oncomplete = () => { db.close(); resolve(req.result); }; tx.onabort = () => reject(tx.error); });
        }, `sort-${mode}-v2`);
        assert.deepStrictEqual(selected[0].actions, JSON.parse(old).actions);
        await newer.getByRole('button', {name:'退避した記録を見る'}).click();
        await newer.locator('button[data-source=database]').first().click();
        await newer.getByRole('button', {name:'この記録を復元'}).click();
        await newer.getByRole('button', {name:'復元した記録を開く'}).click();
        await newer.waitForFunction(() => document.querySelector('#status').textContent.includes('0手'));
        const restored = await newer.evaluate(async id => {
          const db = await openDailyDatabase();
          return new Promise((resolve, reject) => { const tx = db.transaction('games'), req = tx.objectStore('games').get(id); tx.oncomplete = () => { db.close(); resolve(req.result); }; tx.onabort = () => reject(tx.error); });
        }, `sort-${mode}-v2`);
        assert.deepStrictEqual(restored[0].actions, []);
        assert.strictEqual(await newer.evaluate(key => localStorage.getItem(key), `kihamda-daily-sort-${mode}-v2`), old);
        assert.deepStrictEqual(errors, []);
        console.log(`${fixed ? 'fixed' : 'dynamic'} ${mode}: old write after put request before commit, notification, both records and restore passed`);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
