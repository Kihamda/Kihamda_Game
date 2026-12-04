const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve('site');
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname === '/' ? 'index.html' : decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1));
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) { res.writeHead(400).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.setHeader('Content-Type', {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'}[path.extname(file)] || 'application/octet-stream'); res.end(data); });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  try {
    for (const width of [320, 375, 1280]) {
      const page = await browser.newPage({ viewport: {width, height: width === 320 ? 568 : width === 375 ? 667 : 800}, hasTouch: width <= 375 });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(origin); assert.equal(await page.locator('.card').count(), 20);
      await page.getByRole('link', {name:'このサイトについて'}).click();
      assert(await page.getByRole('heading', {name:'ゲームの記録について'}).isVisible());
      assert((await page.locator('main').innerText()).includes('localStorageやIndexedDB'));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await page.getByRole('link', {name:'Kihamda.NETのお問い合わせフォーム'}).getAttribute('href'), 'https://kihamda.net/form');
      assert.equal(await page.getByRole('link', {name:'Kihamda.NETのプライバシーポリシー'}).getAttribute('href'), 'https://kihamda.net/privacy-policy');
      await page.goto(`${origin}/game.html?game=path`);
      assert(await page.locator('#path-guide').isVisible());
      assert.equal(await page.locator('#path-guide li').count(),5);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${origin}/game.html?game=mirror`);
      assert(await page.locator('.next-games').isHidden());
      assert(await page.locator('#path-guide').isHidden());
      assert(await page.locator('#garden-guide').isHidden());
      const pattern = await page.locator('.mirror-sample').evaluateAll(els => els.map(el => el.classList.contains('on')));
      for (let i=0;i<9;i++) if (pattern[Math.floor(i/3)*3+2-i%3]) await page.locator('.mirror button').nth(i).click();
      assert(await page.locator('.next-games').isVisible());
      assert.equal(await page.locator('.next-games-links:not(.next-daily) a').count(), 2);
      assert(await page.locator('.next-daily').isHidden());
      assert.equal(await page.locator('.next-games a').first().getAttribute('href'), 'game.html?game=garden');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const saved = await page.evaluate(() => localStorage.getItem('kihamda-mirror-v1-normal'));
      await page.locator('.next-games a').first().click();
      await page.waitForFunction(() => document.querySelector('#title').textContent === 'かずの花壇');
      assert.equal(await page.locator('#title').textContent(), 'かずの花壇');
      assert(await page.locator('#garden-guide').isVisible());
      assert.equal(await page.locator('#garden-guide li').count(),5);
      assert.equal(await page.evaluate(() => localStorage.getItem('kihamda-mirror-v1-normal')), saved);
      await page.goto(`${origin}/game.html?game=series`);
      for (let i=0;i<5;i++) {
        assert(await page.locator('.next-games').isHidden());
        await page.locator('.series-choice').first().click();
        await page.locator('.series-next').click();
      }
      assert(await page.locator('.next-games').isVisible());
      assert.equal(await page.locator('.next-games-links:not(.next-daily) a').count(), 2);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.goto(`${origin}/game.html?game=timing`);
      assert(await page.locator('.next-games').isHidden());
      await page.getByRole('button',{name:'スタート',exact:true}).click();
      await page.getByRole('button',{name:'ストップ',exact:true}).click();
      assert(await page.locator('.next-games').isVisible());
      await page.locator('#board').getByRole('button',{name:'もう一度',exact:true}).click();
      assert(await page.locator('.next-games').isHidden());
      await page.goto(origin);
      await page.getByRole('link',{name:'かずの花壇 ↗'}).click();
      await page.waitForFunction(()=>document.querySelector('#title').textContent==='かずの花壇');
      assert.equal(await page.locator('#title').textContent(), 'かずの花壇');
      await page.goto(origin);
      await page.getByRole('link',{name:'ひかりのスイッチ ↗'}).click();
      await page.waitForFunction(()=>document.querySelector('#category').textContent.startsWith('今日のパズル'));
      assert((await page.locator('#category').textContent()).startsWith('今日のパズル'));
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const dailyBoard = await page.locator('#board button').allTextContents();
      await page.locator('#board button').first().click();
      await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
      await page.locator('#restart').click();
      await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
      assert.deepEqual(await page.locator('#board button').allTextContents(), dailyBoard);
      await page.reload();
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      assert.deepEqual(await page.locator('#board button').allTextContents(), dailyBoard);
      assert.equal(await page.locator('.back').getAttribute('href'), '/#games');
      for (const id of ['lights','memory','order','dodge','slide','sum','garden','path']) {
        await page.goto(`${origin}/game.html?game=${id}`);
        assert(await page.locator('#title').textContent());
        if(width===320 && id!=='dodge') { if(id==='garden'||id==='path') await page.locator('#board').evaluate(el=>el.scrollIntoView({block:'center'})); assert(await page.evaluate(()=>{const r=document.querySelector('#board').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),`${id}: board should be visible`); }
        if (id === 'lights') { await page.locator('#board button').first().click(); assert((await page.locator('#status').textContent()).includes('1手')); }
        if (id === 'memory') { await page.locator('#board button').first().click(); assert.notEqual(await page.locator('#board button').first().textContent(), '？'); }
        if (id === 'order') { for(let n=1;n<=16;n++) await page.getByRole('button',{name:String(n),exact:true}).click(); assert((await page.locator('#status').textContent()).includes('ゴール')); }
        if (id === 'garden') {
          await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
          const first = page.locator('#board button').first();
          await first.focus(); await page.keyboard.press('Space');
          await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
          assert.equal(await first.getAttribute('aria-pressed'), 'true');
          assert((await first.getAttribute('aria-label')).includes('花'));
          await page.keyboard.press('Space');
          await page.waitForFunction(()=>!document.querySelector('#restart').disabled);
          assert.equal(await first.getAttribute('aria-pressed'), 'false');
          const initial = await page.locator('.garden-clue').allTextContents();
          assert.equal(initial.length, 9);
          const solution = await page.evaluate(() => {
            const clues=[...document.querySelectorAll('.garden-clue')].map(e=>Number(e.textContent));
            const cols=clues.slice(1,5), rows=clues.slice(5);
            for(let mask=0;mask<65536;mask++) {
              if(rows.every((n,r)=>[0,1,2,3].reduce((v,c)=>v+((mask>>(r*4+c))&1),0)===n) && cols.every((n,c)=>[0,1,2,3].reduce((v,r)=>v+((mask>>(r*4+c))&1),0)===n)) return mask;
            }
            return null;
          });
          assert.notEqual(solution, null);
          await page.evaluate(()=>localStorage.setItem('kihamda-daily-sum-normal-v2', JSON.stringify({date:'2026-01-01',moves:0})));
          for(let i=0;i<16;i++) if((solution>>i)&1){await page.locator('#board button').nth(i).click();await page.waitForFunction(()=>!document.querySelector('#restart').disabled);}
          assert((await page.locator('#status').textContent()).includes('クリア'));
          const nextDaily = page.locator('.next-daily a');
          assert(await nextDaily.isVisible());
          await page.waitForFunction(()=>document.querySelector('.next-daily a').textContent.startsWith('まだ記録のない'));
          assert.notEqual(await nextDaily.getAttribute('href'), 'game.html?game=sum');
          assert.equal(await page.evaluate(()=>localStorage.getItem('kihamda-daily-sum-normal-v2')), '{"date":"2026-01-01","moves":0}');
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          await nextDaily.focus();
          assert(await nextDaily.evaluate(el => document.activeElement === el));
          await page.locator('#restart').click();
          await page.waitForFunction(()=>document.querySelector('.next-games').hidden);
          assert.deepEqual(await page.locator('.garden-clue').allTextContents(), initial);
          await page.reload();
          assert.deepEqual(await page.locator('.garden-clue').allTextContents(), initial);
        }
        if (id === 'dodge') {
          assert(await page.locator('canvas').isVisible());
          assert(await page.evaluate(() => document.querySelector('#controls').getBoundingClientRect().bottom <= innerHeight), 'controls must fit on the initial viewport');
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          assert.equal(await page.locator('#status').getAttribute('aria-live'), 'off');
          assert.equal(await page.locator('#announcement').getAttribute('aria-live'), 'polite');
          await page.waitForTimeout(650);
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          await page.getByRole('button', {name:'スタート'}).click();
          await page.waitForTimeout(150);
          const playerX = () => page.locator('canvas').evaluate(c => { const data=c.getContext('2d').getImageData(0,365,400,1).data; let sum=0,count=0; for(let x=0;x<400;x++) if(data[x*4]===169 && data[x*4+1]===223 && data[x*4+2]===200) { sum+=x; count++; } return count ? sum/count : null; });
          const before = await playerX();
          await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(200); await page.keyboard.up('ArrowLeft');
          const after = await playerX();
          assert(before !== null && after !== null && after < before, 'player should move left after starting');
          if(width<=375) await page.locator('#right').tap(); else await page.locator('#right').click(); await page.waitForTimeout(50);
          assert((await playerX()) > after, 'right button should move player right');
          if(width<=375) {
            const client=await page.context().newCDPSession(page);
            const rect=await page.locator('#right').boundingBox();
            const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2};
            const holdBefore=await playerX();
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
            await page.waitForTimeout(200); const holding=await playerX();
            assert(holding>holdBefore, 'touch hold should move right');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await page.waitForTimeout(50); const released=await playerX();
            await page.waitForTimeout(100); assert.equal(await playerX(),released,'release should stop movement');
            const leftRect=await page.locator('#left').boundingBox();
            const leftPoint={x:leftRect.x+leftRect.width/2,y:leftRect.y+leftRect.height/2,id:11};
            const rightPoint={...point,id:12};
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[leftPoint]});
            await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[leftPoint,rightPoint]});
            await page.waitForTimeout(50); const both=await playerX();
            await page.waitForTimeout(100); assert.equal(await playerX(),both,'opposite touches should cancel');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[leftPoint]});
            await page.waitForTimeout(50); const one=await playerX();
            await page.waitForTimeout(150); assert((await playerX())>one,'remaining touch should move right');
            await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await client.detach();
          }
          await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(100);
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          await page.waitForTimeout(50); const stopped = await playerX();
          await page.waitForTimeout(100); assert.equal(await playerX(), stopped, 'player should stop when focus is lost');
          await page.keyboard.up('ArrowLeft');
          await page.keyboard.down('ArrowLeft'); await page.keyboard.down('ArrowRight');
          await page.waitForTimeout(50); const balanced = await playerX();
          await page.waitForTimeout(100); assert.equal(await playerX(), balanced, 'opposite keys should cancel');
          await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(100);
          assert((await playerX()) > balanced, 'held right key should resume movement');
          await page.keyboard.up('ArrowRight');
          assert.notEqual(await page.locator('#status').textContent(), 'スタートを押してね');
        }
        await page.locator('#restart').click();
        if (id === 'dodge') {
          assert.equal(await page.locator('#status').textContent(), 'スタートを押してね');
          await page.evaluate(() => { Math.random = () => .5; });
          await page.getByRole('button', {name:'スタート'}).click();
          await page.waitForFunction(() => document.querySelector('#status').textContent.includes('ゲームオーバー'), null, {timeout:10000});
          assert.equal(await page.locator('#announcement').textContent(), await page.locator('#status').textContent());
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${id} overflow at ${width}`);
      }
      assert.deepEqual(errors, []); await page.close();
    }
    const completionPage = await browser.newPage();
    await completionPage.addInitScript(() => { Math.random = () => .25; });
    await completionPage.goto(`${origin}/game.html?game=lights`);
    const lightMask = await completionPage.locator('#board button').evaluateAll(bs => bs.reduce((mask,b,i) => mask | (b.classList.contains('on') ? 1<<i : 0),0));
    const toggles=[...Array(16).keys()].map(i => { let mask=0,x=i%4,y=Math.floor(i/4); for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {const a=x+dx,b=y+dy;if(a>=0&&a<4&&b>=0&&b<4)mask^=1<<(b*4+a);} return mask; });
    let solution=null;
    for(let candidate=0;candidate<65536;candidate++) {let result=lightMask;for(let i=0;i<16;i++)if((candidate>>i)&1)result^=toggles[i];if(result===0){solution=candidate;break;}}
    assert.notEqual(solution,null);
    for(let i=0;i<16;i++) if((solution>>i)&1) await completionPage.locator('#board button').nth(i).click();
    assert((await completionPage.locator('#status').textContent()).includes('クリア'));
    await completionPage.goto(`${origin}/game.html?game=memory`);
    assert.equal(await completionPage.locator('#board button').first().getAttribute('aria-label'), '1行1列 伏せたカード');
    assert.equal(await completionPage.locator('#board button').nth(1).getAttribute('aria-label'), '1行2列 伏せたカード');
    const symbols=['●','◆','▲','★','♥','☀','✿','■','●','◆','▲','★','♥','☀','✿','■'];
    for(let i=symbols.length-1;i>0;i--){const j=Math.floor(.25*(i+1));[symbols[i],symbols[j]]=[symbols[j],symbols[i]];}
    const mismatch=symbols.findIndex(s=>s!==symbols[0]);
    const third=symbols.findIndex((_,i)=>i!==0 && i!==mismatch);
    await completionPage.locator('#board button').nth(0).click();
    await completionPage.locator('#board button').nth(mismatch).click();
    await completionPage.locator('#board button').nth(third).click();
    assert.equal(await completionPage.locator('#board button').nth(third).textContent(),'？');
    await completionPage.locator('#restart').click();
    await completionPage.waitForTimeout(750);
    assert((await completionPage.locator('#board button').allTextContents()).every(v=>v==='？'));
    assert.equal(await completionPage.locator('#status').textContent(),'0組 / 8組');
    const names={'●':'まる','◆':'ひし形','▲':'さんかく','★':'ほし','♥':'ハート','☀':'たいよう','✿':'はな','■':'しかく'};
    for(const symbol of new Set(symbols)) {
      const indices=symbols.flatMap((s,i)=>s===symbol?[i]:[]);
      await completionPage.locator('#board button').nth(indices[0]).click();
      assert((await completionPage.locator('#board button').nth(indices[0]).getAttribute('aria-label')).includes(names[symbol]));
      await completionPage.locator('#board button').nth(indices[1]).focus();
      await completionPage.keyboard.press('Space');
      assert(await completionPage.locator('#board button').nth(indices[1]).isDisabled());
      assert(await completionPage.evaluate(() => document.activeElement.tagName === 'BUTTON' && !document.activeElement.disabled), 'focus must move to another available control');
    }
    assert(await completionPage.locator('#restart').evaluate(el=>el===document.activeElement));
    assert((await completionPage.locator('#status').textContent()).includes('クリア'));
    assert((await completionPage.locator('#board button').first().getAttribute('aria-label')).includes('そろったカード'));
    await completionPage.close();
    const dailyLookupPage = await browser.newPage();
    await dailyLookupPage.goto(`${origin}/game.html?game=sort&mode=daily`);
    const checks=await dailyLookupPage.evaluate(async()=>{
      const old='kihamda-daily-result-v1-swap-2000-01-01', today=`kihamda-daily-result-v1-swap-${todayInTokyo()}`;
      localStorage.setItem(old,'3');
      const past=await findUntouchedDaily();
      localStorage.setItem(today,'2');
      const current=await findUntouchedDaily();
      localStorage.removeItem(today);
      localStorage.setItem('kihamda-daily-result-v1-swap-bad','0');
      const invalid=await findUntouchedDaily();
      localStorage.removeItem('kihamda-daily-result-v1-swap-bad');
      localStorage.setItem(old,'"broken"');
      const corrupt=await findUntouchedDaily();
      localStorage.setItem(old,'3');
      localStorage.setItem('kihamda-daily-result-v1-swap-9999-12-31','2');
      const future=await findUntouchedDaily();
      localStorage.setItem(`kihamda-daily-result-v1-balance-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-circuit-${todayInTokyo()}`,'1');
      const progress='kihamda-daily-lights-normal-v2';
      const saved=JSON.stringify({date:'2000-01-01',cells:Array(16).fill(false),moves:0});
      localStorage.setItem(progress,saved);
      const oldProgress=await findUntouchedDaily();
      localStorage.setItem(`${progress}-previous`,'broken');
      const brokenProgress=await findUntouchedDaily();
      localStorage.removeItem(`${progress}-previous`);
      localStorage.setItem(progress,JSON.stringify({date:todayInTokyo(),cells:Array(16).fill(false),moves:0}));
      const todayProgress=await findUntouchedDaily();
      return {past,current,invalid,corrupt,future,oldProgress,brokenProgress,todayProgress,old:localStorage.getItem(old)};
    });
    assert.equal(checks.past,'swap');
    assert.notEqual(checks.current,'swap');
    assert.notEqual(checks.invalid,'swap');
    assert.notEqual(checks.corrupt,'swap');
    assert.notEqual(checks.future,'swap');
    assert.equal(checks.oldProgress,'lights');
    assert.notEqual(checks.brokenProgress,'lights');
    assert.notEqual(checks.todayProgress,'lights');
    assert.equal(checks.old,'3');
    const sessionChecks=await dailyLookupPage.evaluate(async()=>{
      localStorage.clear();
      const memory=()=>{const data=new Map();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
      const swap=memory(), balance=memory();
      swapFive.makeSession(swap,'easy',{date:'2000-01-01'}).load();
      makeBalanceSession(balance,'easy',{date:'2000-01-01'}).load();
      const swapKey='kihamda-swap-v1-easy-daily', balanceKey='kihamda-balance-daily-v1-easy';
      localStorage.setItem(swapKey,swap.getItem(swapKey));
      localStorage.setItem(balanceKey,balance.getItem(balanceKey));
      const past=await findUntouchedDaily();
      localStorage.setItem(swapKey,'broken');
      const invalid=await findUntouchedDaily();
      localStorage.removeItem(swapKey);
      localStorage.setItem(`kihamda-daily-result-v1-swap-${todayInTokyo()}`,'1');
      const pastBalance=await findUntouchedDaily();
      localStorage.setItem(balanceKey,'broken');
      const invalidBalance=await findUntouchedDaily();
      localStorage.clear();
      localStorage.setItem(`kihamda-daily-result-v1-swap-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-balance-${todayInTokyo()}`,'1');
      localStorage.setItem(`kihamda-daily-result-v1-circuit-${todayInTokyo()}`,'1');
      const db=await openDailyDatabase(), key='lights-normal-v2', old=[{date:'2000-01-01',cells:Array(16).fill(false),moves:0}];
      const write=value=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');tx.objectStore('games').put(value,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
      await write(old);
      const oldDb=await findUntouchedDaily();
      await write([{date:todayInTokyo(),cells:Array(16).fill(false),moves:0}]);
      const todayDb=await findUntouchedDaily();
      await write([{date:'2000-01-01',cells:'broken',moves:0}]);
      const invalidDb=await findUntouchedDaily();
      const after=await new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),request=tx.objectStore('games').get(key);tx.oncomplete=()=>resolve(request.result);tx.onabort=()=>reject(tx.error)});
      db.close();
      return {past,invalid,pastBalance,invalidBalance,oldDb,todayDb,invalidDb,after};
    });
    assert.equal(sessionChecks.past,'swap');
    assert.equal(sessionChecks.invalid,'balance');
    assert.equal(sessionChecks.pastBalance,'balance');
    assert.notEqual(sessionChecks.invalidBalance,'balance');
    assert.equal(sessionChecks.oldDb,'lights');
    assert.notEqual(sessionChecks.todayDb,'lights');
    assert.notEqual(sessionChecks.invalidDb,'lights');
    assert.equal(sessionChecks.after[0].cells,'broken');
    await dailyLookupPage.close();
    const invalidPage = await browser.newPage();
    for (const id of ['unknown','__proto__','toString']) {
      await invalidPage.goto(`${origin}/game.html?game=${id}`);
      assert.equal(await invalidPage.locator('#title').textContent(), 'ゲームが見つかりません');
      assert.equal(await invalidPage.locator('.back').getAttribute('href'), '/#games');
    }
    await invalidPage.close();
    const landscape = await browser.newPage({viewport:{width:667,height:375}});
    await landscape.goto(`${origin}/game.html?game=dodge`);
    assert(await landscape.evaluate(() => document.querySelector('#controls').getBoundingClientRect().bottom <= innerHeight));
    assert(await landscape.getByRole('button',{name:'スタート'}).isVisible());
    await landscape.close();
    const datePage = await browser.newPage();
    await datePage.clock.install({time: new Date('2026-10-27T14:59:00Z')});
    await datePage.goto(`${origin}/game.html?game=garden`);
    assert((await datePage.locator('#category').textContent()).includes('2026-10-27'));
    const beforeMidnight = await datePage.locator('.garden-clue').allTextContents();
    await datePage.clock.setFixedTime(new Date('2026-10-27T15:01:00Z'));
    await datePage.reload();
    assert((await datePage.locator('#category').textContent()).includes('2026-10-28'));
    assert.notDeepEqual(await datePage.locator('.garden-clue').allTextContents(), beforeMidnight);
    await datePage.close();
  } finally { await browser.close(); server.close(); }
  console.log('Browser checks passed');
})().catch(e => { console.error(e); server.close(); process.exitCode=1; });
