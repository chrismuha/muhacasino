const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile}=require('node:fs/promises');
const {existsSync}=require('node:fs');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.DEAL_QA_PLAYWRIGHT||'playwright');
let browser,server,origin;
const root=path.resolve(__dirname,'../..');
const artifacts=process.env.DEAL_QA_ARTIFACTS;
before(async()=>{
 server=createServer(async(req,res)=>{try{let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname.endsWith('/'))pathname+='index.html';const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep))throw Error('outside root');const data=await readFile(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(data)}catch{res.writeHead(404);res.end('Not found')}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
 const macChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
 browser=process.env.DEAL_QA_BROWSER==='webkit'?await webkit.launch({headless:true}):await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:existsSync(macChrome)?{executablePath:macChrome}:{})});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve())});
async function open(viewport={width:430,height:932},storage,contextOptions={},enableToasts=true){
 const context=await browser.newContext({viewport,serviceWorkers:'block',...contextOptions});
 // Gameplay notification checks opt in explicitly; default-preference checks use enableToasts=false.
 if(enableToasts)await context.addInitScript(()=>{if(localStorage.getItem('muha-deal-toasts-v1')===null)localStorage.setItem('muha-deal-toasts-v1',JSON.stringify({all:true}))});
 if(storage)await context.addInitScript(({values,enableToasts})=>{for(const [key,value]of Object.entries(values)){let stored=value;if(enableToasts&&key==='muha-deal-toasts-v1'){try{stored=JSON.stringify({all:true,...JSON.parse(value)})}catch{}}localStorage.setItem(key,stored)}},{values:storage,enableToasts});
 const page=await context.newPage();page.setDefaultTimeout(5000);page.setDefaultNavigationTimeout(15000);page.errors=[];page.on('pageerror',error=>page.errors.push(error.stack || error.message));
 // Test-only instrumentation is added by the test server response interceptor.
 // The shipped app has no fixture or private-state access API.
 await page.route('**/monopoly-deal/main.js?*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+`\nwindow.__dealTest={get state(){return state},get visible(){return visible},get busy(){return busy},setState(s,show=true){state=s;visible=show;selectedCardId=null;previewFlipped=false;previewExpanded=false;lastCardTap=null;turnHandoff=!show;render()},render,run,play,end,rearrange,defend,pay,checkWin,tableViews,showToast,enforceHandLimit};`})});
 await page.goto(origin+'/games/monopoly-deal/');await page.waitForFunction(()=>window.__dealTest);return page;
}
async function clickTableTool(surface,selector){
 const button=surface.locator(selector);
 if(!await button.isVisible())await surface.locator('#table-tools-open').click();
 await button.click();
}
async function close(page){assert.deepEqual(page.errors,[],'No browser runtime errors');await page.context().close()}
async function fixture(page,kind='hand',count=4){return page.evaluate(async({kind,count})=>{
 const {createGame,deck}=await import('./engine.mjs');const names=['Chris','Alex','Sam','Taylor'].slice(0,count),s=createGame(names);s.players.forEach(p=>{p.hand=[];p.props=[];p.bank=[];p.buildings=[]});s.draw=deck();s.discard=[];s.log=[];s.turn=0;s.plays=0;delete s.winner;
 const take=predicate=>{const index=s.draw.findIndex(predicate);if(index<0)throw Error('Missing fixture card');return s.draw.splice(index,1)[0]},put=(who,zone,predicate,color)=>{const c=take(predicate);if(color)c.color=color;s.players[who][zone].push(c);return c};
 const action=(a,who=0)=>put(who,'hand',c=>c.action===a),prop=(color,who=0)=>put(who,'props',c=>c.type==='property'&&c.colors.length===1&&c.color===color),money=(v,who=0)=>put(who,'bank',c=>c.type==='money'&&c.value===v);
 if(kind==='hand'){put(0,'hand',c=>c.name==='New York Avenue');put(0,'hand',c=>c.type==='money'&&c.value===4);put(0,'hand',c=>c.action==='rent'&&c.colors.length===2&&c.colors.includes('red'));action('pass');put(0,'hand',c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('brown'));put(0,'hand',c=>c.name==='Marvin Gardens');put(0,'hand',c=>c.type==='money'&&c.value===2);for(let i=1;i<count;i++)for(let j=0;j<5;j++)put(i,'hand',()=>true);}
 if(kind==='wild'){put(0,'hand',c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('brown'));}
 if(kind==='rent'){prop('red');put(0,'hand',c=>c.action==='rent'&&c.colors.length===2&&c.colors.includes('red'));action('double');action('double');for(let i=1;i<count;i++){money(5,i);money(3,i);}}
 if(kind==='house'||kind==='hotel'){prop('brown');prop('brown');action(kind);if(kind==='hotel')put(0,'buildings',c=>c.action==='house','brown');}
 if(['sly','forced','breaker'].includes(kind)){action(kind);prop('orange',1);if(kind==='breaker'){prop('orange',1);prop('orange',1);put(1,'buildings',c=>c.action==='house','orange');put(1,'buildings',c=>c.action==='hotel','orange');}if(kind==='forced')prop('brown');}
 if(kind==='debt'||kind==='birthday'){action(kind);for(let i=1;i<count;i++)money(5,i);}
 if(kind==='counter'){action('debt');action('no',1);money(5,1);}
 if(kind==='counter-counter'){action('debt');action('no');action('no',1);money(5,1);}
 if(kind==='pay-property'){prop('brown',1);prop('brown',1);put(1,'buildings',c=>c.action==='house','brown');put(1,'buildings',c=>c.action==='hotel','brown');action('debt');}
 if(kind==='rearrange'){prop('brown');put(0,'props',c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('brown'),'brown');put(0,'buildings',c=>c.action==='house','brown');put(0,'buildings',c=>c.action==='hotel','brown');}
 if(kind==='discard'){for(let j=0;j<9;j++)put(0,'hand',()=>true);}
 if(kind==='win'){for(const color of ['brown','blue','utility']){const cards=s.draw.filter(c=>c.type==='property'&&c.colors.length===1&&c.color===color);for(const c of cards)put(0,color==='utility'&&c===cards.at(-1)?'hand':'props',x=>x.id===c.id)}}
 window.__dealTest.setState(s);return {ids:s.players[0].hand.map(c=>c.id)};
 },{kind,count})}
async function notification(page,pattern){
 for(let i=0;i<40;i++){
  const toast=page.locator('#game-toast');
  if(await toast.isVisible()){
   const text=await toast.innerText();if(pattern.test(text))return text;
   await toast.locator('button').click();
  }else await page.waitForTimeout(25);
 }
 throw Error(`Notification not found: ${pattern}`);
}
async function choose(page,text){while(await page.locator('#just-say-no-dialog[open]').count())await page.locator('#just-say-no-dialog button').click();await page.locator('#choice[open]').waitFor();const button=typeof text==='string'?page.locator('#options button').filter({hasText:text}).first():page.locator('#options button').nth(text);await button.click();}
async function selectTableCategory(page,value){
 const index=Number(value),view=await page.evaluate(index=>{const v=window.__dealTest.tableViews()[index];return {key:v.key,kind:v.kind,owner:v.ownerIndex}},index);
 if(await page.locator('#table-view-category').isVisible()){
  await page.locator('#table-view-category').selectOption(String(value));
  return;
 }
 if(await page.locator('html').getAttribute('data-theme')==='modern'){
  if(view.kind||view.key==='activity'){
   await page.locator(`[data-modern-section="${view.kind||'activity'}"]`).click();
   if(view.owner!==undefined)await page.locator('#modern-view-owner').selectOption(String(view.owner));
   return;
  }
  if(!(await page.locator('#table-view-category').isVisible()))await page.locator('[data-modern-section="guide"]').click();
 }
 await page.locator('#table-view-category').selectOption(String(value));
}
async function idle(page,{acknowledgeTransfers=true}={}){while(true){await page.waitForFunction(()=>!window.__dealTest.busy||document.querySelector('#just-say-no-dialog[open]'));if(!await page.locator('#just-say-no-dialog[open]').count())break;await page.locator('#just-say-no-dialog button').click();}if(acknowledgeTransfers&&await page.locator('#property-transfer-dialog[open]').count())await page.locator('#property-transfer-dialog button').click()}
async function select(page,predicate){const id=await page.evaluate(predicate);await page.locator(`#game [data-card="${id}"]`).click()}
async function playFirst(page){await page.locator('#game [data-card]').first().click();await page.locator('#play-card').click()}
async function conservation(page){assert.equal(await page.evaluate(()=>{const s=window.__dealTest.state;const cards=[...s.draw,...s.discard,...s.players.flatMap(p=>[...p.hand,...p.bank,...p.props,...p.buildings])];return cards.length===106&&new Set(cards.map(c=>c.id)).size===106}),true)}
async function shot(page,name){if(artifacts){await require('node:fs/promises').mkdir(artifacts,{recursive:true});await page.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true})}}

test('setup: 2–4 unique named players, validation, review, cancellation, and private device handoffs',async()=>{
 const p=await open();assert.equal(await p.locator('html').getAttribute('data-theme'),'modern');
 for(const count of [2,3,4]){
  await p.locator('#new').click();await p.locator('#opponent-mode').selectOption('human');await p.locator('#count').selectOption(String(count));await p.locator('#start').click();for(const input of await p.locator('#names input').all())await input.fill('');await p.locator('#start').click();await choose(p,'Back to setup');assert.equal(await p.locator('#names input[aria-invalid=true]').count(),count);
  for(let i=0;i<count;i++)await p.locator(`#player-name-${i}`).fill(i<2?'Chris':`Player ${i+1}`);
  await p.locator('#start').click();await choose(p,'Back to setup');await p.locator('#player-name-1').fill('Alex');await p.locator('#start').click();assert.equal(await p.locator('#wizard-review li').count(),count);await p.locator('#wizard-back').click();assert.equal(await p.locator('#player-name-1').inputValue(),'Alex');await p.locator('#start').click();await p.locator('#start').click();assert.equal(await p.locator('.opponent').count(),count-1);assert.equal(await p.locator('#game [data-card]').count(),0);await p.locator('#reveal').click();assert.equal(await p.locator('#game [data-card]').count(),7);
  const ids=await p.locator('#game [data-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.card));await p.locator('#new').click();await p.locator('#wizard-cancel').click();assert.deepEqual(await p.locator('#game [data-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.card)),ids);
  await p.locator('#end').click();await idle(p);assert.equal(await p.locator('#game [data-card]').count(),0);assert.match(await p.locator('.table-privacy').innerText(),/Alex/);await conservation(p);
 }
 await close(p);
});

test('table colors persist without an appearance selector or alternate layout',async()=>{
 const p=await open();await fixture(p);await p.locator('.appearance-settings').evaluate(el=>el.open=true);
 assert.equal(await p.locator('[data-theme-choice],.theme-settings').count(),0);
 const darkBlue=p.getByRole('button',{name:'Dark Blue',exact:true});
 const blue=p.getByRole('button',{name:'Blue',exact:true});
 assert.equal(await p.locator('#table-color').inputValue(),'#17458a');
 assert.equal(await darkBlue.getAttribute('aria-pressed'),'true');
 assert.equal(await blue.getAttribute('aria-pressed'),'false');
 await blue.click();
 assert.equal(await p.locator('#table-color').inputValue(),'#0064db');
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 await p.locator('.appearance-settings').evaluate(el=>el.open=true);
 assert.equal(await p.locator('#table-color').inputValue(),'#0064db');
 assert.equal(await blue.getAttribute('aria-pressed'),'true');
 await p.locator('#table-hex').fill('#803050');assert.equal(await p.locator('#table-color').inputValue(),'#803050');
 await p.locator('[data-table-color="#27313C"]').click();assert.equal(await p.locator('#table-color').inputValue(),'#27313c');
 await p.locator('#table-hex').fill('oops');assert.equal(await p.locator('#table-hex').getAttribute('aria-invalid'),'true');
 await p.locator('#reset-color').click();assert.equal(await p.locator('#table-color').inputValue(),'#17458a');assert.equal(await darkBlue.getAttribute('aria-pressed'),'true');
 await p.locator('#table-color').evaluate(e=>{e.value='#665533';e.dispatchEvent(new Event('input',{bubbles:true}))});
 await p.reload();await p.waitForFunction(()=>window.__dealTest);assert.equal(await p.locator('#table-color').inputValue(),'#665533');assert.equal(await p.locator('.modern-hand-card').count(),7);await close(p);
 const broken=await open(undefined,{'muha-monopoly-deal-modern-table-color':'bad'});assert.equal(await broken.locator('#table-color').inputValue(),'#17458a');await close(broken);
 const blocked=await open();await blocked.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})});await blocked.reload();await blocked.waitForFunction(()=>window.__dealTest);assert.equal(await blocked.locator('#table-color').inputValue(),'#17458a');await close(blocked);
});

test('screenshot states and responsive layout: 320, 390, 430, 768, 1260 portrait and desktop/landscape',async()=>{
 for(const viewport of [{width:320,height:740},{width:390,height:844},{width:430,height:932},{width:768,height:1024},{width:1260,height:2736},{width:1440,height:900},{width:844,height:390}]){
  const p=await open(viewport);await fixture(p);assert.equal(await p.locator('.opponent').count(),3);
  const rows=await p.locator('.opponent').evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top)));assert.equal(new Set(rows).size,1,'All opponents stay across the top');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No page overflow');await shot(p,`${viewport.width}-table`);
  for(const [type,find] of [['property',()=>window.__dealTest.state.players[0].hand.find(c=>c.name==='New York Avenue').id],['money',()=>window.__dealTest.state.players[0].hand.find(c=>c.type==='money').id],['rent',()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id]]){
   await select(p,find);await p.locator('#preview-open').click();assert.equal(await p.locator('.selected-table-card .deal-face').count(),1);assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),String(type!=='money'));assert.equal(await p.locator('#play-card').getAttribute('aria-disabled'),String(type==='money'));
   const box=await p.locator('.selected-table-card .deal-face').boundingBox();assert.ok(Math.abs(box.width/box.height-.69)<.01,`${viewport.width}: proper selected card ratio`);const action=await p.locator('#end').boundingBox();assert.ok(box.x+box.width<=action.x+1||box.y+box.height<=action.y+1||action.y+action.height<=box.y+1,'Preview does not cover actions');await shot(p,`${viewport.width}-${type}`);await p.locator('#preview-close').click();
  }
  await close(p);
 }
});

test('selection, property placement, banking, Pass Go, 3-play cap, and turn privacy',async()=>{
 const p=await open();await fixture(p);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.name==='New York Avenue').id);await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].name),'New York Avenue');assert.equal(await p.locator('.current-properties .deal-face').count(),1);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.type==='money'&&c.value===4).id);await p.locator('#bank-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank[0].value),4);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),6);
 await p.locator('#game [data-card]').first().click();assert.equal(await p.locator('#bank-card').isDisabled(),true);assert.equal(await p.locator('#play-card').isDisabled(),true);await p.locator('#end').click();await idle(p);assert.equal(await p.locator('.selected-table-card').count(),0);assert.equal(await p.locator('#game [data-card]').count(),0);await conservation(p);await close(p);
});

test('wild flip controls played color; moving a played wild costs one play and normalizes buildings',async()=>{
 const p=await open();await fixture(p,'wild');await p.locator('[data-card]').first().click();assert.equal(await p.locator('#flip-card').isEnabled(),true);await p.locator('#flip-card').click();await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].color),'lightblue');assert.match(await p.locator('.current-properties .wild-half').first().getAttribute('style'),/#77cfe9/);
 await fixture(p,'rearrange');await p.evaluate(()=>{window.__dealTest.state.difficulty='hard';window.__dealTest.render()});await clickTableTool(p,'#move');await p.locator('[data-stack-shift="1"]').click();await p.locator('[data-stack-shift="1"]').click();await p.locator('[data-change-wild]:visible').click();await choose(p,'Light Blue');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),2);await conservation(p);await close(p);
});

test('rent with two doublers charges every opponent, conserves cards, and hides hands during payment',async()=>{
 const p=await open();await fixture(p,'rent',3);await playFirst(p);await choose(p,'Red');await choose(p,'2 doublers');for(let i=1;i<3;i++){await choose(p,'Ready to pay');assert.equal(await p.locator('#game [data-card]').count(),0);await choose(p,0);await choose(p,0)}await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),4);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='double').length),2);await conservation(p);await close(p);
});

test('House and Hotel building placement and rent',async()=>{
 const p=await open();for(const kind of ['house','hotel']){await fixture(p,kind);await playFirst(p);await choose(p,'Brown');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),kind==='house'?1:2);assert.match(await p.locator('.current-properties').innerText(),kind==='house'?/5M/:/9M/);await conservation(p)}await close(p);
});

test('Sly Deal, Forced Deal, and Deal Breaker transfer eligible properties and buildings',async()=>{
 const p=await open();for(const kind of ['sly','forced','breaker']){await fixture(p,kind);await playFirst(p);if(kind==='forced')await choose(p,0);await choose(p,0);await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),kind==='breaker'?3:1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].props.length),kind==='forced'?1:0);if(kind==='breaker')assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),2);await conservation(p);await p.locator('#game-toast button').click()}await close(p);
});

test('Debt Collector and Birthday collect from the chosen debtor / every opponent',async()=>{
 const p=await open();for(const kind of ['debt','birthday']){await fixture(p,kind,3);await playFirst(p);if(kind==='debt')await choose(p,'Alex');for(let i=0;i<(kind==='debt'?1:2);i++){await choose(p,'Ready to pay');await choose(p,0)}await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),kind==='debt'?1:2);await conservation(p)}await close(p);
});

test('Just Say No cancels an action and counter-No restores it',async()=>{
 const p=await open();for(const kind of ['counter','counter-counter']){await fixture(p,kind,2);await playFirst(p);await choose(p,'Alex');await choose(p,'Ready');await choose(p,'Play Just Say No');if(kind==='counter-counter'){await choose(p,'Ready');await choose(p,'Play Just Say No');await choose(p,'Ready to pay');await choose(p,0)}await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),kind==='counter'?0:1);await conservation(p)}await close(p);
});

test('payment breaks sets, normalizes buildings, allows insufficient assets without change',async()=>{
 const p=await open();await fixture(p,'pay-property',2);await playFirst(p);await choose(p,'Alex');await choose(p,'Ready to pay');await choose(p,'Mediterranean');await choose(p,'House');await choose(p,'Baltic');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].buildings.length),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),2);await conservation(p);await close(p);
});

test('discard down to seven, next-player draw, victory, and readable game summary',async()=>{
 const p=await open();await fixture(p,'discard',2);await choose(p,0);await choose(p,0);await idle(p);await p.locator('#end').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),5);await conservation(p);
 await fixture(p,'win',2);await playFirst(p);await choose(p,'Game summary');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.winner),'Chris');
 const summary=p.locator('.game-over-banner');
 await summary.getByRole('heading',{name:'Chris wins!'}).waitFor();
 const sizes=await summary.locator('.game-over-controls > *').evaluateAll(buttons=>buttons.map(button=>getComputedStyle(button).fontSize));
 assert.equal(new Set(sizes).size,1,JSON.stringify(sizes));
 await summary.getByRole('button',{name:'Open move history'}).click();
 await p.locator('#action-history[open]').waitFor();
 await p.keyboard.press('Escape');await conservation(p);await close(p);
});

test('all 58 card designs and every table-view category work in the card-table layout',async()=>{
 const p=await open();await fixture(p);await p.locator('.appearance-settings').evaluate(el=>el.open=true);for(const theme of ['modern']){
  await p.locator('#rules').click();const views=await p.locator('#table-view-category option').count();for(let i=0;i<views;i++){await selectTableCategory(p,i);assert.ok((await p.locator('#table-view-title').innerText()).length);}
  const cardOption=await p.locator('#table-view-category option').filter({hasText:'Cards'}).getAttribute('value');await selectTableCategory(p,cardOption);await p.locator('#catalog-type').selectOption('all');assert.match(await p.locator('.catalog-position').innerText(),/58/);
  for(let i=0;i<58;i++){assert.equal(await p.locator('.catalog-face').count(),1);if(theme==='modern'){assert.equal(await p.locator('.modern-catalog-face .deal-face').isVisible(),true);const box=await p.locator('.modern-catalog-face .deal-face').boundingBox();assert.ok(box.height>100&&box.width>80,'Catalog card is visible');}await p.locator('#design-next').click();}assert.match(await p.locator('.catalog-position').innerText(),/^1 \/ 58/);
  for(const type of ['property','action','money']){await p.locator('#catalog-type').selectOption(type);assert.ok((await p.locator('.catalog-copy-count').innerText()).includes('Deck:'));}
  await shot(p,`${theme}-catalog`);await p.locator('#table-view-close').click();
 }await close(p);
});

test('invalid action attempts spend no plays: no eligible buildings, steals, standalone No/doubler, or matching rent',async()=>{
 const p=await open();
 for(const action of ['house','hotel','sly','forced','breaker','no','double','rent']){
  await p.evaluate(async action=>{const {createGame,deck}=await import('./engine.mjs');const s=createGame(['Chris','Alex']);s.players.forEach(p=>{p.hand=[];p.props=[];p.bank=[];p.buildings=[]});s.draw=deck();s.discard=[];s.plays=0;const index=s.draw.findIndex(c=>c.action===action);s.players[0].hand.push(s.draw.splice(index,1)[0]);if(action==='rent'){const i=s.draw.findIndex(c=>c.type==='money');s.players[1].bank.push(s.draw.splice(i,1)[0]);}window.__dealTest.setState(s)},action);
  await playFirst(p);await choose(p,'OK');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);assert.equal(await p.locator('#game [data-card]').count(),1);await conservation(p);
 }await close(p);
});

test('Any Color Rent targets only the selected opponent; multicolor property requires a color choice',async()=>{
 const p=await open();await p.evaluate(async()=>{const {createGame,deck}=await import('./engine.mjs');const s=createGame(['Chris','Alex','Sam']);s.draw=deck();s.discard=[];s.plays=0;s.players.forEach(p=>{p.hand=[];p.props=[];p.bank=[];p.buildings=[]});const take=fn=>s.draw.splice(s.draw.findIndex(fn),1)[0];s.players[0].hand.push(take(c=>c.action==='rent'&&c.colors.length===10),take(c=>c.type==='property'&&c.colors.length===10));s.players[0].props.push(take(c=>c.name==='New York Avenue'));s.players[1].bank.push(take(c=>c.type==='money'&&c.value===2));s.players[2].bank.push(take(c=>c.type==='money'&&c.value===2));window.__dealTest.setState(s)});
 await playFirst(p);await choose(p,'Orange');await choose(p,'Sam');await choose(p,'Ready to pay');await choose(p,0);await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[2].bank.length),0);
 if(await p.locator('#reveal').count())await p.locator('#reveal').click();await playFirst(p);await choose(p,'Dark Blue');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.value===0).color),'blue');await conservation(p);await close(p);
});

test('complete sets resist Sly/Forced Deal; no-assets payment completes without touching a private hand',async()=>{
 const p=await open();await fixture(p,'breaker',2);await p.evaluate(async()=>{const s=window.__dealTest.state;const c=s.players[0].hand.pop();s.draw.push(c);const index=s.draw.findIndex(c=>c.action==='sly');s.players[0].hand.push(s.draw.splice(index,1)[0]);window.__dealTest.render()});await playFirst(p);await choose(p,'OK');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].props.length),3);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await fixture(p,'debt',2);await p.evaluate(()=>{const s=window.__dealTest.state;s.draw.push(...s.players[1].bank.splice(0));s.players[1].hand.push(s.draw.pop());window.__dealTest.render()});await playFirst(p);await choose(p,'Alex');await choose(p,'Ready to pay');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),0);await conservation(p);await close(p);
});

test('large private hands scroll through mandatory discards, then allow normal selection; long names stay contained',async()=>{
 for(const viewport of [{width:320,height:740},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p);
  await p.evaluate(()=>{const s=window.__dealTest.state;s.players[0].hand.push(...s.draw.splice(0,20));s.players[1].name='<img src=x onerror=oops>';s.players[2].name='AReallyLongPlayerNameXYZ';window.__dealTest.render()});
  await p.locator('#choice[open]').waitFor();
  assert.equal(await p.locator('.opponent img').count(),0);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.equal(await p.locator('#options button').count(),27);
  await p.locator('#options button').last().scrollIntoViewIfNeeded();
  assert.ok(await p.locator('#options button').last().evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
  assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),'true');
  for(let i=0;i<20;i++)await choose(p,0);
  await idle(p);assert.equal(await p.locator('[data-card]').count(),7);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),20);
  const hand=p.locator('#game .cards');
  await p.locator('[data-card]').first().click();await p.locator('[data-card]').last().click();
  assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),2);
  if(viewport.width===320)assert.ok(await hand.evaluate(el=>el.scrollLeft>0));
  await p.locator('[data-card]').first().click();assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),1);
  await conservation(p);await close(p);
 }
});

test('catalog card proportions, action medallions and text fit across all designs at phone and desktop sizes',async()=>{
 for(const viewport of [{width:240,height:568},{width:320,height:740},{width:844,height:390},{width:1440,height:900}]){
  const p=await open(viewport);await p.locator('#rules').click();await p.locator('#table-view-category').selectOption('1');
  for(let i=0;i<58;i++){
   const issue=await p.locator('.modern-catalog-face .deal-face').evaluate(face=>{const r=face.getBoundingClientRect();const pieces=[...face.querySelectorAll('.face-instructions,.money-medallion,.action-medallion,.face-rent,.face-property-name')];return pieces.flatMap(el=>{const p=el.getBoundingClientRect();return p.bottom>r.bottom+2||p.left<r.left-2||p.right>r.right+2?[{card:face.getAttribute('aria-label'),piece:el.className,bottom:p.bottom,faceBottom:r.bottom,left:p.left,right:p.right,faceRight:r.right}]:[]})});assert.deepEqual(issue,[],`All content fits for catalog design ${i+1} at ${viewport.width}px`);
   if(artifacts&&viewport.width===320&&i%4===0){await p.locator('.modern-catalog-face .deal-face').screenshot({path:path.join(artifacts,`design-${i}.png`)})}
   await p.keyboard.press('ArrowRight');
  }
  await p.keyboard.press('Escape');assert.equal(await p.locator('#table-viewer').getAttribute('open'),null);await close(p);
 }
});

async function responsiveIssues(page){return page.evaluate(()=>{
 const issues=[];
 if(document.documentElement.scrollWidth>innerWidth+1)issues.push(`page width ${document.documentElement.scrollWidth} > ${innerWidth}`);
 const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
 for(const el of document.querySelectorAll('dialog[open]')){const r=el.getBoundingClientRect();if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)issues.push(`dialog ${el.id} outside viewport: ${JSON.stringify(r.toJSON())}`)}
 for(const el of document.querySelectorAll('[data-fit-label],.player h3,.player .group>strong,.player .group>div,.card>strong,.catalog-face>h3,.table-view-heading h2,#question,.wizard-heading h2,#setup-wizard h3,.privacy h2,.round-action,.table-tools button,.game-top-actions button,#options button,.wizard-actions button')){
  if(!visible(el))continue;
  const style=getComputedStyle(el);
  if(!el.matches('#question,#options button,.table-tools button,#setup-wizard h2,#setup-wizard h3')&&!['nowrap','pre'].includes(style.whiteSpace))issues.push(`label wraps: ${el.className||el.id||el.tagName} ${el.textContent.trim()}`);
  if(el.scrollWidth>el.clientWidth+2&&!['auto','scroll'].includes(style.overflowX))issues.push(`label clipped: ${el.textContent.trim()}`);
 }
 for(const face of document.querySelectorAll('.selected-table-card .deal-face,.modern-catalog-face .deal-face')){
  if(!visible(face))continue;
  const r=face.getBoundingClientRect();
  for(const el of face.querySelectorAll('.face-property-name,.face-rent,.face-instructions,.money-medallion,.action-medallion')){
   const e=el.getBoundingClientRect();if(e.bottom>r.bottom+2||e.top<r.top-2||e.left<r.left-2||e.right>r.right+2)issues.push(`card content clipped: ${face.getAttribute('aria-label')} ${el.className}`);
  }
 }
 const readingPane=document.querySelector('#table-viewer[open] .table-view-body');
 if(readingPane&&getComputedStyle(readingPane).overflowY==='hidden'){
  const pane=readingPane.getBoundingClientRect();
  for(const child of readingPane.children){if(visible(child)&&child.getBoundingClientRect().bottom>pane.bottom+2)issues.push(`reading pane clipped: ${child.id}`);}
 }
 for(const label of document.querySelectorAll('.opponent .inspect-label,.opponent-count,.opponent-bank')){
  if(!visible(label))continue;
  const panel=label.closest('.opponent').getBoundingClientRect(),r=label.getBoundingClientRect();
  if(r.top<panel.top-1||r.bottom>panel.bottom+1)issues.push(`opponent label clipped: ${label.textContent.trim()}`);
 }
 const face=document.querySelector('.selected-table-card'),stage=document.querySelector('.card-stage');
 if(face&&visible(face)){const r=face.getBoundingClientRect(),s=stage.getBoundingClientRect();if(r.left<s.left-1||r.right>s.right+1||r.top<s.top-1||r.bottom>s.bottom+1)issues.push(`preview outside stage: ${JSON.stringify({card:r.toJSON(),stage:s.toJSON()})}`);}
 return issues;
})}

test('responsive matrix: readable controls and no clipped page, dialogs, or selected cards in the card-table layout',async()=>{
 const sizes=[[320,240],[480,240],[844,240],[240,568],[280,653],[320,568],[360,640],[375,667],[390,844],[414,896],[430,932],[480,320],[568,320],[600,480],[601,480],[667,375],[768,1024],[820,1180],[1024,768],[1280,720],[1440,900],[1920,1080]];
 const issues=[];
 for(const [width,height] of sizes){
  const p=await open({width,height});await fixture(p);await p.evaluate(()=>{const s=window.__dealTest.state;s.players.forEach((p,i)=>p.name=['Christopher WWWWWWWWWWWW','AlexandriaWithALongNameXX','WWWWWWWWWWWWWWWWWWWWWWWW','AReallyLongPlayerNameXYZ'][i]);window.__dealTest.render()});
  for(const theme of ['modern']){
   await p.locator('.appearance-settings').evaluate(el=>el.open=true);
   issues.push(...(await responsiveIssues(p)).map(issue=>`${width}×${height} ${theme} settings: ${issue}`));
   await p.locator('.appearance-settings').evaluate(el=>el.open=false);await p.locator('#game [data-card]').first().click();
   issues.push(...(await responsiveIssues(p)).map(issue=>`${width}×${height} selected: ${issue}`));
   await p.locator('#rules').click();for(const name of ['Rules','Cards','Table activity']){
    await p.locator('#table-view-category').selectOption({label:name});issues.push(...(await responsiveIssues(p)).map(issue=>`${width}×${height} ${theme} ${name}: ${issue}`));
    if(name==='Cards'){const face=p.locator('.modern-catalog-face .deal-face');const box=await face.boundingBox();if(box.width<40||box.height<100)issues.push(`${width}×${height} ${theme}: catalog too small (${box.width}×${box.height})`);}
   }await p.locator('#table-view-close').click();
   await p.locator('#new').click();await p.locator('#start').click();issues.push(...(await responsiveIssues(p)).map(issue=>`${width}×${height} ${theme} wizard: ${issue}`));await p.locator('#wizard-cancel').click();
   if(artifacts&&[240,320,601,667,1920].includes(width))await shot(p,`responsive-${width}-${height}-${theme}`);
  }
  await close(p);
 }
 assert.deepEqual(issues,[]);
});

test('touch and live rotation keep selection, controls, labels, and hand privacy responsive',async()=>{
 const p=await open({width:390,height:844},undefined,{isMobile:true,hasTouch:true,deviceScaleFactor:3});await fixture(p);await p.locator('[data-card]').first().tap();
 const id=await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card');
 for(const [width,height] of [[844,390],[320,568],[568,320],[240,568],[1024,768],[390,844]]){
  await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),id);assert.deepEqual(await responsiveIssues(p),[],`${width}×${height} rotation`);assert.equal(await p.locator('#play-card').isEnabled(),true);
 }
 await p.locator('#play-card').tap();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),1);await p.reload();await p.waitForFunction(()=>window.__dealTest);await p.setViewportSize({width:844,height:390});assert.equal(await p.locator('#reveal').count(),0);assert.equal(await p.locator('#game [data-card]').count(),6);await close(p);
});

test('closing preview and reloading preserve the completed deal and revealed hand',async()=>{
 const p=await open({width:390,height:844});await fixture(p);
 await p.locator('[data-card]').first().click();await p.locator('#play-card').click();await idle(p);
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();await p.locator('#preview-close').click();
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await p.reload();await p.locator('#game [data-card]').first().waitFor();
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 assert.equal(await p.locator('#reveal').count(),0);
 assert.equal(await p.locator('#game [data-card]').count(),6);await close(p);
});

test('hosted keyboard and header collapse preserve the frame',async()=>{
 const p=await open({width:390,height:844});await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').waitFor();
 await frame.locator('#ready-new').click();await frame.locator('#start').click();await frame.locator('#names input').first().focus();
 const height=await p.locator('#gameFrame').evaluate(el=>el.clientHeight);
 await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,value:400});visualViewport.dispatchEvent(new Event('resize'));});
 assert.equal(await p.locator('#gameFrame').evaluate(el=>el.clientHeight),height);
 await frame.locator('#wizard-cancel').click();await frame.locator('body').evaluate(el=>el.dataset.sessionMarker='same-document');
 await p.locator('#toolbarCollapseButton').click();await p.locator('#toolbarCollapseButton').click();
 assert.equal(await frame.locator('body').getAttribute('data-session-marker'),'same-document');await close(p);
});

test('opponent property and bank previews fit completely on phones and landscape',async()=>{
 for(const viewport of [{width:390,height:680},{width:320,height:568},{width:844,height:390}]){
  const p=await open(viewport);await fixture(p,'hand',4);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const player of s.players.slice(1)){for(const zone of ['props','bank']){for(let i=0;i<3;i++){const index=s.draw.findIndex(c=>zone==='props'?c.type==='property'&&c.colors.length===1:c.type==='money');player[zone].push(s.draw.splice(index,1)[0]);}}}window.__dealTest.render()});
  assert.equal(await p.locator('.opponent-bank-preview .public-mini').count(),0);
  assert.equal(await p.locator('.opponent-bank-preview').first().innerText().then(text=>text.includes('3 cards')),true);
  for(const opponent of await p.locator('.opponent').all()){
   await opponent.scrollIntoViewIfNeeded();
   const issues=await opponent.evaluate(panel=>{const issues=[];for(const selector of ['.opponent-groups']){const pane=panel.querySelector(selector),r=pane.getBoundingClientRect();for(const child of pane.querySelectorAll('.public-mini,.group-caption')){const c=child.getBoundingClientRect();if(c.top<r.top-1||c.bottom>r.bottom+1)issues.push(selector+' clips '+child.className);}if(r.bottom>panel.getBoundingClientRect().bottom+1)issues.push(selector+' outside panel');}return issues;});
   assert.deepEqual(issues,[],`${viewport.width}px public cards fit`);
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.locator('.opponent-bank-preview').first().click();await p.locator('#table-viewer[open]').waitFor();await p.locator('#table-view-close').click();
  await p.locator('.opponent-properties').first().click();await p.locator('#table-viewer[open]').waitFor();await p.locator('#table-view-close').click();
  if(artifacts)await shot(p,`opponent-assets-${viewport.width}`);await close(p);
 }
});

test('hosted setup starts at top and focused name stays above the keyboard',async()=>{
 const p=await open({width:390,height:700});await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').click();await frame.locator('#opponent-mode').selectOption('human');await frame.locator('#count').selectOption('4');await frame.locator('#start').click();
 const initial=await frame.locator('#setup-wizard').evaluate(w=>({top:w.getBoundingClientRect().top,fields:[...w.querySelectorAll('#names input')].map(i=>({top:i.getBoundingClientRect().top,bottom:i.getBoundingClientRect().bottom})),height:innerHeight}));
 assert.ok(initial.top<=9);assert.ok(initial.fields.every(r=>r.top>=0&&r.bottom<initial.height),'Both name inputs immediately visible');
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await game.evaluate(()=>{window.__setupPageScrolls=0;Element.prototype.scrollIntoView=function(){window.__setupPageScrolls++};});
 await frame.locator('#names input').first().focus();
 const initialFieldHeight=await frame.locator('#names input').first().evaluate(el=>el.getBoundingClientRect().height);
 const initialFrameHeight=await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height);
 await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,value:420});visualViewport.dispatchEvent(new Event('resize'));});
 await frame.locator('#names input').first().fill('Chris');
 await frame.locator('#names input').last().focus();
 await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,350)));
 const field=await frame.locator('#names input').last().boundingBox();assert.ok(field.y+field.height<=420,'Focused field is above keyboard');
 assert.equal(await p.locator('#gameFrame').evaluate(f=>f.getBoundingClientRect().height),initialFrameHeight,'Keyboard does not resize the table');
 await frame.locator('#names input').first().fill('Chris Muha');assert.equal(await frame.locator('#names input').first().inputValue(),'Chris Muha');
 // Simulate keyboard animation and Safari panning, including repeated events.
 for(const [height,offsetTop] of [[390,20],[350,45],[420,0]]){
  await p.evaluate(({height,offsetTop})=>{
   Object.defineProperty(visualViewport,'height',{configurable:true,value:height});
   Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:offsetTop});
   for(let i=0;i<8;i++){visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));}
  },{height,offsetTop});
  await game.evaluate(()=>new Promise(resolve=>setTimeout(resolve,350)));
  assert.equal(await p.locator('#gameFrame').evaluate(f=>f.getBoundingClientRect().height),initialFrameHeight,'Table stays stable during keyboard panning');
  const fit=await frame.locator('#setup-wizard').evaluate(w=>{
   const section=w.querySelector('[data-wizard-step="2"]'),r=w.getBoundingClientRect();
   return {width:r.width,height:r.height,scroll:section.scrollHeight-section.clientHeight,fields:[...w.querySelectorAll('#names input')].map(i=>({top:i.getBoundingClientRect().top,bottom:i.getBoundingClientRect().bottom})),bottom:r.bottom};
  });
  const frameTop=await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().top);
  assert.ok(fit.bottom+frameTop<=height+offsetTop+1,'Setup dialog fits above keyboard');
  assert.equal(fit.width,390);assert.ok(fit.scroll<=1,'Names fit without scrolling: '+JSON.stringify(fit));
  assert.equal(await frame.locator('#names input').first().evaluate(el=>el.getBoundingClientRect().height),initialFieldHeight,'Keyboard never changes field sizing');
  assert.ok(fit.fields.every(r=>r.top>=0&&r.bottom<=fit.bottom),'All four names remain visible');
 }
 assert.equal(await game.evaluate(()=>window.__setupPageScrolls),0,'Keyboard updates never scroll the page or iframe');
 const settled=await frame.locator('#names input').last().boundingBox();assert.ok(settled.y+settled.height<=420);
 await close(p);
});

test('starting-screen and table settings buttons open settings; Wilds directly opens rearranging',async()=>{
 for(const hosted of [false,true]){
  const p=await open({width:390,height:700});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await game.locator('#ready-settings').click();await game.locator('#appearance-dialog[open]').waitFor();
  await game.locator('#appearance-dialog .wizard-heading button').click();
  await fixture(game,'wild',2);
  await game.evaluate(()=>{const t=window.__dealTest,s=t.state,c=s.players[0].hand.pop();c.color=c.colors[0];s.players[0].props.push(c);t.render();});
  await clickTableTool(game,'#table-settings');await game.locator('#appearance-dialog[open]').waitFor();await game.locator('#appearance-dialog .wizard-heading button').click();
  const before=await game.evaluate(()=>window.__dealTest.state.plays);
  await clickTableTool(game,'#wilds');await game.locator('#choice[open]').waitFor();assert.match(await game.locator('#question').innerText(),/Move a wild/);
  await game.locator('#options button').nth(1).click();await game.locator('#choice[open]').waitFor();assert.match(await game.locator('#question').innerText(),/property color/);
  await game.locator('#options button').last().click();await idle(game);
  assert.equal(await game.evaluate(()=>window.__dealTest.state.plays),before+1);
  await conservation(game);await close(p);
 }
});

test('setup locks touch panning and background scrolling until closed, standalone and hosted',async()=>{
 for(const hosted of [false,true]){
  const p=await open({width:390,height:700},undefined,{isMobile:true,hasTouch:true});
  let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await game.locator('#ready-new').click();await game.locator('#start').click();await game.locator('#names input').first().focus();
  const documents=hosted?[p,game]:[game];
  for(const target of documents){
   const lock=await target.evaluate(()=>{
    const pan=new Event('touchmove',{bubbles:true,cancelable:true}),wheel=new Event('wheel',{bubbles:true,cancelable:true});
    document.body.dispatchEvent(pan);document.body.dispatchEvent(wheel);window.scrollTo(0,200);
    return {pan:pan.defaultPrevented,wheel:wheel.defaultPrevented,y:scrollY,position:getComputedStyle(document.body).position};
   });
   assert.deepEqual({...lock,position:undefined},{pan:true,wheel:true,y:0,position:undefined});
   assert.notEqual(lock.position,'fixed');
  }
  await game.locator('#names input').first().fill('Chris');assert.equal(await game.locator('#names input').first().inputValue(),'Chris');
  await game.locator('#wizard-cancel').click();
  for(const target of documents){
   await target.waitForFunction(()=>!document.documentElement.classList.contains('deal-setup-locked'));
   assert.equal(await target.evaluate(()=>{const event=new Event('touchmove',{bubbles:true,cancelable:true});document.body.dispatchEvent(event);return event.defaultPrevented;}),false);
  }
  await close(p);
 }
});



async function swipePreview(page,dx,dy=0){
 const face=page.locator('.selected-table-card');await face.scrollIntoViewIfNeeded();
 const box=await face.boundingBox(),x=box.x+box.width/2,y=box.y+Math.min(box.height/2,100);
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up();
}
test('selected-card swipes browse and wrap the hand without plays; Bank uses the displayed card',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id));
 await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();
 await p.locator('.selected-table-card').evaluate(el=>el.dataset.previewIdentity='preserved');
 await swipePreview(p,-90);assert.equal(await p.locator('.selected-table-card').getAttribute('data-preview-identity'),'preserved');assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[1]));
 assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),'false');assert.equal(await p.locator('#play-card').getAttribute('aria-disabled'),'true');
 await swipePreview(p,90);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[0]));
 await swipePreview(p,90);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids.at(-1)));
 await swipePreview(p,-90);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[0]));
 await swipePreview(p,15);await swipePreview(p,20,80);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[0]));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await swipePreview(p,-90);await p.locator('#bank-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank[0].id),ids[1]);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await conservation(p);await close(p);
});
test('preview buttons and arrow keys preserve wild side, private hands, and single-card selection',async()=>{
 const p=await open();await fixture(p,'hand',2);await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();
 await p.locator('#preview-next').click();await p.locator('#preview-previous').click();
 assert.match(await p.locator('#selected-card-help').innerText(),/1 \/ 7/);
 await p.locator('.selected-table-card').focus();await p.keyboard.press('ArrowLeft');assert.match(await p.locator('#selected-card-help').innerText(),/7 \/ 7/);
 await p.keyboard.press('ArrowRight');assert.match(await p.locator('#selected-card-help').innerText(),/1 \/ 7/);
 await p.locator('.selected-table-card').dispatchEvent('pointercancel');assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await p.locator('#preview-close').click();assert.equal(await p.locator('.selected-table-card').count(),0);assert.equal(await p.locator('#preview-next').count(),0);
 await fixture(p,'wild',2);await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();assert.equal(await p.locator('#preview-next').getAttribute('aria-disabled'),'true');
 const id=await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card');await swipePreview(p,-90);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),id);
 await p.locator('#flip-card').click();await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].color),'lightblue');
 await close(p);
});

test('touch swipe changes preview while vertical touch scroll preserves selection',async t=>{
 if(browser.browserType().name()!=='chromium'){t.skip('Chromium touch injection');return;}
 const p=await open({width:390,height:844},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 await p.locator('[data-card]').first().tap();await p.locator('#preview-open').tap();
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id));
 const session=await p.context().newCDPSession(p);
 async function touch(dx,dy){
  await p.locator('.selected-table-card').scrollIntoViewIfNeeded();const r=await p.locator('.selected-table-card').boundingBox(),x=r.x+r.width/2,y=r.y+100;
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await touch(-100,0);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[1]));
 await touch(0,-100);assert.equal(await p.locator('[data-card][aria-pressed=true]').getAttribute('data-card'),String(ids[1]));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);await session.detach();await close(p);
});

test('hosted phone enlarged cards keep controls accessible through game scrolling',async()=>{
 for(const viewport of [{width:390,height:700},{width:375,height:667},{width:430,height:800}]){
  const p=await open(viewport);await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
  const frame=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await fixture(frame,'hand',2);
  const designs=await frame.evaluate(async()=>{const {deck}=await import('./engine.mjs');return [...new Map(deck().map(c=>[c.name,{id:c.id,name:c.name}])).values()]});
  for(const {id,name} of designs){
   // Keep a realistic seven-card hand; large-hand layout has separate coverage.
   await frame.evaluate(async id=>{const {deck}=await import('./engine.mjs');const s=window.__dealTest.state,cards=deck(),card=cards.find(c=>c.id===id);s.players[0].hand=[card,...cards.filter(c=>c!==card).slice(0,6)];const held=new Set(s.players[0].hand);s.draw=cards.filter(c=>!held.has(c));s.players[1].hand=[];window.__dealTest.setState(s)},id);
   await frame.locator(`[data-card="${id}"]`).evaluate(el=>el.click());await frame.locator('#preview-open').click();
   const layout=await frame.evaluate(()=>({height:innerHeight,scroll:document.documentElement.scrollHeight,sections:[...document.querySelectorAll('.deal-table>*,.card-stage,.deal-actions,.draw-deck')].map(e=>[e.className,e.getBoundingClientRect().height]),card:document.querySelector('.selected-table-card').getBoundingClientRect().toJSON(),controls:document.querySelector('.current-stats').getBoundingClientRect().toJSON()}));
   assert.ok(layout.scroll<=layout.height+1,`${viewport.width} ${name}: ${JSON.stringify(layout)}`);
   assert.ok(layout.card.width<=231);assert.ok(layout.controls.bottom<=await frame.locator('body').evaluate(el=>el.scrollHeight)+1);await frame.locator('#discard-card').scrollIntoViewIfNeeded();assert.ok(await frame.locator('#discard-card').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1}));
   await frame.locator('#preview-close').click();
  }
  assert.ok((await frame.locator('.modern-hand-card').first().boundingBox()).width<=117);
  await conservation(frame);await close(p);
 }
});

async function dragHandCard(page,card,target,{wait=true}={}){
 await card.scrollIntoViewIfNeeded();const from=await card.boundingBox(),to=await target.boundingBox();
 await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
 const sortingTarget=await target.getAttribute('data-card');
 const targetX=to.x+to.width*(sortingTarget!==null?0.8:0.5);
 await page.mouse.move(targetX,to.y+to.height/2,{steps:14});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
 await page.mouse.up();if(wait)await idle(page);
}
test('dropping hand cards banks or plays the dropped card; invalid and cancelled drops spend nothing',async()=>{
 const p=await open();await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id));
 await dragHandCard(p,p.locator(`[data-card="${ids[1]}"]`),p.locator('.current-properties'));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);assert.match(await p.locator('#blocked-play-reason').innerText(),/Money cards belong in the Bank/);await p.locator('#blocked-play button').click();
 await dragHandCard(p,p.locator(`[data-card="${ids[0]}"]`),p.locator('.current-bank'));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank[0].id),ids[0]);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await dragHandCard(p,p.locator(`[data-card="${ids[5]}"]`),p.locator('.current-properties'));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].id),ids[5]);
 await dragHandCard(p,p.locator(`[data-card="${ids[1]}"]`),p.locator('.current-bank'));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank[1].id),ids[1]);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 const source=p.locator('[data-card]').first();await source.scrollIntoViewIfNeeded();const r=await source.boundingBox();
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.down();await p.mouse.move(5,5,{steps:10});await p.keyboard.press('Escape');await p.mouse.up();
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);assert.equal(await p.locator('.hand-drag-ghost').count(),0);
 await p.evaluate(()=>{window.__dealTest.state.plays=3;window.__dealTest.render()});
 await dragHandCard(p,p.locator('[data-card]').first(),p.locator('.current-bank'));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),2);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
 await conservation(p);await close(p);
});
test('whole hand cards have no overlap; end cards and close focus ring stay inside their panes',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 const issues=await p.locator('.cards').evaluate(strip=>{
  const cards=[...strip.querySelectorAll('[data-card]')],issues=[];
  for(let i=0;i<cards.length;i++){const r=cards[i].getBoundingClientRect(),s=strip.getBoundingClientRect();if(r.top<s.top||r.bottom>s.bottom)issues.push('vertical clipping');if(i&&r.left<cards[i-1].getBoundingClientRect().right)issues.push('overlapping cards');}
  strip.scrollLeft=strip.scrollWidth;return issues;
 });assert.deepEqual(issues,[]);
 await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)));
 const end=await p.locator('.cards').evaluate(strip=>{const r=strip.lastElementChild.getBoundingClientRect(),s=strip.getBoundingClientRect();return r.left>=s.left&&r.right<=s.right+1});assert.ok(end);
 if(artifacts)await shot(p,'hand-without-clipping');
 await p.locator('[data-card]').last().click();await p.locator('#preview-open').click();await p.locator('#preview-close').focus();
 if(artifacts)await shot(p,'preview-close-outline');
 assert.ok(await p.locator('#preview-close').evaluate(el=>parseFloat(getComputedStyle(el).outlineOffset)<0));
 await p.locator('#preview-close').click();assert.equal(await p.locator('.selected-table-card').count(),0);
 await close(p);
});
test('touch hold and drag drops a card on Properties without scrolling or spending extra plays',async t=>{
 if(browser.browserType().name()!=='chromium'){t.skip('Chromium touch injection');return;}
 const p=await open({width:390,height:844},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 const source=p.locator('[data-card]').first();await source.scrollIntoViewIfNeeded();const r=await source.boundingBox(),target=await p.locator('.current-properties').boundingBox();
 const id=await source.getAttribute('data-card'),session=await p.context().newCDPSession(p),x=r.x+r.width/2,y=r.y+r.height/2;
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await new Promise(resolve=>setTimeout(resolve,300));
 for(let i=1;i<=10;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(target.x+target.width/2-x)*i/10,y:y+(target.y+target.height/2-y)*i/10}]});
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0]?.id),Number(id));assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.locator('.hand-drag-ghost').count(),0);await conservation(p);await session.detach();await close(p);
});

test('hand sorting still reorders freely and dropping an action on Properties plays it',async()=>{
 const p=await open(undefined,{'muha-deal-settings-v1':JSON.stringify({allowPassGoOverflow:true})});await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id));
 await dragHandCard(p,p.locator(`[data-card="${ids[0]}"]`),p.locator(`[data-card="${ids[2]}"]`));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand[2].id),ids[0],JSON.stringify({before:ids,after:await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id)),toast:await p.locator('#game-toast').innerText()}));assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await dragHandCard(p,p.locator(`[data-card="${ids[3]}"]`),p.locator('.current-properties'),{wait:false});
 await choose(p,0);await idle(p);
 assert.ok(await p.evaluate(id=>window.__dealTest.state.discard.some(c=>c.id===id),ids[3]));
 assert.equal(await p.locator('[data-card]').count(),7);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await conservation(p);await close(p);
});

test('single click selects actions with the hand visible; double click enlarges and Close preserves the hand',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 const id=await p.locator('[data-card]').first().getAttribute('data-card');
 await p.locator('[data-card]').first().click();assert.equal(await p.locator('.selected-table-card').count(),0);
 assert.equal(await p.locator(`[data-card="${id}"]`).getAttribute('aria-pressed'),'true');assert.equal(await p.locator('.cards').isVisible(),true);assert.equal(await p.locator('#play-card').isVisible(),true,await p.locator('#play-card').evaluate(el=>JSON.stringify({style:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility,disabled:el.getAttribute('aria-disabled'),parent:getComputedStyle(el.parentElement).display,rect:el.getBoundingClientRect().toJSON(),table:el.closest('.deal-table').className})));
 await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,380)));
 await p.locator(`[data-card="${id}"]`).dblclick();await p.locator('.selected-table-card').waitFor();
 const stateBefore=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await p.locator('#preview-close').click();assert.equal(await p.locator('.selected-table-card').count(),0);assert.equal(await p.locator('.cards').isVisible(),true);
 assert.equal(await p.locator(`[data-card="${id}"]`).getAttribute('aria-pressed'),'true');assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),stateBefore);
 await p.locator('#preview-open').click();await p.locator('#preview-close').click();assert.equal(await p.locator('.cards').isVisible(),true);
 await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].id),Number(id));
 await conservation(p);await close(p);
});
test('double tapping a hand card opens preview and closing keeps every hand card available',async()=>{
 const p=await open({width:390,height:844},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 await p.locator('[data-card]').first().tap();assert.equal(await p.locator('.selected-table-card').count(),0);
 await p.locator('[data-card]').first().tap();await p.locator('.selected-table-card').waitFor();
 await p.locator('#preview-close').tap();assert.equal(await p.locator('.cards').isVisible(),true);assert.equal(await p.locator('[data-card]').count(),7);
 await p.locator('[data-card]').nth(1).tap();assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),'false');assert.equal(await p.locator('.selected-table-card').count(),0);
 await close(p);
});
test('Monopoly Deal starts with a collapsed casino header; expansion keeps the game and other games start expanded',async()=>{
 const p=await open({width:390,height:700});await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').waitFor();
 assert.equal(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded'),'false');
 await p.evaluate(()=>window.postMessage({type:'muha-deal-started'},location.origin));
 assert.equal(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded'),'false');
 await frame.locator('#ready-new').click();await frame.locator('#start').click();await frame.locator('#names input').first().fill('Chris');await frame.locator('#start').click();
 assert.equal(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded'),'false');
 await frame.locator('#start').click();await p.waitForFunction(()=>document.querySelector('#toolbarCollapseButton').getAttribute('aria-expanded')==='false');
 const dealt=await frame.locator('.modern-hand-card').count();assert.equal(dealt,7);
 await p.locator('#toolbarCollapseButton').click();assert.equal(await frame.locator('.modern-hand-card').count(),dealt);
 await p.evaluate(()=>launchGame('yahtzee'));
 await p.waitForFunction(()=>document.querySelector('#gameFrame').contentWindow.location.pathname.includes('/yahtzee/'));
 await p.frameLocator('#gameFrame').locator('body').evaluate(()=>parent.postMessage({type:'muha-deal-started'},location.origin));
 await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)));
 assert.equal(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded'),'true');
 await close(p);
});

test('closing enlarged cards never hides hands; Reveal is only offered at a turn handoff',async()=>{
 const p=await open();await fixture(p,'hand',2);
 assert.equal(await p.locator('#hide,#hide-hand').count(),0);
 await p.locator('[data-card]').first().focus();await p.keyboard.press('Enter');assert.equal(await p.locator('.selected-table-card').count(),0);
 await p.keyboard.press('Enter');await p.locator('.selected-table-card').waitFor();await p.locator('#preview-close').click();
 assert.equal(await p.locator('.cards').isVisible(),true);assert.equal(await p.locator('#reveal').count(),0);
 await p.locator('#end').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.turn),1);
 assert.equal(await p.locator('.cards').count(),0);await p.locator('#reveal').click();assert.equal(await p.locator('[data-card]').count(),7);
 await close(p);
});

async function horizontalWheel(target,dx){
 await target.evaluate((el,dx)=>{const time=window.__wheelInputTime||performance.now();const events=Array.from({length:6},(_,i)=>{const event=new WheelEvent('wheel',{deltaX:dx,deltaY:1,deltaMode:0,bubbles:true,cancelable:true});Object.defineProperty(event,'timeStamp',{value:time+i*8});return event});window.__wheelInputTime=time+48;events.forEach(event=>el.dispatchEvent(event));},dx);
}
test('public bank and property pages stay readable in phone panes and support swipe and precise trackpad navigation',async()=>{
 for(const viewport of [{width:390,height:650},{width:320,height:568}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(let i=0;i<8;i++){const index=s.draw.findIndex(c=>c.type==='money');s.players[0].bank.push(s.draw.splice(index,1)[0]);}for(let i=0;i<4;i++){const index=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1);s.players[0].props.push(s.draw.splice(index,1)[0]);}window.__dealTest.render()});
  for(const kind of ['bank','properties']){
   await p.locator(`.current-${kind}`)[kind==='properties'?'dblclick':'click']();await p.locator('.content-page-nav span').waitFor();await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
   let count=0;
   while(true){
    const issue=await p.locator('#table-view-content').evaluate(el=>({scroll:el.scrollHeight,height:el.clientHeight,card:[...el.querySelectorAll('.modern-public-card')].map(c=>c.getBoundingClientRect().height)}));
    assert.ok(issue.height>0,`${viewport.width} ${kind}: readable scroll pane exists`);
    assert.ok(await p.locator('#table-view-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Full cards fit the pane width; tall cards can scroll vertically');
    if(await p.locator('.content-page-nav button').last().isDisabled())break;
    await p.locator('.content-page-nav button').last().click();assert.ok(++count<20);
   }
   if(count){
    await p.locator('.content-page-nav button').first().click();const before=await p.locator('.content-page-nav span').innerText();
    await horizontalWheel(p.locator('#table-view-content'),8);assert.notEqual(await p.locator('.content-page-nav span').innerText(),before);
    await horizontalWheel(p.locator('#table-view-content'),-8);assert.equal(await p.locator('.content-page-nav span').innerText(),before);
    const box=await p.locator('#table-view-content').boundingBox();await p.mouse.move(box.x+box.width*.7,box.y+30);await p.mouse.down();await p.mouse.move(box.x+box.width*.3,box.y+30,{steps:8});await p.mouse.up();assert.notEqual(await p.locator('.content-page-nav span').innerText(),before);
   }
   if(artifacts)await shot(p,`public-${kind}-${viewport.width}`);await p.locator('#table-view-close').click();
  }
  await close(p);
 }
});
test('enlarged cards keep identical bounds across designs and trackpad gestures change one card per burst',async()=>{
 for(const viewport of [{width:390,height:700},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  const ids=await p.evaluate(async()=>{const {deck}=await import('./engine.mjs');return [...new Map(deck().map(c=>[JSON.stringify([c.name,c.value,c.colors]),c.id])).values()]});
  let size;
  for(let start=0;start<ids.length;start+=7){
   await p.evaluate(async ids=>{const {deck}=await import('./engine.mjs');const s=window.__dealTest.state,cards=deck(),held=new Set(ids);s.players[0].hand=ids.map(id=>cards.find(c=>c.id===id));s.players[1].hand=[];s.draw=cards.filter(c=>!held.has(c.id));window.__dealTest.setState(s)},ids.slice(start,start+7));
   await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();
   const count=await p.locator('[data-card]').count();
   for(let i=0;i<count;i++){
    const rect=await p.locator('.selected-table-card .deal-face').boundingBox();size??=rect;
    assert.ok(Math.abs(rect.width-size.width)<1&&Math.abs(rect.height-size.height)<1,`design ${start+i} stays same size`);
    const clipped=await p.locator('.selected-table-card .deal-face').evaluate(face=>{const r=face.getBoundingClientRect();return [...face.querySelectorAll('.face-property-name,.face-rent,.face-instructions,.action-medallion,.money-medallion')].filter(el=>{const p=el.getBoundingClientRect();return p.top<r.top-1||p.bottom>r.bottom+1||p.left<r.left-1||p.right>r.right+1}).map(el=>el.className)});
    assert.deepEqual(clipped,[],`${viewport.width} design ${start+i} fits inside its frame`);
    await p.locator('#preview-next').click();
   }
   await p.locator('#preview-close').click();await conservation(p);
  }
  await fixture(p,'hand',2);await p.locator('[data-card]').first().click();await p.locator('#preview-open').click();
  const before=await p.locator('#selected-card-help').innerText();await horizontalWheel(p.locator('.selected-table-card'),8);const next=await p.locator('#selected-card-help').innerText();assert.notEqual(next,before);
  await horizontalWheel(p.locator('.selected-table-card'),8);assert.equal(await p.locator('#selected-card-help').innerText(),next);
  await horizontalWheel(p.locator('.selected-table-card'),-8);assert.equal(await p.locator('#selected-card-help').innerText(),before);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);await close(p);
 }
});
test('launcher carousel fills the viewport, names its games, and releases mouse drags',async()=>{
 for(const viewport of [{width:390,height:650},{width:320,height:568},{width:430,height:740},{width:1109,height:775},{width:1440,height:900}]){
  const p=await browser.newPage({viewport,serviceWorkers:'block'});
  await p.goto(origin+'/index.html');await p.evaluate(()=>document.fonts.ready);
  const slide=p.locator('.hero-slide.active');
  await slide.waitFor();
  const geometry=await p.evaluate(()=>({
   card:document.querySelector('.hero-slide.active').getBoundingClientRect().toJSON(),
   arrows:[...document.querySelectorAll('.hero-arrow')].map(button=>button.getBoundingClientRect().toJSON()),
   play:document.querySelector('.hero-slide.active .card-play').getBoundingClientRect().toJSON(),
   controls:document.querySelector('.hero-controls').getBoundingClientRect().toJSON(),
   width:innerWidth,height:innerHeight
  }));
  assert.equal(geometry.card.x,0);
  assert.equal(geometry.card.width,geometry.width);
  assert.equal(geometry.card.height,geometry.height);
  assert.ok(geometry.arrows.every(r=>r.top>=0&&r.bottom<=geometry.height),JSON.stringify(geometry));
  assert.ok(geometry.controls.top>=geometry.play.bottom+8,JSON.stringify(geometry));
  const matches=await p.locator('.hero-slide').evaluateAll(slides=>slides.map(card=>{
   const libraryCard=document.querySelector(`#allGames > [data-game="${card.dataset.game}"]`);
   return {id:card.dataset.game,identical:card.innerHTML===libraryCard.innerHTML};
  }));
  assert.deepEqual(matches.map(({id})=>id),['big-money-deluxe','mine-vault','monopoly-deal','bingo','neon-slots','pretty-penny','sorry','treasurepots','yahtzee']);
  assert.ok(matches.every(({identical})=>identical));
  const reels=await p.locator('#heroTrack :is(.slot-card-reels,.money-card-payouts)').evaluateAll(grids=>grids
   .filter(grid=>getComputedStyle(grid).display==='grid')
   .map(grid=>[...grid.children].filter(cell=>getComputedStyle(cell).display!=='none').length));
  assert.deepEqual(reels,[25,25,25,25]);
  const libraryReels=await p.locator('#allGames .slot-card-reels').evaluateAll(grids=>grids
   .map(grid=>[...grid.children].filter(cell=>getComputedStyle(cell).display!=='none').length));
  assert.deepEqual(libraryReels,[9,9,9,9]);
  assert.deepEqual(await p.locator('.hero-game').allTextContents(),['Big Money Deluxe','Mine Vault','Monopoly Deal','Muha Bingo','Neon Slots','Pretty Penny','Sorry!','Treasure Pots','Yahtzee']);
  const before=await slide.getAttribute('data-game');assert.equal(before,'big-money-deluxe');
  await horizontalWheel(p.locator('#heroTrack'),8);assert.equal(await slide.getAttribute('data-game'),'mine-vault');
  await horizontalWheel(p.locator('#heroTrack'),8);assert.equal(await slide.getAttribute('data-game'),'mine-vault');
  await horizontalWheel(p.locator('#heroTrack'),-8);assert.equal(await slide.getAttribute('data-game'),before);
  await p.getByRole('button',{name:'Muha Bingo',exact:true}).click();
  assert.equal(await slide.locator('.card-details strong').textContent(),'Muha Bingo');
  assert.equal(await p.getByRole('button',{name:'Muha Bingo',exact:true}).getAttribute('aria-current'),'true');

  const box=await slide.boundingBox();
  await p.mouse.move(box.width*.75,box.height*.45);await p.mouse.down();
  await p.mouse.move(box.width*.25,box.height*.45,{steps:8});await p.mouse.up();
  assert.equal(await slide.getAttribute('data-game'),'neon-slots');
  await p.mouse.move(box.width*.75,box.height*.45,{steps:8});
  assert.equal(await slide.getAttribute('data-game'),'neon-slots');
  assert.equal(new URL(p.url()).hash,'');

  const rail=p.locator('#allGames');
  await rail.scrollIntoViewIfNeeded();
  const railBox=await rail.boundingBox();
  const railX=railBox.x+railBox.width*.75;
  const railY=railBox.y+railBox.height*.5;
  await p.mouse.move(railX,railY);await p.mouse.down();
  await p.mouse.move(railBox.x+railBox.width*.25,railY,{steps:8});
  await p.mouse.move(railBox.x+railBox.width*.25,Math.max(0,railBox.y-10));await p.mouse.up();
  const scrolled=await rail.evaluate(el=>el.scrollLeft);
  assert.ok(scrolled>0);
  assert.equal(await rail.evaluate(el=>el.classList.contains('is-direct-scrolling')),false);
  await p.mouse.move(railX,railY,{steps:8});
  assert.equal(await rail.evaluate(el=>el.scrollLeft),scrolled);
  assert.equal(new URL(p.url()).hash,'');

  await p.getByRole('button',{name:'Big Money Deluxe',exact:true}).click();
  if(artifacts)await shot(p,`launcher-controls-${viewport.width}`);
  await slide.focus();await p.keyboard.press('Enter');
  await p.waitForURL(url=>url.hash==='#big-money-deluxe');
  await p.close();
 }
});

test('hand trackpad scrolling and catalog swipe/trackpad navigation preserve play count',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 const r=await p.locator('.cards').boundingBox();await p.mouse.move(r.x+r.width/2,r.y+r.height/2);await p.mouse.wheel(170,0);await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,180)));
 assert.ok(await p.locator('.cards').evaluate(el=>el.scrollLeft>0));assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await p.locator('#rules').click();await p.locator('#table-view-category').selectOption({label:'Cards'});
 const before=await p.locator('.catalog-position').innerText();await horizontalWheel(p.locator('#table-view-content'),8);assert.notEqual(await p.locator('.catalog-position').innerText(),before);
 await horizontalWheel(p.locator('#table-view-content'),-8);assert.equal(await p.locator('.catalog-position').innerText(),before);
 const box=await p.locator('.catalog-face').boundingBox();await p.mouse.move(box.x+box.width*.7,box.y+50);await p.mouse.down();await p.mouse.move(box.x+box.width*.3,box.y+50,{steps:8});await p.mouse.up();
 const after=await p.locator('.catalog-position').innerText();assert.notEqual(after,before);
 await p.locator('#table-view-content').dispatchEvent('wheel',{deltaX:0,deltaY:100,bubbles:true});assert.equal(await p.locator('.catalog-position').innerText(),after);
 await close(p);
});

test('guide and release notes match deck facts, current controls, and the current v1.6.0 label',async()=>{
 const p=await open();const facts=await p.evaluate(async()=>{const {GUIDE_RULES,GUIDE_REFERENCE,RELEASE_NOTES,cardDesigns}=await import('./guide.mjs');const {deck}=await import('./engine.mjs');return {rules:JSON.stringify([...GUIDE_RULES,...GUIDE_REFERENCE]),notes:JSON.stringify(RELEASE_NOTES),designs:cardDesigns().length,cards:deck().length,title:RELEASE_NOTES[0][0],versions:RELEASE_NOTES.map(([title])=>title)}});
 assert.equal(facts.designs,58);assert.equal(facts.cards,106);assert.equal(facts.title,'v1.6.0 · TBD');
 assert.deepEqual(facts.versions,['v1.6.0 · TBD','v1.5.0 · November 5, 2026','v1.1.0 · October 24, 2026']);
 assert.ok(!facts.versions.some(title=>/^v2\./.test(title)));
 assert.equal(new Set(facts.versions).size,facts.versions.length);
 for(const instruction of ['Double-tap','Close returns','no manual Hide','trackpad','Coming soon','Continue turn','same category','Bank cards first','one bullet for each card','Forced Deal lists both'])assert.ok(facts.rules.toLowerCase().includes(instruction.toLowerCase()),instruction);
 assert.doesNotMatch(facts.notes,/overlapping hand below|Privacy separately hides|actions below the selected|Collapsible Table appearance/);
 const history=await readFile(path.join(root,'about.html'),'utf8'),section=history.slice(history.indexOf('<article id="monopoly-deal"'),history.indexOf('<article id="sorry"'));
 assert.equal((section.match(/2026-11-05/g)||[]).length,1);assert.match(section,/v1\.6\.0/);assert.doesNotMatch(section,/separate Privacy control/);
 const releasePage=await readFile(path.join(root,'release-notes.html'),'utf8');assert.equal((releasePage.match(/<h2>Monopoly Deal v1\.6\.0<\/h2>/g)||[]).length,1);assert.match(releasePage,/<p class="release-date">Release date: TBD<\/p><h2>Monopoly Deal v1\.6\.0<\/h2>/);assert.doesNotMatch(releasePage,/Monopoly Deal v1\.4\.0/);
 await close(p);
});
test('private payment resumes the same turn with Continue turn rather than Reveal my hand',async()=>{
 const p=await open();await fixture(p,'debt',2);await playFirst(p);await choose(p,'Alex');await choose(p,'Ready to pay');await choose(p,0);await idle(p);
 assert.equal(await p.locator('#reveal').innerText(),'Continue turn');await p.locator('#reveal').click();
 assert.equal(await p.locator('#reveal').count(),0);assert.equal(await p.locator('#hide,#hide-hand').count(),0);
 await p.locator('#end').click();await idle(p);assert.equal(await p.locator('#reveal').innerText(),'Reveal my hand');await close(p);
});

test('public viewer touch swipes page in both directions while vertical gestures leave the page selected',async t=>{
 if(browser.browserType().name()!=='chromium'){t.skip('Chromium touch injection');return;}
 const p=await open({width:390,height:700},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;for(let i=0;i<8;i++){const j=s.draw.findIndex(c=>c.type==='money');s.players[0].bank.push(s.draw.splice(j,1)[0]);}window.__dealTest.render()});
 await p.locator('.current-bank').tap();await p.locator('.content-page-nav span').waitFor();await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
 const first=await p.locator('.content-page-nav span').innerText(),session=await p.context().newCDPSession(p);
 async function touch(dx,dy){const r=await p.locator('#table-view-content').boundingBox(),x=r.x+r.width/2,y=r.y+70;await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=6;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 await touch(-90,0);assert.notEqual(await p.locator('.content-page-nav span').innerText(),first);await touch(90,0);assert.equal(await p.locator('.content-page-nav span').innerText(),first);
 await touch(0,-60);assert.equal(await p.locator('.content-page-nav span').innerText(),first);await session.detach();await close(p);
});

test('Properties starts with cards and ends with a dedicated Details page, including empty players',async()=>{
 for(const viewport of [{width:390,height:650},{width:320,height:568},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hotel',2);await p.locator('.current-properties .asset-panel-title').dblclick();
  await p.locator('.content-page-nav span').waitFor();await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  assert.ok(await p.locator('#table-view-content .property-stack-card').count()>0,'Property cards come first');
  assert.equal(await p.locator('#table-view-content [aria-label="Property details"]').count(),0);
  let steps=0;while(!await p.locator('.content-page-nav button').last().isDisabled()){
   await p.locator('.content-page-nav button').last().click();assert.ok(++steps<20);
  }
  assert.match(await p.locator('.content-page-nav span').innerText(),/Details$/);
  assert.equal(await p.locator('#table-view-content .property-stack-card').count(),0,'Details does not share a card page');
  assert.match(await p.locator('[aria-label="Property details"]').innerText(),/Complete colors/);
  assert.match(await p.locator('[aria-label="Property details"]').innerText(),/2 properties · 1 building/);
  assert.ok(await p.locator('#table-view-content').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  await p.locator('#modern-view-owner').selectOption('1');await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  assert.match(await p.locator('#table-view-content').innerText(),/No properties yet/);assert.equal(await p.locator('[aria-label="Property details"]').count(),0);
  await p.locator('.content-page-nav button').last().click();assert.match(await p.locator('.content-page-nav span').innerText(),/Details$/);
  assert.match(await p.locator('[aria-label="Property details"]').innerText(),/0 properties · 0 buildings/);
  await close(p);
 }
});

test('property stacks keep complete sets together and Properties displays the complete-set count',async()=>{
 for(const viewport of [{width:390,height:650},{width:320,height:568},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hotel',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const name of ['Electric Company','Water Works','Reading Railroad']){const i=s.draw.findIndex(c=>c.name===name);s.players[0].props.push(s.draw.splice(i,1)[0]);}window.__dealTest.render()});
  assert.equal(await p.locator('.current-properties').getAttribute('data-complete-sets'),'2');
  assert.equal(await p.locator('.current-properties .asset-progress').innerText(),'2 complete sets');assert.equal(await p.locator('.current-properties .asset-progress').isVisible(),true);
  const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));await p.locator('.current-properties .asset-panel-title').dblclick();await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  const groups=[];
  while(true){
   const stack=p.locator('.property-stack-page');
   if(await stack.count()){
    assert.equal(await stack.count(),1);groups.push(await stack.getAttribute('aria-label'));
    assert.equal(await stack.locator('[data-stack-index]:visible').count(),1,'One complete reading card is shown');
    const cards=stack.locator('[data-stack-index]');
    if((await stack.getAttribute('aria-label')).startsWith('Brown')){
     assert.equal(await cards.count(),3,'Both properties and House share the Brown page');assert.match(await stack.innerText(),/Complete set/);
     const active=stack.locator('.property-stack-card.is-active');const bounds=await active.boundingBox();assert.ok(bounds.width>=220&&bounds.height>=320,'Card is large enough to read');
     const caption=await stack.locator('.property-stack-caption').innerText();await stack.locator('[data-stack-shift="1"]').click();assert.notEqual(await stack.locator('.property-stack-caption').innerText(),caption);
     assert.equal(await stack.locator('[data-stack-index]:visible').count(),1);await stack.locator('[data-stack-shift="1"]').focus();await p.keyboard.press('Enter');

    }
   }
   if(await p.locator('.content-page-nav button').last().isDisabled())break;
   await p.locator('.content-page-nav button').last().click();
  }
  assert.deepEqual(groups,['Brown property stack','Railroad property stack','Utility property stack']);assert.match(await p.locator('.content-page-nav span').innerText(),/Details$/);
  if(artifacts)await shot(p,`property-stack-${viewport.width}`);
  assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);await conservation(p);await close(p);
 }
});

test('a crowded monopoly stays one stack page and all members remain inspectable',async()=>{
 const p=await open({width:320,height:568});await fixture(p,'hotel',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;for(const c of [...s.draw].filter(c=>c.type==='property'&&c.colors.length>1)){s.draw.splice(s.draw.indexOf(c),1);c.color='brown';s.players[0].props.push(c);}window.__dealTest.render()});
 await p.locator('.current-properties .asset-panel-title').dblclick();await p.evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
 assert.equal(await p.locator('.current-properties .asset-progress').innerText(),'1 complete set');
 const count=await p.locator('[data-stack-index]').count();assert.ok(count>10);assert.match(await p.locator('.content-page-nav span').innerText(),/Page 1 of 2/);
 assert.equal(await p.locator('[data-stack-index]:visible').count(),1);
 for(let i=0;i<count;i++){
  await p.locator('[data-stack-shift="1"]').click();assert.equal(await p.locator('[data-stack-index].is-active').getAttribute('data-stack-index'),String((i+1)%count));
 }
 if(artifacts)await shot(p,'crowded-monopoly-stack');await conservation(p);await close(p);
});

test('hand selections visibly lift, support individual deselection and clearing, and play one active card at a time',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(c=>c.id));
 await p.locator(`[data-card="${ids[0]}"]`).click();
 const style=await p.locator(`[data-card="${ids[0]}"]`).evaluate(el=>({transform:getComputedStyle(el).transform,outline:getComputedStyle(el).outlineStyle,badge:getComputedStyle(el,'::after').content}));assert.notEqual(style.transform,'none');assert.equal(style.outline,'solid');assert.match(style.badge,/✓/);assert.equal(await p.locator('.selected-table-card').count(),0);
 await p.locator(`[data-card="${ids[5]}"]`).click();assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),2);if(artifacts)await shot(p,'multiple-selected-card-feedback');
 await p.locator(`[data-card="${ids[0]}"]`).click();assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),1);
 await clickTableTool(p,'#deselect');assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),0);
 await p.locator(`[data-card="${ids[0]}"]`).click();await p.locator(`[data-card="${ids[5]}"]`).click();await p.locator('#play-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].id),ids[5]);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.locator(`[data-card="${ids[0]}"]`).getAttribute('aria-pressed'),'true');await p.locator('#play-card').click();await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[1].id),ids[0]);
 await conservation(p);await close(p);
});
test('right-side action icons align and turn limit and end handoff produce clear toasts',async()=>{
 const p=await open({width:390,height:844});await fixture(p,'hand',2);
 await p.locator('[data-card]').nth(3).click();
 const icons=await p.locator('.deal-actions .round-action').evaluateAll(nodes=>nodes.filter(n=>getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden').map(n=>n.querySelector('.action-disc').getBoundingClientRect().x));assert.ok(Math.max(...icons)-Math.min(...icons)<1);
 await clickTableTool(p,'#deselect');await p.evaluate(()=>{window.__dealTest.state.plays=2;window.__dealTest.render()});
 await p.locator('[data-card]').nth(1).click();await p.locator('#bank-card').click();await idle(p);
 assert.match(await notification(p,/All three plays used/),/All three plays used/);await p.locator('#end').click();await idle(p);
 assert.match(await notification(p,/Alex’s turn\./),/Alex’s turn\./);assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),0);await close(p);
});
test('numbered player names do not run into payment amounts',async()=>{
 const p=await open();await fixture(p,'debt',2);await p.evaluate(()=>{const s=window.__dealTest.state;s.players[0].name='Computer 1';const index=s.draw.findIndex(c=>c.action==='no');s.players[1].hand.push(s.draw.splice(index,1)[0]);window.__dealTest.render()});
 await playFirst(p);await choose(p,'Alex');await choose(p,'Ready');assert.equal(await p.locator('#detail').innerText(),'Debt Collector: Pay 5M to Computer 1.');
 await choose(p,'Allow action');await choose(p,'Ready to pay');await choose(p,0);await idle(p);await conservation(p);await close(p);
});


test('manual discard and inline property inspection',async()=>{
 const p=await open();await fixture(p,'hand',2);
 assert.equal(await p.locator('#discard-card').isVisible(),true);
 await p.locator('[data-card]').first().click();await p.locator('#discard-card').click();await choose(p,'Discard selected cards');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),6);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);await conservation(p);
 await fixture(p,'house',2);
 assert.equal(await p.locator('.current-properties .public-mini').first().isVisible(),true);
 await p.locator('.current-properties').click();assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false);
 await p.locator('.current-properties .asset-panel-title').dblclick();await p.locator('#table-viewer[open]').waitFor();
 await p.locator('#table-view-close').click();
 await p.locator('.current-properties').dispatchEvent('pointerdown',{pointerType:'touch',button:0,clientX:10,clientY:10});
 await p.locator('#table-viewer[open]').waitFor();await close(p);
});

test('rent dotted leaders retain visible width and paint after repeated wild flips',async()=>{
 for(const width of [320,390,430]){
  const p=await open({width,height:844});await fixture(p,'wild');await p.locator('[data-card]').first().click();
  for(let i=0;i<4;i++){
   await p.locator('#flip-card').click();await p.waitForTimeout(450);
   const dots=await p.locator('.modern-hand-card.is-active .rent-dots,#preview-open .rent-dots').evaluateAll(nodes=>nodes.map(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,painted:el.querySelectorAll('svg circle').length===16})));
   assert.ok(dots.length>0);assert.ok(dots.every(d=>d.width>=3&&d.height>=1&&d.painted),'Every rent row keeps painted dots');
  }
  await conservation(p);if(width===390)await shot(p,'wild-rent-dots-after-flip');await close(p);
 }
});

test('Flip animates both wild faces and updates hand artwork without spending a play',async()=>{
 const p=await open();await fixture(p,'wild');await p.locator('[data-card]').first().dblclick();
 const before=await p.locator('.modern-hand-card.is-active .wild-half').first().getAttribute('style');
 await p.locator('#flip-card').click();
 assert.notEqual(await p.locator('.modern-hand-card.is-active .wild-half').first().getAttribute('style'),before);
 for(const selector of ['.selected-table-card > .deal-face','.modern-hand-card.is-active > .deal-face']){
  assert.equal(await p.locator(selector).evaluate(el=>el.getAnimations().some(a=>a.effect.getKeyframes()[0].transform==='rotate(180deg)')),true);
 }
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await p.waitForTimeout(450);await p.locator('#flip-card').click();
 assert.equal(await p.locator('.modern-hand-card.is-active .wild-half').first().getAttribute('style'),before);
 await conservation(p);await close(p);
});

test('AI difficulty setup, review, saved deal and human mode',async()=>{
 const p=await open();
 for(const difficulty of ['easy','normal','hard']){
  if(!(await p.locator('#setup-wizard').evaluate(el=>el.open)))await p.locator('#new').click();
  assert.equal(await p.locator('#ai-difficulty').inputValue(),'normal');
  await p.locator('#opponent-mode').selectOption('human');assert.equal(await p.locator('#ai-difficulty-field').isVisible(),false);
  await p.locator('#opponent-mode').selectOption('ai');await p.locator('#ai-difficulty').selectOption(difficulty);
  await p.locator('#count').selectOption('3');await p.locator('#start').click();await p.locator('#player-name-0').fill('Chris');await p.locator('#start').click();
  assert.match(await p.locator('#wizard-review').innerText(),new RegExp('AI opponent · '+({easy:'Easy',normal:'Normal',hard:'Hard'})[difficulty]));
  await p.locator('#wizard-back').click();await p.locator('#wizard-back').click();assert.equal(await p.locator('#ai-difficulty').inputValue(),difficulty);
  await p.locator('#start').click();await p.locator('#start').click();await p.locator('#start').click();
  assert.deepEqual(await p.evaluate(()=>window.__dealTest.state.players.filter(p=>p.isAI).map(p=>p.aiDifficulty)),[difficulty,difficulty]);
  await p.reload();await p.waitForFunction(()=>window.__dealTest);
  assert.deepEqual(await p.evaluate(()=>window.__dealTest.state.players.filter(p=>p.isAI).map(p=>p.aiDifficulty)),[difficulty,difficulty]);
 }
 await p.evaluate(()=>{const s=window.__dealTest.state;s.players.filter(p=>p.isAI).forEach(p=>delete p.aiDifficulty);sessionStorage.setItem('muha-deal-session-v1',JSON.stringify(s))});
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.deepEqual(await p.evaluate(()=>window.__dealTest.state.players.filter(p=>p.isAI).map(p=>p.aiDifficulty)),['easy','easy']);
 await close(p);
});

test('bank details groups identical cards with quantities and preserves balance',async()=>{
 for(const viewport of [{width:390,height:844},{width:1440,height:900}]){
  const p=await open(viewport);
  await p.evaluate(async()=>{
   const {createGame,deck}=await import('./engine.mjs');const s=createGame(['Chris','Alex']);s.draw=deck();s.discard=[];s.players.forEach(p=>{p.hand=[];p.bank=[];p.props=[];p.buildings=[]});
   const take=fn=>s.players[0].bank.push(s.draw.splice(s.draw.findIndex(fn),1)[0]);
   for(let i=0;i<3;i++)take(c=>c.type==='money'&&c.value===2);
   for(let i=0;i<2;i++)take(c=>c.action==='debt');
   take(c=>c.action==='sly');take(c=>c.action==='rent'&&c.colors.includes('brown'));take(c=>c.action==='rent'&&c.colors.includes('pink'));
   window.__dealTest.setState(s);
  });
  await p.locator('.current-bank').click();
  const summary=p.locator('[aria-label="Bank summary"]');assert.match(await summary.innerText(),/17/);assert.match(await summary.innerText(),/8 banked cards/);
  await p.locator('.content-page-nav span').waitFor();await p.waitForTimeout(100);
  const labels=[];
  while(true){
   labels.push(...await p.locator('.modern-public-card h3').allTextContents());
   if(await p.locator('.content-page-nav button').last().count()===0)break;
   if(await p.locator('.content-page-nav button').last().isDisabled())break;
   await p.locator('.content-page-nav button').last().click();
  }
  assert.equal(labels.length,5);assert.ok(labels.some(s=>s.includes('2M')&&s.includes('×3')));assert.ok(labels.some(s=>s.includes('Debt Collector')&&s.includes('×2')));
  assert.equal(labels.filter(s=>s.includes('Rent')&&s.includes('×1')).length,2);
  await conservation(p);await close(p);
 }
});

test('refresh starts collapsed with an accessible expand control and New game',async()=>{
 const p=await open({width:390,height:700});await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').click();await frame.locator('#start').click();await frame.locator('#player-name-0').fill('Chris');await frame.locator('#start').click();await frame.locator('#start').click();
 await p.waitForFunction(()=>document.querySelector('#toolbarCollapseButton').getAttribute('aria-expanded')==='false');
 await frame.locator('#game [data-card]').first().waitFor();
 await frame.locator('body').evaluate(()=>location.reload());
 await p.waitForFunction(()=>document.querySelector('#toolbarCollapseButton').getAttribute('aria-expanded')==='false');
 await frame.locator('#game [data-card]').first().waitFor();
 await p.reload();await frame.locator('#game [data-card]').first().waitFor();
 assert.equal(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded'),'false');
 assert.equal(await p.locator('#toolbarCollapseButton').isVisible(),true);
 await p.locator('#toolbarCollapseButton').click();
 assert.equal(await p.locator('#backButton').isVisible(),true);
 await p.locator('[data-deal-command="new"]').click();await frame.locator('#setup-wizard[open]').waitFor();await frame.locator('#wizard-cancel').click();
 await p.locator('#backButton').click();assert.equal(await p.locator('#gameView').isVisible(),false);await close(p);
});

test('an embedded game without a casino toolbar retains its own navigation after refresh',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.route('**/test-embed.html',route=>route.fulfill({contentType:'text/html',body:'<iframe id="embedded" src="/games/monopoly-deal/" style="width:100%;height:800px"></iframe>'}));
 await p.goto(origin+'/test-embed.html');const frame=p.frameLocator('#embedded');
 await frame.locator('#new').waitFor();assert.equal(await frame.locator('.game-topbar').isVisible(),true);
 await Promise.all([p.waitForEvent('framenavigated',f=>f.url().includes('/games/monopoly-deal/')),frame.locator('body').evaluate(()=>location.reload())]);await frame.locator('#new').waitFor();
 assert.equal(await frame.locator('.game-topbar a').isVisible(),true);await frame.locator('#new').click();await frame.locator('#setup-wizard[open]').waitFor();await close(p);
});

test('shorter phone viewports fit normal play while taller screens keep full previews',async()=>{
 for(const viewport of [{width:420,height:780},{width:420,height:912}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  if(viewport.height<850){
   assert.ok(await p.locator('.deal-hand').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'Hand fits in the available phone height');
   assert.equal(await p.locator('.draw-deck .deck-icon').isVisible(),true);
   await p.locator('[data-card]').first().click();
   assert.ok(await p.locator('.deal-hand').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'Selected hand fits too');
  }else assert.equal(await p.locator('.draw-deck .deck-icon').isVisible(),true);
  await fixture(p,'house',2);assert.equal(await p.locator('.current-properties .public-mini').first().isVisible(),true);
  assert.ok(await p.locator('#discard-card').evaluate(el=>el.getBoundingClientRect().height>=44));
  await close(p);
 }
});

test('iPhone 17 and Pro family keep normal play within the visible portrait screen',async()=>{
 // iPhone 17 and 17 Pro: 402×874; Pro Max: 440×956.
 for(const viewport of [{width:402,height:874},{width:402,height:742},{width:440,height:956},{width:440,height:824}]){
  for(const hosted of [false,true]){
   const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});let game=p;
   if(hosted){
    await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
    game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
    if(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='true')await p.locator('#toolbarCollapseButton').click();
   }
   for(const kind of ['hand','hotel']){
    await fixture(game,kind,4);
    for(const selected of [false,true]){
     if(selected&&kind==='hand')await game.locator('[data-card]').first().click();
     const bounds=await game.locator('.deal-hand').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight,scroll:document.documentElement.scrollHeight}));
     assert.ok(bounds.bottom<=bounds.viewport+1,`${viewport.width}×${viewport.height} hosted=${hosted} ${kind} selected=${selected}: ${JSON.stringify(bounds)}`);
     assert.ok(await game.locator('.current-properties').isVisible());assert.ok(await game.locator('#discard-card').isVisible());
    }
   }
   await close(p);
  }
 }
});

test('manual discard costs one play per card and enforces remaining plays',async()=>{
 const p=await open();await fixture(p,'hand',2);
 const {props,actions}=await p.evaluate(()=>({props:window.__dealTest.state.players[0].hand.filter(c=>c.type==='property').map(c=>c.id),actions:window.__dealTest.state.players[0].hand.filter(c=>c.type==='action').map(c=>c.id)}));
 for(const id of props.slice(0,2))await p.locator(`[data-card="${id}"]`).click();
 assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),2);
 await p.locator('#discard-card').click();assert.match(await p.locator('#detail').innerText(),/uses 2 of your 3 remaining plays/);
 await choose(p,'Cancel');await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await p.locator('#discard-card').click();await choose(p,'Discard selected cards');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),2);
 for(const id of actions.slice(0,2))await p.locator(`[data-card="${id}"]`).click();
 assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),2);
 assert.equal(await p.locator('#discard-card').getAttribute('aria-disabled'),'true');await p.locator('#discard-card').click({force:true});
 assert.equal(await p.locator('#choice').evaluate(el=>el.open),false);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);
 await p.locator(`[data-card="${actions[0]}"]`).click();await p.locator('#discard-card').click();await choose(p,'Discard selected cards');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),3);
 await p.locator('[data-card]').first().click();assert.equal(await p.locator('#discard-card').getAttribute('aria-disabled'),'true');
 await conservation(p);await close(p);
});

test('Sly Deal choices ascend by value and Deal Breaker color-only choices stay alphabetical',async()=>{
 const p=await open();
 for(const action of ['sly','breaker']){
  await p.evaluate(async action=>{
   const {createGame,deck,GROUPS}=await import('./engine.mjs');const s=createGame(['Chris','Alex','Sam']);s.draw=deck();s.discard=[];s.plays=0;s.players.forEach(p=>{p.hand=[];p.bank=[];p.props=[];p.buildings=[]});
   const take=fn=>s.draw.splice(s.draw.findIndex(fn),1)[0];s.players[0].hand.push(take(c=>c.action===action));
   for(const [who,color] of [[1,'yellow'],[2,'brown'],[1,'blue'],[2,'lightblue']]){
    const count=action==='breaker'?GROUPS[color].names.length:1;
    for(let i=0;i<count;i++)s.players[who].props.push(take(c=>c.type==='property'&&c.colors.length===1&&c.color===color));
   }
   window.__dealTest.setState(s);
  },action);
  await playFirst(p);await p.locator('#choice[open]').waitFor();
  const labels=await p.locator('#options button').allTextContents();
  const colors=labels.map(label=>['Brown','Dark Blue','Light Blue','Yellow'].find(color=>label.includes(color)));
  assert.deepEqual(colors,action==='sly'?['Brown','Light Blue','Yellow','Dark Blue']:['Brown','Dark Blue','Light Blue','Yellow']);
  await choose(p,0);await idle(p);await conservation(p);
 }
 await close(p);
});

test('Pass and play dots keep their size when selecting or enlarging Sly Deal',async()=>{
 for(const viewport of [{width:402,height:742},{width:440,height:824},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'sly',2);
  const measure=()=>p.evaluate(()=>{const button=document.querySelector('#end'),dot=document.querySelector('.plays-dots i'),disc=button.querySelector('.action-disc');const size=el=>{const r=el.getBoundingClientRect();return [r.width,r.height]};return {font:getComputedStyle(button).fontSize,height:button.getBoundingClientRect().height,disc:size(disc),dot:size(dot)}});
  const before=await measure();await p.locator('[data-card]').first().click();assert.deepEqual(await measure(),before);
  await p.locator('#preview-open').click();assert.deepEqual(await measure(),before);
  await p.locator('#preview-close').click();assert.deepEqual(await measure(),before);await close(p);
 }
});

test('iPhone Air property and wild selections fit shorter portrait viewports',async()=>{
 for(const height of [742,780,912]){
  const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',4);
  for(const selector of ['[data-card]','[data-card]:has(.wild-half)']){
   await p.locator('#deselect').click({force:true});await p.locator(selector).first().click();
   const size=await p.locator('.deal-hand').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight}));
   assert.ok(size.bottom<=size.viewport+1,`${height}: ${selector}: ${JSON.stringify(size)}`);
   assert.equal(await p.locator('#end').isVisible(),true);
  }
  await close(p);
 }
});

test('enlarged hand cards match their thumbnails when opened, browsed, and flipped',async()=>{
 for(const viewport of [{width:420,height:742},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  const face=p.locator('.selected-table-card .deal-face');
  const handFace=p.locator('.modern-hand-card.is-active .deal-face');
  const assertMatchingArt=async()=>{
   assert.equal(await face.innerHTML(),await handFace.innerHTML());
  };
  await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.name==='New York Avenue').id);
  await p.locator('#preview-open').click();
  await assertMatchingArt();
  assert.ok(await face.locator('.rent-dots').count()>0);
  assert.match(await face.getAttribute('aria-label'),/Orange rent.*1 property: 1M/);
  for(let index=1;index<await p.locator('.modern-hand-card').count();index++){
   await p.locator('#preview-next').click();
   await assertMatchingArt();
   if(await face.getAttribute('data-wild')==='true'){
    assert.equal(await face.locator('.wild-half').count(),2);
    const before=await face.locator('.wild-half').first().getAttribute('style');
    await p.locator('#flip-card').click();
    await assertMatchingArt();
    assert.notEqual(await face.locator('.wild-half').first().getAttribute('style'),before);
   }
  }
  await close(p);
 }
});

test('Bank and Properties use shared card artwork and preserve live content through pinch zoom',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:780},{width:1440,height:900}]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});await fixture(p,'hotel',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const fn of [c=>c.type==='money'&&c.value===2,c=>c.action==='debt'])s.players[0].bank.push(s.draw.splice(s.draw.findIndex(fn),1)[0]);window.__dealTest.render()});
  for(const kind of ['properties','bank']){
   await p.locator(kind==='properties'?'.current-properties':'.current-bank')[kind==='properties'?'dblclick':'click']();
   await p.locator('.content-page-nav span').waitFor();await p.waitForTimeout(100);
   if(kind==='bank')while(await p.locator('.modern-public-face .deal-face').count()===0)await p.locator('.content-page-nav button').last().click();
   else await p.locator('[data-stack-shift="1"]').click();
   const face=p.locator(kind==='properties'?'.property-stack-card.is-active .deal-face':'.modern-public-face .deal-face').first();
   const size=await face.boundingBox();
   assert.ok(size.width>=220&&Math.abs(size.width/size.height-.69)<.02,`${kind}: ${JSON.stringify(size)}`);
   const art=await face.evaluate(async el=>{
    const {modernFace}=await import('./modern-ui.mjs');
    const {deck}=await import('./engine.mjs');
    const name=el.getAttribute('aria-label').split(' · ')[0];
    const card=deck().find(c=>c.name===name);
    const reference=document.createElement('template');
    reference.innerHTML=modernFace(card);
    return el.innerHTML===reference.content.firstElementChild.innerHTML;
   });
   assert.ok(art,`${kind} uses the standard card face`);
   await shot(p,`reading-${kind}-${viewport.width}`);
   const saved=await p.locator('#table-view-content').evaluate(el=>{el.scrollTop=80;window.__zoomContent=el.firstElementChild;return {html:el.innerHTML,scroll:el.scrollTop,page:document.querySelector('.content-page-nav span').textContent}});
   let session;
   if(process.env.DEAL_QA_BROWSER==='webkit')await p.evaluate(()=>{Object.defineProperty(visualViewport,'scale',{configurable:true,value:2});visualViewport.dispatchEvent(new Event('resize'))});
   else{session=await p.context().newCDPSession(p);await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:2})}
   await p.waitForTimeout(120);
   assert.deepEqual(await p.locator('#table-view-content').evaluate(el=>({same:el.firstElementChild===window.__zoomContent,html:el.innerHTML,scroll:el.scrollTop,page:document.querySelector('.content-page-nav span').textContent})),{same:true,...saved});
   if(session){await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await session.detach()}else await p.evaluate(()=>{delete visualViewport.scale;visualViewport.dispatchEvent(new Event('resize'))});
   if(kind==='properties'&&viewport.width===1440){const active=await p.locator('.property-stack-page').getAttribute('data-stack-active');await p.setViewportSize({width:1280,height:900});await p.waitForTimeout(120);assert.equal(await p.locator('.property-stack-page').getAttribute('data-stack-active'),active);}
   await p.locator('#table-view-close').click();await conservation(p);
  }
  await close(p);
 }
});

test('casino-hosted property zoom preserves frame height and the selected card',async()=>{
 const p=await open({width:420,height:780},undefined,{isMobile:true,hasTouch:true});await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').waitFor();const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await fixture(game,'hotel',2);await frame.locator('.current-properties .asset-panel-title').dblclick();await frame.locator('.content-page-nav span').waitFor();await p.waitForTimeout(100);
 await frame.locator('[data-stack-shift="1"]').click();
 const height=await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height);
 const saved=await frame.locator('#table-view-content').evaluate(el=>{window.__zoomContent=el.firstElementChild;return el.innerHTML});
 let session;
 if(process.env.DEAL_QA_BROWSER==='webkit')await p.evaluate(()=>{Object.defineProperty(visualViewport,'scale',{configurable:true,value:2});visualViewport.dispatchEvent(new Event('resize'))});
 else{session=await p.context().newCDPSession(p);await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:2})}
 await p.waitForTimeout(150);
 assert.equal(await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height),height);
 assert.equal(await frame.locator('#table-view-content').evaluate(el=>el.firstElementChild===window.__zoomContent),true);
 assert.equal(await frame.locator('#table-view-content').innerHTML(),saved);
 if(session){await session.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});await session.detach()}
 await conservation(game);await close(p);
});

test('property manager taps move wilds out of completed sets for one play and normalize buildings',async()=>{
 const p=await open();await fixture(p,'rearrange',2);await p.evaluate(()=>{window.__dealTest.state.difficulty='hard';window.__dealTest.render()});
 const wild=await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).id);
 await clickTableTool(p,'#move');await p.locator('.property-stack-card.is-active').waitFor();
 // Browsing the sorted stack must keep wild editing available even on other cards.
 for(let i=0;i<4&&await p.locator(`[data-move-wild="${wild}"]:visible`).count()===0;i++)await p.locator('[data-stack-shift="1"]').click();
 await p.locator(`[data-move-wild="${wild}"]`).click();await choose(p,'Cancel');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'brown');
 for(let i=0;i<4&&await p.locator(`[data-move-wild="${wild}"]:visible`).count()===0;i++)await p.locator('[data-stack-shift="1"]').click();
 await p.locator('[data-change-wild]:visible').click();await choose(p,'Light Blue');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'lightblue');
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),2);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.locator('.current-properties').getAttribute('data-complete-sets'),'0');
 await p.evaluate(()=>{window.__dealTest.state.plays=3});
 await p.locator('.content-page-nav button').last().click();
 await p.locator(`[data-move-wild="${wild}"]`).click();await idle(p);
 assert.equal(await p.locator('#choice[open]').count(),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'lightblue');
 await p.evaluate(()=>{window.__dealTest.state.plays=2;window.__dealTest.render();});
 await p.locator(`[data-move-wild="${wild}"]`).click();await choose(p,'Brown');await idle(p);
 assert.equal(await p.locator('.current-properties').getAttribute('data-complete-sets'),'1');
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
 await p.locator('#modern-view-owner').selectOption('1');assert.equal(await p.locator('[data-change-wild]').count(),0);
 await conservation(p);await close(p);
});

test('difficulty fits its field and long property prompts wrap without horizontal clipping',async()=>{
 for(const viewport of [{width:240,height:568},{width:320,height:568},{width:420,height:780},{width:768,height:1024}]){
  const p=await open(viewport);await p.locator('#new').click();
  for(const difficulty of ['easy','normal','hard']){
   await p.locator('#ai-difficulty').selectOption(difficulty);
   const bounds=await p.locator('#ai-difficulty').evaluate(el=>{const r=el.getBoundingClientRect(),label=el.parentElement.getBoundingClientRect(),style=getComputedStyle(el);const ctx=document.createElement('canvas').getContext('2d');ctx.font=`${style.fontSize} ${style.fontFamily}`;return {right:r.right,parent:label.right,available:el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),text:ctx.measureText(el.selectedOptions[0].text).width}});
   assert.ok(bounds.right<=bounds.parent+1&&bounds.text<=bounds.available,`${viewport.width}: ${JSON.stringify(bounds)}`);
  }
  await p.locator('#wizard-cancel').click();await fixture(p,'sly',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;s.players[1].name='AlexandertheGreatPlayer';const i=s.draw.findIndex(c=>c.name==='North Carolina Avenue');s.players[1].props.push(s.draw.splice(i,1)[0]);window.__dealTest.render()});
  await playFirst(p);await p.locator('#choice[open]').waitFor();
  const option=p.locator('#options button').filter({hasText:'North Carolina Avenue'});
  assert.equal(await option.evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
  assert.ok(await option.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(await p.locator('#choice').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await choose(p,'North Carolina Avenue');await idle(p);await conservation(p);await close(p);
 }
});

test('Cancel action restores unfinished plays while required discards cannot be cancelled',async()=>{
 const p=await open();p.setDefaultTimeout(5000);await fixture(p,'sly',2);const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await playFirst(p);await p.locator('#choice-close').click();await idle(p);assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await p.locator('#play-card').click();await p.keyboard.press('Escape');await idle(p);assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await fixture(p,'discard',2);await choose(p,0);await p.keyboard.press('Escape');
 assert.equal(await p.locator('#choice').evaluate(el=>el.open),true);await choose(p,0);await idle(p);assert.equal(await p.locator('[data-card]').count(),7);
 await conservation(p);await close(p);
});

test('Undo restores cards and plays in order and clears when the turn ends',async()=>{
 const p=await open();await fixture(p,'hand',2);
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await p.locator('[data-card]').first().click();await p.locator('#play-card').click();await idle(p);
 const afterProperty=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 const pass=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator(`[data-card="${pass}"]`).click();await p.locator('#bank-card').click();await idle(p);
 await clickTableTool(p,'#undo');assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),afterProperty);
 await clickTableTool(p,'#undo');assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');
 await clickTableTool(p,'#deselect');await p.locator('[data-card]').first().click();await p.locator('#play-card').click();await idle(p);
 await p.locator('#end').click();await idle(p);await p.locator('#reveal').click();assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');
 await conservation(p);await close(p);
});

test('required opponent payments cannot be cancelled and close the undo window',async()=>{
 const p=await open();await fixture(p,'debt',2);await playFirst(p);await choose(p,'Alex');
 await p.locator('#choice[open]').waitFor();assert.equal(await p.locator('#choice-close').isVisible(),false);
 await p.keyboard.press('Escape');assert.equal(await p.locator('#choice').evaluate(el=>el.open),true);
 await choose(p,'Ready to pay');await choose(p,0);await idle(p);
 assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');await conservation(p);await close(p);
});

test('Undo restores discarded cards and wild-set buildings exactly',async()=>{
 const p=await open();await fixture(p,'hand',2);const beforeDiscard=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await p.locator('[data-card]').first().click();await p.locator('#discard-card').click();await choose(p,'Discard selected cards');await idle(p);await clickTableTool(p,'#undo');
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),beforeDiscard);
 await fixture(p,'rearrange',2);const beforeWild=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await clickTableTool(p,'#move');await p.locator('[data-stack-shift="1"]').click();await p.locator('[data-stack-shift="1"]').click();await p.locator('[data-change-wild]:visible').click();await choose(p,'Light Blue');await idle(p);
 await p.locator('#table-view-close').click();await clickTableTool(p,'#undo');
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),beforeWild);await conservation(p);await close(p);
});

test('refreshing a finished computer game starts at the top with working recovery controls',async()=>{
 for(const hosted of [false,true]){
  const p=await open({width:420,height:780},undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'win',2);await game.evaluate(()=>{const s=window.__dealTest.state;const winner=s.players[0];winner.props.push(...winner.hand.splice(0));winner.isAI=true;winner.name='Computer 1';s.winner=winner.name;window.__dealTest.render();window.scrollTo(0,500)});
  await p.reload();
  game=hosted?p.frameLocator('#gameFrame'):p;
  await game.locator('#game-restart').waitFor();
  assert.equal(await game.locator('#game-restart').isEnabled(),true);assert.match(await game.locator('.game-over-banner').innerText(),/Computer 1 wins/);
  assert.equal(await game.locator('.game-over-controls a').isVisible(),true);
  assert.equal(await game.locator('body').evaluate(()=>window.scrollY),0);
  if(hosted)assert.equal(await p.locator('#toolbarCollapseButton').isVisible(),true);
  await game.locator('#game-restart').click();await game.locator('#setup-wizard[open]').waitFor();
  await game.locator('#wizard-cancel').click();await close(p);
 }
});

test('reload resumes a saved AI turn without repeating already completed plays',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;s.players[1].isAI=true;s.players[1].aiDifficulty='normal';s.turn=1;s.plays=2;const card=s.players[1].hand.find(c=>c.type==='property');if(card){s.players[1].hand.splice(s.players[1].hand.indexOf(card),1);s.players[1].props.push(card)}window.__dealTest.render()});
 const drawBefore=await p.evaluate(()=>window.__dealTest.state.draw.length);await p.reload();await p.waitForFunction(()=>window.__dealTest&&window.__dealTest.state.turn===0);
 while(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length>7))await choose(p,0);
 await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.log.filter(line=>/^Alex (laid|banked|played) /.test(line)).length),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.draw.length),drawBefore-2);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);await conservation(p);await close(p);
});

test('computer Forced Deal notifies the human without changing the mounted player screen',async()=>{
 for(const theme of ['modern']){
  const p=await open();await fixture(p,'forced',2);
  await p.evaluate(theme=>{
   const t=window.__dealTest,s=t.state;s.players.reverse();s.players[1].isAI=true;s.players[1].name='Computer 1';
   document.documentElement.dataset.theme=theme;t.render();
   document.querySelector('#game').dataset.mounted='human';
   window.__aiRun=t.run(async()=>{s.turn=1;});
  },theme);
  await p.locator('#choice[open]').waitFor();
  assert.match(await p.locator('#question').innerText(),/Computer 1 played Forced Deal against you/i);
  assert.equal(await p.locator('#game').getAttribute('data-mounted'),'human');
  assert.equal(await p.locator('#game').innerText().then(t=>t.includes('Computer turn')),false);
  assert.equal(await p.locator('.current-seat-heading h2').innerText().then(t=>t.includes('Alex')),true);
  await choose(p,'Continue');await p.evaluate(()=>window.__aiRun);await idle(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.turn),0);await conservation(p);await close(p);
 }
});

test('refresh during an AI payment replays only that unpaid action without duplicate transfers',async()=>{
 const p=await open();
 await p.evaluate(async()=>{
  const {createGame,deck}=await import('./engine.mjs');const s=createGame(['Chris','Computer']);s.draw=deck();s.discard=[];s.log=[];s.turn=1;s.plays=0;s.players.forEach(p=>{p.hand=[];p.bank=[];p.props=[];p.buildings=[]});
  const take=fn=>s.draw.splice(s.draw.findIndex(fn),1)[0];s.players[1].isAI=true;s.players[1].aiDifficulty='normal';s.players[1].hand.push(take(c=>c.action==='debt'));s.players[0].bank.push(take(c=>c.type==='money'&&c.value===1),take(c=>c.type==='money'&&c.value===1));window.__dealTest.setState(s,false);
 });
 await p.reload();await choose(p,'Continue');await choose(p,'Ready to pay');await choose(p,0);await p.locator('#choice[open]').waitFor();
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),1);
 await p.reload();await choose(p,'Continue');await choose(p,'Ready to pay');assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),0);
 await choose(p,0);await choose(p,0);await p.waitForFunction(()=>!window.__dealTest.busy&&window.__dealTest.state.turn===0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),2);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='debt').length),1);await conservation(p);await close(p);
});

test('turn dots and Undo retain status without the redundant hand summary',async()=>{
 const p=await open();await fixture(p,'hand',2);
 assert.equal(await p.locator('.plays-dots').getAttribute('aria-label'),'3 plays left');assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');
 await playFirst(p);await idle(p);assert.equal(await p.locator('.plays-dots').getAttribute('aria-label'),'2 plays left');assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'false');
 await clickTableTool(p,'.action-history-button');assert.match(await p.locator('.last-action').innerText(),/New York Avenue/);
 await p.locator('#action-history-close').click();await clickTableTool(p,'#undo');assert.equal(await p.locator('.plays-dots').getAttribute('aria-label'),'3 plays left');assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');await conservation(p);await close(p);
});

test('refresh cancels an unfinished human action without losing its card or plays',async()=>{
 const p=await open();await fixture(p,'sly',2);const saved=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await playFirst(p);await p.locator('#choice[open]').waitFor();await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),saved);
 assert.equal(await p.locator('#choice').evaluate(el=>el.open),false);assert.equal(await p.locator('[data-card]').count(),1);assert.equal(await p.locator('#reveal').count(),0);
 await playFirst(p);await choose(p,0);await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);await conservation(p);await close(p);
});

test('v1.6.0 matches the game, launcher and one consolidated current entry and preserved history',async()=>{
 const p=await open();assert.match(await p.locator('.game-topbar > span').textContent(),/v1\.6\.0/);
 await p.locator('#rules').click();await p.locator('#table-view-category').selectOption({label:'Release notes'});assert.match(await p.locator('#table-view-content').innerText(),/v1\.6\.0/);
 await p.goto(origin+'/about.html');assert.equal(await p.locator('#monopoly-deal > header b').innerText(),'v1.6.0');assert.equal(await p.locator('#monopoly-deal h3').filter({hasText:'2026-11-05'}).count(),1);
 await p.goto(origin+'/index.html#monopoly-deal');assert.equal(await p.locator('#currentGameVersion').innerText(),'v1.6.0');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();await close(p);
});

test('own table wilds change color directly without opening Manage',async()=>{
 const p=await open();await fixture(p,'rearrange',2);await p.evaluate(()=>{window.__dealTest.state.difficulty='hard';window.__dealTest.render()});
 await p.locator('.current-properties [data-table-wild]').click();await choose(p,'Light Blue');await idle(p);
 assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'lightblue');
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),0);
 await conservation(p);await close(p);
});

test('actions bank for cash in every difficulty and cannot be replayed from the bank',async()=>{
 for(const difficulty of ['easy','normal','hard']){
  const p=await open(undefined,undefined,{},false);await fixture(p,'hand',2);
  const id=await p.evaluate(difficulty=>{const s=window.__dealTest.state;s.difficulty=difficulty;window.__dealTest.render();return s.players[0].hand.find(c=>c.action==='pass').id},difficulty);
  await p.locator(`[data-card="${id}"]`).click();assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),'false');
  await p.locator('#bank-card').click();await idle(p);
  assert.equal(await p.evaluate(id=>window.__dealTest.state.players[0].bank.some(c=>c.id===id),id),true);
  assert.equal(await p.evaluate(id=>window.__dealTest.state.players[0].hand.some(c=>c.id===id),id),false);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
  const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
  const replay=p.evaluate(id=>window.__dealTest.play(window.__dealTest.state.players[0].bank.find(c=>c.id===id),'play'),id);
  await p.locator('#blocked-play[open]').waitFor();assert.match(await p.locator('#blocked-play-reason').innerText(),/Banked cards are cash only/);
  await p.locator('#blocked-play button').click();await replay;
  assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
  await conservation(p);await close(p);
 }
});

test('rent on newly placed property preserves the card and plays when all opponents are assetless',async()=>{
 const p=await open();await fixture(p,'rent',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;s.draw.push(...s.players[1].bank.splice(0));window.__dealTest.render()});
 await p.evaluate(async()=>{const t=window.__dealTest,s=t.state,c=s.players[0].props.pop();s.players[0].hand.push(c);await t.run(()=>t.play(c,'play','red'))});
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await playFirst(p);await idle(p);
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.locator('#choice[open]').count(),0);
 await conservation(p);await close(p);
});

test('excess hand cards discard free even after three plays',async()=>{
 for(const plays of [0,3]){
  const p=await open();await fixture(p,'hand',2);
  await p.evaluate(plays=>{const s=window.__dealTest.state;s.players[0].hand.push(s.draw.shift());s.plays=plays;window.__dealTest.render()},plays);
  await p.locator('#choice[open]').waitFor();assert.match(await p.locator('#detail').innerText(),/required discards use no plays/);
  await choose(p,0);await idle(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),plays);
  await conservation(p);await close(p);
 }
});

test('selected cards show an actual face and phone property cards fit without overlays',async()=>{
 const p=await open({width:420,height:780});await fixture(p,'hand',2);await p.locator('[data-card]').first().click();
 await shot(p,'v15-selected-preview');
 assert.ok(await p.locator('.has-card-preview').evaluate(el=>{const face=el.querySelector('.deal-face').getBoundingClientRect(),stage=el.closest('.deal-stage').getBoundingClientRect();return face.top>=stage.top&&face.bottom<=stage.bottom}));
 assert.equal(await p.locator('.has-card-preview .deal-face').isVisible(),true);assert.equal(await p.locator('.selected-card-summary h2').count(),0);
 assert.ok(await p.locator('.deal-hand').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1));
 await fixture(p,'hand',2);await p.evaluate(()=>{const s=window.__dealTest.state;s.draw.push(...s.players[1].hand.splice(0));for(let i=0;i<3;i++){const at=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color==='lightblue');s.players[0].props.push(s.draw.splice(at,1)[0]);}window.__dealTest.render()});await p.locator('.current-properties .asset-panel-title').dblclick();await shot(p,'v15-reader-entry');await p.locator('.content-page-nav span').waitFor();await p.waitForTimeout(100);
 await shot(p,'v15-compact-property-reader');
 const content=p.locator('#table-view-content');assert.ok(await content.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
 const card=await p.locator('.property-stack-card.is-active').boundingBox(),controls=await p.locator('.property-stack-controls').boundingBox();assert.ok(card.y+card.height<=controls.y+1);
 await close(p);
});

test('secondary text is white and the guide consistently documents the v1.6.0 rules',async()=>{
 const p=await open({width:420,height:780});await fixture(p,'house',2);
 for(const selector of ['.asset-count','.opponent-count','.current-properties .group-caption']){
  const style=await p.locator(selector).first().evaluate(el=>({color:getComputedStyle(el).color,size:parseFloat(getComputedStyle(el).fontSize)}));
  assert.equal(style.color,'rgb(255, 255, 255)');assert.ok(style.size>=12,`${selector}: ${JSON.stringify(style)}`);
 }
 assert.equal(await p.locator('#undo').getAttribute('aria-disabled'),'true');
 assert.equal(await p.locator('#undo').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
 const guide=await p.evaluate(async()=>{const {GUIDE_RULES,GUIDE_REFERENCE,cardFacts}=await import('./guide.mjs');const {deck}=await import('./engine.mjs');return {rules:JSON.stringify([...GUIDE_RULES,...GUIDE_REFERENCE]),facts:deck().filter(c=>c.type==='action').flatMap(cardFacts).join(' ')}});
 assert.match(guide.rules,/Properties with a cash value can be banked in Easy, Normal, and Hard/);assert.match(guide.rules,/Opponents with no payable assets cannot be charged rent/);assert.match(guide.rules,/tap a wild directly/i);assert.match(guide.rules,/Action cards can be banked/);
 await close(p);
});

test('history popup preserves the phone table and deck and toolbar labels are readable',async()=>{
 const p=await open({width:420,height:742});await fixture(p,'hand',2);
 const before=await p.locator('.deal-table').boundingBox();const plays=await p.evaluate(()=>window.__dealTest.state.plays);
 await clickTableTool(p,'.action-history-button');await p.locator('#action-history[open]').waitFor();
 assert.deepEqual(await p.locator('.deal-table').boundingBox(),before);
 await p.keyboard.press('Escape');assert.equal(await p.locator('#action-history').evaluate(el=>el.open),false);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),plays);
 for(const id of ['move','discard-card','undo','deselect']){
  const style=await p.locator('#'+id).evaluate(el=>({size:parseFloat(getComputedStyle(el).fontSize),weight:Number(getComputedStyle(el).fontWeight),color:getComputedStyle(el).color}));
  assert.ok(style.size>=14&&style.weight>=700);assert.equal(style.color,'rgb(255, 255, 255)');
 }
 assert.equal(await p.locator('.deck-icon.deal-card-back').isVisible(),true);assert.match(await p.locator('.deck-count').innerText(),/94 left\s+0 used/);
 assert.ok(await p.locator('.deck-count').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=15));await close(p);
});

test('orange deck remains visible and play dots distinguish current, completed and unused plays',async()=>{
 const p=await open({width:420,height:742});await fixture(p,'hand',2);
 assert.match(await p.locator('.deal-card-back.deck-icon').innerText(),/MONOPOLY\s+DEAL/);
 assert.ok(await p.locator('.deck-icon b').evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const text=range.getBoundingClientRect(),card=el.closest('.deck-icon').getBoundingClientRect();return text.left>=card.left+3&&text.right<=card.right-3&&text.bottom<=card.bottom-3}), 'deck branding fits inside its card border');
 for(let plays=0;plays<=3;plays++){
  await p.evaluate(plays=>{window.__dealTest.state.plays=plays;window.__dealTest.render()},plays);
  assert.equal(await p.locator('.plays-dots .used').count(),plays);
  assert.equal(await p.locator('.plays-dots .is-current').count(),plays<3?1:0);
  const dots=await p.locator('.plays-dots i').evaluateAll(nodes=>nodes.map(el=>({classes:el.className,color:getComputedStyle(el).backgroundColor,animation:getComputedStyle(el).animationName})));
  for(let i=0;i<3;i++){if(i<plays)assert.equal(dots[i].color,'rgb(255, 255, 255)');else if(i===plays)assert.equal(dots[i].animation,'current-play-pulse');else assert.equal(dots[i].color,'rgb(0, 0, 0)');}
  assert.equal(await p.locator('.deal-card-back.deck-icon').isVisible(),true);
 }
 await p.emulateMedia({reducedMotion:'reduce'});await p.evaluate(()=>{window.__dealTest.state.plays=1;window.__dealTest.render()});
 assert.equal(await p.locator('.plays-dots .is-current').evaluate(el=>getComputedStyle(el).animationName),'current-play-pulse');await close(p);
});


test('phone deck alignment, white property labels and flashing current play survive reduced motion', async () => {
 const p=await open({width:390,height:844},undefined,{reducedMotion:'reduce'});
 try {
  await fixture(p,'hand');
  const colors=await p.locator('.current-properties').evaluate(el=>['.asset-panel-title','.asset-empty','.asset-count'].map(selector=>getComputedStyle(el.querySelector(selector)).color));
  assert.deepEqual(colors,['rgb(255, 255, 255)','rgb(255, 255, 255)','rgb(255, 255, 255)']);
  const label=await p.locator('.deck-label').boundingBox(),card=await p.locator('.draw-deck .deck-icon').boundingBox();
  assert.ok(Math.abs((label.x+label.width/2)-(card.x+card.width/2))<2,`Deck label ${label.x}, card ${card.x}`);
  const dot=p.locator('.plays-dots .is-current');
  const animation=await dot.evaluate(el=>getComputedStyle(el).animationName);
  assert.equal(animation,'current-play-pulse');
  const backgrounds=await dot.evaluate(el=>{const animation=el.getAnimations()[0];animation.pause();animation.currentTime=0;const first=getComputedStyle(el).backgroundColor;animation.currentTime=1000;return [first,getComputedStyle(el).backgroundColor]});
  assert.notEqual(backgrounds[0],backgrounds[1]);
  await shot(p,'phone-deck-turn-white-text');
 } finally { await close(p); }
});

test('phone setup keeps the keyboard opt-in and navigation visible when space shrinks',async()=>{
 const p=await open({width:390,height:700});
 await p.locator('#ready-new').click();await p.locator('#start').click();
 assert.equal(await p.locator('#names input').evaluateAll(inputs=>inputs.includes(document.activeElement)),false);
 await p.setViewportSize({width:390,height:360});
 await p.waitForFunction(()=>{const r=document.querySelector('#start').getBoundingClientRect();return r.y>=0&&r.bottom<=innerHeight});
 const bounds=await p.locator('#start').boundingBox();
 assert.ok(bounds.y>=0&&bounds.y+bounds.height<=360,'Continue stays above the keyboard');
 await close(p);
});

test('rent choices stay lowest-rent-first regardless of property acquisition order in the card-table layout',async()=>{
 for(const theme of ['modern'])for(const colors of [['pink','red','green','railroad'],['railroad','green','red','pink']]){
  const p=await open();await fixture(p,'hand',2);
  await p.evaluate(({theme,colors})=>{
   const t=window.__dealTest,s=t.state,p=s.players[0];s.draw.push(...p.hand.splice(0));
   const take=fn=>s.draw.splice(s.draw.findIndex(fn),1)[0];p.hand.push(take(c=>c.action==='rent'&&c.colors.length===10));
   s.players[1].bank.push(take(c=>c.type==='money'&&c.value===5));
   p.props.push(...colors.map(color=>take(c=>c.type==='property'&&c.colors.length===1&&c.color===color)));
   document.documentElement.dataset.theme=theme;t.render();
  },{theme,colors});
  if(theme==='modern'){await p.locator('[data-card]').first().click();await p.locator('#play-card').click();}
  else{await p.locator('[data-card]').first().click();await choose(p,'Play card');}
  await p.locator('#choice[open]').waitFor();
  assert.deepEqual((await p.locator('#options button').allTextContents()).map(t=>t.split(':')[0]),['Pink','Railroad','Green','Red']);
  await p.locator('#choice-close').click();await idle(p);await conservation(p);await close(p);
 }
});

test('finished-game Game Library retains readable button colors, including visited links',async()=>{
 const p=await open({width:390,height:700});await fixture(p,'win',2);
 await p.evaluate(()=>{window.__dealTest.state.winner='Computer 1';window.__dealTest.render();});
 const button=p.locator('.game-over-controls a');
 const style=await button.evaluate(el=>{const s=getComputedStyle(el);return {color:s.color,background:s.backgroundColor,opacity:s.opacity,fontWeight:Number(s.fontWeight),height:el.getBoundingClientRect().height};});
 assert.equal(style.color,'rgb(255, 255, 255)');assert.equal(style.background,'rgb(18, 59, 112)');assert.equal(style.opacity,'1');assert.ok(style.fontWeight>=700);assert.ok(style.height>=44);
 await close(p);
});

test('compact action previews wrap complete instructions and keep titles inside their circles',async()=>{
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
 const p=await open(viewport);
 for(const action of ['debt','breaker']){
  await fixture(p,action,2);await p.locator('#game [data-card]').first().click();
  const geometry=await p.locator('#preview-open .deal-face').evaluate(face=>{
   const text=face.querySelector('.face-instructions'),title=face.querySelector('.action-medallion>span');
   const range=document.createRange();range.selectNodeContents(text);
   const lines=[...range.getClientRects()],bounds=face.getBoundingClientRect();
   return {wrap:getComputedStyle(text).whiteSpace,textFits:text.scrollWidth<=text.clientWidth+1,titleFits:title.scrollWidth<=title.clientWidth+1,allLinesVisible:lines.every(r=>r.top>=bounds.top&&r.bottom<=bounds.bottom&&r.left>=bounds.left&&r.right<=bounds.right),text:text.textContent};
  });
  assert.equal(geometry.wrap,'normal');assert.ok(geometry.textFits);assert.ok(geometry.titleFits);assert.ok(geometry.allLinesVisible,'Every instruction line fits inside the preview');if(action==='breaker')assert.equal(geometry.text,'Steal a complete set, including buildings.');
 }
 await close(p);
 }
});

test('payment popups put Bank before Property and sort each group without reordering assets',async()=>{
 const p=await open();await fixture(p,'debt',2);
 const expected=await p.evaluate(()=>{
  const s=window.__dealTest.state,debtor=s.players[1];
  debtor.bank.push(...[1,10,2].map(value=>{const c=s.draw.find(c=>c.type==='money'&&c.value===value);s.draw.splice(s.draw.indexOf(c),1);return c}));
  debtor.props.push(...[4,1,3].map(value=>{const c=s.draw.find(c=>c.type==='property'&&c.value===value);s.draw.splice(s.draw.indexOf(c),1);return c}));
  return {bank:debtor.bank.map(c=>c.id),props:debtor.props.map(c=>c.id)};
 });
 await p.evaluate(()=>{const s=window.__dealTest.state;void window.__dealTest.pay(s.players[1],s.players[0],5)});
 await choose(p,'Ready to pay');
 const labels=await p.locator('#options button').allTextContents();
 assert.deepEqual(labels.map(s=>s.split(':')[0]),['Bank','Bank','Bank','Bank','Property','Property','Property']);
 assert.deepEqual(labels.map(s=>Number(s.match(/(\d+)M/)[1])),[1,2,5,10,1,3,4]);
 assert.deepEqual(await p.evaluate(()=>{const d=window.__dealTest.state.players[1];return {bank:d.bank.map(c=>c.id),props:d.props.map(c=>c.id)}}),expected);
 await close(p);
});

test('public popup banks and property stacks ascend by value',async()=>{
 const p=await open();await fixture(p,'hand',2);
 const order=await p.evaluate(async()=>{
  const {modernViewerContent}=await import('./modern-viewer.mjs');
  const s=window.__dealTest.state,mount=document.createElement('div');
  const money=[1,10,3,5].map(value=>s.draw.find(c=>c.type==='money'&&c.value===value));
  mount.innerHTML=modernViewerContent(s,{kind:'bank',cards:money,ownerIndex:0});
  const bank=[...mount.querySelectorAll('.modern-card-value')].map(n=>parseInt(n.textContent));
  const props=s.draw.filter(c=>c.type==='property'&&c.colors.length===1).reverse();
  mount.innerHTML=modernViewerContent(s,{kind:'properties',cards:props,ownerIndex:0});
  const stacks=[...mount.querySelectorAll('.property-stack')].map(n=>[...n.querySelectorAll('[data-stack-value]')].map(c=>Number(c.dataset.stackValue)));
  return {bank,stacks};
 });
 assert.deepEqual(order.bank,[1,3,5,10]);
 for(const values of order.stacks)assert.deepEqual(values,[...values].sort((a,b)=>a-b));
 const minima=order.stacks.map(values=>Math.min(...values));assert.deepEqual(minima,[...minima].sort((a,b)=>a-b));
 await close(p);
});

test('setup text has no nested scroll panes and browser hosted table has no bottom inset gap',async()=>{
 const p=await open({width:420,height:780});
 await p.locator('#ready-new').click();await p.locator('#start').click();
 await p.locator('#player-name-0').focus();await p.setViewportSize({width:420,height:360});
 await p.waitForTimeout(250);
 for(const selector of ['.wizard-heading h2','[data-wizard-step="2"] h3','#names label']){
  assert.ok(await p.locator('#setup-wizard '+selector).evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).overflowY==='visible')));
 }
 assert.equal(await p.locator('#setup-wizard').evaluate(el=>getComputedStyle(el).scrollbarGutter),'auto');
 await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');await frame.locator('#ready-new').waitFor();
 await p.evaluate(()=>{document.documentElement.style.setProperty('--safe-area-inset-bottom','16px');window.dispatchEvent(new Event('resize'));});
 await p.waitForTimeout(250);
 const layout=await p.locator('#gameView').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,height:visualViewport.height}));
 assert.ok(Math.abs(layout.bottom-layout.height)<1,JSON.stringify(layout));
 assert.equal(await frame.locator('body').evaluate(el=>getComputedStyle(el).paddingBottom),'0px');
 await close(p);
});

test('hosted setup uses the saved table color and stays stable while the keyboard viewport pans',async()=>{
 const p=await open({width:420,height:712});
 await p.locator('#ready-settings').click();
 await p.locator('#table-hex').fill('#FFE9A0');
 await p.locator('#table-hex').dispatchEvent('change');
 await p.locator('#appearance-dialog .wizard-heading button').click();
 const tableColor='rgb(255, 233, 160)';
 await p.goto(origin+'/index.html#monopoly-deal');
 const game=p.frameLocator('#gameFrame');await game.locator('#ready-new').waitFor();
 await game.locator('#ready-new').click();
 const wizard=game.locator('#setup-wizard');
 assert.equal(await wizard.evaluate(w=>getComputedStyle(w).backgroundColor),tableColor);
 assert.equal(await game.locator('#ai-difficulty-help').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
 const spacing=await game.locator('[data-wizard-step="1"]').evaluate(section=>{
  const panel=section.parentElement.getBoundingClientRect();
  const viewport=section.getBoundingClientRect();
  const overflows=section.scrollHeight>section.clientHeight;
  section.scrollTop=section.scrollHeight;
  const textBottom=section.querySelector('#ai-difficulty-help').getBoundingClientRect().bottom;
  return {overflows, clippingGap:panel.bottom-viewport.bottom, lastLineVisible:textBottom<=viewport.bottom+1};
 });
 assert.ok(spacing.overflows,JSON.stringify(spacing));
 assert.ok(spacing.clippingGap>=12,JSON.stringify(spacing));
 assert.ok(spacing.lastLineVisible,JSON.stringify(spacing));
 await game.locator('#start').click();
 await game.locator('#player-name-0').focus();
 const original=await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height);
 await p.evaluate(()=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>360});
  Object.defineProperty(visualViewport,'offsetTop',{configurable:true,get:()=>55});
  visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));
 });
 await p.waitForTimeout(450);
 assert.equal(await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height),original);
 assert.equal(await p.locator('#gameView').evaluate(el=>el.getBoundingClientRect().top),0);
 for(const selector of ['html','body','#gameView','#gameFrame'])assert.equal(await p.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor),tableColor);
 const button=await game.locator('#start').boundingBox();assert.ok(button.y+button.height<=415,JSON.stringify(button));
 assert.equal(await game.locator('#setup-wizard').evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),tableColor);
 const panelTop=await game.locator('#setup-wizard').evaluate(el=>el.getBoundingClientRect().top);
 await game.locator('#player-name-0').evaluate(el=>el.blur());
 await p.evaluate(()=>visualViewport.dispatchEvent(new Event('resize')));await p.waitForTimeout(250);
 assert.equal(await p.locator('#gameFrame').evaluate(el=>el.getBoundingClientRect().height),original);
 assert.equal(await game.locator('#setup-wizard').evaluate(el=>el.getBoundingClientRect().top),panelTop);
 await game.locator('#wizard-cancel').click();
 await p.waitForFunction(()=>!document.documentElement.classList.contains('deal-setup-locked'));
 for(const selector of ['html','body','#gameView','#gameFrame'])assert.equal(await p.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor),tableColor);
 await p.locator('#backButton').evaluate(el=>el.click());
 assert.equal(await p.locator('html').evaluate(el=>el.classList.contains('deal-host-open')),false);
 await close(p);
});

test('player names warn at 12 characters and prompt review before proceeding',async()=>{
 const p=await open({width:420,height:780});
 await p.locator('#ready-new').click();await p.locator('#start').click();
 const input=p.locator('#player-name-0');
 assert.equal(await input.getAttribute('data-name-limit'),'12');
 await input.fill('abcdefghijkl');assert.equal(await p.locator('#game-toast').isVisible(),false);await input.press('End');await input.pressSequentially('m');
 assert.equal(await input.inputValue(),'abcdefghijkl');
 await p.locator('#game-toast').waitFor();assert.match(await p.locator('#game-toast').textContent(),/12 characters/);
 assert.equal(await p.locator('[data-wizard-step="2"] .name-check-reminder').count(),0);
 await input.fill('Chris');
 await input.evaluate(el=>{el.setSelectionRange(5,5);const data=new DataTransfer();data.setData('text',' far too long');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
 assert.equal(await input.inputValue(),'Chris');assert.match(await p.locator('#game-toast').textContent(),/12 characters/);
 await p.locator('#start').click();assert.equal(await p.locator('[data-wizard-step="3"] .name-check-reminder').isVisible(),true);
 await close(p);
});

test('host keeps navigation enabled while settings and guide gray out during name setup',async()=>{
 const p=await open({width:420,height:780},undefined,{isMobile:true,hasTouch:true});
 await p.goto(origin+'/index.html#monopoly-deal');const game=p.frameLocator('#gameFrame');
 await game.locator('#ready-new').click();await game.locator('#start').click();
 const arrow=p.locator('#toolbarCollapseButton');
 await p.waitForFunction(()=>document.querySelector('[data-deal-command="appearance"]').disabled);
 assert.equal(await p.locator('.game-toolbar').evaluate(el=>el.inert),false);
 assert.equal(await p.locator('[data-deal-command="appearance"]').evaluate(el=>getComputedStyle(el).opacity),'0.4');
 assert.equal(await p.locator('#backButton').getAttribute('aria-disabled'),null);
 await arrow.tap();assert.equal(await arrow.getAttribute('aria-expanded'),'true');
 assert.equal(await p.locator('[data-deal-command="new"]').isEnabled(),true);
 assert.equal(await p.locator('[data-deal-command="guide"]').isDisabled(),true);
 await arrow.tap();assert.equal(await arrow.getAttribute('aria-expanded'),'false');
 await game.locator('#wizard-cancel').click();
 await p.waitForFunction(()=>!document.querySelector('[data-deal-command="appearance"]').disabled);
 await arrow.tap();await p.waitForFunction(()=>document.querySelector('#toolbarCollapseButton').getAttribute('aria-expanded')==='true');
 await close(p);
});

test('wild miniature rent dots scale with the card on phone tablet and desktop',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:780},{width:768,height:1024},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('railroad'));const c=s.draw.splice(i,1)[0];c.color='railroad';s.players[0].props.push(c);window.__dealTest.render()});
  const dots=await p.locator('.current-properties .public-mini .rent-dots').evaluateAll(nodes=>nodes.map(el=>({height:el.getBoundingClientRect().height,width:el.closest('.deal-face').getBoundingClientRect().width})));
  assert.ok(dots.length>0);assert.ok(dots.every(d=>d.height<=Math.max(2.01,d.width*.02)),JSON.stringify({viewport,dots}));
  assert.match(await p.locator('.current-properties .group-caption').textContent(),/1\/4 · 1M/);
  await shot(p,`wild-mini-dots-${viewport.width}`);await close(p);
 }
});

test('name limit toast stays above the keyboard in standalone and hosted setup',async()=>{
 for(const hosted of [false,true]){
  const p=await open({width:420,height:780});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await game.locator('#ready-new').click();await game.locator('#start').click();
  await game.locator('#player-name-0').fill('abcdefghijkl');
  await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>350});visualViewport.dispatchEvent(new Event('resize'));});
  await game.locator('#player-name-0').press('End');await game.locator('#player-name-0').pressSequentially('m');
  await game.locator('#game-toast').waitFor();
  const bounds=await game.locator('#game-toast').boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=350,JSON.stringify({hosted,bounds}));
  await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>310});visualViewport.dispatchEvent(new Event('resize'));});
  const moved=await game.locator('#game-toast').boundingBox();assert.ok(moved.y>=0&&moved.y+moved.height<=310,JSON.stringify({hosted,moved}));
  await close(p);
 }
});

test('all casino games keep a sized frame through refresh return and re-entry',async()=>{
 const ids=['monopoly-deal','big-money-deluxe','neon-slots','pretty-penny','treasurepots','bingo','sorry','yahtzee'];
 const p=await open({width:420,height:780},undefined,{isMobile:true,hasTouch:true});
 await p.goto(origin+'/index.html');
 for(const id of ids){
  for(let cycle=0;cycle<2;cycle++){
   await p.locator(`[data-game="${id}"]`).first().evaluate(el=>el.click());
   await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);
   const geometry=await p.locator('#gameFrame').evaluate(el=>({top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,height:el.getBoundingClientRect().height,scroll:window.scrollY,viewport:visualViewport.height}));
   assert.ok(geometry.height>400&&geometry.bottom<=geometry.viewport+1&&geometry.scroll===0,JSON.stringify({id,cycle,geometry}));
   if(cycle===0){await p.reload();await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);}
   if(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='false')await p.locator('#toolbarCollapseButton').click();
   await p.locator('#backButton').click();
   assert.equal(await p.locator('#launcher').isVisible(),true);
   assert.equal(await p.locator('html').evaluate(el=>el.classList.contains('deal-setup-locked')),false);
  }
 }
 await close(p);
});

test('leaving setup releases parent scroll locks before another game opens',async()=>{
 const p=await open({width:420,height:780});await p.goto(origin+'/index.html');await p.locator('[data-game="monopoly-deal"]').first().evaluate(el=>el.click());
 await p.frameLocator('#gameFrame').locator('#ready-new').click();
 await p.goBack();await p.locator('#launcher').waitFor();
 assert.equal(await p.locator('html').evaluate(el=>el.classList.contains('deal-setup-locked')),false);
 await p.locator('[data-game="yahtzee"]').first().evaluate(el=>el.click());
 await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);
 assert.equal(await p.locator('html').evaluate(el=>el.classList.contains('deal-setup-locked')),false);
 await close(p);
});

test('library scrolling and browser back-forward do not offset reopened games',async()=>{
 const p=await open({width:420,height:780});await p.goto(origin+'/index.html');
 await p.evaluate(()=>window.scrollTo({top:500,behavior:'instant'}));
 const original=await p.evaluate(()=>scrollY);assert.ok(original>0);
 await p.locator('[data-game="yahtzee"]').first().evaluate(el=>el.click());
 await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);
 assert.equal(await p.evaluate(()=>scrollY),0);
 await p.goBack();await p.locator('#launcher').waitFor();
 assert.equal(await p.evaluate(()=>scrollY),original);
 await p.waitForFunction(()=>document.querySelector('#gameFrame').contentWindow.location.href==='about:blank');
 await p.goForward();await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);
 assert.equal(await p.locator('#gameView').isVisible(),true);assert.equal(await p.evaluate(()=>scrollY),0);
 const rect=await p.locator('#gameFrame').boundingBox();assert.ok(rect.height>400&&rect.y+rect.height<=780);
 await close(p);
});

test('every miniature rent row paints dark dots at multiple zoom levels',async()=>{
 const {spawnSync}=require('node:child_process');
 const p=await open({width:420,height:780},undefined,{deviceScaleFactor:3});await fixture(p,'hand',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;for(const predicate of [c=>c.type==='property'&&c.colors.length===1&&c.color==='yellow',c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('railroad')]){const i=s.draw.findIndex(predicate);const c=s.draw.splice(i,1)[0];if(c.colors.includes('railroad'))c.color='railroad';s.players[0].props.push(c)}window.__dealTest.render()});
 for(const zoom of [1,1.5,3]){
  await p.locator('.current-properties .own-groups').evaluate((el,zoom)=>el.style.zoom=zoom,zoom);
  const rows=p.locator('.current-properties .rent-dots');assert.ok(await rows.count()>=7);
  for(let i=0;i<await rows.count();i++){
   const png=await rows.nth(i).screenshot();
   const result=spawnSync('python3',['-c','import sys,io; from PIL import Image; im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB"); print(sum(1 for r,g,b in im.getdata() if max(r,g,b)<180))'],{input:png});
   assert.equal(result.status,0,result.stderr.toString());assert.ok(Number(result.stdout.toString())>0,`Rent row ${i} has visible dots at zoom ${zoom}`);
  }
 }
 await close(p);
});

test('whole-card paint retains visible separated dots on both wild halves',async()=>{
 const {spawnSync}=require('node:child_process');
 for(const dpr of [1,3]){
  const p=await open({width:4200,height:1200},undefined,{deviceScaleFactor:dpr});
  await p.evaluate(async()=>{
   const {modernFace}=await import('./modern-ui.mjs');const {deck}=await import('./engine.mjs');
   const wild=deck().find(c=>c.type==='property'&&c.colors.length===2&&c.colors.includes('green')&&c.colors.includes('blue'));
   for(const child of document.body.children)child.style.display='none';
   const stage=document.createElement('div');stage.id='paint-cards';stage.style.cssText='display:flex;align-items:flex-start;gap:20px;background:white;padding:12px';document.body.append(stage);
   for(const width of [28,34,46,72,105,230])for(const flipped of [false,true]){
    const card=document.createElement('div');card.style.cssText=`width:${width}px;aspect-ratio:.69;flex-shrink:0`;
    card.innerHTML=modernFace(wild,{flipped});document.querySelector('#paint-cards').append(card);
   }
  });
  for(const zoom of [1,1.5,3]){
   await p.locator('#paint-cards').evaluate((el,z)=>{el.style.transformOrigin='top left';el.style.transform=`scale(${z})`;},zoom);
   const png=await p.screenshot();
   const rows=await p.locator('.rent-dots').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,w:r.width,h:r.height}}));
   const result=spawnSync('python3',['-c',`import sys,io,json,math
from PIL import Image
im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB')
dpr=float(sys.argv[1]); rows=json.loads(sys.argv[2]); failures=[]
for i,r in enumerate(rows):
 box=(math.floor(r['x']*dpr),math.floor(r['y']*dpr),math.ceil((r['x']+r['w'])*dpr),math.ceil((r['y']+r['h'])*dpr))
 crop=im.crop(box); dark=[any(max(crop.getpixel((x,y)))<190 for y in range(crop.height)) for x in range(crop.width)]
 transitions=sum(a!=b for a,b in zip(dark,dark[1:]))
 if not any(dark) or all(dark) or transitions<2: failures.append({'row':i,'dark':sum(dark),'width':len(dark),'transitions':transitions})
print(json.dumps(failures))`,String(dpr),JSON.stringify(rows)],{input:png,maxBuffer:1024*1024});
   assert.equal(result.status,0,result.stderr.toString());assert.equal(result.stdout.toString().trim(),'[]',`dpr=${dpr}, zoom=${zoom}: ${result.stdout}`);
  }
  await close(p);
 }
});

test('revealed hands survive library return and refresh while real handoffs stay private',async()=>{
 const p=await open({width:420,height:780});await p.goto(origin+'/index.html#monopoly-deal');
 let game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await fixture(game,'hand',2);const ids=await game.locator('[data-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.card));
 await p.reload();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await p.frameLocator('#gameFrame').locator('[data-card]').first().waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 assert.deepEqual(await game.locator('[data-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.card)),ids);
 await p.locator('#toolbarCollapseButton').click();await p.locator('#backButton').click();
 await p.locator('[data-game="monopoly-deal"]').first().evaluate(el=>el.click());await p.frameLocator('#gameFrame').locator('[data-card]').first().waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 assert.deepEqual(await game.locator('[data-card]').evaluateAll(nodes=>nodes.map(n=>n.dataset.card)),ids);
 await game.locator('#end').click();await game.locator('#reveal').waitFor();
 await p.reload();await p.frameLocator('#gameFrame').locator('#reveal').waitFor();
 assert.equal(await p.frameLocator('#gameFrame').locator('[data-card]').count(),0);
 await close(p);
});

test('over-limit hands must discard for free before playing and cannot dismiss the requirement',async()=>{
 const p=await open({width:420,height:780});await fixture(p,'discard',2);
 await p.locator('#choice[open]').waitFor();
 assert.match(await p.locator('#question').textContent(),/discard down to seven/);
 assert.equal(await p.locator('#choice-close').isVisible(),false);
 await p.keyboard.press('Escape');assert.equal(await p.locator('#choice').evaluate(el=>el.open),true);
 await p.locator('#options button').first().click();await p.locator('#options button').first().click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),2);
 await conservation(p);await close(p);
});

test('Pass Go overflow override requires reducing the resulting hand to seven before another play',async()=>{
 const p=await open(undefined,{'muha-deal-settings-v1':JSON.stringify({allowPassGoOverflow:true})});await fixture(p,'hand',2);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator('#play-card').click();await p.locator('#choice[open]').waitFor();
 assert.match(await p.locator('#question').textContent(),/discard down to seven/);
 await p.locator('#options button').first().click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await conservation(p);await close(p);
});

test('hosted game scrolling stops at its content and background covers the scroll surface',async()=>{
 const p=await open({width:420,height:780});await p.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await fixture(game,'hand',2);
 const geometry=await game.locator('body').evaluate(el=>{el.scrollTop=1e7;return {height:el.clientHeight,viewport:innerHeight,scroll:el.scrollTop,total:el.scrollHeight,paint:getComputedStyle(el).backgroundSize,overscroll:getComputedStyle(el).overscrollBehaviorY,rootScroll:document.documentElement.scrollTop}});
 assert.equal(geometry.height,geometry.viewport);assert.equal(geometry.rootScroll,0);
 assert.ok(geometry.paint.split(',').every(layer=>layer.trim()==='100% 100%'));assert.equal(geometry.overscroll,'none');assert.equal(geometry.scroll,geometry.total-geometry.height);
 await close(p);
});

test('an incoming player discards after revealing a hand enlarged by the turn draw',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;while(s.players[1].hand.length<7)s.players[1].hand.push(s.draw.pop());window.__dealTest.render()});
 await p.locator('#end').click();await p.locator('#reveal').waitFor();
 assert.equal(await p.locator('#choice').evaluate(el=>el.open),false);
 await p.locator('#reveal').click();await p.locator('#choice[open]').waitFor();
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),9);
 await p.locator('#options button').first().click();await p.locator('#options button').first().click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),7);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await conservation(p);await close(p);
});

test('computer players enforce seven cards before playing without a human discard prompt',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.evaluate(async()=>{const t=window.__dealTest,s=t.state,ai=s.players[1];s.draw.push(...ai.hand.splice(0));while(ai.hand.length<9){const i=s.draw.findIndex(c=>c.type==='money');ai.hand.push(s.draw.splice(i,1)[0]);}ai.isAI=true;s.turn=1;s.players[0].hand.splice(0).forEach(c=>s.draw.push(c));await t.run(async()=>{});});
 await idle(p);assert.equal(await p.locator('#choice').evaluate(el=>el.open),false);
 assert.ok(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length<=7));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.turn),0);
 await conservation(p);await close(p);
});

test('Monopoly Deal only locks settings and guide through dialogs, actions, and refresh',async()=>{
 const p=await open({width:420,height:780});await p.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();let game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 const checkLocked=async locked=>{
  await p.waitForFunction(locked=>document.querySelector('[data-deal-command="appearance"]').disabled===locked,locked);
  assert.equal(await p.locator('[data-deal-command="guide"]').isDisabled(),locked);
  assert.equal(await p.locator('.game-toolbar').evaluate(el=>el.inert),false);
  for(const selector of ['#toolbarCollapseButton','#backButton','[data-deal-command="new"]'])assert.equal(await p.locator(selector).isEnabled(),true);
  assert.equal(await game.locator('#game-settings').isDisabled(),locked);
  assert.equal(await game.locator('#rules').isDisabled(),locked);
  assert.equal(await game.locator('#new').isEnabled(),true);
 };
 await p.locator('#toolbarCollapseButton').click();await fixture(game,'sly',2);
 await game.locator('[data-card]').first().click();await game.locator('#play-card').click();await game.locator('#choice[open]').waitFor();
 await checkLocked(true);

 assert.equal(await p.locator('[data-deal-command="appearance"]').evaluate(el=>getComputedStyle(el).opacity),'0.4');
 await p.locator('#toolbarCollapseButton').click();assert.equal(await p.locator('#gameView').evaluate(el=>el.classList.contains('toolbar-collapsed')),true);await p.locator('#toolbarCollapseButton').click();
 await game.locator('#choice-close').click();await idle(game);
 await checkLocked(false);
 assert.equal(await p.locator('[data-deal-command="new"]').isEnabled(),true);
 await game.evaluate(()=>{void window.__dealTest.run(()=>new Promise(resolve=>{window.releaseTestAction=resolve}));});
 await checkLocked(true);
 assert.equal(await game.locator('#play-card').evaluate(el=>getComputedStyle(el).opacity),'0.4');
 await game.evaluate(()=>window.releaseTestAction());await idle(game);
 await checkLocked(false);
 await p.locator('[data-deal-command="appearance"]').click();await game.locator('#appearance-dialog[open]').waitFor();
 await checkLocked(true);
 await game.locator('#appearance-dialog .wizard-heading button').click();
 await checkLocked(false);
 await p.locator('[data-deal-command="new"]').click();await game.locator('#setup-wizard[open]').waitFor();await checkLocked(true);
 await p.reload();await p.frameLocator('#gameFrame').locator('[data-card]').first().waitFor();
 game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await checkLocked(false);
 await p.locator('#toolbarCollapseButton').click();
 await game.locator('.current-properties .asset-panel-title').dblclick();await game.locator('#table-viewer[open]').waitFor();await checkLocked(true);
 await p.locator('#toolbarCollapseButton').click();await p.locator('#toolbarCollapseButton').click();
 await game.locator('#table-view-close').click();await checkLocked(false);
 await p.locator('[data-deal-command="new"]').click();await game.locator('#setup-wizard[open]').waitFor();await checkLocked(true);
 await p.locator('#backButton').click();await p.locator('[data-game="yahtzee"]').first().evaluate(el=>el.click());
 await p.waitForFunction(()=>document.querySelector('#gameLoadState').hidden);
 assert.equal(await p.locator('.game-toolbar').evaluate(el=>el.inert),false);assert.equal(await p.locator('#toolbarCollapseButton').isEnabled(),true);
 await close(p);
});

test('responsive table fits normal play with larger tablet previews and desktop hands',async()=>{
 for(const viewport of [{width:390,height:700},{width:768,height:1024},{width:1440,height:900},{width:1536,height:864},{width:1920,height:1080}]){
  for(const hosted of viewport.width>=1440?[false,true]:[true]){
   const p=await open(viewport,undefined,viewport.width===768?{hasTouch:true,isMobile:true}:{});let game=p;
   if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
   for(const kind of ['hand','hotel']){
    await fixture(game,kind,4);
    if(kind==='hotel')await game.evaluate(()=>{const s=window.__dealTest.state;const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1);s.players[0].hand.push(s.draw.splice(i,1)[0]);window.__dealTest.render()});
    await game.locator('[data-card]').first().evaluate(el=>el.click());
    const geometry=await game.evaluate(()=>({height:innerHeight,clientHeight:document.body.clientHeight,scroll:document.body.scrollHeight,width:innerWidth,scrollWidth:document.body.scrollWidth,preview:document.querySelector('#preview-open').getBoundingClientRect().toJSON(),hand:document.querySelector('.modern-hand-card').getBoundingClientRect().toJSON(),handBottom:document.querySelector('.deal-hand').getBoundingClientRect().bottom,stage:document.querySelector('.deal-stage').getBoundingClientRect().toJSON()}));
    if(kind==='hotel'&&viewport.width<600){
     // Deck-size property cards retain readable dimensions in crowded short tables.
     await game.locator('.deal-hand').scrollIntoViewIfNeeded();
    }else{assert.equal(geometry.scroll,geometry.clientHeight,JSON.stringify({viewport,hosted,kind,geometry}));assert.ok(geometry.handBottom<=geometry.height);}
    assert.ok(geometry.scrollWidth<=geometry.width);
    assert.ok(geometry.preview.top>=geometry.stage.top&&geometry.preview.bottom<=geometry.stage.bottom+1,JSON.stringify({viewport,hosted,kind,geometry}));
    if(viewport.width>=768)assert.ok(geometry.preview.width>=140);else assert.ok(geometry.preview.width<=144);
    if(viewport.width>=1440)assert.ok(geometry.hand.width>=150);else if(viewport.width<600)assert.ok(geometry.hand.width<=117);
   }
   await shot(p,`responsive-larger-cards-${viewport.width}-${hosted?'hosted':'standalone'}`);await close(p);
  }
 }
});

test('tablet and desktop action controls grow while deck labels and preview artwork stay aligned',async()=>{
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1024,height:768},{width:1440,height:900},{width:1536,height:864}]){
  const tablet=viewport.width===768||viewport.width===1024,desktop=viewport.width>=1440;
  const p=await open(viewport,undefined,tablet?{hasTouch:true,isMobile:true}:{});
  await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
  const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await fixture(game,'hand',4);
  for(const kind of ['wild','money','rent']){
   const id=await game.evaluate(kind=>window.__dealTest.state.players[0].hand.find(c=>kind==='wild'?c.type==='property'&&c.colors.length===2:kind==='money'?c.type==='money':c.action==='rent').id,kind);
   await game.locator(`[data-card="${id}"]`).evaluate(el=>el.click());
   const geometry=await game.evaluate(()=>{
    const box=el=>el.getBoundingClientRect().toJSON(),stage=box(document.querySelector('.deal-stage')),deck=document.querySelector('.deck-icon');
    const controls=[...document.querySelectorAll('.deal-actions .round-action')].filter(el=>el.getBoundingClientRect().height).map(el=>({id:el.id,button:box(el),disc:box(el.querySelector('.action-disc')),font:parseFloat(getComputedStyle(el).fontSize)}));
    const labels=[...document.querySelectorAll('.deck-label,.deck-count>span')].map(el=>{const r=document.createRange();r.selectNodeContents(el);return box(r)});
    const preview=document.querySelector('#preview-open .action-medallion'),active=document.querySelector('.modern-hand-card.is-active .action-medallion');
    return {stage,controls,labels,deck:box(deck),scroll:document.body.scrollHeight,client:document.body.clientHeight,preview:preview?box(preview):null,handArt:active?box(active):null};
   });
   assert.equal(geometry.scroll,geometry.client,JSON.stringify({viewport,kind,geometry}));
   for(const control of geometry.controls){
    assert.equal(control.disc.width,desktop?64:44);assert.equal(control.disc.height,control.disc.width);
    if(tablet||desktop)assert.equal(control.font,desktop?22:18);
    assert.ok(control.button.right<=geometry.stage.right+1&&control.button.left>=geometry.stage.left-1);
   }
   for(const label of geometry.labels)assert.ok(Math.abs((label.left+label.right)/2-(geometry.deck.left+geometry.deck.right)/2)<1,JSON.stringify({viewport,kind,geometry}));
   assert.equal(geometry.deck.width,desktop?72:48);
   if(kind==='rent'&&(tablet||desktop))assert.ok(geometry.preview.width>=geometry.handArt.width,JSON.stringify({viewport,geometry}));
  }
  if(tablet||desktop){
   await game.locator('#preview-open').click();
   const art=await game.locator('.selected-table-card .deal-face').evaluate(face=>{const a=face.querySelector('.action-medallion').getBoundingClientRect(),f=face.getBoundingClientRect();return{ratio:a.width/f.width,width:a.width,height:a.height,left:a.left,right:a.right,faceLeft:f.left,faceRight:f.right}});
   assert.ok(art.ratio>=.6&&art.ratio<=.66);assert.ok(Math.abs(art.width-art.height)<1);assert.ok(art.left>=art.faceLeft&&art.right<=art.faceRight);
  }
  await shot(p,`larger-action-controls-${viewport.width}`);await close(p);
 }
});

test('multi-card selections stay in one category through taps keyboard and enlarged browsing on every screen',async()=>{
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
  const touch=viewport.width<1000,p=await open(viewport,undefined,touch?{hasTouch:true,isMobile:true}:{});await fixture(p,'hand',2);
  const cards=await p.evaluate(()=>window.__dealTest.state.players[0].hand.map(({id,type,colors})=>({id,type,colors})));
  const grouped=type=>cards.filter(c=>c.type===type);
  const selected=()=>p.locator('[data-card][aria-pressed=true]').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.card)).sort((a,b)=>a-b));
  const tap=async card=>{const button=p.locator(`[data-card="${card.id}"]`);await button.scrollIntoViewIfNeeded();if(touch)await button.tap();else await button.click()};
  const props=grouped('property'),money=grouped('money'),actions=grouped('action');
  await tap(props[0]);await tap(props[1]);assert.deepEqual(await selected(),[props[0].id,props[1].id].sort((a,b)=>a-b));
  await tap(money[0]);assert.deepEqual(await selected(),[money[0].id]);
  await tap(money[1]);assert.deepEqual(await selected(),money.map(c=>c.id).sort((a,b)=>a-b));
  await p.locator('#bank-card').click();await idle(p);assert.deepEqual(await selected(),[money[0].id]);
  const action=p.locator(`[data-card="${actions[0].id}"]`);await action.focus();await action.press('Space');assert.deepEqual(await selected(),[actions[0].id]);
  await tap(actions[1]);assert.deepEqual(await selected(),actions.map(c=>c.id).sort((a,b)=>a-b));
  await tap(props[0]);await tap(props[1]);assert.equal((await selected()).length,2);
  await p.locator('#preview-open').click();
  // Multiple selected cards browse as a stable set, including wrapping.
  const expected=props.slice(0,2).map(c=>c.id).sort((a,b)=>a-b);
  for(let i=0;i<4;i++){
   await p.locator('#preview-next').click();
   assert.deepEqual(await selected(),expected);
   assert.equal(await p.locator('.modern-hand-card.is-active').getAttribute('data-card'),String(props[i%2].id));
   assert.match(await p.locator('#selected-card-help').innerText(),/\/ 2 selected/);
   assert.equal(await p.locator('#deselect').innerText(),'Clear (2)');
   assert.equal(await p.locator('#discard-card').innerText(),'Discard (2)');
  }
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
  await p.locator('#preview-close').click();await clickTableTool(p,'#deselect');assert.deepEqual(await selected(),[]);
  await conservation(p);await close(p);
 }
});

test('payments group Bank Property Building and regroup moved buildings after each payment in the card-table layout',async()=>{
 for(const theme of ['modern']){
  const p=await open({width:390,height:844},{'muha-monopoly-deal-theme':theme});await fixture(p,'pay-property',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const value of [10,1]){const i=s.draw.findIndex(c=>c.type==='money'&&c.value===value);s.players[1].bank.push(s.draw.splice(i,1)[0]);}void window.__dealTest.pay(s.players[1],s.players[0],5)});
  await choose(p,'Ready to pay');
  const read=()=>p.locator('#options button').allTextContents();
  let labels=await read();assert.deepEqual(labels.map(s=>s.split(':')[0]),['Bank','Bank','Property','Property','Building','Building']);
  assert.deepEqual(labels.map(s=>Number(s.match(/(\d+)M/)[1])),[1,10,1,1,3,4]);
  const propertyLabels=labels.filter(s=>s.startsWith('Property:'));assert.deepEqual(propertyLabels,[...propertyLabels].sort((a,b)=>a.localeCompare(b)));
  // A player may still choose a property while Bank cards are listed first.
  await choose(p,propertyLabels[0]);
  await p.waitForFunction(()=>document.querySelector('#question').textContent.includes('4M still owed'));
  labels=await read();assert.deepEqual(labels.map(s=>s.split(':')[0]),['Bank','Bank','Bank','Bank','Property']);
  assert.deepEqual(labels.map(s=>Number(s.match(/(\d+)M/)[1])),[1,3,4,10,1]);
  await choose(p,labels.find(s=>s.startsWith('Bank:')&&s.includes('10M')));
  await p.waitForFunction(()=>window.__dealTest.state.log.some(s=>s.includes('paid 5M toward 5M')));
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank[0].value),10);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),1);
  await conservation(p);await close(p);
 }
});

test('completed property deals list every moved card in mandatory overlays or the Deal Breaker toast',async()=>{
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1440,height:900}]){
  const p=await open(viewport);
  for(const kind of ['sly','forced','breaker']){
   await fixture(p,kind,2);
   const expected=await p.evaluate(async kind=>{const {GROUPS}=await import('./engine.mjs');const s=window.__dealTest.state,actor=s.players[0],target=s.players[1];s.plays=2;const label=c=>`${c.name} · ${c.value}M · ${GROUPS[c.color].name}`;return {title:`${actor.name} · ${actor.hand[0].name}`,items:[...target.props.map(c=>`Taken from ${target.name}: ${label(c)}`),...target.buildings.map(c=>`Taken from ${target.name}: ${label(c)}`),...(kind==='forced'?[`Given to ${target.name}: ${label(actor.props[0])}`]:[])]}},kind);
   await playFirst(p);if(kind==='forced')await choose(p,0);await choose(p,0);await idle(p,{acknowledgeTransfers:false});
   const result=p.locator(kind==='breaker'?'#game-toast':'#property-transfer-dialog');
   if(kind==='breaker')await notification(p,new RegExp(expected.title));
   assert.equal(await result.locator(kind==='breaker'?'strong':'h3').innerText(),expected.title);
   assert.deepEqual(await result.locator('li').allTextContents(),expected.items);
   assert.equal(await result.getAttribute('role'),kind==='breaker'?'status':'alertdialog');
   assert.ok(await result.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}));
   for(const item of expected.items)assert.ok(await p.evaluate(item=>window.__dealTest.state.log.some(line=>line.includes(item)),item));
   assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);assert.match(await result.locator('p').innerText(),/All three plays used/);await conservation(p);
   await shot(p,`transfer-result-${kind}-${viewport.width}`);
   if(kind==='sly'){await result.focus();await result.press('Escape');}else await result.locator('button').click();
   assert.equal(await result.isVisible(),false);
   while(await p.locator('#game-toast').isVisible())await p.locator('#game-toast button').click();
  }
  await close(p);
 }
});

test('computer theft results survive the turn handoff and combine repeated steals',async()=>{
 for(const kind of ['sly','forced','breaker']){
  const p=await open();await fixture(p,kind,2);
  await p.evaluate(kind=>{const t=window.__dealTest,s=t.state;if(kind==='sly'){let i=s.draw.findIndex(c=>c.action==='sly');s.players[0].hand.push(s.draw.splice(i,1)[0]);i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color==='orange');s.players[1].props.push(s.draw.splice(i,1)[0]);}s.players.reverse();s.players[0].name='Chris';s.players[1].name='Computer 1';s.players[1].isAI=true;t.render();window.__stealRun=t.run(async()=>{s.turn=1})},kind);
  await choose(p,'Continue');if(kind==='sly')await choose(p,'Continue');await p.evaluate(()=>window.__stealRun);await idle(p,{acknowledgeTransfers:false});
  assert.equal(await p.evaluate(()=>window.__dealTest.state.turn),0);
  if(kind==='breaker')await notification(p,/Taken from Chris:/);
  const result=p.locator(kind==='breaker'?'#game-toast':'#property-transfer-dialog');
  const lines=await result.locator('li').allTextContents();assert.equal(lines.length,kind==='breaker'?5:2);
  assert.ok(lines.some(line=>line.includes('Taken from Chris:')));if(kind==='forced')assert.ok(lines.some(line=>line.includes('Given to Chris:')));
  assert.ok(lines.every(line=>line.includes('M')));assert.equal(await result.isVisible(),true);
  if(kind==='sly')assert.equal(await result.locator('section').count(),2);
  await conservation(p);await close(p);
 }
});

test('blocked and cancelled property deals never announce a transfer',async()=>{
 const p=await open();await fixture(p,'sly',2);
 await playFirst(p);await p.locator('#choice-close').click();await idle(p,{acknowledgeTransfers:false});assert.equal(await p.locator('#game-toast li').count(),0);
 await fixture(p,'sly',2);
 await p.evaluate(()=>{const t=window.__dealTest,s=t.state,i=s.draw.findIndex(c=>c.action==='no');s.players[1].hand.push(s.draw.splice(i,1)[0]);s.players.reverse();s.players[1].isAI=true;s.players[1].name='Computer 1';t.render();window.__blockedRun=t.run(async()=>{s.turn=1})});
 await choose(p,'Continue');await choose(p,'Play Just Say No');await p.locator('#just-say-no-dialog button').click();await p.evaluate(()=>window.__blockedRun);await idle(p,{acknowledgeTransfers:false});
 assert.equal(await p.locator('#game-toast li').count(),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),1);
 assert.equal(await p.locator('#property-transfer-dialog[open]').count(),0);await conservation(p);await close(p);
});

test('a crowded Deal Breaker notification keeps every card readable in a scrolling phone toast',async()=>{
 const p=await open({width:320,height:568});await fixture(p,'breaker',2);
 const count=await p.evaluate(()=>{const s=window.__dealTest.state,wilds=s.draw.filter(c=>c.type==='property'&&c.colors.length>1);for(const card of wilds){s.draw.splice(s.draw.indexOf(card),1);card.color='orange';s.players[1].props.push(card);}window.__dealTest.render();return s.players[1].props.length+s.players[1].buildings.length});
 await playFirst(p);await choose(p,0);await idle(p);
 await notification(p,/Taken from Alex:/);
 assert.equal(await p.locator('#game-toast li').count(),count);
 const box=await p.locator('#game-toast .toast-content').evaluate(el=>({scroll:el.scrollHeight,client:el.clientHeight,rect:el.getBoundingClientRect().toJSON()}));assert.ok(box.scroll>box.client);assert.ok(box.rect.top>=0&&box.rect.bottom<=568);
 await p.locator('#game-toast li').last().scrollIntoViewIfNeeded();
 assert.ok(await p.locator('#game-toast li').last().evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}));
 await p.locator('#game-toast').focus();await p.locator('#game-toast').press('Escape');assert.equal(await p.locator('#game-toast li').count(),0);
 await conservation(p);await close(p);
});

test('iPhone Air normal play has no residual vertical scroll with populated tables and selections',async()=>{
 for(const height of [700,712,742,780,844,860,912])for(const hosted of [false,true]){
  const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  for(const expanded of hosted&&height>=780?[false,true]:[false]){
   if(hosted && (await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='true')!==expanded)await p.locator('#toolbarCollapseButton').click();
  for(const kind of ['hand','hotel']){
   await fixture(game,kind,4);
   for(const selector of [null,'[data-card]','[data-card]:has(.wild-half)']){
    if(selector){const card=game.locator(selector).first();if(!await card.count())continue;await clickTableTool(game,'#deselect');await card.evaluate(el=>el.click());}
    const geometry=await game.evaluate(()=>{document.body.scrollTop=1e6;return {cardWidth:document.querySelector('.modern-hand-card')?.getBoundingClientRect().width,handWidth:document.querySelector('.deal-table')?.style.getPropertyValue('--hand-card-width'),scroll:document.body.scrollTop,total:document.body.scrollHeight,height:document.body.clientHeight,hand:document.querySelector('.deal-hand').getBoundingClientRect().bottom,viewport:innerHeight,rows:[...document.querySelectorAll('.game-topbar,main,.deal-table>*,.deal-hand>*,.current-seat>*,.current-assets>*,.deal-actions>*')].map(el=>({name:el.className,top:el.getBoundingClientRect().top,height:el.getBoundingClientRect().height,padding:getComputedStyle(el).padding,margin:getComputedStyle(el).margin}))};});
    assert.equal(geometry.scroll,0,JSON.stringify({height,hosted,expanded,kind,selector,geometry}));
    assert.ok(geometry.hand<=geometry.viewport,JSON.stringify({height,hosted,expanded,kind,selector,geometry}));
    const gutter=await game.locator('.deal-hand .cards').evaluate(el=>{const bottom=el.getBoundingClientRect().bottom;return Math.min(...[...el.children].map(card=>bottom-card.getBoundingClientRect().bottom))});
    assert.ok(gutter>=16,`Scrollbar must stay below card artwork: ${gutter}`);
    if(height===700&&!hosted&&kind==='hotel'&&selector==='[data-card]')await shot(p,'short-phone-selected');
   }
  }
  }
  await close(p);
 }
});

test('rent cannot consume cards or plays against empty opponents, including any-color rent',async()=>{
 const p=await open();
 for(const anyColor of [false,true]){
  await fixture(p,'rent',2);
  await p.evaluate(async anyColor=>{
   const s=window.__dealTest.state;
   s.draw.push(...s.players[1].bank.splice(0));
   if(anyColor){const i=s.draw.findIndex(c=>c.action==='rent'&&c.colors.length===10);s.draw.push(...s.players[0].hand.splice(0,1,s.draw.splice(i,1)[0]));}
   window.__dealTest.render();
  },anyColor);
  const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
  await p.evaluate(()=>window.__dealTest.run(()=>window.__dealTest.play(window.__dealTest.state.players[0].hand[0],'play')));
  await idle(p);
  assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
  assert.equal(await p.locator('#choice[open]').count(),0);
 }
 await close(p);
});

test('toast preferences persist and suppress individual events or all events',async()=>{
 const p=await open();await fixture(p);
 await clickTableTool(p,'#table-settings');
 await p.locator('[data-toast-type=bank]').uncheck();
 await p.locator('#appearance-dialog .wizard-heading button').click();
 await p.evaluate(async()=>{const t=window.__dealTest;await t.run(()=>t.play(t.state.players[0].hand.find(c=>c.type==='money'),'bank'));});
 assert.equal(await p.locator('#game-toast').isVisible(),false);
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 await clickTableTool(p,'#table-settings');assert.equal(await p.locator('[data-toast-type=bank]').isChecked(),false);
 await p.locator('[data-toast-type=all]').uncheck();
 await p.locator('#appearance-dialog .wizard-heading button').click();
 await fixture(p);await p.evaluate(async()=>{const t=window.__dealTest;await t.run(()=>t.play(t.state.players[0].hand.find(c=>c.type==='property'),'play','orange'));});
 assert.equal(await p.locator('#game-toast').isVisible(),false);await close(p);
});

test('ready screen stays within a short dynamic viewport before dealing',async()=>{
 for(const viewport of [{width:420,height:680},{width:390,height:600},{width:320,height:568}]){
  const p=await open(viewport);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await close(p);
 }
});

test('hosted ready screen has no page or frame scroll before dealing',async()=>{
 for(const viewport of [{width:420,height:680},{width:390,height:600}]){
  const p=await open(viewport);await p.goto(origin+'/index.html#monopoly-deal');
  await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
  const frame=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
  await p.waitForTimeout(200);
  for(const target of [p,frame])assert.ok(await target.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1));
  await close(p);
 }
});

test('rapid game event toasts show the latest action without a backlog',async()=>{
 const p=await open();await fixture(p);
 await p.evaluate(async()=>{const t=window.__dealTest;const cards=t.state.players[0].hand.filter(c=>c.type==='money');for(const c of cards)await t.run(()=>t.play(c,'bank'));});
 assert.match(await p.locator('#game-toast').innerText(),/banked 2M/);
 await p.locator('#game-toast button').click();assert.equal(await p.locator('#game-toast').isVisible(),false);
 await close(p);
});

test('Any Color Rent lists only opponents who have payable assets',async()=>{
 const p=await open();await fixture(p,'rent',3);
 await p.evaluate(()=>{const s=window.__dealTest.state;s.draw.push(...s.players[1].bank.splice(0));const i=s.draw.findIndex(c=>c.action==='rent'&&c.colors.length===10);s.draw.push(...s.players[0].hand.splice(0,1,s.draw.splice(i,1)[0]));window.__dealTest.render();});
 await playFirst(p);await choose(p,'Red');
 const options=await p.locator('#options').innerText();assert.ok(!options.includes('Alex'));assert.ok(options.includes('Sam'));
 await p.locator('#choice-close').click();await idle(p);await close(p);
});


test('rapid notifications stay current and transfer follow-ups have no backlog',async()=>{
 const p=await open();await fixture(p);await p.clock.install();
 await p.evaluate(()=>{for(let i=0;i<30;i++)window.__dealTest.showToast(`Event ${i}`,{type:'bank'});});
 assert.match(await p.locator('#game-toast').innerText(),/Event 29/);
 await p.clock.runFor(2180);assert.equal(await p.locator('#game-toast').isVisible(),false);
 await p.evaluate(()=>{
  const toast=window.__dealTest.showToast;
  toast('Transfer',{items:['Boardwalk · 4M · Blue']});
  for(let i=0;i<30;i++)toast(`Follow-up ${i}`,{type:'turn'});
 });
 assert.match(await p.locator('#game-toast').innerText(),/Transfer/);
 await p.clock.runFor(2180);assert.match(await p.locator('#game-toast').innerText(),/Follow-up 29/);
 await p.clock.runFor(2180);assert.equal(await p.locator('#game-toast').isVisible(),false);
 await p.evaluate(()=>window.__dealTest.showToast('Dismiss me'));
 await p.locator('#game-toast button').click();assert.equal(await p.locator('#game-toast').isVisible(),false);
 await close(p);
});

test('iPhone Air ready screen cannot pan its body or main before dealing',async()=>{
 for(const height of [600,664,680,700,712,742,780,912])for(const hosted of [false,true]){
  const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true,deviceScaleFactor:3,userAgent:devices['iPhone 13 Pro Max'].userAgent});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  for(const expanded of hosted?[false,true]:[false]){
   if(hosted && (await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='true')!==expanded)await p.locator('#toolbarCollapseButton').click();
   const geometry=await game.evaluate(()=>[document.documentElement,document.body,document.querySelector('main')].map(el=>{el.scrollTop=1e6;return {element:el.tagName,scroll:el.scrollTop,height:el.clientHeight,total:el.scrollHeight}}));
   assert.ok(geometry.every(el=>el.scroll===0),JSON.stringify({hosted,height,expanded,geometry}));
  }
  await close(p);
 }
});

 test('phone deck card uses compact dimensions on short screens',async()=>{
 const p=await open({width:420,height:700});await fixture(p);
 const size=await p.locator('.draw-deck .deck-icon').boundingBox();
 assert.equal(size.width,52);assert.equal(size.height,75);
 await close(p);
});

async function startDrawGame(p,ai=false){
 await p.locator('#ready-new').click();
 await p.locator('#opponent-mode').selectOption(ai?'ai':'human');
 await p.locator('#start').click();await p.locator('#names input').first().fill('Chris');
 if(!ai)await p.locator('#names input').nth(1).fill('Alex');
 await p.locator('#start').click();await p.locator('#start').click();
 if(!ai)await p.locator('#reveal').click();
}
async function drawOne(p){
 await p.locator('.draw-deck').click();await p.locator('#drawn-card-dialog[open]').waitFor();
 assert.equal(await p.locator('#drawn-card-face .deal-face').count(),1);
 await p.locator('#drawn-card-close').click();
 await p.waitForFunction(()=>!window.__dealTest.busy||Boolean(document.querySelector('#choice[open]')));
 while(await p.locator('#choice[open]').count()){assert.match(await p.locator('#question').innerText(),/discard down to seven/);await choose(p,0);}
 await idle(p);
}
test('toast display duration is configurable and persists without restoring a backlog',async()=>{
 const p=await open();await p.locator('#ready-settings').click();
 assert.equal(await p.locator('#automatic-dealing').isChecked(),true);
 assert.equal(await p.locator('#toast-duration').inputValue(),'2');
 await p.locator('#toast-duration').fill('5');await p.locator('#toast-duration').dispatchEvent('change');
 await p.locator('#appearance-dialog .wizard-heading button').click();
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 await p.locator('#ready-settings').click();assert.equal(await p.locator('#toast-duration').inputValue(),'5');
 await p.locator('#toast-duration').fill('0');await p.locator('#toast-duration').dispatchEvent('change');assert.equal(await p.locator('#toast-duration').inputValue(),'5');
 await p.locator('#appearance-dialog .wizard-heading button').click();
 await p.clock.install({time:new Date('2026-11-01T12:00:00Z')});await p.clock.pauseAt(new Date('2026-11-01T12:00:01Z'));await p.evaluate(()=>window.__dealTest.showToast('Read for five seconds'));
 await p.clock.runFor(4999);assert.equal(await p.locator('#game-toast').evaluate(el=>el.classList.contains('is-fading')),false);
 await p.clock.runFor(181);assert.equal(await p.locator('#game-toast').isVisible(),false);
 await close(p);
});

test('automatic dealing remains the default and never opens drawn-card previews',async()=>{
 const p=await open();await startDrawGame(p,true);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),5);
 assert.equal(await p.locator('#drawn-card-dialog').isVisible(),false);
 await fixture(p);await p.evaluate(()=>{const s=window.__dealTest.state,p=s.players[0];s.draw.push(...p.hand.filter(c=>c.action!=='pass'));p.hand=p.hand.filter(c=>c.action==='pass');window.__dealTest.render();});await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator('#play-card').click();await idle(p);
 assert.equal(await p.locator('#drawn-card-dialog').isVisible(),false);await conservation(p);await close(p);
});

test('manual opening hands draw one card per deck tap, keep privacy, and recover after refresh',async()=>{
 for(const theme of ['modern']){
 const p=await open({width:420,height:712},{'muha-monopoly-deal-theme':theme,'muha-deal-settings-v1':JSON.stringify({automaticDealing:false})});
 await startDrawGame(p);
 assert.deepEqual(await p.evaluate(()=>window.__dealTest.state.players.map(p=>[p.hand.length,p.pendingDraw])),[[0,7],[0,5]]);
 assert.equal(await p.locator('#end').getAttribute('aria-disabled'),'true');
 await p.locator('.draw-deck').click();await p.locator('#drawn-card-dialog[open]').waitFor();
 await shot(p,`manual-draw-${theme}`);
 const box=await p.locator('#drawn-card-dialog').boundingBox();assert.ok(box.width>=419&&box.height>=711,JSON.stringify(box));
 const card=await p.locator('#drawn-card-face').boundingBox();assert.ok(card.x>=0&&card.y>=0&&card.x+card.width<=420&&card.y+card.height<=712,JSON.stringify(card));
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),1);
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.equal(await p.locator('#drawn-card-dialog').isVisible(),false);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].pendingDraw),6);
 for(let i=0;i<6;i++)await drawOne(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
 assert.equal(await p.locator('#end').getAttribute('aria-disabled'),'false');
 await p.locator('#end').click();await idle(p);assert.equal(await p.locator('#game [data-card]').count(),0);
 await p.locator('#reveal').click();assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].pendingDraw),7);
 await conservation(p);await close(p);
 }
});

test('manual Pass Go draws are required, empty hands draw five, and enabling auto completes pending draws',async()=>{
 const p=await open({width:420,height:712},{'muha-deal-settings-v1':JSON.stringify({automaticDealing:false,allowPassGoOverflow:true})});
 await fixture(p,'hand',2);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator('#play-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].pendingDraw),2);
 assert.equal(await p.locator('#end').getAttribute('aria-disabled'),'true');
 await drawOne(p);await drawOne(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await p.evaluate(()=>{const s=window.__dealTest.state;s.draw.push(...s.players[1].hand.splice(0));});
 await p.locator('#end').click();await idle(p);await p.locator('#reveal').click();
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].pendingDraw),5);
 await clickTableTool(p,'#table-settings');await p.locator('#automatic-dealing').check();
 await p.locator('#appearance-dialog .wizard-heading button').click();
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),5);
 assert.equal(await p.locator('#drawn-card-dialog').isVisible(),false);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players.some(p=>p.pendingDraw)),false);
 await conservation(p);await close(p);
});

test('manual drawn cards show complete reading faces and a reachable Close in the card-table layout',async()=>{
 for(const theme of ['modern'])for(const viewport of [{width:320,height:568},{width:844,height:390}]){
 const p=await open(viewport,{'muha-monopoly-deal-theme':theme,'muha-deal-settings-v1':JSON.stringify({automaticDealing:false})});
 await fixture(p,'hand',2);
 for(const kind of ['property','wild','money','pass','rent','house','breaker']){
 await p.evaluate(kind=>{
  const t=window.__dealTest,s=t.state,p=s.players[0];s.draw.push(...p.hand.splice(0));
  const index=s.draw.findIndex(c=>kind==='wild'?c.type==='property'&&c.colors.length===2:kind==='property'?c.type==='property'&&c.colors.length===1:kind==='money'?c.type==='money'&&c.value===10:c.action===kind);
  if(index<0)throw Error(`No ${kind} card`);s.draw.push(s.draw.splice(index,1)[0]);p.pendingDraw=1;t.render();
 },kind);
 await p.locator('.draw-deck').click();await p.locator('#drawn-card-dialog[open]').waitFor();
 const face=p.locator('#drawn-card-face .deal-face');
 const value=await face.locator('.cash-print').first().boundingBox();assert.ok(value&&value.width>0&&value.height>0,JSON.stringify({theme,viewport,kind,value}));
 const button=await p.locator('#drawn-card-close').boundingBox();assert.ok(button.y>=0&&button.y+button.height<=viewport.height,JSON.stringify({theme,viewport,kind,button}));
 if(kind==='wild'){const before=await face.locator('.wild-half').first().getAttribute('style');await p.locator('#drawn-card-flip').click();assert.notEqual(await face.locator('.wild-half').first().getAttribute('style'),before);}
 if(kind==='breaker')await shot(p,`drawn-card-${theme}-${viewport.width}`);
 await p.locator('#drawn-card-close').click();await idle(p);await conservation(p);
 }
 await close(p);
 }
});

test('hosted manual dealing keeps the drawn card inside the game frame',async()=>{
 const p=await open({width:420,height:712},{'muha-deal-settings-v1':JSON.stringify({automaticDealing:false})},{isMobile:true,hasTouch:true});
 await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await startDrawGame(game,true);
 assert.deepEqual(await game.evaluate(()=>window.__dealTest.state.players.map(p=>[p.hand.length,p.pendingDraw||0])),[[0,7],[5,0]]);
 await game.locator('.draw-deck').click();await game.locator('#drawn-card-dialog[open]').waitFor();
 const bounds=await game.locator('#drawn-card-dialog').evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),width:innerWidth,height:innerHeight}));
 assert.equal(bounds.rect.width,bounds.width);assert.equal(bounds.rect.height,bounds.height);
 await game.locator('#drawn-card-close').click();await idle(game);await conservation(game);await close(p);
});

test('manual human draws do not interrupt automatic computer draws and discard recycling',async()=>{
 const p=await open({width:420,height:712},{'muha-deal-settings-v1':JSON.stringify({automaticDealing:false})});
 await fixture(p,'hand',2);
 await p.evaluate(()=>{
  const t=window.__dealTest,s=t.state,p=s.players[0];s.draw.push(...p.hand.splice(0));p.pendingDraw=1;s.players[1].isAI=true;s.players[1].aiDifficulty='normal';t.render();
 });
 await drawOne(p);await p.locator('#end').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.turn),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].pendingDraw),2);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].pendingDraw||0),0);
 assert.equal(await p.locator('#drawn-card-dialog').isVisible(),false);await conservation(p);
 await fixture(p,'hand',2);
 const expected=await p.evaluate(()=>{
  const t=window.__dealTest,s=t.state,p=s.players[0],other=s.players[1];
  other.hand.push(...s.draw.splice(0));s.discard.push(...p.hand.splice(0));other.hand.push(...s.discard.splice(1));p.pendingDraw=1;t.render();return s.discard[0].id;
 });
 await drawOne(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand[0].id),expected);
 await conservation(p);await close(p);
});

test('two-color and multicolor wild moves spend a dot, cancel and same color are free, and Undo restores it',async()=>{
 for(const theme of ['modern'])for(const difficulty of ['easy','normal','hard'])for(const multicolor of [false,true]){
 const p=await open({width:430,height:932},{'muha-monopoly-deal-theme':theme});await fixture(p,'rearrange',2);await p.evaluate(difficulty=>{window.__dealTest.state.difficulty=difficulty;window.__dealTest.render()},difficulty);
 const wildId=await p.evaluate(multicolor=>{
  const t=window.__dealTest,s=t.state,p=s.players[0];
  if(multicolor){const old=p.props.find(c=>c.colors.length===2);p.props.splice(p.props.indexOf(old),1);s.draw.push(old);const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===10),wild=s.draw.splice(i,1)[0];wild.color='brown';p.props.push(wild);}
  t.render();return p.props.find(c=>c.colors.length>1).id;
 },multicolor);
 const move=()=>p.evaluate(id=>window.__dealTest.run(()=>window.__dealTest.rearrange(id)),wildId);
 let action=move();await choose(p,'Light Blue');await action;await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].buildings.length),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),2);
 action=move();await choose(p,'Cancel');await action;await idle(p);
 action=move();await choose(p,'Light Blue');await action;await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 await p.evaluate(()=>{window.__dealTest.state.plays=2;window.__dealTest.render();});
 action=move();await choose(p,'Brown');await action;await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
 if(theme==='modern')assert.equal(await p.locator('.plays-dots i.used').count(),3);
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));await move();await idle(p);
 assert.equal(await p.locator('#choice[open]').count(),0);
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await clickTableTool(p,'#undo');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'lightblue');
 if(theme==='modern')assert.equal(await p.locator('.plays-dots i.used').count(),2);
 await conservation(p);await close(p);
 }
});

test('all toast frames and dismiss buttons stay fixed through replacement, scrolling and rapid taps',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:712},{width:844,height:390},{width:1440,height:900}]){
 const p=await open(viewport);await p.clock.install();
 await p.evaluate(()=>window.__dealTest.showToast('Short message'));
 const frame=await p.locator('#game-toast').boundingBox(),button=await p.locator('#game-toast button').boundingBox();
 const point={x:button.x+button.width/2,y:button.y+button.height/2};
 await p.evaluate(()=>window.__dealTest.showToast('A much longer notification '.repeat(30)));
 assert.deepEqual(await p.locator('#game-toast').boundingBox(),frame);
 assert.deepEqual(await p.locator('#game-toast button').boundingBox(),button);
 await p.locator('.toast-content').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert.deepEqual(await p.locator('#game-toast button').boundingBox(),button);
 await p.mouse.click(point.x,point.y);assert.equal(await p.locator('#game-toast').isVisible(),false);
 for(let i=0;i<5;i++){
 await p.evaluate(()=>{window.__dealTest.showToast('Property transfer',{items:Array.from({length:25},(_,i)=>`Property ${i}: name, color, and value`)});window.__dealTest.showToast('Next event');});
 assert.deepEqual(await p.locator('#game-toast').boundingBox(),frame);
 await p.locator('.toast-content').evaluate(el=>el.scrollTop=el.scrollHeight);
 assert.deepEqual(await p.locator('#game-toast button').boundingBox(),button);
 await p.mouse.click(point.x,point.y);assert.match(await p.locator('#game-toast').innerText(),/Next event/);
 assert.deepEqual(await p.locator('#game-toast').boundingBox(),frame);
 assert.deepEqual(await p.locator('#game-toast button').boundingBox(),button);
 await p.mouse.click(point.x,point.y);assert.equal(await p.locator('#game-toast').isVisible(),false);
 }
 await close(p);
 }
});

test('default toasts occupy the deck-side space and footer placement persists',async()=>{
 const p=await open({width:420,height:712});await fixture(p,'hand',2);
 await p.evaluate(()=>window.__dealTest.showToast('Beside the deck'));
 await p.waitForFunction(()=>document.querySelector('#game-toast').dataset.placement==='table');
 const box=await p.locator('#game-toast').boundingBox(),area=await p.locator('.card-stage').boundingBox();
 assert.ok(box.x>=area.x-1&&box.x+box.width<=area.x+area.width+1&&box.y>=area.y-1&&box.y+box.height<=area.y+area.height+1,JSON.stringify({box,area}));
 await p.locator('#game-toast button').click();await clickTableTool(p,'#table-settings');
 assert.equal(await p.locator('#toast-placement').inputValue(),'table');await p.locator('#toast-placement').selectOption('footer');
 await p.locator('#appearance-dialog .wizard-heading button').click();await p.evaluate(()=>window.__dealTest.showToast('Footer choice'));
 assert.equal(await p.locator('#game-toast').getAttribute('data-placement'),'footer');
 await p.reload();await p.waitForFunction(()=>window.__dealTest);await clickTableTool(p,'#table-settings');assert.equal(await p.locator('#toast-placement').inputValue(),'footer');
 await p.locator('#appearance-dialog .wizard-heading button').click();await close(p);
});

test('a fresh hosted game and its very first move stay within the phone viewport',async()=>{
 for(const height of [600,664,712,780]){
 const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true});
 await p.addInitScript(()=>Math.random=()=>.999999);
 await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await startDrawGame(game,true);
 for(const step of ['dealt','selected','played']){
 if(step==='selected')await game.locator('[data-card]').first().click();
 if(step==='played'){await game.locator('#bank-card').click();await idle(game);}
 await p.waitForTimeout(80);
 const geometry=await game.evaluate(()=>({height:innerHeight,hand:document.querySelector('.deal-hand').getBoundingClientRect().bottom,main:document.querySelector('main').getBoundingClientRect().bottom,scroll:document.body.scrollTop}));
 assert.ok(geometry.hand<=geometry.height+1&&geometry.scroll===0,JSON.stringify({height,step,geometry}));
 }
 await close(p);
 }
});

test('obsolete appearance preferences cannot enable another layout or change a saved table color',async()=>{
 const p=await open({width:420,height:712},{'muha-monopoly-deal-theme':'obsolete-layout','muha-monopoly-deal-modern-table-color':'#123456'});
 await fixture(p,'hand',2);
 assert.equal(await p.locator('.theme-settings,[data-theme-choice],.players,.turnbar').count(),0);
 assert.equal(await p.locator('.deal-table').count(),1);assert.equal(await p.locator('.modern-hand-card').count(),7);
 assert.equal(await p.locator('#table-color').inputValue(),'#123456');
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.equal(await p.locator('.deal-table').count(),1);assert.equal(await p.locator('#table-color').inputValue(),'#123456');
 assert.equal(await p.locator('.modern-hand-card').count(),7);await close(p);
});

test('difficulty controls required discard costs for humans and computers, capped at three plays',async()=>{
 const p=await open();
 for(const difficulty of ['easy','normal','hard'])for(const computer of [false,true])for(const excess of [2,3]){
  await fixture(p,'hand',2);
  await p.evaluate(({difficulty,computer,excess})=>{
   const t=window.__dealTest,s=t.state;s.difficulty=difficulty;s.plays=1;
   // Keep this fixture private until run starts so queued enforcement cannot race setup.
   s.players[0].hand.push(...s.draw.splice(0,excess));s.players[0].isAI=computer;s.players[0].aiDifficulty=difficulty;
   t.setState(s,false);
  },{difficulty,computer,excess});
  const action=p.evaluate(async()=>{const t=window.__dealTest;await t.enforceHandLimit(t.state.players[0]);});
  if(!computer)for(let i=0;i<excess;i++){await p.locator('#choice[open]').waitFor();await choose(p,0);}
  await action;await idle(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),difficulty==='hard'?3:1);
  await conservation(p);
 }
 await close(p);
});

test('Every difficulty charges table wild reassignments and blocks them after three plays',async()=>{
 const p=await open();
 for(const difficulty of ['easy','normal','hard']){
  await fixture(p,'rearrange',2);
  await p.evaluate(difficulty=>{const t=window.__dealTest;t.state.difficulty=difficulty;t.state.plays=2;t.render();},difficulty);
  await p.locator('.current-properties [data-table-wild]').click();await choose(p,'Light Blue');await idle(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.find(c=>c.colors.length>1).color),'lightblue');
  await p.locator('.current-properties [data-table-wild]').click();await idle(p);
  assert.equal(await p.locator('#choice[open]').count(),0);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
  await conservation(p);
 }
 await close(p);
});

test('Hard hand wild flips spend a play and Undo restores the flip and play',async()=>{
 const p=await open();await fixture(p,'wild',2);
 await p.evaluate(()=>{const t=window.__dealTest;t.state.difficulty='hard';t.state.plays=2;t.render();});
 await p.locator('[data-card]').first().click();await p.locator('#flip-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),3);
 assert.equal(await p.locator('#flip-card').getAttribute('aria-disabled'),'true');
 await clickTableTool(p,'#undo');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);
 await conservation(p);await close(p);
});

test('Pass Go is blocked at seven by default and Hard can bank a property',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator('#play-card').click({force:true});await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),7);
 assert.match(await p.locator('#blocked-play-reason').innerText(),/over seven/);await p.locator('#blocked-play button').click();
 await p.evaluate(()=>{window.__dealTest.state.difficulty='hard';window.__dealTest.render();});
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.type==='property'&&c.value>0).id);
 await p.locator('#bank-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),1);
 await conservation(p);await close(p);
});

test('mobile library navigation scrolls to Games and Help leaves lower-right free',async()=>{
 const p=await open();await p.goto(origin+'/index.html');
 await p.locator('.nav-menu-button').click();
 if(process.env.DEAL_REVIEW_SCREENSHOTS){await p.waitForFunction(()=>getComputedStyle(document.querySelector('#primaryNavigation')).opacity==='1');await p.screenshot({path:'/tmp/deal-v122-navigation.png'});}
 await p.locator('#primaryNavigation a[href="#games"]').click();
 await p.waitForFunction(()=>{const r=document.querySelector('#games').getBoundingClientRect();return r.top>=-1&&r.top<200;});
 assert.equal(await p.locator('.nav-menu-button').getAttribute('aria-expanded'),'false');
 const help=p.locator('suite-help').locator('.suite-help-trigger');await help.waitFor();
 assert.equal(await help.getAttribute('data-placement'),'inline');
 await help.click();await p.locator('suite-help').locator('dialog[open]').waitFor();
 assert.ok(await p.locator('suite-help').locator('[data-page="coming"]').isVisible());
 await p.locator('suite-help').locator('.suite-help-close').click();
 await close(p);
});

test('elapsed deal timer survives reload and Pass Go uses a scalable arrow',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.evaluate(()=>{const t=window.__dealTest;t.state.startedAt=Date.now()-65000;t.render();});
 await p.waitForFunction(()=>document.querySelector('#elapsed-game-time').textContent.startsWith('Time 1:'));
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 await p.waitForFunction(()=>document.querySelector('#elapsed-game-time').textContent.startsWith('Time 1:'));
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 assert.ok(await p.locator('svg.go-arrow').count()>0);
 await p.locator('#preview-open').click();
 const pageLabel=await p.locator('#selected-card-help').evaluate(el=>({text:el.textContent,color:getComputedStyle(el).color,size:parseFloat(getComputedStyle(el).fontSize)}));
 assert.match(pageLabel.text,/^\d+ \/ \d+$/);assert.equal(pageLabel.color,'rgb(255, 255, 255)');assert.ok(pageLabel.size>=18);
 const centers=await p.locator('.selected-table-card .deal-face').evaluate(el=>{const face=el.getBoundingClientRect(),art=el.querySelector('.action-medallion').getBoundingClientRect();return {face:(face.left+face.right)/2,art:(art.left+art.right)/2}});assert.ok(Math.abs(centers.face-centers.art)<1);
 if(process.env.DEAL_REVIEW_SCREENSHOTS)await p.screenshot({path:'/tmp/deal-v122-card.png'});
 await close(p);
});


test('display switches persist and turn labels stay left at phone tablet desktop sizes',async()=>{
 const p=await open();await fixture(p,'hand',2);
 for(const width of [320,430,768,1440]){
  await p.setViewportSize({width,height:932});
  const rects=await p.evaluate(()=>{const heading=document.querySelector('.current-seat-heading'),status=heading.querySelector('span'),title=heading.querySelector('h2');return [heading,title,status].map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,bottom:r.bottom}})});
  assert.ok(Math.abs(rects[0].x-rects[1].x)<2);assert.ok(rects[2].y>=rects[1].y&&rects[2].bottom<=rects[1].bottom);
 }
 await clickTableTool(p,'#table-settings');
 await p.locator('#show-elapsed-time').uncheck();
 assert.equal(await p.locator('#elapsed-game-time').isVisible(),false);
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.equal(await p.locator('suite-help .suite-help-trigger').isVisible(),true);
 assert.equal(await p.locator('#elapsed-game-time').isVisible(),false);
 await clickTableTool(p,'#table-settings');await p.locator('#show-elapsed-time').check();
 await p.locator('#appearance-dialog button').first().click();
 await p.waitForFunction(()=>!document.querySelector('#elapsed-game-time').hidden);
 await p.locator('suite-help .suite-help-trigger').waitFor({state:'visible'});
 await close(p);
});

test('rent offers a played universal wild move and cancellation restores it',async()=>{
 const p=await open();await fixture(p,'rent',2);
 await p.evaluate(async()=>{const {deck}=await import('./engine.mjs');const t=window.__dealTest,s=t.state,pl=s.players[0];pl.props=[deck().find(c=>c.name==='Multicolor Wild')];pl.props[0].color='yellow';t.render();});
 await select(p,()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id);
 await p.locator('#play-card').click();await p.locator('#question').filter({hasText:'Charge rent'}).waitFor();
 await p.locator('#options button').filter({hasText:'Red:'}).click();
 await p.locator('#question').filter({hasText:'Move a wild'}).waitFor();
 await p.locator('#options button').filter({hasText:'Multicolor Wild'}).click();
 await p.locator('#question').filter({hasText:'Double the Rent'}).waitFor();
 await p.locator('#choice-close').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].color),'yellow');
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);
 await p.locator('#play-card').click();await choose(p,'Red:');await choose(p,'Multicolor Wild');await choose(p,'0 doublers');await choose(p,'Ready to pay');await choose(p,0);await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props[0].color),'red');
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='rent').length),1);
 await close(p);
});

test('Deal navigation is the only Help access even with an obsolete saved preference',async()=>{
 const p=await open({width:420,height:742},{'muha-deal-settings-v1':JSON.stringify({showFloatingHelp:true})});await p.goto(origin+'/index.html#monopoly-deal');
 const game=p.frameLocator('#gameFrame');await game.locator('#ready-new').waitFor();
 const help=p.locator('suite-help .suite-help-trigger');
 await p.locator('#toolbarCollapseButton').click();await help.waitFor();
 assert.equal(await p.locator('suite-help').count(),1);assert.equal(await help.getAttribute('data-placement'),'inline');
 await help.click();await p.locator('suite-help dialog[open]').waitFor();await p.locator('suite-help .suite-help-close').click();
 await game.locator('#ready-settings').click();assert.equal(await game.locator('#show-help').count(),0);
 await game.locator('#appearance-dialog button').first().click();
 await p.reload();await game.locator('#ready-new').waitFor();assert.equal(await p.locator('suite-help').count(),1);
 if(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='false')await p.locator('#toolbarCollapseButton').click();
 await help.waitFor();await help.click();await p.locator('suite-help dialog[open]').waitFor();
 await p.locator('suite-help .suite-help-close').click();await close(p);
});

test('hosted game headers center titles and leave room for inline Help', async () => {
 const p = await open();
 const gameIds = ['big-money-deluxe', 'neon-slots', 'pretty-penny', 'treasurepots', 'bingo', 'monopoly-deal', 'sorry', 'yahtzee'];
 for (const id of gameIds) {
  await p.goto(origin + '/index.html#' + id);
  await p.locator('#gameView[data-hosted-game="' + id + '"]').waitFor();
  if (id === 'monopoly-deal') await p.frameLocator('#gameFrame').locator('html.casino-hosted').waitFor();
  const toggle = p.locator('#toolbarCollapseButton');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  const help = p.locator('#gameHelp .suite-help-trigger');
  await help.waitFor();
  for (const width of [320, 420, 844, 1280, 1281, 1401]) {
   await p.setViewportSize({width, height: width === 844 ? 390 : 900});
   await p.locator('html').evaluate((el, landscape) => {
    el.style.setProperty('--safe-area-inset-left', landscape ? '47px' : '0px');
   }, width === 844);
   const title = await p.locator('#currentGame').boundingBox();
   const version = await p.locator('#currentGameVersion').boundingBox();
   const back = await p.locator('#backButton').boundingBox();
   const collapse = await toggle.boundingBox();
   const helpBox = await help.boundingBox();
   const frame = await p.locator('#gameFrame').boundingBox();
   const label = `${id} at ${width}px`;
   for (const box of [title, version]) {
    assert.ok(box && back && collapse, `${label}: title, version, and navigation are visible`);
    assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1, `${label}: centered title and version`);
    assert.ok(back.x + back.width < box.x && box.x + box.width < collapse.x, `${label}: title clears navigation`);
   }
   assert.ok(helpBox.height >= 44 && helpBox.y + helpBox.height < frame.y, `${label}: Help fits above the game`);
   if (width <= 1280) assert.ok(helpBox.y >= back.y + back.height + 8, `${label}: Help clears the title row`);
   const actions = await p.locator('.game-toolbar-actions').evaluate(el => [...el.querySelectorAll('button, select')]
    .filter(control => control.getClientRects().length)
    .map(control => control.getBoundingClientRect().toJSON()));
   for (const box of actions) {
    assert.ok(box.left >= helpBox.x + helpBox.width && box.right <= width - 8, `${label}: game controls clear Help and the edge`);
    if (width > 1280) assert.ok(box.right < collapse.x, `${label}: game controls clear Collapse`);
   }
  }
  await help.click();
  await p.locator('suite-help dialog[open]').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('suite-help dialog[open]').waitFor({state: 'hidden'});
  await p.waitForFunction(() => document.querySelector('#gameHelp suite-help').shadowRoot.activeElement?.matches('.suite-help-trigger'));
 }
 await close(p);
});


test('move history keeps the full deal and opens from the finished banner',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.evaluate(()=>{window.__dealTest.state.log=Array.from({length:45},(_,i)=>`Earlier move ${i}`)});
 await playFirst(p);await idle(p);
 assert.ok(await p.evaluate(()=>window.__dealTest.state.log.length)>30);
 await clickTableTool(p,'.action-history-button');
 assert.equal(await p.locator('#action-history-title').innerText(),'Move history');
 assert.ok(await p.locator('#action-history ol li').count()>30);
 await p.locator('#action-history-close').click();
 await p.evaluate(()=>{window.__dealTest.state.winner='Chris';window.__dealTest.render()});
 await p.locator('.game-over-controls .action-history-button').click();
 assert.equal(await p.locator('#action-history').evaluate(el=>el.open),true);
 assert.equal(await p.locator('.game-over-banner p').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
 await close(p);
});

test('computer steal and swap warnings identify requested properties',async()=>{
 for(const kind of ['sly','forced']){
  const p=await open();await fixture(p,kind,2);
  const expected=await p.evaluate(()=>{const t=window.__dealTest,s=t.state;const names=[...s.players[1].props,...s.players[0].props].map(c=>c.name);s.players[0].isAI=true;s.players[0].name='Computer 1';s.players[1].name='Chris';window.__warningRun=t.run(()=>t.play(s.players[0].hand[0]));return names});
  await p.locator('#choice[open]').waitFor();
  for(const name of expected)assert.ok((await p.locator('#detail').innerText()).includes(name));
  await choose(p,'Continue');await p.evaluate(()=>window.__warningRun);await idle(p);await close(p);
 }
});


test('circular actions use equal label sizes and evenly spaced larger mobile circles',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:742},{width:844,height:390},{width:768,height:1024},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  const id=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.type==='property'&&c.colors.length===2).id);
  await p.locator(`[data-card="${id}"]`).evaluate(el=>el.click());
  for(const expanded of [false,true]){
   if(expanded)await p.locator('#preview-open').click();
   const rows=await p.locator('.deal-actions .round-action').evaluateAll(nodes=>nodes.filter(el=>el.getBoundingClientRect().height).map(el=>{const r=el.getBoundingClientRect(),c=el.querySelector('.action-disc').getBoundingClientRect();return {id:el.id,top:r.top,height:r.height,circle:c.width,circleHeight:c.height,font:parseFloat(getComputedStyle(el).fontSize)}}));
   assert.ok(rows.some(row=>row.id==='discard-card'));
   for(const row of rows){assert.equal(row.circle,rows[0].circle);assert.equal(row.circleHeight,row.circle);assert.equal(row.height,row.circle);assert.equal(row.font,rows[0].font);}
   const gaps=rows.slice(1).map((row,i)=>row.top-(rows[i].top+rows[i].height));
   for(const gap of gaps)assert.ok(Math.abs(gap-8)<1,JSON.stringify({viewport,expanded,rows,gaps}));
   if(viewport.width<768){assert.equal(rows[0].circle,44);assert.equal(rows[0].font,14);}
   if(viewport.width>=1440){assert.equal(rows[0].circle,64);assert.equal(rows[0].font,22);}
   assert.deepEqual(await responsiveIssues(p),[],JSON.stringify({viewport,expanded}));
   await shot(p,`action-spacing-${viewport.width}-${expanded?'enlarged':'selected'}`);
  }
  await close(p);
 }
});

test('settings keep one vertical scroll area without sideways movement standalone and hosted',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:742},{width:1440,height:900}])for(const hosted of [false,true]){
  const p=await open(viewport);let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'hand',2);await clickTableTool(game,'#table-settings');
  const dialog=game.locator('#appearance-dialog'),content=dialog.locator('.settings-content');
  const before=await dialog.boundingBox();
  assert.equal(await content.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  const labels=await dialog.locator('label:has(input[type=checkbox])').evaluateAll(nodes=>nodes.map(el=>({display:getComputedStyle(el).display,width:el.scrollWidth,client:el.clientWidth})));assert.ok(labels.every(label=>label.display==='flex'&&label.width<=label.client+1));
  await shot(p,`settings-top-${viewport.width}-${hosted?'hosted':'direct'}`);
  await content.hover();await p.mouse.wheel(300,0);
  assert.equal(await content.evaluate(el=>el.scrollLeft),0);assert.deepEqual(await dialog.boundingBox(),before);
  await p.mouse.wheel(0,500);await game.waitForFunction(()=>document.querySelector('.settings-content').scrollTop>0);
  assert.deepEqual(await dialog.boundingBox(),before);assert.equal(await dialog.locator('.wizard-heading button').isVisible(),true);
  await shot(p,`settings-fixed-${viewport.width}-${hosted?'hosted':'direct'}`);
  await dialog.locator('.wizard-heading button').click();await close(p);
 }
});

test('circular discard keeps confirmation and play costs without duplicate toolbar controls',async()=>{
 const p=await open();await fixture(p,'hand',2);
 assert.equal(await p.locator('#discard-selected-card,.table-tools [data-table-view]').count(),0);
 assert.equal(await p.locator('#discard-card').getAttribute('aria-disabled'),'true');
 await p.locator('[data-card]').first().click();
 assert.equal(await p.locator('#discard-card').getAttribute('aria-disabled'),'false');
 await p.locator('#discard-card').click();await choose(p,'Cancel');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),0);
 await p.locator('#discard-card').click();await choose(p,'Discard selected cards');await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.length),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
 assert.equal(await p.locator('#discard-card').getAttribute('aria-disabled'),'true');await close(p);
});

test('toast notifications default off and explicit enablement survives reload',async()=>{
 const p=await open({width:420,height:742},undefined,{},false);await fixture(p,'hand',2);
 await playFirst(p);await idle(p);assert.equal(await p.locator('#game-toast').isVisible(),false);
 assert.ok(await p.evaluate(()=>window.__dealTest.state.log.length)>0);
 await clickTableTool(p,'#table-settings');assert.equal(await p.locator('[data-toast-type=all]').isChecked(),false);
 assert.equal(await p.locator('[data-toast-type=bank]').isDisabled(),true);
 await p.locator('[data-toast-type=all]').check();await p.locator('#appearance-dialog .wizard-heading button').click();
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 await p.evaluate(()=>window.__dealTest.showToast('Notifications enabled'));assert.equal(await p.locator('#game-toast').isVisible(),true);
 await p.locator('#game-toast button').click();await clickTableTool(p,'#table-settings');assert.equal(await p.locator('[data-toast-type=all]').isChecked(),true);
 await close(p);
});


test('finished table is replaced and history filters work',async()=>{
 const p=await open({width:390,height:680});await fixture(p,'hand',2);
 await p.evaluate(()=>{const s=window.__dealTest.state;s.log=['Chris banked 1M.','Alex begins their turn.','Chris drew 2 cards.'];s.winner='Chris';window.__dealTest.render()});
 assert.equal(await p.locator('.deal-table').count(),0);
 await clickTableTool(p,'.action-history-button');
 await p.locator('#history-player').selectOption('Chris');assert.equal(await p.locator('#action-history li').count(),2);
 await p.locator('#history-order').selectOption('oldest');
 assert.equal(await p.locator('#action-history li').first().innerText(),'Chris drew 2 cards.');
 await close(p);
});


test('setup keeps field sizes and navigation consistent across steps and keyboard resizing',async()=>{
 for(const viewport of [{width:320,height:568},{width:390,height:700},{width:768,height:1024},{width:1440,height:900}]){
  const p=await open(viewport);await p.locator('#ready-new').click();
  const footer=await p.locator('.wizard-actions').boundingBox();
  const countBefore=await p.locator('#count').boundingBox();
  await p.locator('#opponent-mode').selectOption('human');
  const countAfter=await p.locator('#count').boundingBox();
  assert.equal(countAfter.y,countBefore.y,'Mode changes keep Players in place');
  await p.locator('#count').selectOption('4');await p.locator('#start').click();
  const namesFooter=await p.locator('.wizard-actions').boundingBox();
  assert.equal(namesFooter.y,footer.y,'Names uses the same action row as Players');
  for(let i=0;i<4;i++)await p.locator(`#player-name-${i}`).fill(['Chris','Alex','Sam','Taylor'][i]);
  const field=await p.locator('#player-name-0').boundingBox();
  assert.equal(field.height,48);
  await p.locator('#start').click();
  assert.equal((await p.locator('.wizard-actions').boundingBox()).y,footer.y,'Review uses the same action row');
  await p.locator('#wizard-back').click();
  await p.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,value:360});visualViewport.dispatchEvent(new Event('resize'))});
  await p.waitForTimeout(100);
  const keyboardFooter=await p.locator('.wizard-actions').boundingBox();
  const keyboardField=await p.locator('#player-name-0').boundingBox();
  assert.equal(keyboardFooter.height,footer.height);
  assert.ok(keyboardFooter.y+keyboardFooter.height<=360,'Navigation remains above the keyboard');
  assert.equal(keyboardField.height,field.height,'Keyboard does not shrink name text or fields');
  assert.equal(keyboardField.width,field.width);
  assert.equal(await p.locator('#wizard-progress').isVisible(),true);
  const last=p.locator('#player-name-3');await last.scrollIntoViewIfNeeded();
  const lastBounds=await last.boundingBox();assert.ok(lastBounds.y+lastBounds.height<=keyboardFooter.y,'Last name can scroll above navigation');
  await close(p);
 }
});


test('phone elapsed time sits in the player heading without covering the hand',async()=>{
 const p=await open({width:390,height:700});await fixture(p,'hand',2);
 await p.waitForFunction(()=>document.querySelector('.current-seat-heading #elapsed-game-time'));
 const timer=await p.locator('#elapsed-game-time').boundingBox(),dots=await p.locator('.plays-dots').boundingBox(),hand=await p.locator('.deal-hand .cards').boundingBox();
 assert.ok(timer.y>=dots.y+dots.height);assert.ok(timer.y+timer.height<=hand.y);
 await p.locator('[data-card]').first().click();
 await p.waitForFunction(()=>document.querySelector('.current-seat-heading #elapsed-game-time'));
 assert.equal(await p.locator('#elapsed-game-time').count(),1);await close(p);
});


test('enlarged rent artwork keeps thumbnail proportions and centering',async()=>{
 const p=await open({width:390,height:840});await fixture(p,'hand',2);
 const id=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id);
 await p.locator(`[data-card="${id}"]`).click();
 const geometry=selector=>p.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect(),m=el.querySelector('.action-medallion').getBoundingClientRect();return {x:(m.x-r.x+m.width/2)/r.width,y:(m.y-r.y)/r.height,width:m.width/r.width,ratio:r.width/r.height}});
 const small=await geometry(`[data-card="${id}"] .deal-face`);
 await p.locator('#preview-open').click();
 const large=await geometry('.selected-table-card .deal-face');
 assert.ok(Math.abs(large.x-.5)<.02);
 assert.ok(Math.abs(small.y-large.y)<.03,JSON.stringify({small,large}));
 assert.ok(Math.abs(small.width-large.width)<.03);
 assert.ok(Math.abs(large.ratio-.69)<.02);await close(p);
});


test('hosted iPhone Air places time in the player heading and preserves rent artwork',async()=>{
 const p=await open({width:420,height:740});await p.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await fixture(game,'hand',2);
 await game.waitForFunction(()=>document.querySelector('.current-seat-heading #elapsed-game-time'));
 const timer=await game.locator('#elapsed-game-time').boundingBox(),dots=await game.locator('.plays-dots').boundingBox(),cards=await game.locator('.deal-hand .cards').boundingBox();
 assert.ok(timer.y>=dots.y+dots.height);assert.ok(timer.y+timer.height<=cards.y);
 const id=await game.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id);
 await game.locator(`[data-card="${id}"]`).click();await game.locator('#preview-open').click();
 const art=await game.locator('.selected-table-card .deal-face').evaluate(el=>{const r=el.getBoundingClientRect(),m=el.querySelector('.action-medallion').getBoundingClientRect();return {center:(m.x+m.width/2-r.x)/r.width,ratio:r.width/r.height}});
 assert.ok(Math.abs(art.center-.5)<.02);assert.ok(Math.abs(art.ratio-.69)<.02);await close(p);
});


test('property previews grow modestly and bank matches Properties height without adding page scroll',async()=>{
 for(const viewport of [{width:390,height:700},{width:420,height:740},{width:844,height:390},{width:820,height:1180},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'win',2);
  const baselineStyle=await p.addStyleTag({content:'[data-theme=modern] .current-properties .public-mini{width:46px}@media(max-width:600px) and (max-height:850px){[data-theme=modern] .current-properties .public-mini{width:34px}[data-theme=modern] .current-assets .current-properties{padding-block:6px}}@media(max-width:600px) and (max-height:780px){[data-theme=modern] .current-properties .public-mini{width:28px}}'});
  const baseline=await p.evaluate(()=>({body:document.body.scrollHeight,root:document.documentElement.scrollHeight}));
  await baselineStyle.evaluate(el=>el.remove());
  const after=await p.evaluate(()=>({body:document.body.scrollHeight,root:document.documentElement.scrollHeight}));
  assert.ok(after.body<=Math.max(baseline.body,viewport.height)+1,JSON.stringify({viewport,baseline,after}));
  const bank=await p.locator('.current-bank').boundingBox(),properties=await p.locator('.current-properties').boundingBox();
  assert.ok(Math.abs(bank.width-properties.width)<1,JSON.stringify({viewport,bank,properties}));
  const card=await p.locator('.current-properties .public-mini').first().boundingBox();const deck=await p.locator(".draw-deck .deck-icon").boundingBox();assert.ok(Math.abs(card.width-deck.width)<1&&Math.abs(card.height-deck.height)<1,JSON.stringify({viewport,card,deck}));
  assert.ok(properties.y>=bank.y+bank.height-1,JSON.stringify({viewport,bank,properties}));
  assert.equal(await p.locator('.current-properties .own-groups').evaluate(el=>el.scrollWidth>=el.clientWidth),true);
  await close(p);
 }
});


test('phone elapsed timer uses the player heading and hides after victory',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.waitForFunction(()=>document.querySelector('.current-seat-heading #elapsed-game-time'));
 assert.equal(await p.locator('#elapsed-game-time .elapsed-value').evaluate(el=>getComputedStyle(el).fontSize),'18px');
 await p.evaluate(()=>{window.__dealTest.state.winner='Chris';window.__dealTest.render()});
 assert.equal(await p.locator('#elapsed-game-time').isVisible(),false);
 assert.equal(await p.locator('#elapsed-game-time').count(),1);await close(p);
});

test('mobile text buttons fit without icons or toolbar scrolling and active player has one turn dot',async()=>{
 for(const width of [320,390,420]){
  const p=await open({width,height:740});await fixture(p,'hand',2);
  assert.equal(await p.locator('.turn-indicator:visible').count(),1);
  assert.equal(await p.locator('.current-seat-heading h2').innerText(),'Chris');
  await p.locator('#table-tools-open').click();
  assert.equal(await p.locator('.table-tools').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  for(const button of await p.locator('.table-tools button').all()){
   assert.ok(await button.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=14));
   assert.ok((await button.innerText()).trim());
   assert.equal(await button.getAttribute('data-tool-icon'),null);
   assert.equal(await button.locator('.table-tool-icon').count(),0);
  }
  await p.locator('#table-tools-close').click();await p.locator('#end').click();await idle(p);
  assert.equal(await p.locator('.turn-indicator:visible').count(),1);
  assert.match(await p.locator('.current-seat-heading').innerText(),/Alex/);await close(p);
 }
});

test('single-tap center rent artwork matches the hand on all screen sizes',async()=>{
 for(const viewport of [{width:390,height:740},{width:820,height:1180},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'hand',2);
  const id=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id);
  await p.locator(`[data-card="${id}"]`).click();
  const geometry=selector=>p.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect(),m=el.querySelector('.action-medallion').getBoundingClientRect();return {center:(m.x+m.width/2-r.x)/r.width,y:(m.y-r.y)/r.height,width:m.width/r.width}});
  const hand=await geometry(`[data-card="${id}"] .deal-face`),preview=await geometry('#preview-open .deal-face');
  assert.ok(Math.abs(preview.center-.5)<.02,JSON.stringify({viewport,hand,preview}));
  assert.ok(Math.abs(preview.y-hand.y)<.04,JSON.stringify({viewport,hand,preview}));
  assert.ok(Math.abs(preview.width-hand.width)<.04,JSON.stringify({viewport,hand,preview}));await close(p);
 }
});


test('blocked play always opens a popup with toasts disabled and preserves cards',async()=>{
 const p=await open(undefined,undefined,{},false);await fixture(p,'hand',2);
 const pass=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator(`[data-card="${pass}"]`).click();
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 await p.locator('#play-card').click({force:true});await p.locator('#blocked-play[open]').waitFor();
 assert.match(await p.locator('#blocked-play-reason').innerText(),/Pass Go would put your hand over seven/);
 assert.equal(await p.locator('#game-toast').isVisible(),false);
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await p.locator('#blocked-play button').click();
 await p.evaluate(()=>{window.__dealTest.state.plays=3;window.__dealTest.render()});
 await p.locator('#play-card').click({force:true});assert.match(await p.locator('#blocked-play-reason').innerText(),/all three plays/);
 await p.keyboard.press('Escape');await close(p);
});

test('rent with no payable opponents explains the rejection with toasts disabled',async()=>{
 const p=await open(undefined,undefined,{},false);await fixture(p,'hand',2);
 const rent=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='rent').id);
 await p.locator(`[data-card="${rent}"]`).click();const before=await p.evaluate(()=>window.__dealTest.state.players[0].hand.length);
 await p.locator('#play-card').click();await p.locator('#blocked-play[open]').waitFor();
 assert.match(await p.locator('#blocked-play-reason').innerText(),/No opponent has payable assets/);
 await p.locator('#blocked-play button').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),before);await close(p);
});


test('banked actions survive reload and debt payments keep them in the receiving bank',async()=>{
 const p=await open(undefined,undefined,{},false);await fixture(p,'hand',2);
 const id=await p.evaluate(()=>window.__dealTest.state.players[0].hand.find(c=>c.action==='pass').id);
 await p.locator(`[data-card="${id}"]`).click();await p.locator('#bank-card').click();await idle(p);
 await p.reload();await p.waitForFunction(()=>window.__dealTest);
 assert.equal(await p.evaluate(id=>window.__dealTest.state.players[0].bank.some(c=>c.id===id),id),true);
 const payment=p.evaluate(()=>{const t=window.__dealTest,s=t.state;return t.pay(s.players[0],s.players[1],1)});
 await choose(p,'Ready to pay');await p.locator('#choice[open]').waitFor();await p.locator('#options button').filter({hasText:/Bank:.*Pass Go/}).click();
 await payment;
 assert.equal(await p.evaluate(id=>window.__dealTest.state.players[1].bank.some(c=>c.id===id),id),true);
 assert.equal(await p.evaluate(id=>window.__dealTest.state.players.some(p=>p.hand.some(c=>c.id===id)||p.props.some(c=>c.id===id)),id),false);
 await conservation(p);await close(p);
});


test('fresh unselected phone deals fit without body scrolling before and after refresh',async()=>{
 for(const height of [700,740,860,912])for(const mode of ['standalone','collapsed','expanded']){
  const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true,deviceScaleFactor:3},false);let game=p;
  if(mode!=='standalone'){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await game.locator('#ready-new').click();await game.locator('#start').click();await game.locator('#player-name-0').focus();await p.setViewportSize({width:420,height:400});await game.locator('#player-name-0').fill('Chris');await p.setViewportSize({width:420,height});await game.locator('#start').click();await game.locator('#start').click();await game.locator('.deal-table').waitFor();
  const expand=async()=>{if(mode==='expanded'&&await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')!=='true')await p.locator('#toolbarCollapseButton').click()};
  await expand();await p.waitForTimeout(200);
  const snapshot=()=>game.evaluate(()=>({top:document.body.scrollTop,range:document.body.scrollHeight-document.body.clientHeight,height:innerHeight,hand:document.querySelector('.deal-hand .cards').getBoundingClientRect().bottom,rows:[...document.querySelectorAll('.deal-table>*,.current-seat>*,.deal-hand>*,.opponent>*')].map(el=>({name:el.className,height:el.getBoundingClientRect().height}))}));
  const fresh=await snapshot();if(height===700&&mode==='expanded')await shot(p,'fresh-deal-expanded-no-scroll');
  assert.ok(fresh.range<=1&&fresh.hand<=fresh.height+1,JSON.stringify({height,mode,fresh}));
  if(process.env.DEAL_QA_BROWSER!=='webkit'){
   const cdp=await p.context().newCDPSession(p);await cdp.send('Input.synthesizeScrollGesture',{x:210,y:Math.round(height*.5),yDistance:-280,speed:700,gestureSourceType:'touch'});await cdp.detach();
  }else await game.evaluate(()=>document.body.scrollBy(0,280));
  assert.equal((await snapshot()).top,0);
  await p.reload();if(mode!=='standalone'){await p.frameLocator('#gameFrame').locator('.deal-table').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}else await p.locator('.deal-table').waitFor();await expand();await p.waitForTimeout(200);
  const restored=await snapshot();assert.ok(restored.range<=1&&restored.hand<=restored.height+1,JSON.stringify({height,mode,restored}));
  await close(p);
 }
});

test('property browsing keeps face heights and controls stable; selection keeps empty opponent summaries compact',async()=>{
 const p=await open({width:430,height:760});await fixture(p,'hand',2);
 const summary=()=>p.locator('.opponent-properties').boundingBox();
 const before=await summary();await p.locator('.modern-hand-card').first().click();
 const after=await summary();assert.equal(after.height,before.height);
 await p.evaluate(async()=>{const t=window.__dealTest,s=t.state,{deck}=await import('./engine.mjs');s.players[1].props=['brown','green','orange'].map(color=>deck().find(c=>c.type==='property'&&c.colors.length===1&&c.color===color));t.render()});
 await p.locator('.opponent-properties').click();
 await p.waitForTimeout(150);await p.locator('.property-stack-card.is-active').waitFor();
 const heights=[];const offsets=[];
 for(let i=0;i<3;i++){
  heights.push(await p.locator('.property-stack-card.is-active .deal-face').evaluate(n=>n.getBoundingClientRect().height));
  offsets.push(await p.locator('.property-stack-controls').evaluate(n=>n.getBoundingClientRect().top));
  if(i<2)await p.locator('.content-page-nav button').last().click();
 }
 assert.equal(new Set(heights).size,1);assert.equal(new Set(offsets).size,1);
 await close(p);
});

test('selected property explains unplayed ownership and can be played without scrolling',async()=>{
 for(const viewport of [{width:320,height:568},{width:430,height:932},{width:1280,height:800}]){
  const page=await open(viewport);await fixture(page,'hand',2);
  await page.locator('[data-card]').first().click();
  assert.match(await page.locator('.current-properties').innerText(),/Selected in hand\. Choose Play/);
  assert.doesNotMatch(await page.locator('.current-properties').innerText(),/None yet/);
  const play=page.locator('#play-card');
  const bounds=await play.boundingBox();assert.ok(bounds.y>=0&&bounds.y+bounds.height<=viewport.height,'Play property stays inside the viewport');
  await play.click();
  await page.waitForFunction(()=>window.__dealTest.state.players[0].props.length===1);
  assert.equal(await page.locator('.property-quick-actions').count(),0);
  await close(page);
 }
});

test('phone cards use spare height with separated circular controls',async()=>{
 for(const height of [740,900]){
  const p=await open({width:430,height});await fixture(p,'birthday',2);
  await p.locator('.modern-hand-card').first().click();
  await p.waitForTimeout(100);
  const sizes=await p.evaluate(()=>{
   const hand=document.querySelector('.modern-hand-card').getBoundingClientRect(),preview=document.querySelector('#preview-open').getBoundingClientRect();
   const actions=[...document.querySelectorAll('.deal-actions .round-action')].filter(el=>getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden').map(el=>el.getBoundingClientRect());
   return {hand:hand.width,preview:preview.width,bottom:document.querySelector('.deal-hand .cards').getBoundingClientRect().bottom,height:innerHeight,gaps:actions.slice(1).map((r,i)=>r.top-actions[i].bottom)};
  });
  assert.ok(sizes.hand>60&&sizes.hand<=117,JSON.stringify(sizes));
  assert.ok(sizes.preview>=105&&sizes.preview<=144,JSON.stringify(sizes));
  assert.ok(sizes.gaps.every(g=>g>=7.9),JSON.stringify(sizes));
  assert.ok(sizes.bottom<=sizes.height,JSON.stringify(sizes));
  await shot(p,`larger-phone-cards-${height}`);await close(p);
 }
});

test('name limit warnings bypass disabled notifications and setup frame has no focus outline',async()=>{
 for(const preferences of [{all:false},{all:true,help:false}]){
  const p=await open({width:420,height:780},{'muha-deal-toasts-v1':JSON.stringify(preferences)},{},false);
  await p.locator('#ready-new').click();
  for(const selector of ['#setup-wizard','#wizard-title']){
   await p.locator(selector).evaluate(el=>el.focus());
   assert.equal(await p.locator(selector).evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  }
  await p.locator('#start').click();const input=p.locator('#player-name-0');
  await input.fill('abcdefghijkl');await input.press('End');await input.pressSequentially('m');
  assert.equal(await input.inputValue(),'abcdefghijkl');
  assert.equal(await p.locator('#game-toast').isVisible(),true);
  assert.match(await p.locator('#game-toast').textContent(),/Maximum 12 characters/);
  await p.locator('#game-toast button').click();await input.fill('Chris');
  await input.evaluate(el=>{el.setSelectionRange(5,5);const data=new DataTransfer();data.setData('text',' far too long');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
  assert.equal(await input.inputValue(),'Chris');assert.equal(await p.locator('#game-toast').isVisible(),true);
  await p.locator('#game-toast button').click();
  await input.evaluate(el=>{el.value='abcdefghijklm';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await input.inputValue(),'abcdefghijkl');assert.equal(await p.locator('#game-toast').isVisible(),true);
  await close(p);
 }
});

test('larger deck and footer property cards share readable dimensions',async()=>{
 for(const viewport of [{width:420,height:780},{width:820,height:1180},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'win',2);
  const deck=await p.locator('.draw-deck .deck-icon').boundingBox();
  const card=await p.locator('.current-properties .public-mini').first().boundingBox();
  const width=viewport.width<=600?52:viewport.width>=1024?88:96,height=viewport.width<=600?75:viewport.width>=1024?128:139;
  assert.ok(Math.abs(deck.width-width)<1&&Math.abs(deck.height-height)<1,JSON.stringify({viewport,deck}));
  assert.ok(Math.abs(card.width-width)<1&&Math.abs(card.height-height)<1,JSON.stringify({viewport,card}));
  const strip=await p.locator('.current-properties .own-groups').boundingBox();
  assert.ok(card.y>=strip.y&&card.y+card.height<=strip.y+strip.height,JSON.stringify({card,strip}));
  await shot(p,`larger-footer-properties-${viewport.width}`);await close(p);
 }
});

test('iPhone Air circular actions keep generous separation with browser bars visible',async()=>{
 for(const height of [620,740,912])for(const hosted of [false,true]){
  const p=await open({width:420,height},undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'birthday',2);
  assert.equal(await game.locator('.deal-actions').evaluate(el=>getComputedStyle(el).rowGap),'14px');
  await game.locator('.modern-hand-card').first().evaluate(el=>el.click());
  const controls=await game.evaluate(()=>[...document.querySelectorAll('.deal-actions .round-action')].filter(el=>getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden').map(el=>({id:el.id,rect:el.getBoundingClientRect().toJSON(),disc:el.querySelector('.action-disc').getBoundingClientRect().toJSON()})));
  assert.ok(controls.length>=4,JSON.stringify(controls));
  for(const [i,c]of controls.entries()){
   assert.ok(c.rect.height>=44&&c.disc.width>=44,JSON.stringify({height,hosted,controls}));
   if(i)assert.ok(c.rect.top-controls[i-1].rect.bottom>=13.9,JSON.stringify({height,hosted,controls}));
  }
  await shot(p,`iphone-air-actions-${height}-${hosted?'hosted':'standalone'}`);await close(p);
 }
});

test('combined assets and matching History button remain readable on iPhone Air',async()=>{
 const p=await open({width:420,height:740},undefined,{isMobile:true,hasTouch:true});await fixture(p,'win',2);
 const panel=p.locator('.current-assets');assert.equal(await panel.getAttribute('aria-label'),'Your bank and properties');
 const bank=await p.locator('.current-bank').boundingBox(),props=await p.locator('.current-properties').boundingBox();
 assert.ok(Math.abs(bank.width-props.width)<1&&props.y>=bank.y+bank.height-1);
 const style=selector=>p.locator(selector).evaluate(el=>{const s=getComputedStyle(el);return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,s.color,s.backgroundColor,s.padding,s.borderRadius]});
 assert.deepEqual(await style('.table-tools .action-history-button'),await style('#table-settings'));
 assert.equal(await p.locator('.action-history-button').innerText(),'History');
 await shot(p,'iphone-air-combined-assets');
 await clickTableTool(p,'.action-history-button');await p.locator('#action-history').waitFor();await p.locator('#action-history button').first().click();
 await p.locator('.current-bank').click();await p.locator('#table-viewer[open]').waitFor();
 await close(p);
});

test('consistent left-aligned bank summary and redesigned elapsed badge fit iPhone Air',async()=>{
 const p=await open({width:420,height:740});await fixture(p,'birthday',2);
 await p.waitForFunction(()=>document.querySelector('#elapsed-game-time .elapsed-value'));
 const bank=await p.locator('.current-bank').boundingBox(),label=await p.locator('.current-bank .asset-panel-heading').boundingBox(),balance=await p.locator('.current-bank .bank-balance').boundingBox();
 assert.ok(label.x>=bank.x&&label.x<bank.x+20&&balance.x>=label.x+label.width);
 assert.ok(Math.abs((label.y+label.height/2)-(balance.y+balance.height/2))<1);
 const headingStyle=selector=>p.locator(selector).evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.fontWeight,s.lineHeight]});
 assert.deepEqual(await headingStyle('.current-bank .asset-panel-title'),await headingStyle('.current-properties .asset-panel-title'));
 assert.equal(await p.locator('.elapsed-label').innerText(),'Time elapsed');assert.match(await p.locator('.elapsed-value').innerText(),/^\d+:\d{2}$/);
 const timer=await p.locator('#elapsed-game-time').boundingBox(),dots=await p.locator('.plays-dots').boundingBox();assert.ok(timer.y>=dots.y+dots.height&&timer.width<=116);
 await shot(p,'iphone-air-bank-timer');await close(p);
});

test('iPhone Air hand starts directly after tools without a redundant status row',async()=>{
 const p=await open({width:420,height:740},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 assert.equal(await p.locator('.deal-hand').evaluate(el=>el.children.length===1&&el.firstElementChild.classList.contains('cards')),true);
 assert.equal(await p.locator('.deal-hand [aria-describedby]').count(),0);
 const hand=await p.locator('.deal-hand .cards').boundingBox();assert.ok(hand.y+hand.height<=740,JSON.stringify(hand));
 await shot(p,'iphone-air-hand-without-status');await close(p);
});

test('tablet and open-foldable screens use width and fit normal play without page scrolling',async()=>{
 const sizes=[{width:890,height:626},{width:750,height:832},{width:626,height:890},{width:744,height:1133},{width:768,height:1024},{width:820,height:1180},{width:834,height:1210},{width:1032,height:1376},{width:1180,height:820},{width:1366,height:1024}];
 for(const viewport of sizes)for(const hosted of [false,true]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  if(hosted&&viewport.width===890)await p.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-top','54px'));
  if(hosted&&viewport.width===750)await p.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-top','36px'));
  await fixture(game,'hand',2);
  await game.evaluate(()=>{const s=window.__dealTest.state;for(let i=0;i<2;i++){const j=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1);s.players[0].props.push(s.draw.splice(j,1)[0]);}window.__dealTest.render()});
  for(const selector of [null,'.modern-hand-card:nth-child(4)','.modern-hand-card:first-child']){
   if(selector)await game.locator(selector).evaluate(el=>el.click());
   await p.waitForTimeout(30);
   const g=await game.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();return {w:innerWidth,h:innerHeight,scroll:document.body.scrollHeight,client:document.body.clientHeight,wide:document.body.scrollWidth,main:r('body>main'),stage:r('.deal-stage'),assets:r('.current-seat'),hand:r('.deal-hand'),preview:document.querySelector('#preview-open')?r('#preview-open'):null,deck:r('.draw-deck .deck-icon'),actions:r('.deal-actions'),rows:[...document.querySelectorAll('.current-seat>*,.current-assets>*,.current-properties>*,.opponent>*')].map(el=>({name:el.className,h:el.getBoundingClientRect().height})),tools:document.querySelector('.table-tools').scrollWidth-document.querySelector('.table-tools').clientWidth}});
   assert.ok(g.main.width>=g.w-1&&g.wide<=g.w+1&&g.tools<=1,JSON.stringify({viewport,hosted,selector,g}));
   assert.ok(g.scroll<=g.client+1&&g.hand.bottom<=g.h+1,JSON.stringify({viewport,hosted,selector,g}));
   assert.ok(g.assets.left>=g.stage.right,JSON.stringify({viewport,hosted,g}));
   if(g.preview)assert.ok(g.preview.left>=g.deck.right+8&&g.actions.left>=g.preview.right+8,JSON.stringify({viewport,hosted,g}));
  }
  await shot(p,`tablet-open-${viewport.width}-${viewport.height}-${hosted?'hosted':'direct'}`);await close(p);
 }
});

test('tablet four-player tables fit and enlarged cards retain reachable reading controls',async()=>{
 for(const viewport of [{width:890,height:626},{width:750,height:832},{width:820,height:1180},{width:1366,height:1024}]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',4);
  await p.locator('.modern-hand-card').nth(3).evaluate(el=>el.click());
  const fit=await p.evaluate(()=>({scroll:document.body.scrollHeight,client:document.body.clientHeight,bottom:document.querySelector('.deal-hand').getBoundingClientRect().bottom,h:innerHeight,rows:[...document.querySelectorAll('.deal-table>*,.deal-stage>*,.current-seat>*')].map(el=>({name:el.className,height:el.getBoundingClientRect().height})),card:document.querySelector('.modern-hand-card').offsetWidth}));
  assert.ok(fit.scroll<=fit.client+1&&fit.bottom<=fit.h+1,JSON.stringify({viewport,fit}));
  await p.locator('#preview-open').click();await p.locator('.selected-table-card').waitFor();
  await p.locator('#preview-close').scrollIntoViewIfNeeded();assert.equal(await p.locator('#preview-close').isVisible(),true);
  await p.locator('#preview-close').click();assert.equal(await p.locator('.deal-hand').isVisible(),true);await close(p);
 }
});

test('tablet optimization stays inactive on portrait phones',async()=>{
 for(const viewport of [{width:360,height:840},{width:420,height:740},{width:466,height:678}]){
  const p=await open(viewport);await fixture(p,'birthday',2);
  assert.equal(await p.evaluate(()=>matchMedia('(min-width:601px) and (max-width:1366px) and (min-height:480px)').matches),false);
  await p.locator('.modern-hand-card').first().evaluate(el=>el.click());
  assert.equal(await p.locator('.deal-table').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
  await close(p);
 }
});

test('compact phones reduce scrolling without moving panels or shrinking touch targets',async()=>{
 for(const viewport of [{width:320,height:640},{width:360,height:840},{width:390,height:700},{width:420,height:740},{width:420,height:912},{width:466,height:678}])for(const hosted of [false,true]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'hand',2);await game.evaluate(()=>{const s=window.__dealTest.state;for(let i=0;i<2;i++){const j=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1);s.players[0].props.push(s.draw.splice(j,1)[0]);}window.__dealTest.render()});
  await game.locator('.modern-hand-card').nth(3).evaluate(el=>el.click());await p.waitForTimeout(100);
  const measure=()=>game.evaluate(()=>({height:innerHeight,scroll:document.body.scrollHeight,overflow:Math.max(0,document.body.scrollHeight-document.body.clientHeight),wide:document.body.scrollWidth-innerWidth,hand:document.querySelector('.deal-hand').getBoundingClientRect().bottom,stage:document.querySelector('.deal-stage').getBoundingClientRect().height,assets:document.querySelector('.current-assets').getBoundingClientRect().height}));
  const after=await measure();await game.locator('link[href^="phone-layout.css"]').evaluate(el=>el.disabled=true);const before=await measure();
  assert.ok(after.wide<=1,JSON.stringify({viewport,hosted,before,after}));
  assert.ok(after.scroll<=before.scroll-90||before.overflow===0,JSON.stringify({viewport,hosted,before,after}));
  await game.locator('link[href^="phone-layout.css"]').evaluate(el=>el.disabled=false);
  for(const id of ['bank-card','play-card','discard-card','end']){const box=await game.locator('#'+id).boundingBox();if(box)assert.ok(box.height>=44,JSON.stringify({id,box}));}
  const deck=await game.locator('.deck-icon').boundingBox(),property=await game.locator('.current-properties .public-mini').first().boundingBox();assert.ok(Math.abs(deck.width-property.width)<1&&Math.abs(deck.height-property.height)<1);
  await shot(p,`compact-phone-${viewport.width}-${viewport.height}-${hosted?'hosted':'direct'}`);await close(p);
 }
});

test('phone compact view preserves enlargement and readable controls',async()=>{
 const p=await open({width:420,height:740},undefined,{isMobile:true,hasTouch:true});await fixture(p,'birthday',2);
 await p.locator('.modern-hand-card').first().evaluate(el=>el.click());await p.locator('#preview-open').click();
 const reading=await p.locator('.selected-table-card').boundingBox();assert.ok(reading.width>=180,JSON.stringify(reading));
 await p.locator('#preview-close').scrollIntoViewIfNeeded();await p.locator('#preview-close').click();
 assert.equal(await p.locator('.deal-hand').isVisible(),true);assert.equal(await p.locator('.modern-hand-card').count(),1);
 assert.ok((await p.locator('#discard-card').boundingBox()).height>=48);await p.locator('#table-tools-open').click();
 for(const selector of ['#table-settings','#undo']){const box=await p.locator(selector).boundingBox();assert.ok(box.height>=52);}
 await close(p);
});


test('device preview fits its canvas while preserving the simulated viewport',async()=>{
 const p=await open({width:1400,height:850});
 await p.goto(origin+'/dev-preview.html');
 for(const viewport of [{width:1400,height:850},{width:700,height:600}]){
  await p.setViewportSize(viewport);
  for(const preset of await p.locator('#preset option').evaluateAll(options=>[...new Set(options.map(option=>option.value).filter(value=>/^\d+x\d+$/.test(value)))])){
   await p.locator('#preset').selectOption(preset);
   await p.waitForFunction(()=>{const c=document.querySelector('main');return c.scrollHeight<=c.clientHeight+1&&c.scrollWidth<=c.clientWidth+1});
   const g=await p.evaluate(()=>{
    const canvas=document.querySelector('main'),stage=document.querySelector('#device-stage').getBoundingClientRect(),screen=document.querySelector('iframe').contentWindow;
    return {scrollX:canvas.scrollWidth-canvas.clientWidth,scrollY:canvas.scrollHeight-canvas.clientHeight,bottom:stage.bottom,right:stage.right,height:innerHeight,width:innerWidth,screen:[screen.innerWidth,screen.innerHeight]};
   });
   assert.deepEqual(g.screen,preset.split('x').map(Number));
   assert.ok(g.scrollX<=1&&g.scrollY<=1&&g.bottom<=g.height&&g.right<=g.width,JSON.stringify({viewport,preset,g}));
  }
 }
 await close(p);
});

test('hosted Deal canvas follows table color and preserves navigation color',async()=>{
 const p=await open({width:420,height:912});
 await p.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 async function verifyCanvas(expected){
  await p.waitForFunction(color=>getComputedStyle(document.querySelector('#gameFrame')).backgroundColor===color,expected);
  for(const selector of ['html','body','#gameView','#gameFrame'])assert.equal(await p.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor),expected);
  assert.equal(await game.locator('html').evaluate(el=>getComputedStyle(el).backgroundColor),expected);
  assert.equal(await p.locator('.game-toolbar').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(10, 12, 25)');
  assert.deepEqual(await game.locator('body').evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).backgroundImage]),[expected,'none']);
 }
 await verifyCanvas('rgb(23, 69, 138)');
 await game.locator('#ready-settings').click();
 await game.getByRole('button',{name:'Blue',exact:true}).click();
 await verifyCanvas('rgb(0, 100, 219)');
 await game.getByRole('button',{name:'Plum',exact:true}).click();
 await verifyCanvas('rgb(53, 40, 63)');
 assert.equal(await game.locator('#appearance-dialog').evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),'rgba(0, 0, 0, 0.6)');
 await game.locator('#table-hex').fill('#236944');
 await verifyCanvas('rgb(35, 105, 68)');
 await game.locator('#reset-color').click();
 await verifyCanvas('rgb(23, 69, 138)');
 await close(p);
});


test('Deal mobile header keeps a compact touch target and clears the Safari cutout',async()=>{
 const p=await open({width:420,height:912});
 await p.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 await p.evaluate(()=>document.documentElement.style.setProperty('--safe-area-inset-top','54px'));
 for(const collapsed of [true,false]){
  if((await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='false')!==collapsed)await p.locator('#toolbarCollapseButton').click();
  const g=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();return {host:r('#gameView'),header:r('.game-toolbar'),button:r('#toolbarCollapseButton'),game:r('#gameFrame')};});
  assert.equal(g.host.top,0);
  assert.ok(g.game.top>=54,JSON.stringify(g));
  if(collapsed){assert.equal(g.header.height,100);assert.equal(g.button.width,48);assert.equal(g.button.height,44);}
  else {assert.equal(g.button.width,44);assert.equal(g.button.height,44);}
  assert.ok(g.button.top>=54&&g.button.bottom<=g.game.top,JSON.stringify(g));
  assert.equal(await p.locator('.bar-collapse-chevron>span').evaluate(el=>getComputedStyle(el).scale),'none');
  const icon=await p.locator('.bar-collapse-chevron>span').boundingBox();
  assert.ok(icon.width<=14&&icon.height<=14,'Chevron artwork stays compact in both header states');
  if(!collapsed){
   assert.equal(await p.locator('#backButton>span').evaluate(el=>getComputedStyle(el).fontSize),'20px');
   assert.ok((await p.locator('#backButton').boundingBox()).height>=44);
  }
 }
 await close(p);
});


test('Current device follows window resizing and uses spare space for readable cards',async()=>{
 const p=await open({width:783,height:760});
 await p.goto(origin+'/dev-preview.html');
 await p.locator('#preset').selectOption('420x912');
 await p.locator('#preset').selectOption('current');
 const launcher=p.frames().find(f=>f.parentFrame()===p.mainFrame());
 await launcher.goto(origin+'/index.html#monopoly-deal');
 await p.frameLocator('#app-preview').frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 await fixture(game,'hand',2);
 for(const viewport of [{width:783,height:760},{width:1400,height:1000},{width:783,height:760}]){
  await p.setViewportSize(viewport);await p.waitForTimeout(150);
  const g=await p.evaluate(()=>{const stage=document.querySelector('main'),device=document.querySelector('#device'),child=document.querySelector('#app-preview').contentWindow;return {stage:[stage.clientWidth,stage.clientHeight],child:[child.innerWidth,child.innerHeight],transform:getComputedStyle(device).transform};});
  assert.deepEqual(g.child,g.stage);assert.equal(g.transform,'none');
  const hand=await game.locator('.modern-hand-card').first().evaluate(el=>({width:el.offsetWidth,height:innerHeight,scroll:document.body.scrollHeight-document.body.clientHeight}));
  assert.ok(hand.width>=90,JSON.stringify({viewport,hand}));assert.equal(hand.scroll,0,JSON.stringify({viewport,hand}));
  await shot(p,`current-device-${viewport.width}x${viewport.height}`);
 }
 await close(p);
});


test('phone settings follows color and table utilities use a separate three-row Tools page',async()=>{
 for(const viewport of [{width:320,height:640},{width:390,height:700},{width:420,height:740},{width:466,height:568}])for(const hosted of [false,true]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'hand',2);
  await game.locator('#table-tools-open').click();
  const geometry=await game.locator('.table-tools').evaluate(el=>({overflow:el.scrollWidth-el.clientWidth,rows:[...new Set([...el.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length}));
  assert.equal(geometry.rows,3);assert.ok(geometry.overflow<=1);await game.locator('#table-tools-close').click();
  await game.locator('[data-card]').first().evaluate(el=>el.click());
  const preview=await game.locator('#preview-open').boundingBox();assert.ok(preview.width>=120,JSON.stringify({viewport,hosted,preview}));
  await clickTableTool(game,'#table-settings');
  const settings=game.locator('#appearance-dialog');
  const original=await settings.evaluate(el=>getComputedStyle(el).backgroundColor);
  await game.getByRole('button',{name:'Plum',exact:true}).click();
  assert.notEqual(await settings.evaluate(el=>getComputedStyle(el).backgroundColor),original);
  await shot(p,`phone-settings-${viewport.width}-${hosted?'hosted':'direct'}`);await close(p);
 }
});

test('color presets keep the heading and swatches inside one panel on phone and desktop',async()=>{
 for(const viewport of [{width:320,height:640},{width:420,height:712},{width:844,height:390},{width:1440,height:900}]){
  const hosted=viewport.width!==320;
  const p=await open(viewport,undefined,viewport.width<=844?{isMobile:true,hasTouch:true}:{});
  let game=p;
  if(hosted){
   await p.goto(origin+'/index.html#monopoly-deal');
   await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();
   game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
  }
  if(viewport.width===420)await p.locator('#toolbarCollapseButton').click();
  const openSettings=viewport.width===420?p.locator('[data-deal-command=appearance]'):game.locator('#ready-settings');
  await openSettings.click();
  const panel=game.getByRole('region',{name:'Comfortable Table Colors'});
  const settings=game.locator('#appearance-dialog');
  const optionLabels=await settings.locator('label:has(input[type=checkbox])').allTextContents();
  for(const name of ['Automatic Dealing','Allow Pass Go over Seven Cards','Show Elapsed Game Time','Game Start and Wins','Hints and Unavailable Actions']){
   assert.ok(optionLabels.some(label=>label.trim()===name),name);
  }
  const colors=async()=>[
   await settings.evaluate(el=>getComputedStyle(el).backgroundColor),
   await panel.evaluate(el=>getComputedStyle(el).backgroundColor)
  ];
  await panel.getByRole('button',{name:'Blue',exact:true}).click();
  const blue=await colors();
  await panel.getByRole('button',{name:'Plum',exact:true}).click();
  const plum=await colors();
  assert.notEqual(blue[0],plum[0]);
  assert.notEqual(blue[1],plum[1]);
  assert.notEqual(plum[0],plum[1]);
  await settings.locator('.settings-content').evaluate(el=>el.scrollTop=0);
  const bounds=await panel.evaluate(el=>{
   const panel=el.getBoundingClientRect();
   const heading=el.querySelector('h3').getBoundingClientRect();
   const scroller=el.closest('.settings-content');
   const buttons=[...el.querySelectorAll('button')];
   return {
    headingInside:heading.top>panel.top&&heading.left>panel.left&&heading.right<panel.right,
    headingVisible:heading.top>=scroller.getBoundingClientRect().top&&heading.bottom<=scroller.getBoundingClientRect().bottom,
    panelVisible:panel.bottom<=scroller.getBoundingClientRect().bottom,
    noOverflow:scroller.scrollWidth===scroller.clientWidth&&buttons.every(button=>button.scrollWidth===button.clientWidth),
    touchTargets:buttons.every(button=>button.offsetHeight>=48)
   };
  });
  assert.ok(bounds.headingInside&&bounds.headingVisible&&bounds.noOverflow&&bounds.touchTargets,JSON.stringify({viewport,bounds}));
  if(viewport.height>=640)assert.ok(bounds.panelVisible,JSON.stringify({viewport,bounds}));
  const closeButton=settings.getByRole('button',{name:'Close',exact:true});
  await game.locator('#reset-color').scrollIntoViewIfNeeded();
  assert.ok(await closeButton.evaluate(el=>el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<=innerHeight));
  await settings.locator('.settings-content').evaluate(el=>el.scrollTop=0);
  await shot(p,`table-colors-${viewport.width}`);
  await settings.locator('.settings-content').evaluate(el=>el.scrollTop=el.scrollHeight);
  await closeButton.click();
  await openSettings.click();
  assert.equal(await settings.locator('.settings-content').evaluate(el=>el.scrollTop),0);
  await close(p);
 }
});

test('iPhone footer hand cards shrink five percent and stay stable through selection and reading',async()=>{
 for(const viewport of [{width:390,height:700},{width:420,height:740},{width:430,height:932}])for(const hosted of [false,true]){
  const p=await open(viewport,undefined,{isMobile:true,hasTouch:true});let game=p;
  if(hosted){await p.goto(origin+'/index.html#monopoly-deal');await p.frameLocator('#gameFrame').locator('#ready-new').waitFor();game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(game,'hand',2);await p.waitForTimeout(100);
  const measure=()=>game.locator('.modern-hand-card').first().evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight}));
  const before=await measure();
  assert.ok(Math.abs(before.width-Math.min(87.4,viewport.width*.19))<=1,JSON.stringify({viewport,hosted,before}));
  assert.equal(await game.locator('.deal-hand .cards').evaluate(el=>getComputedStyle(el).scrollSnapType),'none');
  for(const index of [0,4,1,3]){
   await game.locator('.modern-hand-card').nth(index).click();await p.waitForTimeout(100);
   const after=await measure();
   assert.ok(Math.abs(after.width-before.width)<1&&Math.abs(after.height-before.height)<1,JSON.stringify({viewport,hosted,index,before,after}));
   if(index===0)await shot(p,`selected-iphone-property-${viewport.width}-${hosted?'hosted':'direct'}`);
  }
  await game.locator('.modern-hand-card').first().click();await game.locator('#preview-open').click();
  await game.locator('#preview-close').click();await p.waitForTimeout(100);
  assert.ok(Math.abs((await measure()).width-before.width)<1);
  await clickTableTool(game,'#deselect');await p.waitForTimeout(100);
  assert.ok(Math.abs((await measure()).width-before.width)<1);
  await p.setViewportSize({width:viewport.width,height:viewport.height-132});await p.waitForTimeout(100);
  assert.ok(Math.abs((await measure()).width-before.width)<1,'Browser controls must not shrink hand cards');
  const plays=await game.evaluate(()=>window.__dealTest.state.plays);assert.equal(plays,0);
  await shot(p,`stable-iphone-hand-${viewport.width}-${hosted?'hosted':'direct'}`);await close(p);
 }
});

test('every difficulty banks regular, two-color and 15M multicolor wild properties for one play',async()=>{
 for(const difficulty of ['easy','normal','hard']){
  const p=await open(undefined,undefined,{},false);await fixture(p,'hand',2);
  const ids=await p.evaluate(difficulty=>{const t=window.__dealTest,s=t.state,player=s.players[0];s.difficulty=difficulty;
   const regular=player.hand.find(c=>c.type==='property'&&c.colors.length===1),wild=player.hand.find(c=>c.type==='property'&&c.colors.length===2);
   s.draw.push(player.hand.splice(player.hand.findIndex(c=>c.action==='pass'),1)[0]);const j=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===10);const multicolor=s.draw.splice(j,1)[0];player.hand.push(multicolor);t.render();return {regular:regular.id,wild:wild.id,multicolor:multicolor.id};
  },difficulty);
  for(const [index,id]of [ids.regular,ids.wild,ids.multicolor].entries()){
   await p.locator(`[data-card="${id}"]`).click();assert.equal(await p.locator('#bank-card').getAttribute('aria-disabled'),'false',difficulty);
   if(id===ids.multicolor){
    assert.match(await p.locator(`[data-card="${id}"]`).getAttribute('aria-label'),/15M/);
    await p.locator('#preview-open').click();assert.match(await p.locator('.selected-table-card .deal-face').getAttribute('aria-label'),/15M/);
    assert.match(await p.locator('.selected-table-card .face-instructions').innerText(),/Cash value: 15M/);await p.locator('#preview-close').click();
   }
   await p.locator('#bank-card').click();await idle(p);
   assert.equal(await p.evaluate(id=>window.__dealTest.state.players[0].bank.some(c=>c.id===id),id),true);
   assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].props.length),0);
   assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),index+1);
  }
  assert.equal(await p.evaluate(id=>window.__dealTest.state.players[0].bank.find(c=>c.id===id).value,ids.multicolor),15);
  const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
  const replay=p.evaluate(id=>window.__dealTest.play(window.__dealTest.state.players[0].bank.find(c=>c.id===id),'play'),ids.regular);
  await p.locator('#blocked-play[open]').waitFor();assert.match(await p.locator('#blocked-play-reason').innerText(),/Banked cards are cash only/);await p.locator('#blocked-play button').click();await replay;
  assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
  await conservation(p);await close(p);
 }
});

test('Sly and Forced Deal always show acknowledged transfer overlays regardless of toast settings',async()=>{
 for(const preferences of [{all:false},{all:true,transfer:false},{all:true,transfer:true,durationSeconds:1}])for(const kind of ['sly','forced'])for(const computer of [false,true]){
  const p=await open({width:390,height:700},{'muha-deal-toasts-v1':JSON.stringify(preferences)}, {},false);await fixture(p,kind,2);
  const expected=await p.evaluate(({kind,computer})=>{const t=window.__dealTest,s=t.state;if(computer){s.players.reverse();s.players[0].name='Chris';s.players[1].name='Computer 1';s.players[1].isAI=true;}const actor=s.players[computer?1:0],target=s.players[computer?0:1];t.render();return {actor:actor.name,target:target.name,taken:target.props[0].name,given:kind==='forced'?actor.props[0].name:null};},{kind,computer});
  if(computer){await p.evaluate(()=>{const t=window.__dealTest;window.__mandatoryDealRun=t.run(async()=>{t.state.turn=1;});});await choose(p,'Continue');await p.evaluate(()=>window.__mandatoryDealRun);}
  else{await playFirst(p);if(kind==='forced')await choose(p,0);await choose(p,0);}
  await p.locator('#property-transfer-dialog[open]').waitFor();await idle(p,{acknowledgeTransfers:false});
  const dialog=p.locator('#property-transfer-dialog');assert.equal(await dialog.getAttribute('role'),'alertdialog');
  assert.equal(await p.locator('#game-toast').isVisible(),false,'Optional toasts must not cover the transfer overlay');
  assert.ok(await dialog.locator('h2').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'The complete overlay heading must fit on phones');
  const text=await dialog.innerText();for(const name of [expected.actor,expected.target,expected.taken,...(expected.given?[expected.given]:[])])assert.ok(text.includes(name),name);
  assert.equal(await dialog.locator('li').count(),kind==='forced'?2:1);assert.match(text,/Taken from/);if(kind==='forced')assert.match(text,/Given to/);
  assert.ok((await dialog.locator('li').allTextContents()).every(line=>/\d+M/.test(line)&&/Orange|Brown/.test(line)));
  if(preferences.durationSeconds&&!computer){await p.waitForTimeout(1200);assert.equal(await dialog.isVisible(),true,'Transfer overlays must not use the toast expiry');}
  const box=await dialog.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=700);
  await dialog.locator('button').click();assert.equal(await dialog.isVisible(),false);await conservation(p);await close(p);
 }
});

test('table controls use the same concise labels across screens and desktop text stays on one line',async()=>{
 const p=await open();
 for(const viewport of [{width:320,height:640},{width:420,height:742},{width:768,height:1024},{width:1280,height:720},{width:1440,height:900},{width:1920,height:1080}]){
  await p.setViewportSize(viewport);await fixture(p,'hand',2);
  for(const index of [0,4,5])await p.locator('.modern-hand-card').nth(index).evaluate(el=>el.click());
  await p.locator('#table-tools-open').click();
  const controls=await p.locator('.table-tools button').evaluateAll(buttons=>buttons.map(el=>{const range=document.createRange();range.selectNodeContents(el);const r=range.getBoundingClientRect(),box=el.getBoundingClientRect();return {text:el.innerText,lines:[...range.getClientRects()].filter(r=>r.width).length,left:r.left,right:r.right,box:box.toJSON(),overflow:el.scrollWidth-el.clientWidth};}));
  assert.deepEqual(controls.map(c=>c.text),['Manage','Wilds','Settings','Undo','Clear (3)','History']);
  if(viewport.width>=1024)for(const c of controls)assert.ok(c.lines===1&&c.overflow<=1&&c.left>=c.box.left&&c.right<=c.box.right+1,JSON.stringify({viewport,c}));
  await p.locator('#table-tools-close').click();
 }
 await close(p);
});

test('property scrollbar presses and drags never open inspection while intentional inspection still works',async()=>{
 for(const viewport of [{width:420,height:742},{width:1440,height:900}]){
  const p=await open(viewport);await fixture(p,'rearrange',2);
  await p.evaluate(()=>{const t=window.__dealTest,s=t.state;for(const color of ['lightblue','pink','orange','red','yellow','green','blue','railroad','utility']){const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color===color);s.players[0].props.push(s.draw.splice(i,1)[0]);}t.render();});
  await p.addStyleTag({content:'.own-groups::-webkit-scrollbar{height:16px}.own-groups::-webkit-scrollbar-thumb{background:#fff;border-radius:8px}'});
  const strip=p.locator('.current-properties .own-groups');await strip.scrollIntoViewIfNeeded();
  assert.ok(await strip.evaluate(el=>el.scrollWidth>el.clientWidth));const r=await strip.boundingBox();
  const point={x:r.x+r.width*.4,y:r.y+r.height-4};
  await strip.dispatchEvent('pointerdown',{pointerType:'mouse',button:0,clientX:point.x,clientY:point.y});await p.waitForTimeout(650);
  assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false,'Holding a scrollbar must not start property inspection');
  await strip.dispatchEvent('pointerup',{pointerType:'mouse',button:0,clientX:point.x,clientY:point.y});
  for(let i=0;i<2;i++)await strip.dispatchEvent('click',{detail:1,clientX:point.x,clientY:point.y});
  assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false,'Scrollbar clicks must not form a double-tap');
  await p.mouse.move(point.x,point.y);await p.mouse.down();await p.waitForTimeout(650);await p.mouse.move(point.x+40,point.y,{steps:8});await p.mouse.up();
  assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false);
  await strip.dispatchEvent('pointerdown',{pointerType:'touch',button:0,clientX:r.x+20,clientY:r.y+20});
  await strip.evaluate(el=>el.scrollLeft=el.scrollLeft>40?0:80);await p.waitForTimeout(650);
  await strip.dispatchEvent('pointerup',{pointerType:'touch',button:0,clientX:r.x+20,clientY:r.y+20});
  assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false,'Scrolling cancels touch hold inspection');
  await strip.evaluate(el=>el.scrollLeft=0);await p.waitForTimeout(50);
  const wild=p.locator('.current-properties [data-table-wild]').first(),wildBox=await wild.boundingBox();
  await wild.dispatchEvent('pointerdown',{pointerType:'touch',button:0,clientX:wildBox.x+8,clientY:wildBox.y+8});
  await strip.evaluate(el=>el.scrollLeft=80);await p.waitForTimeout(50);
  await wild.dispatchEvent('pointerup',{pointerType:'touch',button:0,clientX:wildBox.x+8,clientY:wildBox.y+8});
  await wild.dispatchEvent('click',{detail:1,clientX:wildBox.x+8,clientY:wildBox.y+8});
  assert.equal(await p.locator('#choice').evaluate(el=>el.open),false,'Scrolling across a wild must not edit its color');
  await strip.evaluate(el=>{el.style.height='60px';el.style.minHeight='60px';el.style.maxHeight='60px';el.style.overflowY='auto';});
  const vertical=await strip.boundingBox();
  await strip.dispatchEvent('pointerdown',{pointerType:'mouse',button:0,clientX:vertical.x+vertical.width-4,clientY:vertical.y+30});await p.waitForTimeout(650);
  await strip.dispatchEvent('click',{detail:2,clientX:vertical.x+vertical.width-4,clientY:vertical.y+30});
  assert.equal(await p.locator('#table-viewer').evaluate(el=>el.open),false,'Vertical scrollbars must not open inspection');
  await p.locator('.current-properties .asset-panel-title').dblclick();await p.locator('#table-viewer[open]').waitFor();await p.locator('#table-view-close').click();
  await p.locator('.current-properties').focus();await p.keyboard.press('Enter');await p.locator('#table-viewer[open]').waitFor();
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),0);await close(p);
 }
});

test('Just Say No and counter-No require overlays with toasts off or filtered',async()=>{
 for(const preferences of [{all:false},{all:true,action:false},{all:true,durationSeconds:1}])for(const computer of [false,true]){
  const p=await open({width:390,height:700},{'muha-deal-toasts-v1':JSON.stringify(preferences)}, {},false);await fixture(p,'counter-counter',2);
  if(computer)await p.evaluate(()=>{const s=window.__dealTest.state;s.players[1].isAI=true;s.players[1].aiDifficulty='easy';window.__dealTest.render();});
  await playFirst(p);await choose(p,'Alex');
  if(!computer){await choose(p,'Ready');await choose(p,'Play Just Say No');}
  const dialog=p.locator('#just-say-no-dialog');await p.locator('#just-say-no-dialog[open]').waitFor();
  assert.equal(await dialog.getAttribute('role'),'alertdialog');assert.match(await dialog.locator('h2').innerText(),/Alex played Just Say No/);
  assert.equal(await dialog.getAttribute('data-response-state'),'blocked');assert.match(await dialog.innerText(),/Chris.*Debt Collector.*Alex/s);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);
  if(preferences.durationSeconds){await p.waitForTimeout(1200);assert.equal(await dialog.isVisible(),true);}
  await dialog.locator('button').click();if(!computer)await choose(p,'Ready');await choose(p,'Play Just Say No');
  await p.locator('#just-say-no-dialog[open]').waitFor();assert.match(await dialog.locator('h2').innerText(),/Chris played Just Say No/);
  assert.equal(await dialog.getAttribute('data-response-state'),'restored');assert.match(await dialog.innerText(),/countered Alex.*Just Say No/);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='no').length),2);
  const r=await dialog.boundingBox();assert.ok(r.y>=0&&r.y+r.height<=700);await shot(p,`just-say-no-${computer?'computer':'human'}`);
  await dialog.press('Escape');if(!computer){await choose(p,'Ready to pay');await choose(p,0);}await idle(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),1);assert.equal(await dialog.isVisible(),false);await conservation(p);await close(p);
 }
});

test('property action prompts say will take and declining a defense produces no Just Say No overlay',async()=>{
 const p=await open(undefined,undefined,{},false);await fixture(p,'sly',2);
 await p.evaluate(()=>{const t=window.__dealTest,s=t.state;const i=s.draw.findIndex(c=>c.action==='no');s.players[1].hand.push(s.draw.splice(i,1)[0]);t.render();});
 await playFirst(p);await choose(p,0);await choose(p,'Ready');
 assert.match(await p.locator('#detail').innerText(),/Chris will take/);assert.doesNotMatch(await p.locator('#detail').innerText(),/would take/);
 await choose(p,'Allow action / stop countering');await idle(p);
 assert.equal(await p.locator('#just-say-no-dialog[open]').count(),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='no').length),0);
 await conservation(p);await close(p);
});

test('a third Just Say No gets its own overlay and blocks the restored action',async()=>{
 const p=await open(undefined,undefined,{},false);await fixture(p,'counter-counter',2);
 await p.evaluate(()=>{const t=window.__dealTest,s=t.state,i=s.draw.findIndex(c=>c.action==='no');s.players[1].hand.push(s.draw.splice(i,1)[0]);t.render();});
 await playFirst(p);await choose(p,'Alex');
 for(let index=0;index<3;index++){
  await choose(p,'Ready');await choose(p,'Play Just Say No');await p.locator('#just-say-no-dialog[open]').waitFor();
  assert.equal(await p.locator('#just-say-no-dialog').getAttribute('data-response-state'),index%2?'restored':'blocked');
  assert.equal(await p.evaluate(()=>window.__dealTest.state.discard.filter(c=>c.action==='no').length),index+1);
  await p.locator('#just-say-no-dialog button').click();
 }
 await idle(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),0);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].bank.length),1);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),2);await conservation(p);await close(p);
});

test('phone opponent summaries and selected-card timer never overlap',async()=>{
 for(const viewport of [{width:320,height:568},{width:420,height:684},{width:430,height:932}]){
  const p=await open(viewport);await fixture(p);await p.locator('.modern-hand-card').first().click();
  await p.waitForFunction(()=>document.querySelector('.current-seat-heading #elapsed-game-time'));
  const issues=await p.evaluate(()=>{
   const issues=[];
   for(const panel of document.querySelectorAll('.opponent')){
    const count=panel.querySelector('.opponent-count').getBoundingClientRect(),bank=panel.querySelector('.opponent-bank-preview').getBoundingClientRect();
    if(bank.top<count.bottom-1)issues.push('bank overlaps hand count');
    if(panel.scrollWidth>panel.clientWidth+1)issues.push('opponent content overflows');
   }
   const timer=document.querySelector('#elapsed-game-time'),r=timer.getBoundingClientRect();
   if(getComputedStyle(timer).position!=='static')issues.push('timer leaves normal flow');
   const preview=document.querySelector('#preview-open');
   if(preview){const c=preview.getBoundingClientRect();if(r.left<c.right&&r.right>c.left&&r.top<c.bottom&&r.bottom>c.top)issues.push('timer overlaps preview');}
   return issues;
  });assert.deepEqual(issues,[],JSON.stringify(viewport));await close(p);
 }
});

test('desktop window resizing keeps timer clear and normal play free of vertical scrolling',async()=>{
 const p=await open({width:1440,height:900});
 for(const size of [{width:1440,height:900},{width:1100,height:650},{width:900,height:600},{width:800,height:500},{width:800,height:450},{width:1280,height:720},{width:1440,height:600}]){
  await p.setViewportSize(size);await fixture(p,'hand',4);
  for(const selected of [null,'property','action','money','wild']){
   if(await p.locator('#deselect').getAttribute('aria-disabled')==='false')await clickTableTool(p,'#deselect');
   if(selected){const id=await p.evaluate(type=>window.__dealTest.state.players[0].hand.find(c=>type==='wild'?c.type==='property'&&c.colors.length>1:c.type===type).id,selected);await p.locator(`[data-card="${id}"]`).click();}
   await p.waitForTimeout(60);
   const geometry=await p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();const timer=rect('#elapsed-game-time'),dots=rect('.plays-dots'),hand=rect('.deal-hand');
    return {overflow:document.body.scrollHeight-document.body.clientHeight,timerBottom:timer.bottom,handTop:hand.top,timerTop:timer.top,dotsBottom:dots.bottom,snap:getComputedStyle(document.querySelector('.cards')).scrollSnapType};
   });
   assert.ok(geometry.overflow<=1,JSON.stringify({size,selected,geometry}));
   assert.ok(geometry.timerTop>=geometry.dotsBottom,JSON.stringify({size,selected,geometry}));
   assert.ok(geometry.timerBottom<=geometry.handTop,JSON.stringify({size,selected,geometry}));
   assert.equal(geometry.snap,'none');
   await p.mouse.move(10,size.height-15);await p.mouse.wheel(0,250);await p.waitForTimeout(40);
   assert.equal(await p.evaluate(()=>document.body.scrollTop),0);
  }
 }

 await shot(p,'desktop-resize');await close(p);
});

test('rent without matching played properties explains rejection and preserves cards and plays',async()=>{
 const p=await open({width:1100,height:650},undefined,{},false);
 for(const anyColor of [false,true]){
  await fixture(p,'rent',2);
  await p.evaluate(anyColor=>{
   const s=window.__dealTest.state;s.players[0].bank.push(...s.players[0].props.splice(0));
   if(anyColor){const i=s.draw.findIndex(c=>c.action==='rent'&&c.colors.length===10);s.draw.push(...s.players[0].hand.splice(0,1,s.draw.splice(i,1)[0]));}
   window.__dealTest.render();
  },anyColor);
  const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
  await p.evaluate(()=>window.__dealTest.run(()=>window.__dealTest.play(window.__dealTest.state.players[0].hand[0],'play')));
  await idle(p);assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
  assert.match(await p.locator('#blocked-play-reason').innerText(),/matching property on the table/);
  await p.locator('#blocked-play button').click();
 }
 await close(p);
});

test('hosted desktop smaller windows keep the table and elapsed badge within the game',async()=>{
 const p=await open({width:1100,height:700});
 await p.goto(origin+'/index.html#monopoly-deal',{waitUntil:'domcontentloaded'});
 await p.frameLocator('#gameFrame').locator('#ready-new').waitFor({timeout:20000});
 const game=p.frames().find(f=>f.url().includes('/games/monopoly-deal/'));
 for(const viewport of [{width:1440,height:900},{width:1100,height:700},{width:900,height:650},{width:800,height:560}]){
  await p.setViewportSize(viewport);await fixture(game,'hand',4);
  for(const selected of [false,true]){
   if(selected)await game.locator('[data-card]').first().click();
   await p.waitForTimeout(60);
   const g=await game.evaluate(()=>({height:innerHeight,body:document.body.scrollHeight,client:document.body.clientHeight,timer:document.querySelector('#elapsed-game-time').getBoundingClientRect().bottom,hand:document.querySelector('.deal-hand').getBoundingClientRect().top}));
   assert.ok(g.body<=g.client+1&&g.timer<=g.hand,JSON.stringify({viewport,selected,g}));
  }
 }
 await close(p);
});

test('the hosted phone guide gives rules and releases a single accessible reading pane',async()=>{
 const p=await open({width:420,height:690});
 await p.goto(origin+'/index.html#monopoly-deal');
 const frame=p.frameLocator('#gameFrame');
 await frame.locator('#ready-new').waitFor();
 await p.locator('#toolbarCollapseButton').click();
 await p.locator('[data-deal-command="guide"]').click();
 const viewer=frame.locator('#table-viewer[open]');
 await viewer.getByRole('heading',{name:'Game guide'}).waitFor();
 const reading=viewer.locator('#table-view-content');
 assert.equal(await viewer.locator('.modern-section-nav,.content-page-nav').count(),0);
 const height=await reading.evaluate(el=>({reading:el.clientHeight,viewport:innerHeight}));
 assert.ok(height.reading>=height.viewport*.72,JSON.stringify(height));
 await viewer.getByText('Jump to a rule',{exact:true}).click();
 await viewer.getByRole('link',{name:'Take your turn',exact:true}).press('Enter');
 assert.equal(await reading.evaluate(el=>document.activeElement.textContent),'Take your turn');
 await viewer.locator('#table-view-category').selectOption({label:'Release notes'});
 assert.equal(await reading.evaluate(el=>el.scrollTop),0);
 assert.equal(await viewer.locator('#table-view-description').isVisible(),false);
 const first=await viewer.locator('.guide-latest li').first().boundingBox();
 const pane=await reading.boundingBox();
 assert.ok(first.y+first.height<=pane.y+pane.height,JSON.stringify({first,pane}));
 await viewer.getByRole('button',{name:'Close',exact:true}).click();
 assert.equal(await viewer.count(),0);
 await close(p);
});

test('current release notes display alphabetical categories and preserve expandable history',async()=>{
 const p=await open({width:1100,height:650});await fixture(p,'hand',2);
 await p.locator('#rules').click();await p.locator('#table-view-category').selectOption({label:'Release notes'});
 const headings=await p.locator('[aria-label="Latest Version"] h4').allTextContents();
 assert.deepEqual(headings,['Gameplay','Interface and accessibility']);
 for(const section of await p.locator('[aria-label="Latest Version"] section').all()){
  const items=await section.locator('li').allTextContents();assert.deepEqual(items,items.slice().sort((a,b)=>a.localeCompare(b)));
 }
 assert.match(await p.locator('[aria-label="Latest Version"]').innerText(),/Dark Blue is now the default table background/);
 assert.match(await p.locator('[aria-label="Latest Version"]').innerText(),/All card previews use the same artwork and proportions as the hand/);
 assert.match(await p.locator('[aria-label="Latest Version"]').innerText(),/Desktop hand scrolling/);
 assert.match(await p.locator('[aria-label="Latest Version"]').innerText(),/Rent is blocked/);
 assert.ok(await p.locator('.guide-rules details').count()>0);
 await p.locator('.guide-rules details').first().locator('summary').click();
 assert.ok(await p.locator('.guide-rules details[open] li').count()>0);
 await close(p);
});

test('mobile scrolling retains the earlier Fixed explanation and the recurring issue awaiting verification',async()=>{
 const p=await open();await fixture(p,'hand',2);
 await p.locator('#rules').click();
 const section=p.locator('.guide-rules section').filter({has:p.getByRole('heading',{name:'Known issues',exact:true})});
 assert.equal(await section.locator('h4').innerText(),'Fixed');
 const paragraphs=await section.locator('p').allTextContents();
 assert.equal(paragraphs.length,3);assert.match(paragraphs[0],/^Awaiting device verification:/);assert.match(paragraphs[1],/^Fixed: Monopoly Deal mobile scrolling/);assert.match(paragraphs[2],/^How it was fixed:/);
 await p.goto(origin+'/index.html');
 await p.locator('suite-help .suite-help-trigger').click();
 await p.locator('suite-help [data-page="known"]').click();
 const known=p.locator('suite-help [data-section="known"]');
 assert.equal(await known.locator('.suite-help-fixed-heading').innerText(),'Fixed');
 assert.equal(await known.locator('h3').first().innerText(),'Monopoly Deal phone layout verification');
 assert.equal(await known.locator('article').count(),2);
 const fixed=await known.locator('article p').allTextContents();
 assert.match(fixed.join(' '),/no longer requires a refresh/);assert.match(fixed.join(' '),/How we fixed it:/);
 await close(p);
});


test('center preview swipes cycle selected cards without opening reading view or changing selection',async()=>{
 const p=await open({width:420,height:742});await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.filter(c=>c.type==='property').map(c=>c.id));
 for(const id of ids)await p.locator(`[data-card="${id}"]`).evaluate(el=>el.click());
 const selected=()=>p.locator('[data-card][aria-pressed=true]').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.card)));
 const before=await p.evaluate(()=>JSON.stringify(window.__dealTest.state));
 for(const dx of [-85,-85,85]){
  const previous=await p.locator('.modern-hand-card.is-active').getAttribute('data-card');
  const face=p.locator('#preview-open');await face.scrollIntoViewIfNeeded();const r=await face.boundingBox();
  await p.mouse.move(r.x+r.width/2,r.y+60);await p.mouse.down();await p.mouse.move(r.x+r.width/2+dx,r.y+60,{steps:8});await p.mouse.up();
  assert.notEqual(await p.locator('.modern-hand-card.is-active').getAttribute('data-card'),previous);
  assert.deepEqual(await selected(),ids);assert.equal(await p.locator('.selected-table-card').count(),0);
 }
 assert.equal(await p.evaluate(()=>JSON.stringify(window.__dealTest.state)),before);
 await p.locator('#preview-open').click();await swipePreview(p,-90);
 assert.deepEqual(await selected(),ids);
 assert.match(await p.locator('#selected-card-help').innerText(),/selected/);
 await p.locator('#preview-close').click();assert.deepEqual(await selected(),ids);
 await close(p);
});


test('touch swipes preserve multiple selections in both center preview and reading view',async t=>{
 if(browser.browserType().name()!=='chromium'){t.skip('Chromium touch injection');return;}
 const p=await open({width:420,height:742},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
 const ids=await p.evaluate(()=>window.__dealTest.state.players[0].hand.filter(c=>c.type==='money').map(c=>c.id));
 for(const id of ids){const card=p.locator(`[data-card="${id}"]`);await card.scrollIntoViewIfNeeded();await card.tap();}
 const session=await p.context().newCDPSession(p);
 for(const expanded of [false,true]){
  if(expanded)await p.locator('#preview-open').tap();
  const face=p.locator(expanded?'.selected-table-card':'#preview-open');await face.scrollIntoViewIfNeeded();const r=await face.boundingBox(),x=r.x+r.width*.8,y=r.y+80;
  const previous=await p.locator('.modern-hand-card.is-active').getAttribute('data-card');
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=6;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-75*i/6,y}]});
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.notEqual(await p.locator('.modern-hand-card.is-active').getAttribute('data-card'),previous);
  assert.deepEqual(await p.locator('[data-card][aria-pressed=true]').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.card))),ids);
  assert.equal(await p.locator('.selected-table-card').count(),expanded?1:0);
  assert.equal(await p.locator('#discard-card .discard-label').innerText(),`Discard (${ids.length})`);
 }
 await p.locator('#preview-close').click();await shot(p,'selected-card-controls');
 await p.locator('#bank-card').click();await idle(p);
 assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].bank.length),1);
 assert.equal(await p.locator('[data-card][aria-pressed=true]').count(),1);
 await session.detach();await conservation(p);await close(p);
});

for(const viewport of [{width:390,height:700},{width:430,height:932},{width:768,height:1024},{width:1440,height:900}])test(`stable action browsing and separate Tools page ${viewport.width}x${viewport.height}`,async()=>{
 const page=await open(viewport,undefined,{hasTouch:viewport.width<800});await fixture(page,'hand',2);
 await page.locator('[data-card]').first().click();
 const geometry=()=>page.evaluate(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {preview:rect('#preview-open'),hand:rect('.deal-hand'),actions:['#flip-card','#bank-card','#play-card','#discard-card','#end'].map(rect),overflow:Math.max(...[document.documentElement,document.body,document.querySelector("main")].map(node=>node.scrollHeight-node.clientHeight))}});
 await page.waitForTimeout(100);const initial=await geometry();
 if(artifacts)await page.screenshot({path:path.join(artifacts,`deal-tools-${viewport.width}.png`)});
 for(let i=0;i<7;i++){
  await page.evaluate(()=>{const node=document.querySelector('#preview-open');node.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));});
  await page.locator('#preview-open').evaluate(async node=>{await Promise.all(node.getAnimations().map(animation=>animation.finished));});
  const current=await geometry();assert.deepEqual(current.preview,initial.preview,'preview stays in place');assert.deepEqual(current.hand,initial.hand,'hand stays in place');assert.deepEqual(current.actions,initial.actions,'actions retain their positions');
 }
 if(viewport.width<600){for(const box of initial.actions)assert.ok(box.height>=48,'larger phone targets '+JSON.stringify(initial));assert.equal(initial.overflow,0,'normal phone table fits '+JSON.stringify(initial));}
 assert.equal(await page.locator('#move').isVisible(),false);
 await page.locator('#table-tools-open').click();assert.equal(await page.locator('#move').isVisible(),true);
 await page.locator('#table-tools-close').click();assert.equal(await page.locator('#move').isVisible(),false);
 await page.locator('#table-tools-open').click();await clickTableTool(page,'#move');assert.equal(await page.locator('#table-tools-dialog').evaluate(node=>node.open),false);assert.equal(await page.locator('#table-viewer').evaluate(node=>node.open),true);
 await close(page);
});

test('saved zero-value and 4M multicolor wilds migrate to 15M in every card location',async()=>{
 const page=await open();await fixture(page,'hand',2);
 for(const previousValue of [0,4])for(const zones of [['hand','draw'],['props','bank'],['discard','draw']]){
  await page.evaluate(({zones,previousValue})=>{const s=window.__dealTest.state,all=[s.draw,s.discard,...s.players.flatMap(p=>[p.hand,p.props,p.bank,p.buildings])],wilds=[];for(const cards of all)for(let i=cards.length-1;i>=0;i--)if(cards[i].type==='property'&&cards[i].colors.length===10)wilds.push(...cards.splice(i,1));zones.forEach((zone,i)=>{wilds[i].value=previousValue;(s[zone]||s.players[0][zone]).push(wilds[i]);});sessionStorage.setItem('muha-deal-session-v1',JSON.stringify({...s,_handView:{visible:true,turnHandoff:false}}));},{zones,previousValue});
  await page.reload();await page.waitForFunction(()=>window.__dealTest?.state);
  const values=await page.evaluate(()=>{const s=window.__dealTest.state;return [s.draw,s.discard,...s.players.flatMap(p=>[p.hand,p.props,p.bank,p.buildings])].flat().filter(c=>c.type==='property'&&c.colors.length===10).map(c=>c.value);});assert.deepEqual(values,[15,15]);await conservation(page);
 }
 await close(page);
});

test('hosted iPhone table keeps larger actions and tools outside normal play flow',async()=>{
 const page=await open({width:420,height:742},undefined,{isMobile:true,hasTouch:true});await page.goto(origin+'/index.html#monopoly-deal',{waitUntil:'domcontentloaded',timeout:30000});await page.frameLocator('#gameFrame').locator('#ready-new').waitFor({timeout:30000});
 const game=page.frames().find(frame=>frame.url().includes('/games/monopoly-deal/'));await fixture(game,'hand',4);await game.locator('[data-card]').first().click();
 const before=await game.locator('.deal-hand').boundingBox();
 for(let i=0;i<7;i++)await game.locator('#preview-open').press('ArrowRight');
 assert.deepEqual(await game.locator('.deal-hand').boundingBox(),before);
 for(const selector of ['#bank-card','#play-card','#end']){
  const size=await game.locator(selector+' .action-disc').boundingBox();assert.equal(size.width,48);assert.equal(size.height,48);
 }
 assert.equal(await game.locator('#move').isVisible(),false);await game.locator('#table-tools-open').click();assert.equal(await game.locator('#move').isVisible(),true);
 await game.locator('#table-tools-close').press('Escape');assert.equal(await game.locator('#move').isVisible(),false);
 await close(page);
});


test('phone selection keeps elapsed time clear of the deck and the hand in view',async()=>{
 for(const hosted of [false,true])for(const viewport of [{width:390,height:667},{width:420,height:667},{width:420,height:684},{width:430,height:740}]){
  const host=await open(viewport,undefined,{isMobile:true,hasTouch:true});let p=host;
  if(hosted){await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(p,'hand',2);
  for(const selected of [null,'money','property','action',null]){
   if(selected){const id=await p.evaluate(type=>window.__dealTest.state.players[0].hand.find(c=>c.type===type).id,selected);await p.locator(`[data-card="${id}"]`).click();}
   else if(await p.locator('#deselect').getAttribute('aria-disabled')==='false')await clickTableTool(p,'#deselect');
   await p.waitForTimeout(80);
   const g=await p.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect(),t=rect('#elapsed-game-time'),d=rect('.draw-deck'),h=rect('.deal-hand .cards');return {overflow:document.body.scrollHeight-document.body.clientHeight,timerParent:document.querySelector('#elapsed-game-time').parentElement.className,timerTop:t.top,deckBottom:d.bottom,handBottom:h.bottom,height:innerHeight};});
   if(selected==='money')await shot(host,`phone-clock-selected-${viewport.width}-${viewport.height}-${hosted?'hosted':'direct'}`);
   assert.equal(g.timerParent,'current-seat-heading');assert.ok(g.timerTop>=g.deckBottom,JSON.stringify(g));assert.ok(g.overflow<=1,JSON.stringify({viewport,selected,g}));assert.ok(g.handBottom<=g.height+1,JSON.stringify({viewport,selected,g}));
  }
  await shot(host,`phone-clock-${viewport.width}-${viewport.height}-${hosted?'hosted':'direct'}`);await close(host);
 }
});

test('reported phone table keeps populated collections in view and hides unselected Discard',async()=>{
 for(const hosted of [false,true])for(const viewport of [{width:390,height:667},{width:420,height:684},{width:430,height:740}]){
  const host=await open(viewport,undefined,{isMobile:true,hasTouch:true});let p=host;
  if(hosted){await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(p,'hand',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const [player,colors]of [[0,['pink','utility']],[1,['orange','pink']]])for(const color of colors){const index=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color===color);s.players[player].props.push(s.draw.splice(index,1)[0]);}window.__dealTest.render();});
  for(const selected of [false,true,false]){
   if(selected)await p.locator('.modern-hand-card').first().click();
   else await p.evaluate(()=>document.querySelector('.modern-hand-card.is-selected')?.click());
   await host.waitForTimeout(80);
   assert.equal(await p.locator('#discard-card').isVisible(),selected);
   const g=await p.evaluate(()=>({overflow:document.body.scrollHeight-document.body.clientHeight,bottom:document.querySelector('.deal-hand .cards').getBoundingClientRect().bottom,height:innerHeight,boxes:[...document.querySelectorAll('.game-topbar,main,.opponents,.opponent-groups,.deal-stage,.current-seat,.current-assets,.current-properties,.own-groups,.deal-hand')].map(el=>({name:el.className,height:el.getBoundingClientRect().height,top:el.getBoundingClientRect().top,rows:getComputedStyle(el).gridTemplateRows,min:getComputedStyle(el).minHeight}))}));
   assert.ok(g.overflow<=1&&g.bottom<=g.height+1,JSON.stringify({viewport,hosted,selected,g}));
  }
  await p.locator('#table-tools-open').click();
  const heading=await p.locator('#table-tools-title').boundingBox(),button=await p.locator('#table-tools-close').boundingBox(),dialog=await p.locator('#table-tools-dialog').boundingBox();
  assert.ok(heading.y>=button.y+button.height);assert.ok(Math.abs(heading.x+heading.width/2-dialog.x-dialog.width/2)<2);
  await close(host);
 }
});

test('elapsed time pauses on inactive window or tab and preserves pauses on reload',async()=>{
 const p=await open();await fixture(p,'hand',2);await p.clock.install();
 const seconds=()=>p.locator('#elapsed-game-time .elapsed-value').innerText();
 await p.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());const active=await seconds();
 await p.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});window.dispatchEvent(new Event('blur'));});await p.clock.runFor(10000);assert.equal(await seconds(),active);
 await p.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true});window.dispatchEvent(new Event('focus'));});await p.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());assert.notEqual(await seconds(),active);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});const hidden=await seconds();
 await p.clock.runFor(15000);assert.equal(await seconds(),hidden);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});
 await p.clock.runFor(1100);await p.evaluate(()=>window.__dealTest.render());const resumed=await seconds();assert.notEqual(resumed,hidden);
 await p.reload();await p.waitForFunction(()=>window.__dealTest);assert.equal(await seconds(),resumed);
 await close(p);
});

test('hosted elapsed timer follows the casino window focus',async()=>{
 const host=await open();await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await fixture(p,'hand',2);await host.clock.install();
 await host.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});window.dispatchEvent(new Event('blur'));});const paused=await p.locator('#elapsed-game-time .elapsed-value').innerText();
 await host.clock.runFor(9000);await p.evaluate(()=>window.__dealTest.render());assert.equal(await p.locator('#elapsed-game-time .elapsed-value').innerText(),paused);
 await host.evaluate(()=>window.dispatchEvent(new Event('focus')));await host.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());assert.notEqual(await p.locator('#elapsed-game-time .elapsed-value').innerText(),paused);
 await close(host);
});


test('turn draws refill a low hand to five in automatic and manual dealing',async()=>{
 for(const automaticDealing of [true,false]){
  const p=await open({width:420,height:684},{'muha-deal-settings-v1':JSON.stringify({automaticDealing})});
  for(const held of [0,1,2,3,4,5]){
   await fixture(p,'hand',2);
   await p.evaluate(held=>{const s=window.__dealTest.state,player=s.players[1];s.draw.push(...player.hand.splice(held));},held);
   await p.evaluate(async()=>{await window.__dealTest.end();window.__dealTest.render();});
   const expected=Math.max(2,5-held);
   assert.deepEqual(await p.evaluate(()=>{const p=window.__dealTest.state.players[1];return [p.hand.length,p.pendingDraw||0];}),automaticDealing?[held+expected,0]:[held,expected]);
   if(!automaticDealing){await p.locator('#reveal').click();for(let i=0;i<expected;i++)await drawOne(p);assert.equal(await p.evaluate(()=>window.__dealTest.state.players[1].hand.length),held+expected);}
   await conservation(p);
  }
  await close(p);
 }
});

test('phone summaries, Pass and deck caption fit their visible boxes',async()=>{
 for(const width of [320,390,420,430]){
  const p=await open({width,height:684},undefined,{isMobile:true,hasTouch:true});await fixture(p,'hand',2);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const color of ['lightblue','red','railroad']){const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color===color);s.players[1].props.push(s.draw.splice(i,1)[0]);}const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color==='pink');s.players[0].props.push(s.draw.splice(i,1)[0]);window.__dealTest.render();});
  for(const selected of [false,true]){
   if(selected)await p.locator('.modern-hand-card').first().click();
   const g=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),o=r('.opponents'),seat=r('.opponent'),stage=r('.deal-stage'),end=r('#end'),label=r('.deck-label'),deck=r('.deck-icon');return {opponentFits:seat.top>=o.top-1&&seat.bottom<=o.bottom+1,passFits:end.right<=stage.right+1&&document.querySelector('#end').scrollWidth<=end.width+1,deckCentered:Math.abs(label.left+label.width/2-deck.left-deck.width/2)<1,overflow:document.body.scrollHeight-document.body.clientHeight};});
   assert.ok(g.opponentFits&&g.passFits&&g.deckCentered,JSON.stringify({width,selected,g}));
   const bounds=await p.evaluate(()=>{
    const opponent=document.querySelector('.opponent'),style=getComputedStyle(opponent);
    const cards=[...document.querySelectorAll('.current-properties .public-mini,.opponent .public-mini')];
    const labels=[...document.querySelectorAll('.round-action')].filter(e=>e.offsetHeight).map(e=>{const t=e.lastElementChild,r=t.getBoundingClientRect(),b=e.getBoundingClientRect();return r.right<=b.right+1&&r.left>=b.left-1&&t.scrollWidth<=t.clientWidth+1&&t.scrollHeight<=t.clientHeight+1});
    return {white:style.borderBottomColor==='rgb(255, 255, 255)'&&parseFloat(style.borderBottomWidth)>=2,compact:cards.length>=3&&cards.every(e=>Math.abs(e.getBoundingClientRect().width-28)<1),labels:labels.every(Boolean),labelBoxes:[...document.querySelectorAll('.round-action')].filter(e=>e.offsetHeight).map(e=>({text:e.innerText,w:e.clientWidth,labelW:e.lastElementChild.clientWidth,scrollW:e.lastElementChild.scrollWidth,h:e.lastElementChild.clientHeight,scrollH:e.lastElementChild.scrollHeight})),badges:document.querySelectorAll('.rent-number-badge').length,old:document.querySelectorAll('.tiny-property').length};
   });
   assert.ok(bounds.white&&bounds.compact&&bounds.labels&&bounds.badges>0&&bounds.old===0,JSON.stringify({width,selected,bounds}));
  }
  await shot(p,`phone-boxes-${width}`);
  assert.ok(await p.evaluate(()=>document.body.scrollHeight<=document.body.clientHeight+1),'Phone table fits without page scrolling');
  assert.ok(await p.locator('.deal-hand .cards').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1));
  await shot(p,`phone-boxes-${width}-hand`);await close(p);
 }
});

test('Pass Go refills a low hand to five with automatic or one-at-a-time manual draws',async()=>{
 for(const automaticDealing of [true,false]){
  const p=await open({width:420,height:684},{'muha-deal-settings-v1':JSON.stringify({automaticDealing})});await fixture(p,'hand',2);
  await p.evaluate(()=>{const s=window.__dealTest.state,player=s.players[0];s.draw.push(...player.hand.filter(c=>c.action!=='pass'));player.hand=player.hand.filter(c=>c.action==='pass');window.__dealTest.render();});
  await p.locator('.modern-hand-card').click();await p.locator('#play-card').click();await idle(p);
  assert.deepEqual(await p.evaluate(()=>{const player=window.__dealTest.state.players[0];return [player.hand.length,player.pendingDraw||0];}),automaticDealing?[5,0]:[0,5]);
  if(!automaticDealing)for(let i=0;i<5;i++)await drawOne(p);
  assert.equal(await p.evaluate(()=>window.__dealTest.state.players[0].hand.length),5);assert.equal(await p.evaluate(()=>window.__dealTest.state.plays),1);await conservation(p);await close(p);
 }
});


test('hosted timer keeps counting when focus enters the game and recovers on interaction',async()=>{
 const host=await open();await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();
 const p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));await fixture(p,'hand',2);await host.clock.install();
 await host.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true});window.dispatchEvent(new Event('focus'));});
 const value=()=>p.locator('#elapsed-game-time .elapsed-value').innerText();
 const before=await value();
 await p.locator('.modern-hand-card').first().click();
 await host.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await host.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());assert.notEqual(await value(),before);
 await host.evaluate(()=>{Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>false});window.dispatchEvent(new Event('blur'));});
 const paused=await value();await host.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());assert.equal(await value(),paused);
 await p.locator('.modern-hand-card').first().click();await host.clock.runFor(2100);await p.evaluate(()=>window.__dealTest.render());assert.notEqual(await value(),paused);
 await close(host);
});

test('phone preview is vertically centered and the deck stays fixed through selection',async()=>{
 for(const hosted of [false,true])for(const viewport of [{width:390,height:667},{width:420,height:684},{width:430,height:740}]){
  const host=await open(viewport,undefined,{isMobile:true,hasTouch:true});let p=host;
  if(hosted){await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await fixture(p,'hand',2);
  const geometry=()=>p.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,bottom:b.bottom}};return {deck:r('.deck-icon'),stage:r('.deal-stage'),preview:document.querySelector('#preview-open')?r('#preview-open'):null,overflow:document.body.scrollHeight-document.body.clientHeight};});
  const initial=await geometry();
  for(const type of ['property','money','action',null]){
   if(type){const id=await p.evaluate(type=>window.__dealTest.state.players[0].hand.find(c=>c.type===type).id,type);await p.locator(`[data-card="${id}"]`).click();}
   else await clickTableTool(p,'#deselect');
   await host.waitForTimeout(80);const g=await geometry();
   assert.ok(Math.abs(g.deck.x-initial.deck.x)<1&&Math.abs(g.deck.y-initial.deck.y)<1,JSON.stringify({viewport,hosted,type,initial,g}));
   if(type)assert.ok(Math.abs(g.preview.y+g.preview.height/2-g.stage.y-g.stage.height/2)<1&&g.preview.y>=g.stage.y+6,JSON.stringify(g));
   assert.ok(g.overflow<=1,JSON.stringify({viewport,hosted,type,g}));
  }
  await shot(host,`stable-deck-${viewport.width}-${hosted?'hosted':'direct'}`);await close(host);
 }
});

test('populated tables fit short phones, landscape and the narrow tablet breakpoint',async()=>{
 for(const viewport of [{width:320,height:568},{width:360,height:640},{width:601,height:800},{width:844,height:390},{width:932,height:430},{width:800,height:500}])for(const count of [2,4])for(const hosted of [false,true]){
  const host=await open(viewport,undefined,{isMobile:true,hasTouch:true});let p=host;
  if(hosted){await host.goto(origin+'/index.html#monopoly-deal');await host.frameLocator('#gameFrame').locator('#ready-new').waitFor();p=host.frames().find(f=>f.url().includes('/games/monopoly-deal/'));}
  await p.waitForFunction(()=>document.readyState==='complete'&&[...document.querySelectorAll('link[rel=stylesheet]')].every(link=>link.sheet));
  await fixture(p,'hand',count);
  await p.evaluate(()=>{const s=window.__dealTest.state;for(const player of [0,1])for(const color of ['pink','utility']){const i=s.draw.findIndex(c=>c.type==='property'&&c.colors.length===1&&c.color===color);if(i>=0)s.players[player].props.push(s.draw.splice(i,1)[0]);}window.__dealTest.render();});
  for(const selected of [false,true,false]){
   if(selected)await p.locator('.modern-hand-card').first().click();
   else await p.evaluate(()=>document.querySelector('.modern-hand-card.is-selected')?.click());
   await host.waitForTimeout(60);
   const g=await p.evaluate(()=>{document.body.scrollTop=0;window.scrollTo(0,0);return {overflowY:document.body.scrollHeight-document.body.clientHeight,overflowX:document.body.scrollWidth-innerWidth,handBottom:document.querySelector('.deal-hand .cards').getBoundingClientRect().bottom,height:innerHeight,names:[...document.querySelectorAll('.opponent h3')].map(e=>({width:e.clientWidth,scrollWidth:e.scrollWidth})),labels:[...document.querySelectorAll('.round-action')].filter(e=>e.offsetHeight).map(e=>({text:e.innerText,width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight}))};});
   assert.ok(g.overflowY<=1&&g.overflowX<=1&&g.handBottom<=g.height+1,JSON.stringify({viewport,count,hosted,selected,g}));
   assert.ok(g.names.every(e=>e.width>0&&e.scrollWidth<=e.width+1),JSON.stringify(g));
   assert.ok(g.labels.every(e=>e.scrollWidth<=e.width+1&&e.scrollHeight<=e.height+1),JSON.stringify(g));
   if(selected)await shot(host,`edge-table-${viewport.width}-${viewport.height}-${count}-${hosted?'hosted':'direct'}`);
  }
  await close(host);
 }
});
