const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,mkdir}=require('node:fs/promises');
const path=require('node:path');
const {webkit,chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const games=['neon-slots','big-money-deluxe','pretty-penny','treasurepots'];
const screens=[{width:320,height:568},{width:390,height:664},{width:420,height:712},{width:420,height:912},{width:844,height:390},{width:768,height:1024},{width:1024,height:768},{width:1440,height:900}];
let server,browser,origin;
before(async()=>{
 server=createServer(async(req,res)=>{try{let f=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(new URL(req.url,'http://local').pathname.endsWith('/'))f=path.join(f,'index.html');if(!f.startsWith(root+path.sep))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(f)]||'application/octet-stream');res.end(await readFile(f))}catch{res.writeHead(404);res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin=`http://127.0.0.1:${server.address().port}`;
 browser=process.env.SLOT_QA_BROWSER==='chromium'?await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}):await webkit.launch();
 if(process.env.SLOT_QA_ARTIFACTS)await mkdir(process.env.SLOT_QA_ARTIFACTS,{recursive:true});
});
after(async()=>{await browser?.close();await new Promise(r=>server?.close(r))});
async function checkWidth(target,selector){
 const issues=await target.locator(selector).evaluateAll(elements=>elements.filter(el=>el.getClientRects().length).flatMap(el=>{const r=el.getBoundingClientRect();return r.left<-.5||r.right>innerWidth+.5?[`${el.id||el.className}: ${r.left}…${r.right} / ${innerWidth}`]:[]}));
 assert.deepEqual(issues,[],'All controls stay within viewport');
}
async function panel(target,selector){
 const el=target.locator(selector);await el.waitFor();
 await el.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
 const g=await el.evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:innerWidth,h:innerHeight,client:el.clientWidth,scroll:el.scrollWidth}});
 assert.ok(g.left>=-.5&&g.right<=g.w+.5&&g.top>=-.5&&g.bottom<=g.h+.5,JSON.stringify(g));
 assert.ok(g.scroll<=g.client+1,`No horizontal dialog scrolling: ${JSON.stringify(g)}`);
 await checkWidth(target,`${selector} button,${selector} input,${selector} select`);
}
for(const game of games)for(const viewport of screens)test(`${game} ${viewport.width}×${viewport.height}: play, every settings page, info and Buy Bonus`,async()=>{
 const context=await browser.newContext({viewport,hasTouch:viewport.width<1100,isMobile:viewport.width<1100});const p=await context.newPage();p.setDefaultTimeout(5000);p.setDefaultNavigationTimeout(15000);
 try{
 await p.goto(`${origin}/games/${game}/index.html`);await p.locator('.settings-page-jump option').first().waitFor({state:'attached'});
 await checkWidth(p,'.hud button,.hud input,.hud select,.jackpot-pill,.pot');
 if(game==='big-money-deluxe'&&viewport.width<=520&&viewport.height>viewport.width){
  const jackpotLayout=await p.locator('.jackpot-pills').evaluate(el=>({columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,pills:[...el.children].map(pill=>{const box=pill.getBoundingClientRect();return [...pill.children].every(child=>{const text=child.getBoundingClientRect();return text.left>=box.left&&text.right<=box.right})})}));
  assert.equal(jackpotLayout.columns,2,'Narrow portrait jackpot amounts use two readable columns');
  assert.ok(jackpotLayout.pills.every(Boolean),JSON.stringify(jackpotLayout));
 }
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal page overflow');
 if(viewport.width===844){const cropped=await p.locator('.reels .symbol-art').evaluateAll(es=>es.filter(e=>{const s=getComputedStyle(e,'::before');return s.content!=='none'&&s.content!=='normal'&&parseFloat(s.fontSize)>e.clientHeight+1}).map(e=>({height:e.clientHeight,font:getComputedStyle(e,'::before').fontSize})));assert.deepEqual(cropped,[],'Landscape symbols fit their cells')}

 if(viewport.width===420||viewport.width===844)assert.ok(await p.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'iPhone Air and landscape default play fit without page scrolling');
 const buttons=await p.locator('.bet-preset').evaluateAll(es=>es.map(e=>{const r=document.createRange();r.selectNodeContents(e);return {w:e.clientWidth,sw:r.getBoundingClientRect().width}}));
 assert.ok(buttons.every(g=>g.sw<=g.w+1),JSON.stringify(buttons));
 if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-${viewport.width}x${viewport.height}-play.png`),fullPage:true});
 if(await p.locator('.slot-phone-open').isVisible())await p.locator('.slot-phone-open').click();
 await p.locator('#denom').selectOption('10.00');
 const largeBets=await p.locator('.bet-preset').evaluateAll(es=>es.map(e=>{const r=document.createRange();r.selectNodeContents(e);return {w:e.clientWidth,text:r.getBoundingClientRect().width}}));
 assert.ok(largeBets.every(g=>g.text<=g.w+1),`High-denomination bets fit: ${JSON.stringify(largeBets)}`);
 await p.locator('#denom').selectOption('0.01');
 if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-${viewport.width}x${viewport.height}.png`),fullPage:true});
 await p.locator('#settingsButton').click();
 const count=await p.locator('.settings-page-jump option').count();
 for(let i=0;i<count;i++){
  await p.locator('.settings-page-jump').selectOption(String(i));await panel(p,'.settings-panel');
  for(const selector of ['.settings-close','.settings-prev','.settings-next']){
   const g=await p.locator(selector).evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);return {text:range.getBoundingClientRect().width,width:el.clientWidth}});
   assert.ok(g.text<=g.width+1,`${selector} label fits ${JSON.stringify(g)}`);
  }
  const last=p.locator('.settings-stage input:visible,.settings-stage select:visible').last();if(await last.count())await last.scrollIntoViewIfNeeded();
 }
 await p.locator('.settings-close').click();
 await p.locator('#payInfo').evaluate(el=>el.click());await panel(p,'#previewOverlay > .overlay-panel');
 for(let i=1;i<await p.locator('#previewOverlay [data-info-page]').count();i++){await p.locator('#overlayNext').click();await panel(p,'#previewOverlay > .overlay-panel')}
 await p.locator('#previewOverlayClose').click();
 if(await p.locator('.slot-phone-open').isVisible())await p.locator('.slot-phone-open').click();
 if(await p.locator('#buyBonus').isVisible()){await p.locator('#buyBonus').click();await panel(p,'#buyBonusOverlay > .overlay-panel');await p.locator('#buyBonusConfirm').scrollIntoViewIfNeeded();await p.locator('[data-close="buyBonusOverlay"]').click()}
 }finally{await context.close()}
});
for(const game of games)test(`${game}: hosted iPhone Air with expanded/collapsed toolbar and directory URL`,async()=>{
 const p=await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});
 try{await p.goto(`${origin}/index.html#${game}`);await p.locator('#gameLoadState').waitFor({state:'hidden'});const f=p.frameLocator('#gameFrame');await f.locator('#settingsButton').waitFor({state:'attached'});
 for(let i=0;i<2;i++){if(await p.locator('#toolbarCollapseButton').getAttribute('aria-expanded')==='false')assert.ok(await f.locator('html').evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'Collapsed hosted play has no residual scroll');await checkWidth(f,'.hud button,.hud input,.hud select');if(await f.locator('.slot-phone-open').isVisible())await f.locator('.slot-phone-open').click();await f.locator('#settingsButton').click();await panel(f,'.settings-panel');await f.locator('.settings-close').click();await p.locator('#toolbarCollapseButton').click()}
 await p.goto(`${origin}/games/${game}/`);assert.ok(await p.locator('body').evaluate((el,g)=>el.classList.contains(`slot-game-${g}`),game));
 }finally{await p.close()}
});
for(const game of games)for(const viewport of [screens[0],screens[2],screens[4]])test(`${game} ${viewport.width}×${viewport.height}: feature dialogs`,async()=>{
 const p=await browser.newPage({viewport,isMobile:true,hasTouch:true});p.setDefaultTimeout(5000);p.setDefaultNavigationTimeout(15000);
 try{
 for(const kind of ['diamonds','match','pointers','wheel','win','lucky','lastChance']){
  await p.goto(`${origin}/games/${game}/index.html`);
  await p.locator('.settings-page-jump option').first().waitFor({state:'attached'});
  await p.evaluate(kind=>{
   if(kind==='diamonds')void window.slotExperience.playDiamondCollector(.5);
   if(kind==='match')void playMatchAndWinBonus(.5);
   if(kind==='pointers')void window.slotExperience.pickWheelPointerCount();
   if(kind==='wheel'){window.slotExperience.pickWheelPointerCount=()=>Promise.resolve(1);void playWheelBonusGame(.5)}
   if(kind==='win')void window.slotExperience.showFeatureWin({title:'Multiple Feature Wins',entries:Array.from({length:10},(_,i)=>({label:`Bonus award ${i+1}`,amountUSD:2500+i}))});
   // Existing shortage screens are shown with deterministic layout fixtures.
   if(kind==='lucky'||kind==='lastChance')document.getElementById(kind==='lucky'?'luckyWheelOverlay':'lastChanceOverlay').hidden=false;
  },kind);
  const selector={diamonds:'.diamond-collector-panel',match:'.match-win-dialog',pointers:'.wheel-pointer-pick-panel',wheel:'.feature-overlay:not([hidden]) > .feature-dialog',win:'.feature-win-panel',lucky:'#luckyWheelOverlay > .overlay-panel',lastChance:'#lastChanceOverlay > .overlay-panel'}[kind];
  await panel(p,selector);
  const last=p.locator(`${selector} button:visible`).last();if(await last.count())await last.scrollIntoViewIfNeeded();
  if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-${viewport.width}-${kind}.png`)});
 }
 }finally{await p.close()}
});
test('slot release versions match current labels and preserve November 2 history',async()=>{
 const launcher=await readFile(path.join(root,'launcher.js'),'utf8');
 const about=await readFile(path.join(root,'about.html'),'utf8');
 const releases=await readFile(path.join(root,'release-notes.html'),'utf8');
 const version="1.5.0",previous="1.3.1";
 for(const [game,anchor]of [['big-money-deluxe','big-money'],['neon-slots','neon'],['pretty-penny','pretty-penny'],['treasurepots','treasurepots']]){
  const html=await readFile(path.join(root,'games',game,'index.html'),'utf8');
  const section=about.split(`<article id="${anchor}"`)[1].split('</article>')[0];
  const gameEntry=launcher.split(new RegExp(`^  "?${game}"?: \\{`, "m"))[1]?.split("\n  },")[0];
  assert.ok(gameEntry?.includes(`version: "v${version}"`),game);
  assert.ok(html.includes(`name="game-version" content="${version}"`));
  assert.ok(html.includes(`v${version} · TBD`));
  assert.ok(section.includes(`<b>v${version}</b>`));
  assert.equal(section.split(`v${previous} · 2026-11-02`).length-1,1);
  assert.equal(section.split(`v${version} · TBD`).length-1,1);
  assert.equal(section.split("v1.4.0 · TBD").length-1,1);
  for(const note of ['Main game screens:','Landscape screens:','Desktop screens:','Settings, all pages:','Info, payout, and Buy Bonus screens:'])assert.ok(section.includes(note),`${game}: ${note}`);
  if(game==='pretty-penny'||game==='treasurepots')assert.ok(section.includes('Feature meters:'));
  assert.ok(releases.includes(`${game==='treasurepots'?'Treasurepots':game==='neon-slots'?'Neon Slots':game==='pretty-penny'?'Pretty Penny':'Big Money Deluxe'} v${version}</h2>`));
 }
});

for(const game of games)test(`${game}: phone controls sheet preserves wager, pins, spin and desktop controls`,async()=>{
 const p=await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});p.setDefaultTimeout(5000);p.setDefaultNavigationTimeout(15000);
 try{
 await p.goto(`${origin}/games/${game}/`);await p.locator('.slot-phone-open').waitFor();
 assert.equal(await p.locator('.hud').isVisible(),false,'Secondary controls stay out of play');
 assert.equal(await p.locator('#spin').isVisible(),true);
 const reels=await p.locator('.reels').boundingBox();assert.ok(reels.height>=240,JSON.stringify(reels));
 const spin=await p.locator('#spin').boundingBox();assert.ok(spin.height>=56&&spin.y+spin.height<=712,JSON.stringify(spin));
 assert.ok((await p.locator('[data-phone-balance]').innerText()).length>0);
 await p.locator('.slot-phone-open').click();await panel(p,'.slot-phone-sheet');
 const statTypography=await p.locator('.slot-phone-sheet .stat:visible').evaluateAll(rows=>rows.map(row=>({
  label:parseFloat(getComputedStyle(row.querySelector('.muted')).fontSize),
  value:parseFloat(getComputedStyle(row.querySelector('b')).fontSize),
 })));
 assert.ok(statTypography.length>1 && statTypography.every(({label,value})=>label>=20&&value>=23),JSON.stringify(statTypography));
 await p.locator('.bet-preset').nth(1).click();
 assert.equal(await p.locator('[data-phone-bet]').innerText(),await p.locator('#totalBet').innerText());
 await p.locator('#settingsButton').click();assert.equal(await p.locator('.slot-phone-sheet').isVisible(),false);
 await p.locator('.settings-page-jump').selectOption({label:'Regular Win Odds'});await p.locator('.settings-pin-toggle').check();
 await p.locator('.settings-close').click();assert.equal(await p.locator('#winOdds').isVisible(),false);
 await p.locator('.slot-phone-open').click();assert.equal(await p.locator('#winOdds').isVisible(),true);
 await p.locator('.slot-phone-info').click();await panel(p,'#previewOverlay > .overlay-panel');
 await p.locator('#previewOverlayClose').click();
 await p.locator('.slot-phone-open').click();await p.keyboard.press('Escape');assert.equal(await p.locator('.slot-phone-sheet').isVisible(),false);
 await p.locator('.slot-phone-open').click();
 await p.evaluate(()=>document.body.classList.add('overlay-open'));await p.locator('.slot-phone-sheet').waitFor({state:'hidden'});
 await p.evaluate(()=>document.body.classList.remove('overlay-open'));
 await p.locator('#spin').click();await p.waitForTimeout(100);assert.equal(await p.locator('.slot-phone-sheet').isVisible(),false);
 await p.setViewportSize({width:1440,height:900});await p.locator('.slot-phone-open').waitFor({state:'hidden'});
 assert.equal(await p.locator('.hud #spin').count(),1);assert.equal(await p.locator('.hud #settingsButton').isVisible(),true);
 await p.setViewportSize({width:420,height:712});await p.locator('.slot-phone-open').waitFor();
 assert.equal(await p.locator('#spin').count(),1);assert.equal(await p.locator('#settingsButton').count(),1);
 }finally{await p.close()}
});

test('Neon Slots on a hosted phone keeps Controls full-screen and the complete winning message readable',async()=>{
 const p=await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});
 try{
  await p.goto(`${origin}/index.html#neon-slots`);
  const frame=p.frameLocator('#gameFrame');
  await frame.locator('.slot-phone-open').click();
  const sheet=frame.locator('.slot-phone-sheet[open]');
  const panel=await sheet.evaluate(el=>{
   const rect=el.getBoundingClientRect();
   return {x:rect.x,y:rect.y,w:rect.width,h:rect.height,viewportWidth:innerWidth,viewportHeight:innerHeight};
  });
  assert.deepEqual(panel,{x:0,y:0,w:panel.viewportWidth,h:panel.viewportHeight,viewportWidth:panel.viewportWidth,viewportHeight:panel.viewportHeight});
  await frame.locator('#settingsButton').click();
  await frame.locator('.settings-page-jump').selectOption({label:'Hot Reels'});
  const settings=await frame.locator('#hotReelsSettings .overlay-note').evaluate(el=>({align:getComputedStyle(el).textAlign,pad:parseFloat(getComputedStyle(el).paddingInlineStart)}));
  assert.equal(settings.align,'center');assert.ok(settings.pad>=12,JSON.stringify(settings));
  await frame.locator('.settings-close').click();
  const geometry=await frame.locator('#message').evaluate(message=>{
   message.textContent=Array.from({length:14},(_,index)=>'Line '+(index+1)+' · 20.00 cr').join(' · ');
   const cell=document.querySelector('.reels .cell');
   cell.classList.add('win');
   const art=cell.querySelector('.icon-container'),style=getComputedStyle(art);
   const tile=cell.getBoundingClientRect(),icon=art.getBoundingClientRect();
   const lines=document.createRange();
   lines.selectNodeContents(message);
   const text=lines.getBoundingClientRect(),box=message.getBoundingClientRect();
   return {top:style.borderTopLeftRadius,bottom:style.borderBottomLeftRadius,outline:style.outlineOffset,iconFits:icon.top>=tile.top&&icon.bottom<=tile.bottom+1,above:text.top-box.top,below:box.bottom-text.bottom,outer:getComputedStyle(message.parentElement).overflowY};
  });
  assert.equal(geometry.top,'0px');assert.equal(geometry.bottom,'3px');assert.equal(geometry.outline,'-4px');
  assert.ok(geometry.iconFits,JSON.stringify(geometry));
  assert.ok(geometry.above>=5&&geometry.below>=5,JSON.stringify(geometry));
  assert.equal(geometry.outer,'auto');
 }finally{await p.close()}
});

for(const game of games)test(`${game}: phone chip values and captions remain readable`,async()=>{
 const p=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 try{
 await p.goto(`${origin}/games/${game}/`);await p.locator('.slot-phone-open').waitFor();
 if(game==='big-money-deluxe'){
  const blankDisplay=await p.locator('#message').evaluate(el=>getComputedStyle(el).display);
  assert.equal(blankDisplay,'none','Empty result message has no visible box');
 }
 await p.evaluate(game=>{
  const examples=[{jackpot:'GRAND',value:10000},{jackpot:'MINI',value:10}];
  if(game==='big-money-deluxe')examples.push('25 cr','10000 cr');
  if(game==='pretty-penny'||game==='treasurepots')examples.push({kind:'link',value:5,meterIndex:0},{kind:'link',anchor:true,orphan:true},{kind:'gem',value:25});
  const cells=[...document.querySelectorAll('.reels .cell')];examples.forEach((symbol,i)=>cells[i].replaceWith(createCell(symbol)));
 },game);
 const chips=await p.locator('.reels :is(.money-chip,.jackpot-chip,.link-chip,.hold-gem)').evaluateAll(es=>es.map(el=>({text:el.textContent,width:el.clientWidth,scrollWidth:el.scrollWidth,height:el.clientHeight,scrollHeight:el.scrollHeight,font:parseFloat(getComputedStyle(el.querySelector('strong')||el).fontSize)})));
 if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-phone-chips.png`)});
 assert.ok(chips.every(c=>c.font>=(game==='big-money-deluxe'?10:12)&&c.scrollWidth<=c.width+1&&c.scrollHeight<=c.height+1),JSON.stringify(chips));
 if(game==='big-money-deluxe'){
  const circles=await p.locator('.reels .money-chip').evaluateAll(es=>es.map(el=>({width:el.offsetWidth,height:el.offsetHeight})));
  assert.ok(circles.every(c=>Math.abs(c.width-c.height)<=1),JSON.stringify(circles));
  const chipsFit=await p.locator('.reels .money-chip').evaluateAll(es=>es.every(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
  assert.ok(chipsFit,'Phone chip captions fit their circles');
 }
 const full=await p.locator('.jackpot-chip > span').first().getAttribute('title');assert.ok(full);
 await p.setViewportSize({width:1440,height:900});await p.locator('.slot-phone-open').waitFor({state:'hidden'});
 assert.equal(await p.locator('.jackpot-chip > span').first().innerText(),full);
 if(game==='big-money-deluxe'){
  const chips=await p.locator('.reels .money-chip').evaluateAll(es=>es.map(el=>({width:el.offsetWidth,height:el.offsetHeight})));
  assert.ok(chips.every(chip=>chip.width>chip.height*2),JSON.stringify(chips));
  const chipsFit=await p.locator('.reels .money-chip').evaluateAll(es=>es.map(el=>({text:el.textContent,width:el.clientWidth,scrollWidth:el.scrollWidth,height:el.clientHeight,scrollHeight:el.scrollHeight,font:getComputedStyle(el).fontSize})));
  assert.ok(chipsFit.every(chip=>chip.scrollWidth<=chip.width+1&&chip.scrollHeight<=chip.height+1),JSON.stringify(chipsFit));
  const reelRow=await p.locator('.reels .cell').first().evaluate(el=>el.offsetHeight);
  assert.ok(reelRow>=50,'Desktop reel squares stay at least as tall as the phone reel squares');
  const idleTiles=await p.locator('.reels .cell:not(.win)').evaluateAll(es=>es.map(el=>{const style=getComputedStyle(el);return {border:style.borderTopColor,background:style.backgroundColor,shadow:style.boxShadow}}));
  assert.ok(idleTiles.every(tile=>(tile.border==='rgba(0, 0, 0, 0)'||tile.border==='transparent')&&(tile.background==='rgba(0, 0, 0, 0)'||tile.background==='transparent')&&tile.shadow==='none'),JSON.stringify(idleTiles));
  const idleRims=await p.locator('.reels .cell:not(.win) > .money-chip').evaluateAll(es=>es.map(el=>{const ring=getComputedStyle(el,'::before');return {display:ring.display,style:ring.borderTopStyle}}));
  assert.ok(idleRims.every(ring=>ring.display==='block'&&ring.style==='dashed'),JSON.stringify(idleRims));
  await p.locator('.reels .cell').first().evaluate(cell=>cell.classList.add('win'));
  const winningCircle=await p.locator('.reels .cell.win > .money-chip').first().evaluate(el=>{const ring=getComputedStyle(el,'::before');return {width:el.offsetWidth,height:el.offsetHeight,ringDisplay:ring.display,ringRadius:ring.borderRadius,ringStyle:ring.borderTopStyle}});
  assert.ok(Math.abs(winningCircle.width-winningCircle.height)<=1&&winningCircle.ringDisplay==='block'&&winningCircle.ringRadius==='50%'&&winningCircle.ringStyle==='dashed',JSON.stringify(winningCircle));
  if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,'big-money-deluxe-desktop-chips.png')});
 }
 }finally{await p.close()}
});

for(const viewport of [{width:320,height:568},{width:390,height:844}])test(`big-money-deluxe ${viewport.width}×${viewport.height}: win banner remains steady and readable`,async()=>{
 const p=await browser.newPage({viewport,isMobile:true,hasTouch:true});
 try{
  await p.goto(`${origin}/games/big-money-deluxe/`);await p.locator('#message').waitFor({state:'attached'});
  const geometry=await p.evaluate(async()=>{
   const message=document.querySelector('#message');
   message.dataset.outcome='big';message.dataset.outcomeLabel='Big Win';message.classList.add('has-win-breakdown');
   message.innerHTML='<span class="win-result-primary">$2,500.00</span><span class="win-result-details">Line wins · Bonus · Jackpot</span>';
   const size=()=>{const rect=message.getBoundingClientRect();return {width:rect.width,height:rect.height}};
   await new Promise(requestAnimationFrame);const start=size();
   await new Promise(resolve=>setTimeout(resolve,80));const middle=size();
   await new Promise(resolve=>setTimeout(resolve,240));
   const end=size(),children=[...message.children].map(element=>{const rect=element.getBoundingClientRect(),box=message.getBoundingClientRect();return rect.top>=box.top&&rect.bottom<=box.bottom});
   return {start,middle,end,scrollHeight:message.scrollHeight,clientHeight:message.clientHeight,children};
  });
  assert.ok(Math.abs(geometry.start.width-geometry.middle.width)<1&&Math.abs(geometry.start.height-geometry.middle.height)<1,JSON.stringify(geometry));
  assert.ok(Math.abs(geometry.end.width-geometry.middle.width)<1&&Math.abs(geometry.end.height-geometry.middle.height)<1,JSON.stringify(geometry));
  assert.ok(geometry.scrollHeight<=geometry.clientHeight+1&&geometry.children.every(Boolean),JSON.stringify(geometry));
 }finally{await p.close()}
});

for(const game of games)test(`${game}: Controls has matching actions, an isolated header, and durable spin history`,async()=>{
 const p=await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});p.setDefaultTimeout(10000);
 try{
 await p.goto(`${origin}/games/${game}/`);await p.locator('.slot-phone-open').click();
 const buttons=p.locator('.slot-phone-sheet .right > button:visible');
 const labels=await buttons.allTextContents();assert.equal(labels.at(-1),'Buy Bonus',JSON.stringify(labels));
 const fonts=await buttons.evaluateAll(es=>es.map(e=>getComputedStyle(e).fontSize));assert.ok(fonts.every(size=>size===fonts[0]),JSON.stringify(fonts));
 await p.locator('.slot-phone-sheet-content').evaluate(el=>el.scrollTop=el.scrollHeight);
 const geometry=await p.locator('.slot-phone-sheet').evaluate(el=>({heading:el.querySelector('.slot-phone-sheet-heading').getBoundingClientRect().bottom,content:el.querySelector('.slot-phone-sheet-content').getBoundingClientRect().top}));assert.ok(geometry.content>=geometry.heading,JSON.stringify(geometry));
 await p.locator('.slot-history-button').click();await panel(p,'#slot-history-dialog');assert.match(await p.locator('#slot-history-list').innerText(),/No completed spins/);await p.locator('.slot-history-close').click();
 await p.evaluate(async()=>{
  window.slotExperience.showFeatureWin=async()=>{};
  for(const id of ['freeSpinsOdds','bonusGameOdds'])document.getElementById(id).value='0';
  const original=Math.random;Math.random=()=>.999999;
  try{await doSpin({instant:true});}finally{Math.random=original;}
 });
 await p.locator('.slot-phone-open').click();await p.locator('.slot-history-button').click();assert.equal(await p.locator('#slot-history-list article').count(),1);
 assert.match(await p.locator('#slot-history-list').innerText(),/Wager.*Award.*Net.*Balance/);await p.locator('.slot-history-close').click();
 await p.evaluate(async()=>{
  freeSpinsRemaining=1;freeSpinWagerConfig=getWagerConfig();
  const original=Math.random;Math.random=()=>.999999;
  try{await doSpin({instant:true});}finally{Math.random=original;}
  playBonusGame=async()=>0;await buyInstantBonus({cost:40,wager:.4,bonus:'wheel'});
 });
 await p.locator('.slot-phone-open').click();await p.locator('.slot-history-button').click();
 assert.deepEqual(await p.locator('#slot-history-list article h3').allTextContents(),['Bonus purchase','Free spin','Spin']);
 await p.locator('.slot-history-close').click();
 await p.reload();await p.locator('.slot-phone-open').click();await p.locator('.slot-history-button').click();assert.equal(await p.locator('#slot-history-list article').count(),3);
 if(process.env.SLOT_QA_ARTIFACTS)await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-history.png`)});
 }finally{await p.close()}
});

for (const game of games) test(`${game}: reel artwork and award labels fit short phone cells`, async () => {
 const p = await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});
 try {
  await p.goto(`${origin}/index.html#${game}`);
  await p.locator('#gameLoadState').waitFor({state:'hidden'});
  const frame = p.frameLocator('#gameFrame');
  await frame.locator('.slot-phone-dock').waitFor();
  await frame.locator('.reels').evaluate((reels, game) => {
   const values = game === 'big-money-deluxe' ? ['250 cr', {jackpot:'GRAND',value:'25K cr'}, BONUS_SYMBOL] : [...SYMBOLS, BONUS_SYMBOL, {jackpot:'GRAND',value:25000}];
   if (game === 'pretty-penny' || game === 'treasurepots') values.push(
    {kind:'link',anchor:true,sticky:true,spinsRemaining:2},
    {kind:'link',meterIndex:0,value:13}, {kind:'link',meterIndex:1,value:8},
    {kind:'gem',value:100}
   );
   if (game === 'treasurepots') values.push(SCATTER_SYMBOL);
   reels.replaceChildren(...Array.from({length:25}, (_, i) => createCell(values[i % values.length])));
   document.querySelector('.reel-result').textContent = 'WIN 28.00 cr – LINK × 4 VALUES → 28.00 cr';
   document.querySelector('.slot-feature-indicator').textContent = 'STICKY LINK ROW 3 · 2 SPINS LEFT';
  }, game);
  for (const viewport of [{width:420,height:712},{width:390,height:664},{width:320,height:568},{width:844,height:390}]) {
   await p.setViewportSize(viewport);
   for (let toolbar = 0; toolbar < 2; toolbar++) {
    await p.waitForTimeout(150);
    const issues = await frame.locator('.reels .cell').evaluateAll(cells => cells.flatMap(cell => {
     const issues = [], bounds = cell.getBoundingClientRect();
     const icon = cell.querySelector('.icon-container');
     if (icon) {
      const art = icon.querySelector('.symbol-art');
      const pseudo = art && getComputedStyle(art,'::before');
      if (!art || !['none','normal'].includes(pseudo.content)) {
       const size = parseFloat((art ? pseudo : getComputedStyle(icon)).fontSize);
       const box = (art || icon).getBoundingClientRect();
       if (size * 1.2 > box.height + 1 || size * 1.2 > box.width + 1) issues.push(`Artwork ${size}px in ${box.width}×${box.height}`);
      }
     }
     for (const label of cell.querySelectorAll('strong, .link-chip > span, .jackpot-chip > span, .hold-gem > span, .scatter-chip > span')) {
      if (!label.getClientRects().length) continue;
      const range = document.createRange(); range.selectNodeContents(label);
      for (const r of range.getClientRects()) if (r.top < bounds.top - 1 || r.bottom > bounds.bottom + 1 || r.left < bounds.left - 1 || r.right > bounds.right + 1) issues.push(`${label.textContent} outside cell ${bounds.width}×${bounds.height}`);
     }
     return issues;
    }));
    assert.deepEqual(issues, [], `${game} ${viewport.width}×${viewport.height}, toolbar ${toolbar}`);
    if (process.env.SLOT_QA_ARTIFACTS && viewport.width === 420) await p.screenshot({path:path.join(process.env.SLOT_QA_ARTIFACTS,`${game}-cell-fit-${toolbar}.png`)});
    await p.locator('#toolbarCollapseButton').click();
   }
  }
 } finally { await p.close(); }
});

for (const game of games) test(`${game}: rapid taps stop one spin and reveal results without overlapping wagers`, async () => {
 const page = await browser.newPage({viewport:{width:420,height:712},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(5000);
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 try {
  await page.goto(`${origin}/games/${game}/`);
  await page.locator('.slot-phone-dock #spin').waitFor();
  await page.evaluate(() => {
   resolveJackpotWins = () => [];
   window.slotExperience.getLinkChipSettings = () => ({winChance:0,teaserChance:0});
   window.slotExperience.getStickyLinkSettings = () => ({enabled:false});
   for (const id of ['freeSpinsOdds','bonusGameOdds','gemHoldOdds','linkWinOdds','linkTeaserOdds','growingWildOdds']) {
    const setting = document.getElementById(id);
    if (setting) setting.value = '0';
   }
  });
  const history = () => page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(key => key.endsWith('.spinHistory'))) || '[]'));
  const spin = page.locator('#spin');
  const button = await spin.boundingBox();
  const tap = () => page.touchscreen.tap(button.x + button.width/2, button.y + button.height/2);
  for (let completed=0; completed<3; completed++) {
   await tap();
   assert.equal(await spin.textContent(),'Stop');
   assert.equal((await history()).length,completed);
   await tap();
   // A real touch tap under 300 ms must end the animation rather than wait out its 700 ms timer.
   await page.waitForFunction(() => document.querySelector('#spin').textContent === 'Spin' && !document.querySelector('#spin').disabled, null, {timeout:350});
   assert.equal((await history()).length,completed+1);
  }

  await page.locator('.slot-phone-open').click();
  await page.locator('#settingsButton').click();
  await page.locator('.settings-page-jump').selectOption({label:'Reveal Winnings'});
  await page.locator('#revealWinnings').check();
  await page.locator('.settings-close').click();
  const result = page.locator('.slot-reveal-result');
  await result.waitFor();
  const [covered, reels] = await Promise.all([
   result.boundingBox(),
   page.locator('#reels').evaluate(el => el.getBoundingClientRect().toJSON()),
  ]);
  for (const metric of ['x','y','width','height']) assert.ok(Math.abs(covered[metric]-reels[metric])<=1,`${metric}: ${JSON.stringify({covered,reels})}`);
  const revealLayout = () => result.evaluate(panel => [panel, ...panel.children].map(element => {
   const {x, y, width, height} = element.getBoundingClientRect();
   return {x, y, width, height};
  }));
  const readyLayout = await revealLayout();
  for (let completed=3; completed<6; completed++) {
   await tap();
   await page.waitForFunction(() => !document.querySelector('#spin').disabled, null, {timeout:350});
   assert.equal(await spin.textContent(),'Spin');
   assert.equal((await history()).length,completed+1);
   assert.match(await result.innerText(),/Bet .* · Net .* · Balance /);
  }
  // Long regular messages and the extra free-spin text must leave the reveal layout in place.
  await page.evaluate(async () => {
   setMessage('WIN $987,654,321 — ' + Array(20).fill('Line 1: Wild × 5 → $100').join(' • '));
   showRevealedWinnings({wagerUSD: 0, payoutUSD: 987654321, free: true, freeSpinsAwarded: 25});
   await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.match(await result.innerText(),/25 free spins awarded/);
  assert.deepEqual(await revealLayout(), readyLayout);
  await page.evaluate(() => {
   const originalRate = getFeatureRate;
   getFeatureRate = (setting, fallback) => setting === bonusGameOddsEl ? 1 : originalRate(setting, fallback);
   const originalBonus = playBonusGame;
   playBonusGame = (wager, _choice, automatic) => originalBonus(wager, 'wheel', automatic);
  });
  await tap();
  await page.waitForFunction(() => !document.querySelector('#spin').disabled, null, {timeout:350});
  const rows = (await history()).reverse();
  assert.equal(rows.length,7,'A triggered automatic bonus settles as part of its spin');
  assert.ok(rows.at(-1).payoutUSD>0,'The automatic wheel awards credits');
  let credits = 100;
  for (const row of rows) {
   assert.ok(row.wagerUSD > 0);
   credits = Math.round((credits - row.wagerUSD + row.payoutUSD)*100)/100;
   assert.equal(row.balanceUSD,credits);
  }

  const bonuses = await page.evaluate(async () => {
   const results = [];
   for (const choice of ['wheel','match','diamonds']) {
    const outcome = await playBonusGame(.5,choice);
    results.push(Number(outcome?.winUSD ?? outcome));
   }
   return results;
  });
  assert.ok(bonuses.every(award => Number.isFinite(award) && award >= 0));
  assert.equal(await page.locator('.feature-overlay:visible, .feature-win-overlay:visible, .diamond-collector-overlay:visible').count(),0);
  await page.reload();
  assert.equal(await page.locator('#revealWinnings').isChecked(),true,'Reveal setting persists per game');
  assert.deepEqual(errors,[]);
 } finally {
  await page.close();
 }
});

test('hosted slots keep enlarged credit readouts beneath the reels at compact desktop size', async () => {
 const p = await browser.newPage({viewport: {width: 1109, height: 775}});
 try {
  for (const game of games) {
   await p.goto(`${origin}/index.html#${game}`);
   const frame = p.frameLocator('#gameFrame');
   const dock = frame.locator(`body.slot-game-${game} .slot-phone-dock`);
   await dock.waitFor();
   await p.locator('#gameLoadState').waitFor({state: 'hidden'});
   const layout = await dock.evaluate(element => {
    const reels = document.querySelector('.reels');
    const balance = element.querySelector('[data-phone-balance]');
    return {
     reelsBottom: reels.getBoundingClientRect().bottom,
     dockTop: element.getBoundingClientRect().top,
     dockBottom: element.getBoundingClientRect().bottom,
     viewport: innerHeight,
     scrollHeight: document.documentElement.scrollHeight,
     balanceFont: parseFloat(getComputedStyle(balance).fontSize),
     balanceLabel: element.querySelector('[data-phone-balance-label]').textContent,
     reelBorder: getComputedStyle(reels.querySelector('.cell')).borderTopColor,
    };
   });
   assert.ok(layout.reelsBottom <= layout.dockTop, `${game}: reels sit above controls`);
   assert.ok(layout.dockBottom <= layout.viewport && layout.scrollHeight <= layout.viewport, `${game}: play fits without scrolling`);
   assert.ok(layout.balanceFont >= 20, `${game}: balance stays readable`);
   assert.match(layout.balanceLabel, /^Available (Credits|Balance)$/);
   if (game === 'big-money-deluxe') {
    assert.equal(layout.reelBorder, 'rgba(0, 0, 0, 0)');
    const displayMode = p.locator('#slotModeToolbar');
    await displayMode.click();
    await frame.locator('[data-phone-balance-label]', {hasText: 'Available Balance'}).waitFor();
    assert.match(await frame.locator('[data-phone-balance]').innerText(), /^\$/);
    await displayMode.click();
    await frame.locator('[data-phone-balance-label]', {hasText: 'Available Credits'}).waitFor();
   }
  }
 } finally {
  await p.close();
 }
});
