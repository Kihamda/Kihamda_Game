const { chromium }=require('playwright');
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(process.env.SITE_DIR||'site');
const gameUrl=(origin,game)=>`${origin}/${process.env.SITE_DIR?`play-${game}.html`:`game.html?game=${game}`}${game==='lights'?(process.env.SITE_DIR?'?mode=daily':'&mode=daily'):''}`;
const server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return res.writeHead(400).end();fs.readFile(file,(error,data)=>{if(error)return res.writeHead(404).end();res.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript'}[path.extname(file)]||'application/octet-stream');res.end(data)})});
async function solve(page,game,partial=false){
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
    await page.clock.install({time:new Date('2026-10-27T03:00:00Z')});
    for(const game of ['lights','garden']){
      await page.goto(gameUrl(origin,game));
      await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const original=await page.evaluate(()=>({cells:[...document.querySelectorAll('#board button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')]),clues:[...document.querySelectorAll('.garden-clue')].map(e=>e.textContent)}));
      assert(await page.locator('#copy-result').isHidden());await solve(page,game);assert(await page.locator('#copy-result').isVisible());
      await page.locator('#copy-result').click();await page.locator('#copy-feedback').waitFor({state:'visible'});assert.equal(await page.locator('#copy-feedback').textContent(),'結果をコピーしたよ');
      const text=await page.evaluate(()=>navigator.clipboard.readText());
      assert.equal(await page.evaluate(()=>shareProgressGrid('0回で正解')), '進捗（🟩 = 1回）\n⬜⬜⬜⬜⬜');
      const capped=await page.evaluate(()=>shareProgressGrid('40手')); assert(capped.includes('25マスまで表示')); assert.equal([...capped.split('\n').slice(1).join('')].filter(cell=>cell==='🟩').length,25);
      assert.match(text,/#\d+ 2026-10-27 \d+手\r?\n進捗（🟩 = 1手）\r?\n(?:[🟩⬜]+\r?\n)+https:\/\/game\.kihamda\.net\/play-/);
      const count=Number(text.match(/(\d+)手/)[1]); const grid=text.split('\n').slice(2,-1).join(''); assert.equal([...grid].filter(cell=>cell==='🟩').length,Math.min(count,25));
      assert(text.endsWith(`play-${game}.html${game==='lights'?'?mode=daily&difficulty=normal&version=2&date=2026-10-27':'?difficulty=normal&version=2&date=2026-10-27'}`));
      const recipient=await browser.newContext(),challenge=await recipient.newPage();
      await challenge.clock.install({time:new Date('2026-10-28T03:00:00Z')});
      const shared=new URL(text.split('\n').at(-1)),local=new URL(gameUrl(origin,game));
      for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
      await challenge.goto(local.toString());
      await challenge.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);
      const received=await challenge.evaluate(()=>({cells:[...document.querySelectorAll('#board button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')]),clues:[...document.querySelectorAll('.garden-clue')].map(e=>e.textContent)}));
      assert.deepEqual(received,original,`${game}: shared challenge must reproduce the original board on the next day`);
      assert((await challenge.locator('#category').textContent()).includes('2026-10-27'));
      await recipient.close();
      await page.reload();if(['garden','lights'].includes(game))await page.waitForFunction(()=>document.querySelectorAll('#board button').length&&!document.querySelector('#restart').disabled);assert(await page.locator('#copy-result').isVisible());
      await page.locator('#restart').click();if(['garden','lights'].includes(game))await page.waitForFunction(()=>!document.querySelector('#restart').disabled);assert(await page.locator('#copy-result').isHidden());assert(await page.locator('#copy-feedback').isHidden());
    }
    await context.close();
    // Open the copied result in a fresh session on the following day.
    for(const game of ['circuit','path','sum','sort']){
      const sender=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),p=await sender.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,game));
      if(game==='sort')url.searchParams.set('mode','daily');
      if(game!=='circuit')url.searchParams.set('difficulty','easy');
      await p.goto(url.toString());
      await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      const board=page=>page.locator('#board').evaluate(el=>({text:el.textContent,buttons:[...el.querySelectorAll('button')].map(b=>[b.textContent,b.className,b.getAttribute('aria-label')])}));
      const original=await board(p),cells=p.locator('#board button');
      if(game==='circuit'){
        const d=Math.floor(Date.UTC(2026,9,30)/86400000),fixtures=JSON.parse(fs.readFileSync('ops/circuit-fixtures.json','utf8')).normal;
        const presses=fixtures[(d+73*Math.floor(d/256))%256].presses;
        for(let i=0;i<presses.length;i++)for(let j=0;j<presses[i];j++){if((await p.locator('#status').textContent()).startsWith('クリア'))break;await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else if(game==='path'){
        const steps=await p.evaluate(()=>{const puzzle=generateFivePath('easy',todayInTokyo()),size=puzzle.size;function solve(steps){const state=validPathSteps(puzzle,steps);if(!state)return null;const last=state.trail.at(-1);if(last===puzzle.goal)return steps;for(const next of [last-size,last+size,...(last%size?[last-1]:[]),...(last%size<size-1?[last+1]:[])]){if(next<0||next>=size*size)continue;const result=solve([...steps,[next]]);if(result)return result}return null}return solve([])});
        assert(steps);for(const [i] of steps){await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else if(game==='sum'){
        const solution=await p.evaluate(()=>{const {values,target}=generateFiveSum('easy',todayInTokyo());for(let a=0;a<values.length;a++)for(let b=a+1;b<values.length;b++)for(let c=b+1;c<values.length;c++)if(values[a]+values[b]+values[c]===target)return [a,b,c]});
        assert(solution);for(const i of solution){await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }else{
        const buttons=p.locator('#board>button:not(.sort-undo)'),moves=JSON.parse(fs.readFileSync('ops/sort-five-fixtures.json','utf8')).easy;
        for(const [a,b] of moves){await buttons.nth(a).click();await buttons.nth(b).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      }
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const shared=new URL((await p.evaluate(()=>navigator.clipboard.readText())).split('\n').at(-1));
      assert.equal(shared.searchParams.get('date'),'2026-10-30');
      const recipient=await browser.newContext(),challenge=await recipient.newPage();
      await challenge.clock.install({time:new Date('2026-10-31T03:00:00Z')});
      const local=new URL(gameUrl(origin,game));for(const [key,value] of shared.searchParams)local.searchParams.set(key,value);
      await challenge.goto(local.toString());await challenge.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      assert.deepEqual(await board(challenge),original,`${game}: copied URL must reproduce the original board on the next day`);
      assert.equal(await challenge.locator('#category').textContent(),'チャレンジ 2026-10-30');
      await recipient.close();await sender.close();
    }
    {
      const legacy=await browser.newContext({permissions:['clipboard-read','clipboard-write']}),p=await legacy.newPage();
      await p.clock.install({time:new Date('2026-10-30T03:00:00Z')});
      const url=new URL(gameUrl(origin,'circuit'));url.searchParams.set('difficulty','legacy');url.searchParams.set('version','1');
      await p.goto(url.toString());await p.waitForFunction(()=>document.querySelector('#board button')&&!document.querySelector('#restart').disabled);
      const presses=(await p.evaluate(()=>generateCircuitPuzzle(2026,10,30).turns)).map(n=>(4-n)%4),cells=p.locator('#board button');
      for(let i=0;i<presses.length;i++)for(let j=0;j<presses[i];j++){if((await p.locator('#status').textContent()).startsWith('クリア'))break;await cells.nth(i).click();await p.waitForFunction(()=>!document.querySelector('#restart').disabled)}
      await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('クリア！'));
      await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});
      const copied=await p.evaluate(()=>navigator.clipboard.readText());
      assert(copied.includes('リンク先は開いた日の以前の問題だよ'));
      assert.equal(new URL(copied.split('\n').at(-1)).searchParams.get('date'),null);
      await legacy.close();
    }
    const denied=await browser.newContext();await denied.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('denied'))}}));const p=await denied.newPage();
    await p.goto(gameUrl(origin,'garden'));await solve(p,'garden');await p.locator('#copy-result').click();await p.locator('#copy-feedback').waitFor({state:'visible'});assert.equal(await p.locator('#copy-feedback').textContent(),'コピーできなかったよ');await denied.close();
    const slow=await browser.newContext();
    await slow.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>new Promise(resolve=>{window.finishCopy=resolve})}}));
    const pending=await slow.newPage();await pending.goto(gameUrl(origin,'garden'));await solve(pending,'garden');
    await pending.locator('#copy-result').click();await pending.locator('#restart').click();
    await pending.evaluate(()=>window.finishCopy());await pending.waitForTimeout(50);
    assert(await pending.locator('#copy-feedback').isHidden(),'old copy result should not appear after restart');
    await slow.close();
    const analytics=await browser.newContext();
    await analytics.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args);Object.defineProperty(navigator,'share',{value:async()=>{throw new Error('failed')}});Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}})});
    const tracked=await analytics.newPage();await tracked.goto(gameUrl(origin,'garden'));await solve(tracked,'garden');
    await tracked.locator('#copy-result').click();await tracked.locator('#share-result').click();
    await tracked.locator('#share-x').evaluate(link=>link.addEventListener('click',event=>event.preventDefault()));await tracked.locator('#share-x').click();
    await tracked.locator('.next-games a').first().evaluate(link=>link.addEventListener('click',event=>event.preventDefault()));await tracked.locator('.next-games a').first().click();
    assert.deepEqual(await tracked.evaluate(()=>window.events),[
      ['event','game_start',{game_id:'garden',mode:'daily'}],
      ['event','game_clear',{game_id:'garden',mode:'daily'}],
      ['event','daily_clear',{game_id:'garden'}],
      ['event','share_click',{game_id:'garden',method:'copy'}],
      ['event','share_click',{game_id:'garden',method:'web_share'}],
      ['event','share_click',{game_id:'garden',method:'x'}],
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
    const actions=await browser.newContext();
    await actions.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args);Math.random=()=>0.72;window.testTime=100;Object.defineProperty(performance,'now',{value:()=>window.testTime})});
    const actionPage=await actions.newPage();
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
      await p.reload();for(let i=0;i<3;i++)await p.locator('.code-choice').nth(i).click();await p.locator('.code-submit').click();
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
    const bottle=await browser.newContext();
    await bottle.addInitScript(()=>{window.events=[];window.gtag=(...args)=>window.events.push(args)});
    await bottle.route(/\/game(?:-no-shift)?\.js(?:\?.*)?$/,async route=>{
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
    assert.deepEqual(await bottlePage.evaluate(()=>window.events),[['event','game_start',{game_id:'sort',mode:'normal'}]]);
    await bottle.close();
    const unconfigured=await browser.newContext(),external=[];unconfigured.on('request',req=>{if(!req.url().startsWith(origin+'/'))external.push(req.url())});
    const plain=await unconfigured.newPage();await plain.goto(gameUrl(origin,'garden'));await solve(plain,'garden');await plain.locator('#copy-result').click();
    assert.deepEqual(external,[]);assert.equal(await plain.evaluate(()=>typeof window.gtag),'undefined');await unconfigured.close();
    console.log('Daily result copy: hidden before completion, clipboard, reload, restart, denied permission passed');
  } finally {await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
