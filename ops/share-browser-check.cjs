const { chromium }=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert'),{execFileSync}=require('child_process');
const root=path.resolve(process.env.SITE_DIR||'site');
const gameUrl=(origin,game)=>`${origin}/${process.env.SITE_DIR?`play-${game}.html`:`game.html?game=${game}`}${game==='lights'?(process.env.SITE_DIR?'?mode=daily':'&mode=daily'):''}`;
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(400).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'}[path.extname(file)]||'application/octet-stream');res.end(data)})});
async function solve(page,game,partial=false){
  if(['sum','path'].includes(game)){
    await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
    const solution=await page.evaluate(game=>{
      if(game==='sum'){const values=[...document.querySelectorAll('#board button')].map(b=>Number(b.textContent)),target=Number(document.querySelector('#status').textContent.match(/目標 (\d+)/)[1]);for(let a=0;a<values.length;a++)for(let b=a+1;b<values.length;b++)for(let c=b+1;c<values.length;c++)if(values[a]+values[b]+values[c]===target)return [a,b,c]}
      const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),puzzle=generateFivePath('easy',date),size=puzzle.size;
      function search(steps){const state=validPathSteps(puzzle,steps);if(!state)return null;const last=state.trail.at(-1);if(last===puzzle.goal)return steps.map(step=>step[0]);for(const next of [last-size,last+size,...(last%size?[last-1]:[]),...(last%size<size-1?[last+1]:[])]){if(next<0||next>=size*size)continue;const result=search([...steps,[next]]);if(result)return result}return null}return search([]);
    },game);
    assert(solution);for(const i of solution){await page.locator('#board button').nth(i).click();await page.waitForFunction(()=>!document.querySelector('#restart').disabled)}
    assert((await page.locator('#status').textContent()).includes('クリア'));return;
  }
  if(['garden','lights'].includes(game))await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
  const cells=page.locator('#board button');
  const mask=await page.evaluate(game=>{
    if(game==='lights'){
      const initial=[...document.querySelectorAll('#board button')].reduce((m,b,i)=>m|(b.classList.contains('on')?1<<i:0),0);
      const flips=[...Array(16).keys()].map(i=>{let m=0,x=i%4,y=Math.floor(i/4);for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a>=0&&a<4&&b>=0&&b<4)m^=1<<(b*4+a)}return m});
      for(let v=0;v<65536;v++){let m=initial;for(let i=0;i<16;i++)if((v>>i)&1)m^=flips[i];if(!m)return v}
    }else{
      const clues=[...document.querySelectorAll('.garden-clue')].map(e=>Number(e.textContent)),cols=clues.slice(1,5),rows=clues.slice(5);
      for(let v=0;v<65536;v++)if(rows.every((n,r)=>[0,1,2,3].reduce((a,c)=>a+((v>>(r*4+c))&1),0)===n)&&cols.every((n,c)=>[0,1,2,3].reduce((a,r)=>a+((v>>(r*4+c))&1),0)===n))return v;
    }
    return null;
  },game);
  assert.notEqual(mask,null);
  for(let i=0;i<16;i++)if((mask>>i)&1 && !(game==='garden' && await cells.nth(i).getAttribute('aria-pressed')==='true')){await cells.nth(i).click();if(['garden','lights'].includes(game))await page.waitForFunction(()=>!document.querySelector('#restart').disabled);if(partial)return}
  assert((await page.locator('#status').textContent()).includes('クリア'));
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  try{
    const origin=`http://127.0.0.1:${server.address().port}`,context=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),page=await context.newPage();
    if(!process.env.CHECK_GENERATED_ANALYTICS&&!process.env.CHECK_SHARE_BOARDS){
      const shareContext=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
      await shareContext.addInitScript(()=>Object.defineProperty(navigator,'share',{value:async data=>{window.sharedData=data}}));
      const sharedPage=await shareContext.newPage();
      await sharedPage.clock.install({time:new Date('2026-10-27T03:00:00Z')});
      await sharedPage.goto(gameUrl(origin,'garden'));await solve(sharedPage,'garden');
      await sharedPage.locator('#copy-result').click();await sharedPage.locator('#copy-feedback').waitFor({state:'visible'});
      const copied=(await sharedPage.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n');
      assert.match(copied.split('\n')[0],/クリア #\d+ 2026-10-27 \d+手$/);
      await sharedPage.locator('#share-result').click();
      const data=await sharedPage.evaluate(()=>window.sharedData);
      assert.equal(`${data.text}\n${data.url}`,copied,'native share and clipboard contain the same result');
      assert.match(copied,/\n#KihamdaGames\n同じ問題に挑戦\nhttps:\/\/game\.kihamda\.net\/play-garden\.html\?/);
      assert.match(data.url,/^https:\/\/game\.kihamda\.net\/play-garden\.html\?/);
      assert.equal(new URL(data.url).searchParams.get('date'),'2026-10-27');
      assert.equal(new URL(await sharedPage.locator('#share-x').getAttribute('href')).searchParams.get('text'),copied);
      await shareContext.close();console.log('Native share sends result and challenge URL as separate fields');
      for(const rejection of ['error','null']){
        const deniedContext=await browser.newContext();
        await deniedContext.addInitScript(rejection=>{Object.defineProperty(navigator,'share',{value:async()=>{throw rejection==='null'?null:new Error('share failed')}});Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedText=text}}})},rejection);
        const deniedPage=await deniedContext.newPage();
        await deniedPage.clock.install({time:new Date('2026-10-27T03:00:00Z')});
        await deniedPage.goto(gameUrl(origin,'garden'));await solve(deniedPage,'garden');await deniedPage.locator('#share-result').click();
        await deniedPage.locator('#copy-feedback').waitFor({state:'visible'});
        assert.equal((await deniedPage.evaluate(()=>window.copiedText)).replace(/\r\n/g,'\n'),copied,`${rejection}: failed native sharing falls back to copying the full result`);
        await deniedContext.close();
      }
      for(const width of [375,1280]){
        const sizedContext=await browser.newContext({viewport:{width,height:800},permissions:['clipboard-read','clipboard-write']});
        const sizedPage=await sizedContext.newPage();
        await sizedPage.clock.install({time:new Date('2026-10-27T03:00:00Z')});
        await sizedPage.goto(gameUrl(origin,'garden'));await solve(sizedPage,'garden');
        assert(await sizedPage.locator('#copy-result').isVisible());
        assert(await sizedPage.locator('#share-x').isVisible());
        assert(await sizedPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await sizedPage.locator('#copy-result').click();await sizedPage.locator('#copy-feedback').waitFor({state:'visible'});
        assert.equal((await sizedPage.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n'),copied);
        await sizedContext.close();
      }
      console.log('Share result: 375px and 1280px passed');
      for(const game of ['path','sum'])for(const method of ['copy','share']){
        const session=await browser.newContext(),p=await session.newPage();
        await session.addInitScript(()=>{
          Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>new Promise((resolve,reject)=>{window.failCopy=reject})}});
          Object.defineProperty(navigator,'share',{value:()=>new Promise((resolve,reject)=>{window.failShare=reject})});
        });
        await p.clock.install({time:new Date('2026-10-30T14:59:00Z')});
        const url=new URL(gameUrl(origin,game));url.searchParams.set('difficulty','easy');
        await p.goto(url.toString());await solve(p,game);
        await p.locator(method==='copy'?'#copy-result':'#share-result').click();
        await p.clock.setFixedTime(new Date('2026-10-30T15:01:00Z'));
        if(method==='share'){
          await p.evaluate(()=>window.failShare(new Error('share denied')));
          await p.waitForFunction(()=>typeof window.failCopy==='function');
        }
        await p.evaluate(()=>window.failCopy(new Error('copy denied')));
        const manual=p.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});
        await manual.waitFor({state:'visible'});
        assert.equal(new URL((await manual.inputValue()).split('\n').at(-1)).searchParams.get('date'),'2026-10-30',`${game} ${method}: retain the original challenge across midnight`);
        await session.close();
      }
      console.log('Pending copy and share failures across midnight: manual copy passed');
      {
        const session=await browser.newContext(),p=await session.newPage();
        await session.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('denied')}}}));
        await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        const url=new URL(gameUrl(origin,'sum'));url.searchParams.set('difficulty','oni');
        await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
        const puzzle=await p.evaluate(()=>generateFiveSum('oni','2026-10-30'));
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),index=(day+7*Math.floor(day/100))%100;
        const groups=JSON.parse(fs.readFileSync('ops/sum-five-fixtures.json','utf8')).oni[index].solution;
        for(let g=0;g<groups.length;g++){
          if(g)await p.locator('.sum-groups button').nth(g).click();
          for(const value of groups[g]){await p.locator('#board button').nth(puzzle.values.indexOf(value)).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
        }
        await p.locator('#copy-result').click();
        const manual=p.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});
        await manual.waitFor({state:'visible'});const manualText=await manual.inputValue();
        await p.locator('.sum-groups button').first().click();
        assert(await manual.isVisible(),'switching groups after clearing must keep the manual copy fallback');
        assert.equal(await manual.inputValue(),manualText);
        await session.close();console.log('Sum group switch preserves manual sharing fallback');
      }
      if(process.env.CHECK_SHARE_PAYLOAD){await context.close();return}
    }
    if(!process.env.CHECK_GENERATED_ANALYTICS&&!process.env.CHECK_DAILY_RECOMMENDATION_ONLY&&!process.env.CHECK_SHARE_BOARDS){
      for(const difficulty of ['easy','normal','hard','oni','kiwami']){
        const sender=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),p=await sender.newPage();
        await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        const url=new URL(gameUrl(origin,'path'));url.searchParams.set('difficulty',difficulty);
        await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
        const board=q=>q.locator('#board').evaluate(el=>({text:el.textContent,buttons:[...el.querySelectorAll('button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')])}));
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),levels=JSON.parse(fs.readFileSync('ops/path-five-fixtures.json','utf8'));
        const original=await board(p),puzzle=difficulty==='normal'?await p.evaluate(()=>generatePathPuzzle(2026,10,30)):levels[difficulty][(day+7*Math.floor(day/levels[difficulty].length))%levels[difficulty].length];
        async function finish(q){for(let i=1;i<puzzle.solution.length;i++){const next=puzzle.solution[i];await q.locator('#board button').nth(next).click();await q.waitForFunction(()=>!document.querySelector('#restart').disabled);if(puzzle.portal?.includes(next))i++}assert.match(await q.locator('#status').textContent(),/^クリア/)}
        await finish(p);await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
        const shared=new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));
        assert.equal(shared.searchParams.get('difficulty'),difficulty);assert.equal(shared.searchParams.get('version'),'2');assert.equal(shared.searchParams.get('date'),'2026-10-30');
        const recipient=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),q=await recipient.newPage();await q.clock.install({time:new Date('2026-10-31T03:00:00Z')});
        const local=new URL(gameUrl(origin,'path'));for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
        await q.goto(local.toString());await q.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
        assert.equal(await q.locator('#category').textContent(),'チャレンジ 2026-10-30');assert.deepEqual(await board(q),original,`${difficulty}: shared board`);
        await finish(q);await q.locator('#copy-result').click();await q.locator('#copy-feedback').waitFor({state:'visible'});assert.equal((await q.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1),shared.toString());
        await recipient.close();await sender.close();console.log(`path ${difficulty}: shared board, clear and reshare passed`);
      }
      if(process.env.CHECK_PATH_SHARE_LEVELS){await context.close();return}
    }
    if(!process.env.CHECK_GENERATED_ANALYTICS){
    if(!process.env.CHECK_LEGACY_RECOMMENDATION&&!process.env.CHECK_SHARE_BOARDS){
    for(const width of [375,1280])for(const [game,title] of [['circuit','くるくる回路'],['garden','かずの花壇']]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage();
      await p.goto(`${origin}/${process.env.SITE_DIR?'play-lights.html':'game.html?game=lights'}`);
      await solve(p,'lights');
      const section=p.locator('.next-games');
      assert(await section.isVisible());
      assert.equal(await section.locator('.next-games-links:not(.next-daily) a').count(),2);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await section.locator(`.next-games-links:not(.next-daily) a[data-game="${game}"]`).click();
      await p.waitForFunction(title=>document.querySelector('#title')?.textContent.includes(title),title);
      await session.close();console.log(`${width}px: normal lights result link to ${game} passed`);
    }
    for(const width of [375,1280]){
      const p=await browser.newPage({viewport:{width,height:800}});
      await p.goto(origin+'/index.html');
      await p.getByRole('link',{name:'このサイトについて'}).click();
      assert(await p.getByText('共有リンクから開く「チャレンジ」の途中経過は保存されず、ページを閉じると消えます。',{exact:false}).isVisible());
      assert(await p.getByText('トップの「今日のパズル」は、8作品それぞれについて、いずれかの難易度をクリアすると1作品として数えます。',{exact:false}).isVisible());
      assert(await p.getByText('チャレンジの結果はこの集計に含まれません。',{exact:false}).isVisible());
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.close();
    }
    for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage(),other=await session.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await p.goto(gameUrl(origin,'garden'));await solve(p,'garden');
      await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='sum' && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'));
      await other.goto(origin+'/index.html');
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-clear-v1-sum-2026-10-30','1'));
      await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='path' && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'));
      await other.evaluate(()=>localStorage.removeItem('kihamda-daily-clear-v1-sum-2026-10-30'));
      await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='sum' && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await session.close();console.log(`${width}px: recommendation refreshes after another tab changes completion`);
    }
    for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage(),other=await session.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await session.addInitScript(()=>{
        for(const game of ['swap','balance','circuit','lights','sum','path','sort'])
          localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
      });
      await p.goto(gameUrl(origin,'garden'));await solve(p,'garden');
      const notice=p.locator('.next-games [role=status]'),link=p.locator('.next-daily a');
      await notice.getByText('今日のパズルはすべてクリア済み！').waitFor();
      assert(!(await link.isVisible()));
      await other.goto(origin+'/index.html');
      await other.evaluate(()=>localStorage.removeItem('kihamda-daily-clear-v1-sum-2026-10-30'));
      await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='sum' && !document.querySelector('.next-daily').hidden);
      assert(!(await notice.isVisible()));
      await p.evaluate(()=>{
        indexedDB.databases=async()=>{throw Error('unavailable')};
        indexedDB.open=()=>{throw Error('unavailable')};
      });
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-clear-v1-path-2026-10-30','1'));
      // A storage event requires an actual value change.
      await other.evaluate(()=>localStorage.removeItem('kihamda-daily-clear-v1-path-2026-10-30'));
      await notice.getByText('未クリアのパズルを確認できませんでした。').waitFor();
      assert(await link.isVisible());
      assert.match(await link.textContent(),/ほかの今日のパズル/);
      assert.equal(await p.evaluate(()=>localStorage.getItem('kihamda-daily-clear-v1-swap-2026-10-30')),'1');
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await session.close();console.log(`${width}px: all-cleared, cross-tab update and unavailable storage passed`);
    }
    }
    if(!process.env.CHECK_SHARE_BOARDS) for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage(),other=await session.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await session.addInitScript(()=>{
        for(const game of ['circuit','lights','sum','path','sort']) localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
        localStorage.setItem('kihamda-daily-result-v1-swap-2026-10-30','0');
        localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-30','1');
      });
      await p.goto(gameUrl(origin,'garden'));await solve(p,'garden');
      const notice=p.locator('.next-games [role=status]'),link=p.locator('.next-daily a');
      await notice.getByText('今日のパズルはすべてクリア済み！').waitFor();
      await other.goto(origin+'/index.html');
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-30','broken'));
      await notice.getByText('未クリアのパズルを確認できませんでした。').waitFor();
      assert(await link.isVisible());
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-result-v1-balance-2026-10-30','1'));
      await notice.getByText('今日のパズルはすべてクリア済み！').waitFor();
      assert.equal(await p.evaluate(()=>localStorage.getItem('kihamda-daily-result-v1-swap-2026-10-30')),'0');
      await other.evaluate(()=>{
        localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:3}));
        localStorage.removeItem('kihamda-daily-clear-v1-lights-2026-10-30');
      });
      await notice.getByText('今日のパズルはすべてクリア済み！').waitFor();
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-lights','broken'));
      await notice.getByText('未クリアのパズルを確認できませんでした。').waitFor();
      await other.evaluate(()=>localStorage.setItem('kihamda-daily-lights',JSON.stringify({date:'2026-10-30',cells:Array(16).fill(false),moves:3})));
      await notice.getByText('今日のパズルはすべてクリア済み！').waitFor();
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await session.close();console.log(`${width}px: legacy results distinguish all-cleared from invalid data`);
    }
    if(!process.env.CHECK_LEGACY_RECOMMENDATION){
    for(const game of ['swap','balance','circuit','sort'])for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800},permissions:['clipboard-read','clipboard-write']}),p=await session.newPage();
      console.log(`${width}px: checking ${game} recommendation`);
      p.on('pageerror',error=>console.error(`${game}: ${error.stack}`));
      const sortDataRequests=[];p.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/sort-levels.json'))sortDataRequests.push(request.url())});
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await session.addInitScript(()=>localStorage.setItem('kihamda-daily-clear-v1-lights-2026-10-30','1'));
      const url=new URL(gameUrl(origin,game));if(['swap','balance','sort'].includes(game))url.searchParams.set('mode','daily');
      await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      const initialBoard=await p.locator('#board').innerHTML();
      if(process.env.SITE_DIR)assert.equal(sortDataRequests.length,0,`${game}: sort data must not be fetched at startup`);
      const cells=p.locator('#board > button');
      if(game==='swap'){
        const goal=await p.evaluate(()=>generateDailySwap('2026-10-30').goal);
        for(let i=0;i<9;i++){const values=(await cells.allTextContents()).map(Number);if(values[i]!==goal[i]){await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click();if((await p.locator('#status').textContent()).includes('クリア'))break}}
      }else if(game==='balance'){
        const order=await p.evaluate(()=>generateDailyBalance('2026-10-30'));await p.locator('.balance-mode').nth(1).click();for(const i of order)await p.locator('.balance-choice').nth(i).click();await p.locator('.balance-submit').click();
      }else if(game==='circuit'){
        const d=Math.floor(Date.UTC(2026,9,30)/86400000),fixtures=JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8')).normal,presses=fixtures[(d+73*Math.floor(d/256))%256].presses;
        for(let i=0;i<presses.length;i++)for(let j=0;j<presses[i];j++){if((await p.locator('#status').textContent()).startsWith('クリア'))break;await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else{
        const bottles=p.locator('#board>button:not(.sort-undo)'),moves=JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8')).normal;
        for(const [a,b] of moves){await bottles.nth(a).click();await bottles.nth(b).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }
      assert.match(await p.locator('#status').textContent(),/クリア|正解/);
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const shared=new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));
      assert.equal(shared.searchParams.get('date'),'2026-10-30');
      assert.equal(shared.searchParams.get('difficulty'),'normal');
      const recipient=await browser.newContext(),q=await recipient.newPage();
      await q.clock.install({time:new Date('2026-10-31T03:00:00Z')});
      const local=new URL(gameUrl(origin,game));for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
      await q.goto(local.toString());await q.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      assert.equal(await q.locator('#category').textContent(),'チャレンジ 2026-10-30');
      assert.equal(await q.locator('#board').innerHTML(),initialBoard,`${game}: shared board`);
      await recipient.close();
      const expected={swap:'balance',balance:'circuit',circuit:'garden',sort:'swap'}[game],titles={swap:'たし算スワップ',balance:'くらべて順番',circuit:'くるくる回路',garden:'かずの花壇',sort:'いろわけボトル'};
      await p.waitForFunction(expected=>document.querySelector('.next-daily a')?.dataset.game===expected && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'),expected,{timeout:10000});
      if(process.env.SITE_DIR)assert.equal(sortDataRequests.length,game==='sort'?0:1,`${game}: sort data loads only for recommendation`);
      assert(await p.getByText('日替わりパズルは明日も新しい問題で遊べるよ。').isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await p.locator('.next-daily a').click();await p.waitForFunction(title=>document.querySelector('#title')?.textContent.includes(title),titles[expected]);
      if(game==='circuit') await p.evaluate(()=>localStorage.removeItem('kihamda-daily-clear-v1-circuit-2026-10-30'));
      await p.goto(origin+'/index.html');await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 2 / 8 クリア'));
      assert(await p.getByRole('link',{name:new RegExp(titles[game]+'.*クリア済み')}).isVisible());
      if(game==='swap'){
        const announcement=p.locator('.daily-announcement');
        assert.equal(await announcement.getAttribute('role'),'status');
        assert.equal(await announcement.getAttribute('aria-atomic'),'true');
        const other=await session.newPage();await other.goto(origin+'/index.html');
        await other.evaluate(()=>localStorage.setItem('kihamda-daily-clear-v1-garden-2026-10-30','1'));
        await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 3 / 8 クリア'));
        assert.equal(await announcement.textContent(),await p.locator('.daily-summary').textContent());
        assert(await p.getByRole('link',{name:/かずの花壇.*クリア済み/}).isVisible());
        await other.close();
      }
      await session.close();console.log(`${width}px: ${game} clear, saved home summary and recommendation passed`);
    }
    if(process.env.CHECK_SHARE_BOARDS){await context.close();return}
    for(const game of ['garden','lights','sum','path'])for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage();
      const sortDataRequests=[];p.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/sort-levels.json'))sortDataRequests.push(request.url())});
      await session.addInitScript(game=>{
        const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        localStorage.setItem(`kihamda-daily-clear-v1-balance-${today}`,'1');
        if(game==='garden')Object.defineProperty(indexedDB,'databases',{value:()=>new Promise(()=>{})});
      },game);
      await p.goto(gameUrl(origin,game)+(game==='path'?(process.env.SITE_DIR?'?':'&')+'difficulty=easy':''));
      if(process.env.SITE_DIR)assert.equal(sortDataRequests.length,0,`${game}: sort data must not be fetched at startup`);
      await solve(p,game);
      const recommendation=p.locator('.next-daily a');
      const expected={garden:'sum',lights:'garden',sum:'path',path:'sort'}[game];
      await p.waitForFunction(expected=>document.querySelector('.next-daily a')?.dataset.game===expected && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'),expected,{timeout:10000});
      if(process.env.SITE_DIR)assert.equal(sortDataRequests.length,1,`${game}: sort data loads only for recommendation`);
      assert.match(await recommendation.textContent(),/おすすめの今日のパズル/);
      assert(await p.getByText('日替わりパズルは明日も新しい問題で遊べるよ。').isVisible());
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await recommendation.click();await p.waitForFunction(title=>document.querySelector('#title')?.textContent.includes(title),{garden:'ぴったり3枚',lights:'かずの花壇',sum:'道つなぎ',path:'いろわけボトル'}[game]);
      await p.goto(origin+'/index.html');
      await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.startsWith('今日 2 / 8 クリア'));
      assert(await p.getByRole('link',{name:{garden:/かずの花壇.*クリア済み/,lights:/ひかりのスイッチ.*クリア済み/,sum:/ぴったり3枚.*クリア済み/,path:/道つなぎ.*クリア済み/}[game]}).isVisible());
      await session.close();console.log(`${width}px: ${game} clear, saved home summary and recommendation passed${game==='garden'?' with stalled database listing':''}`);
    }
    }
      {
        const session=await browser.newContext(),p=await session.newPage();
        await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
        await p.goto(gameUrl(origin,'swap')+(process.env.SITE_DIR?'?':'&')+'mode=daily');
        const results=await p.evaluate(async()=>{
          const date=todayInTokyo(), games=['balance','circuit','lights','garden','sum','path','sort'];
          const puzzle=generateCircuitPuzzle(...date.split('-').map(Number)), mask=generateLegacyGarden(date);
          const garden=Array.from({length:16},(_,i)=>Boolean(mask&(1<<i)));
          const initial=generateDailySortPuzzle(...date.split('-').map(Number));
          const queue=[[initial,[]]],seen=new Set([JSON.stringify(initial)]);let solution;
          for(let i=0;i<queue.length;i++){
            const [tubes,actions]=queue[i];
            if(tubes.every(t=>!t.length||t.length===3&&t.every(c=>c===t[0]))){solution=actions;break}
            for(let from=0;from<4;from++)for(let to=0;to<4;to++){
              if(from===to||!tubes[from].length||tubes[to].length===3||tubes[to].length&&tubes[to].at(-1)!==tubes[from].at(-1))continue;
              const next=tubes.map(t=>[...t]);next[to].push(next[from].pop());const key=JSON.stringify(next);
              if(!seen.has(key)){seen.add(key);queue.push([next,[...actions,[from,to]]])}
            }
          }
          const fixtures={
            circuit:[{date,turns:puzzle.turns,moves:0},{date,turns:Array(9).fill(0),moves:9}],
            lights:[{date,cells:[true,...Array(15).fill(false)],moves:1},{date,cells:Array(16).fill(false),moves:1}],
            garden:[{date,cells:garden.map((v,i)=>i===0?!v:v),moves:1},{date,cells:garden,moves:16}],
            sort:[{date,actions:[]},{date,actions:solution}]
          };
          const sumPuzzle=generateSumPuzzle(...date.split('-').map(Number));
          let selection;
          for(let a=0;a<9;a++)for(let b=a+1;b<9;b++)for(let c=b+1;c<9;c++)
            if(sumPuzzle.values[a]+sumPuzzle.values[b]+sumPuzzle.values[c]===sumPuzzle.target) selection=[a,b,c];
          const homeFixtures={
            swap:{date,values:generateDailySwap(date).goal,moves:9},
            balance:{date,pairs:[],answer:generateDailyBalance(date),count:0,finished:true},
            sum:{date,cells:Array.from({length:9},(_,i)=>selection.includes(i)),moves:3},
            path:{date,route:generatePathPuzzle(...date.split('-').map(Number)).solution,moves:15}
          };
          const db=await openDailyDatabase();
          const write=(key,value)=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');if(value===undefined)tx.objectStore('games').delete(key);else tx.objectStore('games').put(value,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
          const read=key=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readonly'),req=tx.objectStore('games').get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
          const results=[];
          for(const [game,[active,solved]] of Object.entries(fixtures)){
            localStorage.clear();for(const other of games.filter(item=>item!==game))localStorage.setItem(`kihamda-daily-${other}-invalid`,'invalid');
            const check=async records=>{await write(game,records);const result=await findUntouchedDaily();return {result,preserved:JSON.stringify(await read(game))===JSON.stringify(records)}};
            results.push({game,active:await check([active]),solved:await check([solved]),invalid:await check([{...active,date:'invalid'}]),duplicate:await check([active,active])});
            await write(game,undefined);
          }
          db.close();return {results,solved:!!solution,fixtures:{...homeFixtures,...Object.fromEntries(Object.entries(fixtures).map(([game,records])=>[game,records[1]]))}};
        });
        assert(results.solved);
        for(const {game,active,solved,invalid,duplicate} of results.results){
          assert.equal(active.result,game,`${game} legacy IndexedDB unfinished`);
          for(const value of [solved,invalid,duplicate])assert.notEqual(value.result,game,`${game} legacy IndexedDB cleared or invalid`);
          for(const value of [active,solved,invalid,duplicate])assert(value.preserved,`${game} legacy IndexedDB unchanged`);
        }
        for(const source of ['localStorage','indexedDB']) {
          const classification=await p.evaluate(async({source,fixtures})=>{
            localStorage.clear();
            const db=await openDailyDatabase();
            const write=(key,value)=>new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');if(value===undefined)tx.objectStore('games').delete(key);else tx.objectStore('games').put(value,key);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
            for(const [game,record] of Object.entries(fixtures)) {
              if(source==='localStorage') localStorage.setItem(`kihamda-daily-${game}`,JSON.stringify(record));
              else await write(game,[record]);
            }
            const before=JSON.stringify(fixtures), all=await findUntouchedDaily();
            const invalid={...fixtures.lights,date:'invalid'};
            if(source==='localStorage') localStorage.setItem('kihamda-daily-lights',JSON.stringify(invalid));
            else await write('lights',[invalid]);
            const broken=await findUntouchedDaily();
            if(source==='localStorage') localStorage.setItem('kihamda-daily-lights',JSON.stringify(fixtures.lights));
            else await write('lights',[fixtures.lights]);
            // A conflicting invalid source must not be silently treated as a clear.
            if(source==='localStorage') await write('lights',[invalid]);
            else localStorage.setItem('kihamda-daily-lights',JSON.stringify(invalid));
            const conflict=await findUntouchedDaily();
            if(source==='localStorage') await write('lights',undefined);
            else localStorage.removeItem('kihamda-daily-lights');
            const after=source==='localStorage'
              ? Object.fromEntries(Object.keys(fixtures).map(game=>[game,JSON.parse(localStorage.getItem(`kihamda-daily-${game}`))]))
              : Object.fromEntries(await Promise.all(Object.keys(fixtures).map(game=>new Promise((resolve,reject)=>{const req=db.transaction('games','readonly').objectStore('games').get(game);req.onsuccess=()=>resolve([game,req.result[0]]);req.onerror=()=>reject(req.error)}))));
            for(const game of Object.keys(fixtures)) if(source==='indexedDB') await write(game,undefined);
            db.close();return {all,broken,conflict,preserved:JSON.stringify(after)===before};
          },{source,fixtures:results.fixtures});
          assert.equal(classification.all,'all-cleared',`${source}: legacy boards count as cleared`);
          assert.equal(classification.broken,null,`${source}: malformed board is unknown`);
          assert.equal(classification.conflict,null,`${source}: conflicting malformed source is unknown`);
          assert(classification.preserved,`${source}: legacy boards remain unchanged`);
        }
        for(const source of ['localStorage','indexedDB']) {
          await p.evaluate(async({source,fixtures})=>{
            localStorage.clear();
            localStorage.setItem('kihamda-daily-clear-v1-swap-2026-10-29','1');
            if(source==='localStorage') for(const [game,record] of Object.entries(fixtures)) localStorage.setItem(`kihamda-daily-${game}`,JSON.stringify(record));
            else {
              const db=await openDailyDatabase();
              await new Promise((resolve,reject)=>{const tx=db.transaction('games','readwrite');for(const [game,record] of Object.entries(fixtures))tx.objectStore('games').put([record],game);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
              db.close();
            }
          },{source,fixtures:results.fixtures});
          await p.goto(origin+'/index.html');
          await p.waitForFunction(()=>document.querySelector('.daily-summary').textContent.includes('今日 8 / 8 クリア　連続クリア 2日'));
          for(const title of ['たし算スワップ','くらべて順番','くるくる回路','ひかりのスイッチ','かずの花壇','ぴったり3枚','まいにち道つなぎ','いろわけボトル']) assert(await p.getByRole('link',{name:new RegExp(title+'.*クリア済み')}).isVisible());
          assert.deepEqual(await p.evaluate(async({source,fixtures})=>{
            if(source==='localStorage')return Object.fromEntries(Object.keys(fixtures).map(game=>[game,JSON.parse(localStorage.getItem(`kihamda-daily-${game}`))]));
            const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('kihamda-games-daily');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
            const entries=await Promise.all(Object.keys(fixtures).map(game=>new Promise((resolve,reject)=>{const req=db.transaction('games','readonly').objectStore('games').get(game);req.onsuccess=()=>resolve([game,req.result[0]]);req.onerror=()=>reject(req.error)})));
            db.close();return Object.fromEntries(entries);
          },{source,fixtures:results.fixtures}),results.fixtures,`${source}: legacy records preserved`);
          if(source==='localStorage') await p.goto(gameUrl(origin,'swap')+(process.env.SITE_DIR?'?':'&')+'mode=daily');
        }
        await session.close();console.log('Legacy recommendation and home summary preserve saved records');
      }
      if(process.env.CHECK_LEGACY_RECOMMENDATION){await context.close();return}
      if(process.env.SITE_DIR){
        for(const remaining of ['swap','balance']){
          const session=await browser.newContext(),p=await session.newPage(),requests=[];
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(remaining=>{
            for(const game of ['swap','balance','circuit','lights','garden','sum','sort'])
              if(game!==remaining)localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          },remaining);
          p.on('request',request=>{if(/\/(daily-recovery\.js|(?:garden|sum|path|sort)-levels\.json)$/.test(new URL(request.url()).pathname))requests.push(request.url())});
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');await solve(p,'path');
          await p.waitForFunction(game=>document.querySelector('.next-daily a')?.dataset.game===game,remaining);
          assert.deepEqual(requests,[],`${remaining} alone needs no recovery assets`);
          await session.close();console.log(`fixed recommendation: ${remaining} skips recovery assets`);
        }
        {
          const session=await browser.newContext(),p=await session.newPage(),requests=[];
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>{
            for(const game of ['swap','balance','circuit','lights','garden','sum','sort'])
              localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          });
          p.on('request',request=>{if(/\/(daily-recovery\.js|(?:garden|sum|path|sort)-levels\.json)$/.test(new URL(request.url()).pathname))requests.push(request.url())});
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');await solve(p,'path');
          assert.equal(await p.evaluate(()=>findUntouchedDaily()),'all-cleared');
          assert.deepEqual(requests,[],'all other daily games cleared: recommendation needs no recovery assets');
          await session.close();console.log('fixed recommendation: all cleared skips recovery assets');
        }
        {
          const session=await browser.newContext(),p=await session.newPage(),requests=[];
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>{
            for(const game of ['swap','balance','circuit','lights','garden','sort'])
              localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          });
          p.on('request',request=>{const name=new URL(request.url()).pathname.split('/').pop();if(/^(daily-recovery\.js|(garden|sum|path|sort)-levels\.json)$/.test(name))requests.push(name)});
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');await solve(p,'path');
          await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='sum');
          assert.deepEqual(requests,['sum-levels.json'],'sum uses the already loaded recovery module and needs only its problem data');
          await session.close();console.log('fixed recommendation: only remaining candidate data is loaded');
        }
        {
          const session=await browser.newContext(),p=await session.newPage(),requests=[];
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>{
            for(const game of ['balance','circuit','lights','garden','path','sort'])
              localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          });
          p.on('request',request=>{const name=new URL(request.url()).pathname.split('/').pop();if(/^(daily-recovery\.js|sum-levels\.json)$/.test(name))requests.push(name)});
          await p.goto(gameUrl(origin,'swap')+'?mode=daily');
          assert.equal(await p.evaluate(()=>findUntouchedDaily()),'sum');
          assert.deepEqual(requests.sort(),['daily-recovery.js','sum-levels.json'],'sum loads its missing recovery module and problem data');
          await session.close();console.log('fixed recommendation: missing sum recovery is loaded');
        }
        {
          const session=await browser.newContext(),p=await session.newPage();
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>{
            for(const game of ['balance','circuit','lights','garden','path'])
              localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          });
          let releaseRecovery;const gate=new Promise(resolve=>{releaseRecovery=resolve});
          await p.route('**/daily-recovery.js',async route=>{await gate;await route.continue()});
          await p.goto(gameUrl(origin,'swap')+'?mode=daily');
          const sumRequest=p.waitForRequest('**/sum-levels.json',{timeout:5000});
          const sortRequest=p.waitForRequest('**/sort-levels.json',{timeout:5000});
          const recommendation=p.evaluate(()=>findUntouchedDaily());
          try{await Promise.all([sumRequest,sortRequest])}finally{releaseRecovery()}
          assert.equal(await recommendation,'sum');
          await session.close();console.log('fixed recommendation: recovery and candidate data load in parallel');
        }
        {
          const session=await browser.newContext(),p=await session.newPage();let requests=0;
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>{
            for(const game of ['swap','balance','circuit','lights','garden','sort'])
              localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1');
          });
          await p.route('**/sum-levels.json',route=>++requests===1?route.fulfill({status:503,body:'unavailable'}):route.continue());
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');
          await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
          assert.equal(await p.evaluate(()=>findUntouchedDaily()),null);
          assert.equal(await p.evaluate(()=>findUntouchedDaily()),'sum');
          assert.equal(requests,2,'failed candidate data is retried');
          await session.close();console.log('fixed recommendation: candidate data retries after failure');
        }
        for(const retry of [false,true]){
          const session=await browser.newContext(),p=await session.newPage();let requests=0;
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await p.route('**/sort-levels.json',route=>{requests++;return retry&&requests===1?route.fulfill({status:503,body:'unavailable'}):route.continue()});
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');
          const first=await p.evaluate(()=>Promise.all([findUntouchedDaily(),findUntouchedDaily(),findUntouchedDaily()]));
          assert.deepEqual(first,retry?[null,null,null]:['sort','sort','sort']);
          assert.equal(requests,1,'concurrent lookups share one sort data request');
          if(retry){assert.equal(await p.evaluate(()=>findUntouchedDaily()),'sort');assert.equal(requests,2,'failed sort data request can be retried')}
          await session.close();console.log(`fixed recommendation: concurrent sort loading${retry?' and retry':''} passed`);
        }
        {
          const session=await browser.newContext(),p=await session.newPage();let requests=0;
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          await session.addInitScript(()=>localStorage.setItem('kihamda-daily-clear-v1-sort-2026-10-30','1'));
          await p.route('**/sort-levels.json',route=>{requests++;return route.abort()});
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');await solve(p,'path');
          await p.waitForFunction(()=>document.querySelector('.next-daily a')?.dataset.game==='swap' && document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'));
          assert.equal(requests,0,'a cleared sort puzzle does not require sort data');
          await session.close();console.log('fixed recommendation: cleared sort skips sort data');
        }
        for(const state of ['untouched','progress','cleared','sort-failure','recovery-failure']){
          const session=await browser.newContext(),p=await session.newPage();
          await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
          if(state==='progress'||state==='cleared'){
            await p.goto(gameUrl(origin,'sort')+'?mode=daily');
            await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
            const bottles=p.locator('#board>button:not(.sort-undo)'),moves=JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8')).normal;
            for(const [a,b] of state==='progress'?moves.slice(0,1):moves){await bottles.nth(a).click();await bottles.nth(b).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
            if(state==='cleared')assert.match(await p.locator('#status').textContent(),/クリア/);
          }
          if(state.endsWith('-failure'))await p.route(state==='sort-failure'?'**/sort-levels.json':'**/daily-recovery.js',route=>route.fulfill({status:503,body:'unavailable'}));
          await p.goto(gameUrl(origin,'path')+'?difficulty=easy');await solve(p,'path');
          if(state.endsWith('-failure')){
            assert.equal(await p.evaluate(()=>findUntouchedDaily()),null,`${state}: lookup fails safely`);
            await p.waitForFunction(()=>document.querySelector('.next-daily a')?.textContent.includes('ほかの今日のパズル'));
            assert.equal(await p.locator('.next-daily a').getAttribute('data-game'),'sort');
          }else{
            const expected=state==='cleared'?'swap':'sort';
            await p.waitForFunction(expected=>document.querySelector('.next-daily a')?.dataset.game===expected&&document.querySelector('.next-daily a').textContent.includes('おすすめの今日のパズル'),expected,{timeout:10000});
          }
          await session.close();console.log(`fixed recommendation: sort ${state} passed`);
        }
      }
      if(process.env.CHECK_DAILY_RECOMMENDATION_ONLY){await context.close();return}
    }
    if(process.env.CHECK_GENERATED_ANALYTICS){
      const measurementId='G-'+'1'.repeat(10),requests=[];
      await context.route('**/*',async route=>{
        const url=route.request().url();
        if(url.startsWith(origin+'/'))return route.continue();
        requests.push(url);
        if(url===`https://www.googletagmanager.com/gtag/js?id=${measurementId}`)return route.fulfill({status:200,contentType:'application/javascript',body:''});
        return route.abort();
      });
      const games=['three','number','dodge','timing','series','shift','sort','path','sum','mirror','swap','balance','code','recall','memory','slide','circuit','garden','lights','order'];
      const entries=['/index.html',...games.map(game=>`/play-${game}.html`),`/kg-releases/${'a'.repeat(40)}/game.html?game=garden`];
      for(const entry of entries){
        const before=requests.length;
        await page.goto(origin+entry,{waitUntil:'networkidle'});
        assert.deepEqual(requests.slice(before),[`https://www.googletagmanager.com/gtag/js?id=${measurementId}`],`${entry}: only the intercepted tag may be requested`);
        const queue=await page.evaluate(()=>Array.from(window.dataLayer||[],entry=>Array.from(entry)));
        assert.equal(queue[0][0],'js',`${entry}: tag initialization`);
        assert.deepEqual(queue[1],['config',measurementId],`${entry}: tag configuration`);
      }
      await page.goto(origin+'/play-garden.html');await solve(page,'garden');
      const events=await page.evaluate(()=>Array.from(window.dataLayer,entry=>Array.from(entry)).filter(entry=>entry[0]==='event'));
      assert.deepEqual(events,[['event','game_start',{game_id:'garden',mode:'daily'}],['event','game_clear',{game_id:'garden',mode:'daily'}],['event','daily_clear',{game_id:'garden'}]]);
      assert(requests.every(url=>url===`https://www.googletagmanager.com/gtag/js?id=${measurementId}`));
      await context.close();console.log('Generated analytics tag: all entries, intercepted request and event queue passed');return;
    }
    await page.clock.install({time:new Date('2026-10-27T03:00:00Z')});
    for(const game of ['lights','garden']){
      console.log(`${game}: checking copy and challenge`);
      await page.goto(gameUrl(origin,game));
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const original=await page.evaluate(()=>({cells:[...document.querySelectorAll('#board button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')]),clues:[...document.querySelectorAll('.garden-clue')].map(e=>e.textContent)}));
      assert(await page.locator('#copy-result').isHidden());await solve(page,game);assert(await page.locator('#copy-result').isVisible());
      await page.locator('#copy-result').click();await page.locator('#copy-feedback').waitFor({state:'visible'});assert.equal(await page.locator('#copy-feedback').textContent(),'結果をコピーしたよ');
      const text=await page.evaluate(()=>navigator.clipboard.readText());
      assert.equal(await page.evaluate(()=>shareProgressGrid('0回で正解')), '進捗（🟩 = 1回）\n⬜⬜⬜⬜⬜');
      const capped=await page.evaluate(()=>shareProgressGrid('40手')); assert(capped.includes('25マスまで表示')); assert.equal([...capped.split('\n').slice(1).join('')].filter(cell=>cell==='🟩').length,25);
      assert.match(text,/#\d+ 2026-10-27 \d+手\r?\n進捗（🟩 = 1手）\r?\n(?:[🟩⬜]+\r?\n)+#KihamdaGames\r?\n同じ問題に挑戦\r?\nhttps:\/\/game\.kihamda\.net\/play-/);
      const count=Number(text.match(/(\d+)手/)[1]); const grid=text.split('\n').slice(2,-2).join(''); assert.equal([...grid].filter(cell=>cell==='🟩').length,Math.min(count,25));
      assert.equal(new URL(await page.locator('#share-x').getAttribute('href')).searchParams.get('text'),text.replace(/\r\n/g,'\n'));
      assert(text.endsWith(`play-${game}.html${game==='lights'?'?mode=daily&difficulty=normal&version=2&date=2026-10-27':'?difficulty=normal&version=2&date=2026-10-27'}`));
      const recipient=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),challenge=await recipient.newPage();
      await challenge.clock.install({time:new Date('2026-10-28T03:00:00Z')});
      const shared=new URL(text.split('\n').at(-1)),local=new URL(gameUrl(origin,game));
      for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
      await challenge.goto(local.toString());
      await challenge.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const received=await challenge.evaluate(()=>({cells:[...document.querySelectorAll('#board button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')]),clues:[...document.querySelectorAll('.garden-clue')].map(e=>e.textContent)}));
      assert.deepEqual(received,original,`${game}: shared challenge must reproduce the original board on the next day`);
      assert((await challenge.locator('#category').textContent()).includes('2026-10-27'));
      await solve(challenge,game);await challenge.locator('#copy-result').click();await challenge.locator('#copy-feedback').waitFor({state:'visible'});
      const reshared=await challenge.evaluate(()=>navigator.clipboard.readText());
      assert.match(reshared,/#\d+ 2026-10-27 \d+手\r?\n進捗（🟩 = 1手）/);
      assert.equal(reshared.split('\n').at(-1),shared.toString(),`${game}: resharing must retain the challenge URL`);
      const today=challenge.locator('.next-daily a');
      assert.match(await today.textContent(),/今日のパズルを遊ぶ/);
      await today.click();await challenge.waitForFunction(()=>document.querySelector('#category').textContent==='今日のパズル 2026-10-28');
      assert.equal(new URL(challenge.url()).searchParams.has('date'),false);
      await recipient.close();
      await page.reload();if(['garden','lights'].includes(game))await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);assert(await page.locator('#copy-result').isVisible());
      await page.locator('#restart').click();if(['garden','lights'].includes(game))await page.waitForFunction(()=>!document.querySelector('#restart').disabled);assert(await page.locator('#copy-result').isHidden());assert(await page.locator('#copy-feedback').isHidden());
      console.log(`${game}: copy, challenge, reload and restart passed`);
    }
    await context.close();
    for(const game of ['swap','balance'])for(const width of [375,1280]){
      const session=await browser.newContext({viewport:{width,height:800}}),p=await session.newPage();
      await p.clock.install({time:new Date('2026-10-31T03:00:00Z')});
      const url=new URL(gameUrl(origin,game));
      for(const [key,value] of Object.entries({mode:'daily',difficulty:'normal',version:'1',date:'2026-10-30'}))url.searchParams.set(key,value);
      await p.goto(url.toString());
      if(game==='swap'){
        const cells=p.locator('#board > button'),goal=await p.evaluate(()=>generateDailySwap('2026-10-30').goal);
        for(let i=0;i<9;i++){const values=(await cells.allTextContents()).map(Number);if(values[i]!==goal[i]){await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click();if((await p.locator('#status').textContent()).includes('クリア'))break}}
      }else{
        const order=await p.evaluate(()=>generateDailyBalance('2026-10-30'));await p.locator('.balance-mode').nth(1).click();for(const i of order)await p.locator('.balance-choice').nth(i).click();await p.locator('.balance-submit').click();
      }
      const today=p.locator('.next-daily a');await today.waitFor({state:'visible'});
      assert.match(await today.textContent(),/今日のパズルを遊ぶ/);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await today.click();await p.waitForFunction(()=>document.querySelector('#category').textContent==='今日のパズル 2026-10-31');
      assert.equal(new URL(p.url()).searchParams.has('date'),false);
      await session.close();
    }
    // A cleared daily board updates its recommendation when the date changes.
    for(const game of ['swap','balance'])for(const width of [375,1280]){
      const session=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width,height:800}}),p=await session.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      await session.addInitScript(()=>{for(const game of ['swap','balance','circuit','lights','garden','sum','path','sort'])localStorage.setItem(`kihamda-daily-clear-v1-${game}-2026-10-30`,'1')});
      const url=new URL(gameUrl(origin,game));url.searchParams.set('mode','daily');
      await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      if(game==='swap'){
        const cells=p.locator('#board > button'),goal=await p.evaluate(()=>generateDailySwap('2026-10-30').goal);
        for(let i=0;i<9;i++){const values=(await cells.allTextContents()).map(Number);if(values[i]!==goal[i]){await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click();if((await p.locator('#status').textContent()).includes('クリア'))break}}
      }else{
        const order=await p.evaluate(()=>generateDailyBalance('2026-10-30'));await p.locator('.balance-mode').nth(1).click();for(const i of order)await p.locator('.balance-choice').nth(i).click();await p.locator('.balance-submit').click();
      }
      await p.getByText('今日のパズルはすべてクリア済み！').waitFor();
      await p.clock.setFixedTime(new Date('2026-10-31T03:00:00Z'));
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      const today=p.locator('.next-daily a');await today.waitFor({state:'visible'});
      assert.match(await today.textContent(),/今日のパズルを遊ぶ/);
      assert.equal(await today.getAttribute('data-game'),game);
      assert(await p.getByText('今日のパズルはすべてクリア済み！').isHidden());
      assert(await p.getByText('日替わりパズルは明日も新しい問題で遊べるよ。').isHidden());
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      assert.equal(new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1)).searchParams.get('date'),'2026-10-30');
      await today.click();await p.waitForFunction(()=>document.querySelector('#category').textContent==='今日のパズル 2026-10-31');
      await session.close();console.log(`${game} ${width}px: cleared result updates across midnight`);
    }
    // A daily board left open across midnight still shares its original date.
    for(const width of [375,1280])for(const startedBeforeMidnight of [false,true]){
      const session=await browser.newContext({permissions:['clipboard-read','clipboard-write'],viewport:{width,height:800}}),p=await session.newPage();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,'swap'));url.searchParams.set('mode','daily');
      await p.goto(url.toString());
      const cells=p.locator('#board > button'),goal=await p.evaluate(()=>generateDailySwap('2026-10-30').goal);
      if(startedBeforeMidnight){const values=(await cells.allTextContents()).map(Number),i=values.findIndex((value,index)=>value!==goal[index]);await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click()}
      await p.clock.setFixedTime(new Date('2026-10-31T03:00:00Z'));
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      for(let i=0;i<9;i++){const values=(await cells.allTextContents()).map(Number);if(values[i]!==goal[i]){await cells.nth(i).click();await cells.nth(values.indexOf(goal[i])).click();if((await p.locator('#status').textContent()).includes('クリア'))break}}
      assert.match(await p.locator('#status').textContent(),/^クリア/);
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const text=await p.evaluate(()=>navigator.clipboard.readText());
      assert.match(text,/ふつう #\d+ 2026-10-30 \d+回でクリア\r?\n進捗（🟩 = 1回）/);
      assert.equal(new URL(text.split('\n').at(-1)).searchParams.get('date'),'2026-10-30');
      assert.equal(await p.evaluate(()=>localStorage.getItem('kihamda-daily-clear-v1-swap-2026-10-31')),null);
      const events=await p.evaluate(()=>window.events.filter(event=>['game_start','game_clear','daily_clear'].includes(event[1])));
      assert.deepEqual(events,[['event','game_start',{game_id:'swap',mode:startedBeforeMidnight?'daily':'challenge'}],['event','game_clear',{game_id:'swap',mode:startedBeforeMidnight?'daily':'challenge'}]]);
      const today=p.locator('.next-daily a');await today.waitFor({state:'visible'});
      assert.match(await today.textContent(),/今日のパズルを遊ぶ/);
      assert(await p.getByText('日替わりパズルは明日も新しい問題で遊べるよ。').isHidden());
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await today.click();await p.waitForFunction(()=>document.querySelector('#category').textContent==='今日のパズル 2026-10-31');
      assert.equal(new URL(p.url()).searchParams.has('date'),false);
      await session.close();
    }
    // Open the copied result in a fresh session on the following day.
    for(const [game,difficulty] of [['circuit','normal'],['path','easy'],...['easy','normal','hard','oni','kiwami'].map(mode=>['sum',mode]),...['easy','normal','hard','oni','kiwami'].map(mode=>['sort',mode])]){
      const sender=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),p=await sender.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,game));
      if(game==='sort')url.searchParams.set('mode','daily');
      url.searchParams.set('difficulty',difficulty);
      await p.goto(url.toString());
      await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      const board=page=>page.locator('#board').evaluate(el=>({text:el.textContent,buttons:[...el.querySelectorAll('button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')])}));
      const original=await board(p);
      async function solveShared(p){
      const cells=p.locator('#board button');
      if(game==='circuit'){
        const d=Math.floor(Date.UTC(2026,9,30)/86400000),fixtures=JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8')).normal;
        const presses=fixtures[(d+73*Math.floor(d/256))%256].presses;
        for(let i=0;i<presses.length;i++)for(let j=0;j<presses[i];j++){if((await p.locator('#status').textContent()).startsWith('クリア'))break;await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else if(game==='path'){
        const steps=await p.evaluate(()=>{const puzzle=generateFivePath('easy','2026-10-30'),size=puzzle.size;function solve(steps){const state=validPathSteps(puzzle,steps);if(!state)return null;const last=state.trail.at(-1);if(last===puzzle.goal)return steps;for(const next of [last-size,last+size,...(last%size?[last-1]:[]),...(last%size<size-1?[last+1]:[])]){if(next<0||next>=size*size)continue;const result=solve([...steps,[next]]);if(result)return result}return null}return solve([])});
        assert(steps);for(const [i] of steps){await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else if(game==='sum'){
        const puzzle=await p.evaluate(mode=>generateFiveSum(mode,'2026-10-30'),difficulty);
        const day=Math.floor(Date.UTC(2026,9,30)/86400000),index=(day+7*Math.floor(day/100))%100;
        let groups;
        if(difficulty==='normal'){
          const {values,target}=puzzle;
          for(let a=0;a<values.length&&!groups;a++)for(let b=a+1;b<values.length&&!groups;b++)for(let c=b+1;c<values.length;c++)if(values[a]+values[b]+values[c]===target){groups=[[values[a],values[b],values[c]]];break}
        }else{
          const solution=JSON.parse(fs.readFileSync('ops/sum-five-fixtures.json','utf8'))[difficulty][index].solution;
          groups=Array.isArray(solution[0])?solution:[solution];
        }
        assert(groups);for(let g=0;g<groups.length;g++){if(g)await p.locator('.sum-groups button').nth(g).click();for(const value of groups[g]){await cells.nth(puzzle.values.indexOf(value)).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}}
      }else{
        const buttons=p.locator('#board>button:not(.sort-undo)'),moves=JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8'))[difficulty];
        for(const [a,b] of moves){await buttons.nth(a).click();await buttons.nth(b).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }
      }
      await solveShared(p);
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const shared=new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));
      assert.equal(shared.searchParams.get('date'),'2026-10-30');
      assert.equal(shared.searchParams.get('difficulty'),difficulty);
      if(['path','sum'].includes(game)){
        await p.clock.setFixedTime(new Date('2026-10-31T03:00:00Z'));
        await p.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('denied')}}})});
        await p.locator('#copy-result').click();
        const manual=p.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});
        await manual.waitFor({state:'visible'});
        assert.equal((await manual.inputValue()).split('\n').at(-1),shared.toString(),`${game}: yesterday's result remains available for manual copying`);
      }
      const recipient=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),challenge=await recipient.newPage();
      await challenge.clock.install({time:new Date('2026-10-31T03:00:00Z')});
      const local=new URL(gameUrl(origin,game));for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
      await challenge.goto(local.toString());await challenge.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      assert.deepEqual(await board(challenge),original,`${game}: copied URL must reproduce the original board on the next day`);
      assert.equal(await challenge.locator('#category').textContent(),'チャレンジ 2026-10-30');
      await solveShared(challenge);
      await challenge.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await challenge.locator('#copy-result').click();await challenge.locator('#copy-feedback').waitFor({state:'visible'});
      const reshared=await challenge.evaluate(()=>navigator.clipboard.readText());
      assert.match(reshared,/#\d+ 2026-10-30 \d+手\r?\n進捗（🟩 = 1手）/,`${game}: challenge result includes number and progress`);
      assert.equal(reshared.split('\n').at(-1),shared.toString(),`${game}: resharing retains the challenge URL`);
      await challenge.locator('.next-daily a').click();
      await challenge.waitForFunction(()=>document.querySelector('#category').textContent==='今日のパズル 2026-10-31');
      assert.equal(new URL(challenge.url()).searchParams.has('date'),false);
      await recipient.close();await sender.close();
      console.log(`${game} ${difficulty}: challenge sharing passed`);
    }
    for(const game of ['circuit','lights','garden','sort']) {
      const sender=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),p=await sender.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,game));if(game==='sort')url.searchParams.set('mode','daily');url.searchParams.set('difficulty','legacy');url.searchParams.set('version','1');
      await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      const board=page=>page.locator('#board').evaluate(el=>({text:el.textContent,buttons:[...el.querySelectorAll('button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')])}));
      const original=await board(p);
      async function finish(page){
        const cells=page.locator('#board > button');
        let moves;
        if(game==='circuit')moves=(await page.evaluate(()=>generateCircuitPuzzle(2026,10,30).turns)).flatMap((n,i)=>Array((4-n)%4).fill([i]));
        else if(game==='garden'){const mask=await page.evaluate(()=>generateLegacyGarden('2026-10-30'));moves=Array.from({length:16},(_,i)=>i).filter(i=>(mask>>i)&1).map(i=>[i]);}
        else if(game==='lights'){await solve(page,game);return;}
        else moves=await page.evaluate(()=>{const initial=generateDailySortPuzzle(2026,10,30),queue=[[initial,[]]],seen=new Set([JSON.stringify(initial)]);for(let k=0;k<queue.length;k++){const [state,path]=queue[k];if(state.every(t=>!t.length||(t.length===3&&t.every(x=>x===t[0]))))return path;for(let a=0;a<4;a++)for(let b=0;b<4;b++){if(a===b||!state[a].length||state[b].length===3||(state[b].length&&state[b].at(-1)!==state[a].at(-1)))continue;const next=state.map(t=>[...t]);next[b].push(next[a].pop());const key=JSON.stringify(next);if(!seen.has(key)){seen.add(key);queue.push([next,[...path,[a,b]]])}}}return null});
        assert(moves,game);for(const move of moves){if((await page.locator('#status').textContent()).startsWith('クリア'))break;for(const i of move)await cells.nth(i).click()}
      }
      await finish(p);assert.match(await p.locator('#status').textContent(),/^クリア/);await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const shared=new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));assert.equal(shared.searchParams.get('date'),'2026-10-30');
      const recipient=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),q=await recipient.newPage();await q.clock.install({time:new Date('2026-10-31T03:00:00Z')});
      const local=new URL(gameUrl(origin,game));for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);await q.goto(local.toString());await q.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      assert.equal(await q.locator('#category').textContent(),'チャレンジ 2026-10-30');assert.deepEqual(await board(q),original,`${game}: legacy challenge reproduces original`);assert.match(await q.locator('#record').textContent(),/保存されません/);
      const before=await q.evaluate(()=>JSON.stringify({...localStorage}));await finish(q);assert.match(await q.locator('#status').textContent(),/^クリア/);await q.locator('#copy-result').click();await q.locator('#copy-feedback').waitFor({state:'visible'});assert.equal((await q.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1),shared.toString());assert.equal(await q.evaluate(()=>JSON.stringify({...localStorage})),before);
      for(const date of ['2026-02-30','2026-11-01']){local.searchParams.set('date',date);await q.goto(local.toString());assert.match(await q.locator('#title').textContent(),/開けない/)}
      await recipient.close();await sender.close();
      console.log(`${game}: legacy challenge sharing passed`);
    }
    const denied=await browser.newContext();await denied.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('denied'))}}));const p=await denied.newPage();
    await p.goto(gameUrl(origin,'garden'));await solve(p,'garden');await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});assert.equal(await p.locator('#copy-feedback').textContent(),'コピーできなかったよ');
    const manual=p.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});assert(await manual.isVisible());assert((await manual.inputValue()).includes('https://game.kihamda.net/play-garden.html'));assert(await manual.evaluate(el=>document.activeElement===el&&el.selectionStart===0&&el.selectionEnd===el.value.length));
    for(const width of [375,1280]){await p.setViewportSize({width,height:800});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const rect=await manual.boundingBox();assert(rect&&rect.x>=0&&rect.x+rect.width<=width)}
    await p.locator('#restart').click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled);assert(await manual.isHidden());await denied.close();
    console.log('Denied clipboard: manual copy and restart passed');
    const noDatabase=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
    await noDatabase.addInitScript(()=>{indexedDB.open=()=>{throw new Error('database unavailable')}});
    const temporaryLights=await noDatabase.newPage();
    await temporaryLights.clock.install({time:new Date('2026-10-30T03:00:00Z')});
    await temporaryLights.goto(gameUrl(origin,'lights'));
    await temporaryLights.waitForFunction(()=>document.querySelector('#record').textContent.includes('保存されない'));
    const originalLights=await temporaryLights.locator('#board').evaluate(el=>[...el.querySelectorAll('button')].map(b=>b.className));
    await solve(temporaryLights,'lights');await temporaryLights.locator('#copy-result').click();
    await temporaryLights.locator('#copy-feedback').waitFor({state:'visible'});
    const temporaryText=await temporaryLights.evaluate(()=>navigator.clipboard.readText());
    assert.match(temporaryText,/#\d+ 2026-10-30 \d+手/);
    const temporaryUrl=new URL(temporaryText.split('\n').at(-1));
    assert.equal(temporaryUrl.searchParams.get('date'),'2026-10-30');
    const recipient=await browser.newContext(),receivedLights=await recipient.newPage();
    await receivedLights.clock.install({time:new Date('2026-10-31T03:00:00Z')});
    const localLights=new URL(gameUrl(origin,'lights'));for(const [key,value] of temporaryUrl.searchParams)localLights.searchParams.set(key,value);
    await receivedLights.goto(localLights.toString());
    assert.deepEqual(await receivedLights.locator('#board').evaluate(el=>[...el.querySelectorAll('button')].map(b=>b.className)),originalLights);
    await recipient.close();await noDatabase.close();
    console.log('Unavailable database: temporary lights challenge passed');
    const shareDenied=await browser.newContext();
    await shareDenied.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:async()=>{throw new Error('share failed')}});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('copy denied')}}})});
    const fallback=await shareDenied.newPage();await fallback.goto(gameUrl(origin,'garden'));await solve(fallback,'garden');
    await fallback.locator('#share-result').click();
    const fallbackText=fallback.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});await fallbackText.waitFor({state:'visible'});
    assert((await fallbackText.inputValue()).includes('https://game.kihamda.net/play-garden.html'));
    assert(await fallbackText.evaluate(el=>document.activeElement===el&&el.selectionStart===0&&el.selectionEnd===el.value.length));
    await shareDenied.close();
    console.log('Denied native share and clipboard: manual copy passed');
    const movedFocus=await browser.newContext();
    await movedFocus.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>new Promise((resolve,reject)=>{window.failCopy=reject})}}));
    const focusPage=await movedFocus.newPage();await focusPage.goto(gameUrl(origin,'garden'));await solve(focusPage,'garden');
    await focusPage.locator('#copy-result').focus();await focusPage.keyboard.press('Enter');await focusPage.locator('#restart').focus();
    await focusPage.evaluate(()=>window.failCopy(new Error('denied')));
    const focusManual=focusPage.getByRole('textbox',{name:'下の文章を選んでコピーしてね'});await focusManual.waitFor({state:'visible'});
    assert(await focusPage.locator('#restart').evaluate(el=>document.activeElement===el),'a delayed copy failure must not steal focus');
    assert((await focusManual.inputValue()).includes('https://game.kihamda.net/play-garden.html'));
    await movedFocus.close();
    console.log('Delayed copy failure: focus preserved');
    const movedShareFocus=await browser.newContext();
    await movedShareFocus.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:()=>new Promise((resolve,reject)=>{window.failShare=reject})});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('denied')}}})});
    const shareFocusPage=await movedShareFocus.newPage();await shareFocusPage.goto(gameUrl(origin,'garden'));await solve(shareFocusPage,'garden');
    await shareFocusPage.locator('#share-result').focus();await shareFocusPage.keyboard.press('Enter');await shareFocusPage.locator('#restart').focus();
    await shareFocusPage.evaluate(()=>window.failShare(new Error('share failed')));
    await shareFocusPage.getByRole('textbox',{name:'下の文章を選んでコピーしてね'}).waitFor({state:'visible'});
    assert(await shareFocusPage.locator('#restart').evaluate(el=>document.activeElement===el),'a delayed share failure must not steal focus');
    await movedShareFocus.close();
    console.log('Delayed share failure: focus preserved');
    const delayedShare=await browser.newContext();
    await delayedShare.addInitScript(()=>{let copies=0;Object.defineProperty(navigator,'share',{value:()=>new Promise((resolve,reject)=>{window.failShare=reject})});Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>++copies===1?Promise.resolve():Promise.reject(new Error('unexpected fallback'))}})});
    const delayedPage=await delayedShare.newPage();await delayedPage.goto(gameUrl(origin,'garden'));await solve(delayedPage,'garden');
    await delayedPage.locator('#share-result').click();await delayedPage.locator('#copy-result').click();
    await delayedPage.locator('#copy-feedback').waitFor({state:'visible'});await delayedPage.evaluate(()=>window.failShare(new Error('late failure')));
    await delayedPage.waitForTimeout(50);assert.equal(await delayedPage.locator('#copy-feedback').textContent(),'結果をコピーしたよ');
    assert.equal(await delayedPage.locator('#manual-copy').count(),0,'a delayed share failure must not override a newer copy');
    await delayedShare.close();
    const overlapping=await browser.newContext();
    await overlapping.addInitScript(()=>{let calls=0;Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>++calls===1?new Promise((resolve,reject)=>{window.failFirstCopy=reject}):Promise.resolve()}})});
    const overlapPage=await overlapping.newPage();await overlapPage.goto(gameUrl(origin,'garden'));await solve(overlapPage,'garden');
    await overlapPage.locator('#copy-result').click();await overlapPage.locator('#copy-result').click();
    await overlapPage.locator('#copy-feedback').waitFor({state:'visible'});await overlapPage.evaluate(()=>window.failFirstCopy(new Error('late failure')));
    await overlapPage.waitForTimeout(50);assert.equal(await overlapPage.locator('#copy-feedback').textContent(),'結果をコピーしたよ');
    assert.equal(await overlapPage.locator('#manual-copy').count(),0,'an older failure must not override a newer successful copy');
    await overlapping.close();
    const slow=await browser.newContext();
    await slow.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>new Promise(resolve=>{window.finishCopy=resolve})}}));
    const pending=await slow.newPage();await pending.goto(gameUrl(origin,'garden'));await solve(pending,'garden');
    await pending.locator('#copy-result').click();await pending.locator('#restart').click();
    await pending.evaluate(()=>window.finishCopy());await pending.waitForTimeout(50);
    assert(await pending.locator('#copy-feedback').isHidden(),'old copy result should not appear after restart');
    await slow.close();
    console.log('Overlapping copy and share attempts passed');
    const analytics=await browser.newContext();
    await analytics.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args);Object.defineProperty(navigator,'share',{value:async()=>{throw new Error('failed')}});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}})});
    const tracked=await analytics.newPage();await tracked.goto(gameUrl(origin,'garden'));await solve(tracked,'garden');
    await tracked.locator('#copy-result').click();await tracked.locator('#share-result').click();
    await tracked.locator('#share-x').evaluate(link=>link.addEventListener('click',event=>event.preventDefault()));await tracked.locator('#share-x').click();
    await tracked.locator('.next-games a').first().evaluate(link=>link.addEventListener('click',event=>event.preventDefault()));await tracked.locator('.next-games a').first().click();
    await tracked.locator('.next-games a').first().evaluate(link=>link.addEventListener('auxclick',event=>event.preventDefault()));await tracked.locator('.next-games a').first().click({button:'middle'});
    assert.deepEqual(await tracked.evaluate(()=>window.events),[
      ['event','game_start',{game_id:'garden',mode:'daily'}],
      ['event','game_clear',{game_id:'garden',mode:'daily'}],
      ['event','daily_clear',{game_id:'garden'}],
      ['event','share_click',{game_id:'garden',method:'copy'}],
      ['event','share_click',{game_id:'garden',method:'web_share'}],
      ['event','share_click',{game_id:'garden',method:'x'}],
      ['event','next_game_click',{game_id:'garden',next_game_id:'sum'}],
      ['event','next_game_click',{game_id:'garden',next_game_id:'sum'}]
    ]);
    await tracked.reload();await tracked.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
    assert.deepEqual(await tracked.evaluate(()=>window.events),[], 'restoring a cleared game must not emit events');
    await tracked.locator('#restart').click();await tracked.waitForFunction(()=>!document.querySelector('#restart').disabled);
    await solve(tracked,'garden');
    assert.deepEqual(await tracked.evaluate(()=>window.events),[
      ['event','game_start',{game_id:'garden',mode:'daily'}],
      ['event','game_clear',{game_id:'garden',mode:'daily'}],
      ['event','daily_clear',{game_id:'garden'}]
    ]);
    await tracked.evaluate(()=>{const status=document.querySelector('#status');status.textContent=status.textContent});
    await tracked.waitForTimeout(50);
    assert.equal(await tracked.evaluate(()=>window.events.length),3,'redrawing a cleared result must not duplicate events');
    await analytics.close();
    const lightsAnalytics=await browser.newContext();
    await lightsAnalytics.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
    const lightsPage=await lightsAnalytics.newPage();await lightsPage.goto(gameUrl(origin,'lights'));await solve(lightsPage,'lights');
    assert.deepEqual(await lightsPage.evaluate(()=>window.events),[
      ['event','game_start',{game_id:'lights',mode:'daily'}],
      ['event','game_clear',{game_id:'lights',mode:'daily'}],
      ['event','daily_clear',{game_id:'lights'}]
    ]);
    await lightsPage.reload();await lightsPage.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
    assert.deepEqual(await lightsPage.evaluate(()=>window.events),[],'restoring a cleared lights game must not emit events');
    await lightsAnalytics.close();
    const resumed=await browser.newContext();
    await resumed.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
    const resumedPage=await resumed.newPage();await resumedPage.goto(gameUrl(origin,'garden'));await solve(resumedPage,'garden',true);
    await resumedPage.reload();await solve(resumedPage,'garden');
    assert.deepEqual(await resumedPage.evaluate(()=>window.events),[
      ['event','game_start',{game_id:'garden',mode:'daily'}],
      ['event','game_clear',{game_id:'garden',mode:'daily'}],
      ['event','daily_clear',{game_id:'garden'}]
    ],'finishing restored progress must emit exactly one completion');
    await resumed.close();
    for(const startBeforeMidnight of [false,true]){
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage();
      await p.clock.install({time:new Date('2026-10-30T14:59:00Z')});
      const url=new URL(gameUrl(origin,'balance'));url.searchParams.set('mode','daily');
      await p.goto(url.toString());
      const answer=await p.evaluate(()=>generateDailyBalance('2026-10-30'));
      await p.locator('.balance-mode').last().click();
      if(startBeforeMidnight)await p.locator('.balance-choice').nth(answer[0]).click();
      await p.clock.setSystemTime(new Date('2026-10-30T15:01:00Z'));
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await p.locator('#category').textContent(),'2026-10-30 の問題');
      for(const n of answer.slice(startBeforeMidnight?1:0))await p.locator('.balance-choice').nth(n).click();
      await p.locator('.balance-submit').click();
      await p.waitForFunction(()=>window.events.some(event=>event[1]==='game_clear'));
      assert.deepEqual(await p.evaluate(()=>window.events),[
        ['event','game_start',{game_id:'balance',mode:startBeforeMidnight?'daily':'challenge'}],
        ['event','game_clear',{game_id:'balance',mode:startBeforeMidnight?'daily':'challenge'}]
      ],`daily classification across midnight, start before: ${startBeforeMidnight}`);
      await session.close();
    }
    const actions=await browser.newContext();
    await actions.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args);Math.random=()=>0.72;window.testTime=100;Object.defineProperty(performance,'now',{value:()=>window.testTime})});
    const actionPage=await actions.newPage();
    await actionPage.goto(gameUrl(origin,'order'));
    await actionPage.locator('.order-modes [data-difficulty="easy"]').click();
    await actionPage.locator('.order-hint').click();
    await actionPage.getByRole('button',{name:'2',exact:true}).click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'order hint and wrong first answer must not start the timer');
    for(const n of [1,2,3,4])await actionPage.getByRole('button',{name:String(n),exact:true}).click();
    await actionPage.waitForFunction(()=>window.events.some(event=>event[1]==='game_clear'));
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'order',mode:'normal'}],['event','game_clear',{game_id:'order',mode:'normal'}]]);
    await actionPage.goto(gameUrl(origin,'three'));
    await actionPage.locator('.three-modes [data-mode="duo"]').click();
    const duoCells=actionPage.locator('#board button');
    await duoCells.nth(0).click();await duoCells.nth(0).click({force:true});
    for(const i of [3,1,4,2])await duoCells.nth(i).click();
    await actionPage.waitForFunction(()=>window.events.some(event=>event[1]==='game_clear'));
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'three',mode:'normal'}],['event','game_clear',{game_id:'three',mode:'normal'}]],'duo records one start and clear despite an occupied-cell click');
    await actionPage.goto(gameUrl(origin,'recall'));
    await actionPage.locator('.recall-modes [data-difficulty="easy"]').click();
    const lastRecallName=(await actionPage.locator('#status').textContent()).split('：')[1].split('・').at(-1);
    await actionPage.locator('.recall-ready').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'recall preparation must not start a game');
    const recallChoices=actionPage.locator('#board button:not(.recall-ready)');
    const wrongRecall=(['まる','さんかく','ひし形','しかく'].indexOf(lastRecallName)+1)%4;
    await recallChoices.nth(wrongRecall).click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'recall',mode:'normal'}]],'a recall answer starts a game');
    while(!(await actionPage.locator('#status').textContent()).startsWith('クリア！')){
      const names=(await actionPage.locator('#status').textContent()).split('：')[1].split('・').reverse();
      await actionPage.locator('.recall-ready').click();
      for(const name of names)await actionPage.locator(`#board button[aria-label="${name}"]`).click();
    }
    await actionPage.waitForFunction(()=>window.events.some(event=>event[1]==='game_clear'));
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'recall',mode:'normal'}],['event','game_clear',{game_id:'recall',mode:'normal'}]]);
    await actionPage.locator('.recall-ready').click();await actionPage.locator('.recall-ready').click();
    assert.equal(await actionPage.evaluate(()=>window.events.length),2,'recall restart and preparation must not start another game');
    await actionPage.locator('#board button[aria-label="まる"]').click();
    assert.equal(await actionPage.evaluate(()=>window.events.filter(event=>event[1]==='game_start').length),2,'the next recall answer starts a new game');
    await actionPage.goto(gameUrl(origin,'number'));
    await actionPage.locator('#number-guess').fill('1.5');await actionPage.locator('#number-guess').press('Enter');
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'invalid answer must not start a game');
    await actionPage.locator('#number-guess').fill('73');await actionPage.locator('#number-guess').press('Enter');
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'number',mode:'normal'}],['event','game_clear',{game_id:'number',mode:'normal'}]]);
    await actionPage.reload();assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'restored number result must not emit events');
    await actionPage.goto(gameUrl(origin,'dodge'));await actionPage.locator('.dodge-modes [data-difficulty="kiwami"]').click();
    await actionPage.locator('.dodge-start').click();await actionPage.locator('.dodge-prep-cancel').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'viewing the preparation dialog must not start a game');
    await actionPage.locator('.dodge-start').click();await actionPage.locator('.dodge-prep-begin').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'dodge',mode:'normal'}]]);
    await actionPage.goto(gameUrl(origin,'timing'));
    const timing=actionPage.locator('#board button');
    for(let round=0;round<2;round++){await timing.click();await actionPage.evaluate(()=>window.testTime+=5000);await timing.click();await actionPage.waitForFunction(count=>window.events.length===count,(round+1)*2)}
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'timing',mode:'normal'}],['event','game_clear',{game_id:'timing',mode:'normal'}],['event','game_start',{game_id:'timing',mode:'normal'}],['event','game_clear',{game_id:'timing',mode:'normal'}]]);
    await actionPage.goto(gameUrl(origin,'series'));
    await actionPage.locator('.series-five-hint').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'a hint alone must not start a game');
    await actionPage.locator('.series-choice').first().click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'series',mode:'normal'}]]);
    await actionPage.reload();await actionPage.locator('.series-next').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'advancing a restored answer must not start a game');
    await actionPage.locator('.series-choice').first().click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'series',mode:'normal'}]]);
    await actionPage.goto(gameUrl(origin,'shift'));
    await actionPage.locator('.shift-control').first().click();await actionPage.reload();
    await actionPage.locator('.shift-undo').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'undoing restored progress must not start a game');
    await actionPage.locator('.shift-control').first().click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'shift',mode:'normal'}]]);
    await actionPage.goto(gameUrl(origin,'path'));await actionPage.waitForFunction(()=>document.querySelectorAll('#board .path-cell').length&&!document.querySelector('#restart').disabled);
    const pathCells=actionPage.locator('#board .path-cell');
    await actionPage.locator('#board .path-cell[aria-label*="現在地"]').click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'an invalid path move must not start a game');
    const startIndex=await actionPage.locator('#board .path-cell').evaluateAll(cells=>cells.findIndex(cell=>cell.getAttribute('aria-label').includes('現在地')));
    const size=Math.sqrt(await pathCells.count());
    for(const index of [startIndex-1,startIndex+1,startIndex-size,startIndex+size]){
      if(index<0||index>=size*size)continue;
      await pathCells.nth(index).click();await actionPage.waitForFunction(()=>!document.querySelector('#restart').disabled);
      if(await actionPage.evaluate(()=>window.events.length))break;
    }
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'path',mode:'daily'}]]);
    await actionPage.reload();await actionPage.waitForFunction(()=>document.querySelectorAll('#board .path-cell').length&&!document.querySelector('#restart').disabled);
    await actionPage.locator('#board .path-cell[data-step="1"]').click();await actionPage.waitForFunction(()=>!document.querySelector('#restart').disabled);
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'undoing restored path progress must not start a game');
    await actionPage.goto(gameUrl(origin,'balance'));
    await actionPage.locator('.balance-mode').last().click();await actionPage.locator('.balance-mode').first().click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'switching balance modes must not start a game');
    await actionPage.locator('.balance-choice').first().click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'selecting one shape must not start a comparison');
    await actionPage.locator('.balance-choice').nth(1).click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'balance',mode:'normal'}]]);
    const sumUrl=new URL(gameUrl(origin,'sum'));sumUrl.searchParams.set('difficulty','kiwami');await actionPage.goto(sumUrl.toString());
    await actionPage.waitForFunction(()=>document.querySelectorAll('#board button').length>=4&&!document.querySelector('#restart').disabled);
    for(let i=0;i<3;i++){await actionPage.locator('#board button').nth(i).click();await actionPage.waitForFunction(()=>!document.querySelector('#restart').disabled)}
    await actionPage.reload();await actionPage.waitForFunction(()=>document.querySelectorAll('#board button').length>=4&&!document.querySelector('#restart').disabled);
    await actionPage.locator('#board button').nth(3).click();
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[],'selecting a fourth card in a full group must not start a game');
    await actionPage.locator('#board button').first().click();await actionPage.waitForFunction(()=>!document.querySelector('#restart').disabled);
    assert.deepEqual(await actionPage.evaluate(()=>window.events),[['event','game_start',{game_id:'sum',mode:'daily'}]]);
    await actionPage.locator('#restart').click();await actionPage.waitForFunction(()=>!document.querySelector('#restart').disabled);
    assert.equal(await actionPage.evaluate(()=>window.events.length),1,'restarting must not start a game');
    await actions.close();
    for(const daily of [false,true]){
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage(),url=new URL(gameUrl(origin,'balance'));
      if(daily)url.searchParams.set('mode','daily');
      await p.goto(url.toString());await other.goto(url.toString());
      await p.locator('.balance-choice').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],`balance ${daily}: first selection is provisional`);
      await other.locator('.balance-choice').first().click();await other.locator('.balance-choice').nth(1).click();
      await p.locator('.balance-choice').nth(1).click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],`balance ${daily}: conflict does not start`);
      await p.reload();await p.locator('.balance-mode').last().click();await p.locator('.balance-choice').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:'balance',mode:daily?'daily':'normal'}]],`balance ${daily}: saved answer starts`);
      for(let i=1;i<4;i++)await p.locator('.balance-choice').nth(i).click();
      await p.reload();await p.locator('.balance-mode').last().click();await p.locator('.balance-submit').click();
      assert.deepEqual(await p.evaluate(()=>window.events.filter(event=>event[1]==='game_start')),[['event','game_start',{game_id:'balance',mode:daily?'daily':'normal'}]],`balance ${daily}: submitting restored answer starts`);
      await session.close();
    }
    {
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage();await p.goto(gameUrl(origin,'code'));await other.goto(gameUrl(origin,'code'));
      for(let i=0;i<3;i++)await p.locator('.code-choice').nth(i).click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],'code selection alone is provisional');
      for(let i=0;i<3;i++)await other.locator('.code-choice').nth(i).click();await other.locator('.code-submit').click();
      await p.locator('.code-submit').click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],'conflicting code answer does not start');
      await p.reload();if(await p.locator('.code-choice').first().isHidden())await p.locator('#restart').click();for(let i=0;i<3;i++)await p.locator('.code-choice').nth(i).click();await p.locator('.code-submit').click();
      assert.deepEqual(await p.evaluate(()=>window.events.filter(event=>event[1]==='game_start')),[['event','game_start',{game_id:'code',mode:'normal'}]],'saved code answer starts');
      await session.close();
    }
    for(const difficulty of ['normal','easy']){
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage(),url=new URL(gameUrl(origin,'swap'));
      url.searchParams.set('difficulty',difficulty);
      await p.goto(url.toString());await other.goto(url.toString());
      const cells=p.locator('#board button'),otherCells=other.locator('#board button');
      await cells.nth(0).click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],`${difficulty}: selection alone must not start a game`);
      await otherCells.nth(0).click();await otherCells.nth(1).click();
      await cells.nth(1).click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],`${difficulty}: conflicting swap must not start a game`);
      assert.match(await p.locator('#record, #status').allTextContents().then(v=>v.join(' ')),/別のタブ|記録が変わ/);
      await p.reload();await p.locator('#restart').click();await cells.nth(0).click();await cells.nth(1).click();
      assert.deepEqual(await p.evaluate(()=>window.events.filter(event=>event[1]==='game_start')),[['event','game_start',{game_id:'swap',mode:'normal'}]],`${difficulty}: saved swap starts once`);
      await session.close();
    }
    for(const game of ['mirror','three']){
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage();await p.goto(gameUrl(origin,game));await other.goto(gameUrl(origin,game));
      await other.locator('#board button[aria-disabled="false"]').first().click();
      await p.locator('#board button[aria-disabled="false"]').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],`${game}: rejected conflicting move must not start a game`);
      assert.match(await p.locator('#record').textContent(),/別のタブ/);
      await p.reload();
      await p.locator('#board button[aria-disabled="false"]').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:game,mode:'normal'}]],`${game}: valid move starts once`);
      await p.reload();
      const available=p.locator('#board button[aria-disabled="false"]');
      if(await available.count()){
        await available.first().click();
        assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:game,mode:'normal'}]],`${game}: valid move after restoration starts once`);
      }
      await session.close();
    }
    {
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage();
      await p.goto(gameUrl(origin,'memory'));await other.goto(gameUrl(origin,'memory'));
      await p.locator('.memory-modes [data-difficulty="easy"]').click();
      await other.locator('.memory-modes [data-difficulty="easy"]').click();
      await other.locator('#board button').nth(0).click();await other.locator('#board button').nth(1).click();
      await p.locator('#board button').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],'memory conflict must not start a game');
      await p.locator('#restart').click();
      const cards=await p.evaluate(()=>memoryStates.easy.cards),pairs=[];
      for(let i=0;i<cards.length;i++)if(!pairs.some(pair=>pair.includes(i)))pairs.push([i,cards.findIndex((card,j)=>j!==i&&card.symbol===cards[i].symbol)]);
      const cells=p.locator('#board button');
      await cells.nth(pairs[0][0]).click();
      await cells.nth(pairs[0][0]).click();
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:'memory',mode:'normal'}]],'only the first valid reveal starts a game');
      await cells.nth(pairs[0][1]).click();
      await cells.nth(pairs[1][0]).click();await cells.nth(pairs[1][1]).click();
      await p.waitForFunction(()=>window.events.some(event=>event[1]==='game_clear'));
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:'memory',mode:'normal'}],['event','game_clear',{game_id:'memory',mode:'normal'}]]);
      await p.locator('#restart').click();await cells.first().click();
      assert.equal(await p.evaluate(()=>window.events.filter(event=>event[1]==='game_start').length),2,'memory replay starts a new game');
      await session.close();
    }
    {
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args);localStorage.setItem('kihamda-slide-normal-v2',JSON.stringify({version:2,initial:'123456078',limit:null,actions:[]}))});
      const p=await session.newPage(),other=await session.newPage();
      await p.goto(gameUrl(origin,'slide'));await other.goto(gameUrl(origin,'slide'));
      await p.locator('#board button:not(.slide-movable):not(:disabled)').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],'an immovable tile must not start a game');
      await other.locator('#board .slide-movable').first().click();
      await p.locator('#board .slide-movable').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events),[],'a conflicting tile move must not start a game');
      assert.match(await p.locator('#status').textContent(),/別のタブ/);
      await p.locator('#board .slide-movable').first().click();
      assert.deepEqual(await p.evaluate(()=>window.events.filter(event=>event[1]==='game_start')),[['event','game_start',{game_id:'slide',mode:'normal'}]],'an accepted tile move starts once');
      await session.close();
    }
    // Circuit starts only after the board change is accepted by its storage transaction.
    for (const variant of ['daily','legacy','challenge']) {
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage();
      for(const page of [p,other])await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,'circuit'));
      if(variant==='legacy'){url.searchParams.set('difficulty','legacy');url.searchParams.set('version','1')}
      if(variant==='challenge'){url.searchParams.set('difficulty','normal');url.searchParams.set('version','3');url.searchParams.set('date','2026-10-29')}
      await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      if(variant!=='challenge'){
        await other.goto(url.toString());await other.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
        await other.locator('#board button').first().click();await other.waitForFunction(()=>!document.querySelector('#restart').disabled);
        await p.locator('#board button').first().click();
        await p.waitForFunction(()=>/記録が変わった|別のタブ/.test(document.querySelector('#status').textContent+' '+document.querySelector('#record').textContent));
        assert.deepEqual(await p.evaluate(()=>window.events),[],`${variant}: rejected move must not start a game`);
        await p.reload();await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      }
      await p.locator('#board button[aria-disabled="false"]').first().click();
      await p.waitForFunction(()=>window.events.some(event=>event[1]==='game_start'));
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:'circuit',mode:variant==='challenge'?'challenge':'daily'}]],`${variant}: accepted move starts once`);
      await session.close();
    }
    // Garden and lights must not count rejected saves as played rounds.
    for(const game of ['garden','lights'])for(const variant of ['daily','legacy','challenge',...(game==='lights'?['normal']:[])]){
      const session=await browser.newContext();
      await session.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
      const p=await session.newPage(),other=await session.newPage();
      for(const page of [p,other])await page.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,game));
      if(variant==='normal')url.searchParams.delete('mode');
      if(variant==='legacy'){url.searchParams.set('difficulty','legacy');url.searchParams.set('version','1')}
      if(variant==='challenge'){url.searchParams.set('difficulty','normal');url.searchParams.set('version','2');url.searchParams.set('date','2026-10-29')}
      const ready=async page=>page.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      await p.goto(url.toString());await ready(p);
      if(variant==='daily'||variant==='legacy'){
        await other.goto(url.toString());await ready(other);
        await other.locator('#board button').first().click();await ready(other);
        await p.locator('#board button').first().click();
        await p.waitForFunction(()=>/記録が変わった|別のタブ/.test(document.querySelector('#status').textContent+' '+document.querySelector('#record').textContent));
        assert.deepEqual(await p.evaluate(()=>window.events),[],`${game} ${variant}: rejected move must not start`);
        await p.reload();await ready(p);
      }
      await p.locator('#board button').first().click();
      await p.waitForFunction(()=>window.events.some(event=>event[1]==='game_start'));
      assert.deepEqual(await p.evaluate(()=>window.events),[['event','game_start',{game_id:game,mode:variant==='challenge'?'challenge':variant==='normal'?'normal':'daily'}]],`${game} ${variant}: accepted move starts once`);
      await session.close();
    }
    const bottle=await browser.newContext();
    await bottle.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
    await bottle.route(process.env.SITE_DIR ? /\/game-sort-data\.js(?:\?.*)?$/ : /\/game\.js(?:\?.*)?$/,async route=>{
      const response=await route.fetch(),source=await response.text();
      const marker='function generateTrialSortPuzzle(mode,date){';
      assert(source.includes(marker));
      await route.fulfill({response,body:source.replace(marker,marker+'return {tubes:[[0,1,0],[1,2,1],[2,0,2],[]],limit:null};')});
    });
    const bottlePage=await bottle.newPage();await bottlePage.goto(gameUrl(origin,'sort'));
    await bottlePage.waitForFunction(()=>document.querySelectorAll('#board > button').length===5&&!document.querySelector('#restart').disabled);
    await bottlePage.locator('#board > button[aria-label$="空"]').first().click();
    assert.deepEqual(await bottlePage.evaluate(()=>window.events),[],'selecting an empty bottle must not start a game');
    await bottlePage.locator('#board > button[aria-label*="下から"]').first().click();
    assert.deepEqual(await bottlePage.evaluate(()=>window.events),[],'selecting a source bottle must not start a game');
    await bottlePage.locator('#board > button[aria-label$="空"]').first().click();
    assert.deepEqual(await bottlePage.evaluate(()=>window.events),[['event','game_start',{game_id:'sort',mode:'normal'}]]);
    const stale=await bottle.newPage(),otherBottle=await bottle.newPage(),dailySort=new URL(gameUrl(origin,'sort'));
    dailySort.searchParams.set('mode','daily');
    for(const p of [stale,otherBottle]){await p.goto(dailySort.toString());await p.waitForFunction(()=>document.querySelectorAll('#board > button').length===5&&!document.querySelector('#restart').disabled)}
    await stale.locator('#board > button').nth(0).click();
    await otherBottle.locator('#board > button').nth(0).click();await otherBottle.locator('#board > button').nth(3).click();
    await otherBottle.waitForFunction(()=>!document.querySelector('#restart').disabled);
    await stale.locator('#board > button').nth(3).click();
    await stale.waitForFunction(()=>/記録/.test(document.querySelector('#status').textContent));
    assert.deepEqual(await stale.evaluate(()=>window.events),[],'a conflicting bottle move must not start a game');
    await bottle.close();
    const unconfigured=await browser.newContext(),external=[];unconfigured.on('request',req=>{if(!req.url().startsWith(origin+'/'))external.push(req.url())});
    const plain=await unconfigured.newPage();
    for(const game of ['three','number','dodge','timing','series','shift','sort','path','sum','mirror','swap','balance','code','recall','memory','slide','circuit','garden','lights','order']){
      await plain.goto(gameUrl(origin,game),{waitUntil:'networkidle'});
      assert.equal(await plain.evaluate(()=>typeof window.gtag),'undefined',`${game}: analytics must be absent without an ID`);
    }
    await plain.goto(gameUrl(origin,'garden'));await solve(plain,'garden');await plain.locator('#copy-result').click();
    assert.deepEqual(external,[],'unconfigured game pages must not request external resources');await unconfigured.close();
    if(process.env.SITE_DIR==='preview'){
      const python=process.platform==='win32'?'python':'python3';
      const cleanEnv={...process.env};delete cleanEnv.GA4_MEASUREMENT_ID;
      try{
        execFileSync(python,['ops/build_preview.py'],{stdio:'inherit',env:{...cleanEnv,GA4_MEASUREMENT_ID:'G-'+'1'.repeat(10)}});
        execFileSync(process.execPath,[__filename],{stdio:'inherit',env:{...cleanEnv,CHECK_GENERATED_ANALYTICS:'1'}});
      }finally{execFileSync(python,['ops/build_preview.py'],{stdio:'inherit',env:cleanEnv})}
    }
    console.log('Daily result copy: hidden before completion, clipboard, reload, restart, denied permission passed');
  } finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
