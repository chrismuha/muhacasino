import {attachHorizontalNavigation} from './horizontal-nav.mjs?build=20261106-deal-v160-hand-v142';
import {paginateViewer} from './view-pages.mjs?build=readable-game-guide';
import {aiChoice,aiPlay} from './ai.mjs?build=20261106-banking-v154';
import {modernBoard,modernFace,lastAction} from './modern-ui.mjs?build=deal-shared-card-art';
import {modernViewerTools,modernViewerContent,browsePropertyStack} from './modern-viewer.mjs?build=deal-shared-card-art';
import {attachHandSorting,consumeHandSortClick} from './hand-sort.mjs?build=20261111-smooth-hand';
import {GUIDE_RULES,GUIDE_REFERENCE,cardDesigns,RELEASE_NOTES,releaseNoteGroups} from './guide.mjs?build=settings-title-case';
import {GROUPS,ACTIONS,createGame,draw,properties,complete,sets,rent,remove,normalize,buildingSets,canBank,canPassGo,hasPayableAssets,MULTICOLOR_WILD_VALUE} from './engine.mjs?build=20261115-wild-15m';
let state,visible=false,busy=false,selectedCardId=null,previewFlipped=false,previewExpanded=false;
const selectedCardIds=new Set();
let selectionOwner=null;
let lastCardTap=null;
let undoHistory=[],actionTransaction=null;
class CancelAction extends Error {}
let turnHandoff=true;
let handLimitQueued=false;
let detachCatalogNavigation=()=>{};
// Keep the last completed action in this tab if Safari reloads the frame.
const sessionKey='muha-deal-session-v1',pendingKey='muha-deal-pending-v1';
let recoveredPending=false;
try{recoveredPending=sessionStorage.getItem(pendingKey)==='1';}catch{}
function saveGame(pending=false){
 if(!state)return;
 try{sessionStorage.setItem(sessionKey,JSON.stringify({...state,_handView:{visible,turnHandoff}}));if(pending)sessionStorage.setItem(pendingKey,'1');else sessionStorage.removeItem(pendingKey);}catch{}
}
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('pageshow',()=>requestAnimationFrame(()=>window.scrollTo(0,0)));

try {
 const saved=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
 if(saved?.players?.length>=2 && Array.isArray(saved.draw) && Array.isArray(saved.discard) && saved.players[saved.turn]){
  state=saved;
  const cards=[...state.draw,...state.discard,...state.players.flatMap(player=>[...player.hand,...player.bank,...player.props,...player.buildings])];
  for(const card of cards)if(card.type==='property'&&card.colors?.length===10)card.value=MULTICOLOR_WILD_VALUE;
  visible=saved._handView?.visible??true;turnHandoff=saved._handView?.turnHandoff??false;delete state._handView;
  state.players.forEach(player=>{if(player.isAI&&!player.aiDifficulty)player.aiDifficulty='easy'});
 }
} catch {}
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let detachHandSorting = () => {};
const toastTypes={bank:'Banking',property:'Playing Properties',action:'Action Cards',payment:'Payments',transfer:'Property Transfers',wild:'Moving Wilds',discard:'Discards',turn:'Turn Changes',draw:'Drawing Cards',game:'Game Start and Wins',undo:'Undo and Cancellation',sort:'Hand Sorting',help:'Hints and Unavailable Actions'};
const toastPreferenceKey='muha-deal-toasts-v1';
let toastPreferences={all:false};
try{const saved=JSON.parse(localStorage.getItem(toastPreferenceKey)||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))toastPreferences={...toastPreferences,...saved};}catch{}
const dealSettingsKey='muha-deal-settings-v1';
let dealSettings={automaticDealing:true,allowPassGoOverflow:false,showElapsedTime:true};
try{const saved=JSON.parse(localStorage.getItem(dealSettingsKey)||'{}');if(typeof saved?.allowPassGoOverflow==='boolean')dealSettings.allowPassGoOverflow=saved.allowPassGoOverflow;if(typeof saved?.automaticDealing==='boolean')dealSettings.automaticDealing=saved.automaticDealing;}catch{}
for(const key of ['showElapsedTime']){try{const saved=JSON.parse(localStorage.getItem(dealSettingsKey)||'{}');if(typeof saved[key]==='boolean')dealSettings[key]=saved[key];}catch{}}
const toastDurationSeconds=()=>Number.isFinite(Number(toastPreferences.durationSeconds))?Math.min(30,Math.max(1,Number(toastPreferences.durationSeconds))):2;
const gameTimer=document.createElement('output');gameTimer.id='elapsed-game-time';gameTimer.setAttribute('aria-label','Elapsed game time');gameTimer.setAttribute('aria-live','off');document.body.append(gameTimer);
let timerWindow=window;
try{if(window.parent!==window)timerWindow=window.parent;}catch{}
let timerActive=!document.hidden&&!timerWindow.document.hidden&&timerWindow.document.hasFocus();
function toastType(message){
 if(/banked/.test(message))return 'bank';
 if(/ laid /.test(message))return 'property';
 if(/ paid /.test(message))return 'payment';
 if(/: .* ·|deals resolved/.test(message))return 'transfer';
 if(/moved a wild/.test(message))return 'wild';
 if(/discard/i.test(message))return 'discard';
 if(/turn|begins/.test(message))return 'turn';
 if(/drew|draws/.test(message))return 'draw';
 if(/dealt|wins|difficulty/.test(message))return 'game';
 if(/undone|cancelled|restored/.test(message))return 'undo';
 if(/position/.test(message))return 'sort';
 if(/played/.test(message))return 'action';
 return 'help';
}
let toastTimer;
const toastQueue=[];
function nextToast(){
 clearTimeout(toastTimer);$('#game-toast').hidden=true;$('#game-toast').classList.remove('is-fading');$('#game-toast').replaceChildren();
 const next=toastQueue.shift();if(next)showToast(...next);
}
function syncToastViewport(){
 const toast=$('#game-toast');if(!toast||toast.hidden)return;
 let viewport=window.visualViewport,frameTop=0;
 try{if(window.parent!==window){viewport=window.parent.visualViewport;frameTop=window.frameElement.getBoundingClientRect().top;}}catch{}
 const bottom=Math.min(innerHeight,(viewport?.offsetTop||0)+(viewport?.height||innerHeight)-frameTop);
 const top=Math.max(0,(viewport?.offsetTop||0)-frameTop);
 const stage=$('#game .card-stage');
 const area=stage?.getBoundingClientRect();
 const table=toastPreferences.placement!=='footer'&&!document.querySelector('dialog[open]')&&area&&area.width>=120&&area.height>=64&&area.top>=top&&area.bottom<=bottom;
 toast.dataset.placement=table?'table':'footer';
 toast.style.left=table?`${area.left+area.width/2}px`:'50%';
 toast.style.width=table?`${Math.min(540,area.width)}px`:'';
 toast.style.height=table?`${Math.min(144,area.height)}px`:'';
 toast.style.bottom=table?`${innerHeight-(area.top+area.height/2+Math.min(144,area.height)/2)}px`:`${Math.max(16,innerHeight-bottom+12)}px`;
 toast.style.setProperty('--toast-available-height',`${Math.max(44,bottom-top-32)}px`);
}
function showToast(message, {items=[],detail='',type=items.length?'transfer':toastType(message),mandatory=false}={}) {
 if(!mandatory&&(toastPreferences.all===false||toastPreferences[type]===false))return;
 const active=$('#game-toast');
 // Routine events stay current. A transfer gets its reading time, with only
 // the latest follow-up retained so fast play cannot build a stale backlog.
 if(!mandatory&&!active.hidden&&active.classList.contains('has-card-details')){
  toastQueue.splice(0,toastQueue.length,[message,{items,detail,type}]);return;
 }
 toastQueue.length=0;
 active.dataset.toastType=type;
 const toast = $('#game-toast');
 const modal = [...document.querySelectorAll('dialog[open]')].at(-1);
 (modal || document.body).append(toast);
 clearTimeout(toastTimer);
 toast.classList.remove('is-fading');
 toast.hidden = false;
 toast.classList.toggle('has-card-details',items.length>0);
 toast.removeAttribute('tabindex');toast.onkeydown=null;
 toast.textContent = message;
 {
  const heading=document.createElement('div'),title=document.createElement('strong'),dismiss=document.createElement('button'),list=document.createElement('ul');
  const content=document.createElement('div');content.className='toast-content';
  heading.className='toast-heading';title.textContent=message;
  dismiss.type='button';dismiss.className='toast-dismiss';dismiss.textContent='×';dismiss.setAttribute('aria-label','Dismiss notification');
  dismiss.onclick=nextToast;heading.append(title);content.append(heading);
  for(const item of items){const line=document.createElement('li');line.textContent=item;list.append(line);}
  if(items.length)content.append(list);
  toast.replaceChildren(content,dismiss);
  if(detail){const note=document.createElement('p');note.textContent=detail;content.append(note);}
  toast.tabIndex=0;toast.onkeydown=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss.click();}};
 }
 syncToastViewport();
 toastTimer=setTimeout(()=>{
  toast.classList.add('is-fading');
  toastTimer=setTimeout(nextToast,180);
 },toastDurationSeconds()*1000);
}
// Rule explanations are mandatory and independent of optional toast settings.
function showBlockedPlay(message){
 let dialog=$('#blocked-play');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='blocked-play';dialog.setAttribute('role','alertdialog');
  dialog.setAttribute('aria-labelledby','blocked-play-title');dialog.setAttribute('aria-describedby','blocked-play-reason');
  dialog.innerHTML='<div class="wizard-heading"><h2 id="blocked-play-title">Cannot play this card</h2><button type="button">Close</button></div><p id="blocked-play-reason"></p>';
  dialog.querySelector('button').onclick=()=>dialog.close();document.body.append(dialog);
 }
 $('#blocked-play-reason').textContent=message;
 const done=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
 if(!dialog.open)dialog.showModal();dialog.querySelector('button').focus();return done;
}
// Every played defense is acknowledged before checking for another counter.
function showJustSayNo(player,other,actor,target,description,cancelled,counter){
 toastQueue.length=0;nextToast();
 let dialog=$('#just-say-no-dialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='just-say-no-dialog';dialog.setAttribute('role','alertdialog');
  dialog.setAttribute('aria-labelledby','just-say-no-title');dialog.setAttribute('aria-describedby','just-say-no-details');
  dialog.innerHTML='<div class="wizard-heading"><h2 id="just-say-no-title"></h2><button type="button">Continue</button></div><div id="just-say-no-details" class="action-response-body"></div>';
  dialog.querySelector('button').onclick=()=>dialog.close();document.body.append(dialog);
 }
 const action=description.split(':')[0];
 $('#just-say-no-title').textContent=`${player.name} played Just Say No`;
 dialog.dataset.responseState=cancelled?'blocked':'restored';
 const body=$('#just-say-no-details');body.replaceChildren();
 for(const [tag,text,kind]of [
  ['p',counter?`${player.name} countered ${other.name}’s Just Say No.`:`${player.name} responded to ${actor.name}’s ${action}.`],
  ['p',`${actor.name}’s ${action} against ${target.name} is ${cancelled?'blocked':'active again'}.`,'response-status'],
  ['h3','Action being defended'],['p',description],['p','Another Just Say No can counter this response. Continue to check the next response.']
 ]){const element=document.createElement(tag);element.textContent=text;if(kind)element.className=kind;body.append(element);}
 const done=new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
 dialog.showModal();dialog.querySelector('button').focus();return done;
}
// Completed steals and swaps must be acknowledged independently of toast preferences.
function reportPropertyTransfers(notices,detail=''){
 const required=notices.filter(notice=>['sly','forced'].includes(notice.action));
 if(required.length){
  toastQueue.length=0;nextToast();
  let dialog=$('#property-transfer-dialog');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='property-transfer-dialog';dialog.setAttribute('role','alertdialog');
   dialog.setAttribute('aria-labelledby','property-transfer-title');dialog.setAttribute('aria-describedby','property-transfer-details');
   dialog.innerHTML='<div class="wizard-heading"><h2 id="property-transfer-title">Property transfer completed</h2><button type="button">Continue</button></div><div id="property-transfer-details" class="property-transfer-body"></div>';
   dialog.querySelector('button').onclick=()=>dialog.close();document.body.append(dialog);
  }
  const body=dialog.querySelector('.property-transfer-body');if(!dialog.open)body.replaceChildren();
  for(const notice of notices){
   const section=document.createElement('section'),title=document.createElement('h3'),list=document.createElement('ul');
   title.textContent=notice.title;section.append(title,list);
   for(const item of notice.items){const line=document.createElement('li');line.textContent=item;list.append(line);}
   body.append(section);
  }
  if(detail){const reminder=document.createElement('p');reminder.textContent=detail;body.append(reminder);}
  if(!dialog.open){dialog.showModal();dialog.querySelector('button').focus();}
  return;
 }
 const optional=notices.filter(notice=>!['sly','forced'].includes(notice.action));
 if(optional.length)showToast(optional.length===1?optional[0].title:'Property deals resolved',{items:optional.flatMap(notice=>notice.items.map(item=>optional.length===1?item:`${notice.title}: ${item}`)),detail});
}
// ARIA-disabled buttons remain focusable/clickable solely to explain their state.
document.addEventListener('click', event => {
 if(consumeHandSortClick(event)){
  event.preventDefault();event.stopImmediatePropagation();return;
 }
 const button = event.target.closest('button[aria-disabled="true"]');
 if(!button)return;
 event.preventDefault();
 event.stopImmediatePropagation();
 const reason=button.dataset.unavailableReason || 'This control is not available right now.';
 if(['play-card','bank-card','flip-card','discard-card','wilds'].includes(button.id))showBlockedPlay(reason);else showToast(reason);
}, true);

const hardRules = () => (state?.difficulty || state?.players.find(player=>player.isAI)?.aiDifficulty || 'normal')==='hard';
const handFlipPlayCost = () => hardRules()?1:0;
const discardPlayCost = count => hardRules()?count:Math.max(0,count-Math.max(0,me().hand.length-7));

let lastHostedControlLock=null;
function syncNavigationControls(force=false){
 const locked=busy||Boolean(document.querySelector('dialog[open]'));
 const header=document.querySelector('.game-topbar');
 if(header)header.querySelectorAll('#game-settings, #rules').forEach(button=>button.disabled=locked);
 if(window.parent!==window&&(force||lastHostedControlLock!==locked))window.parent.postMessage({type:'muha-deal-controls',locked},location.origin);
 lastHostedControlLock=locked;
}
new MutationObserver(()=>syncNavigationControls()).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});

function updateUnavailableControls() {
 syncNavigationControls();
 document.querySelectorAll('[data-turn-player]').forEach(dot=>dot.hidden=!state||Boolean(state.winner)||Number(dot.dataset.turnPlayer)!==state.turn);
 const selected = visible ? me().hand.find(card => card.id === selectedCardId) : null;
 const finished = state.winner ? 'This game is finished. Start a new game to play again.' : '';
 const waiting = busy ? 'Finish the current action first.' : '';
 const hiddenHand = !visible ? 'Reveal your hand first.' : '';
 const awaitingDraw = pendingDrawCount(me())&&!me().isAI ? 'Tap the deck to draw your remaining cards before playing or passing.' : '';
 const noPlays = state.plays >= 3 ? 'You have used all three plays. Pass to end your turn.' : '';
 for(const button of document.querySelectorAll('#game button')){
  let reason = finished && !['undo','game-restart'].includes(button.id)&&!button.hasAttribute('data-table-view')&&!button.classList.contains('action-history-button') ? finished : waiting;
  if(!reason&&awaitingDraw&&['end','undo','play-card','bank-card','discard-card','move','wilds'].includes(button.id))reason=awaitingDraw;
  if(!reason){
   if(button.id === 'undo')reason=hiddenHand||(!undoHistory.length?'No move to undo in this turn.':'');
   else if(button.id==='discard-card')reason = hiddenHand || (selectedCardIds.size?'':'Select cards in your hand to discard.') || (discardPlayCost(selectedCardIds.size)>3-state.plays?`Discard uses one play per card. Select at most ${(hardRules()?0:Math.max(0,me().hand.length-7))+3-state.plays} card${3-state.plays===1?'':'s'}.`:'');
   else if(button.id === 'deselect')reason = selectedCardIds.size?'':'No cards are selected.';
   else if(button.id === 'preview-previous'||button.id === 'preview-next')reason = hiddenHand || (me().hand.length<2 ? 'This is the only card in your hand.' : '');
   else if(button.id === 'wilds')reason = hiddenHand || noPlays || (!me().props.some(card=>card.colors.length>1)?'You have no wild properties on the table to rearrange.':'');
   else if(button.id === 'move')reason = hiddenHand;
   else if(button.id === 'flip-card')reason = hiddenHand || (!selected ? 'Select a two-color wild property card to flip it.' : '') || (handFlipPlayCost()?noPlays:'') || (selected.type !== 'property' || selected.colors.length !== 2 ? 'Only two-color wild property cards can be flipped.' : '');
   else if(button.id === 'bank-card')reason = hiddenHand || (!selected ? 'Select money, an action card, or a property with a cash value to bank.' : '') || noPlays || (!canBank(selected) ? 'Bank money, actions, or properties with a cash value. Cards without a cash value cannot be banked.' : '');
   else if(button.id === 'play-card')reason = hiddenHand || (!selected ? 'Select a property or action card to play.' : '') || noPlays || (selected.type === 'money' ? 'Money cards can only be banked, not played.' : selected.action==='pass'&&!canPassGo(me().hand,dealSettings.allowPassGoOverflow)?'Pass Go would put your hand over seven. Play another card first or change Game Settings.':'');
  }
  button.disabled = false;
  if(button.hasAttribute('data-card'))button.dataset.handSortable=String(visible&&!busy&&!state.winner);
  button.setAttribute('aria-disabled', String(Boolean(reason)));
  if(reason){
   button.dataset.unavailableReason = reason;
   button.setAttribute('aria-description', reason);
   button.title = reason;
  }else if(button.dataset.unavailableReason){
   delete button.dataset.unavailableReason;
   button.removeAttribute('aria-description');
   button.removeAttribute('title');
  }
 }
}

function wireHandSorting() {
 const hand = $('#game .cards'), game = state, turn = state.turn, player = me();
 const canSort = () => state === game && state.turn === turn && visible && !busy && !state.winner;
 detachHandSorting = attachHandSorting(hand, {
  canSort,
  announce: showToast,
  dropTargetAt(cardId,x,y){
   if(!canSort())return null;
   const element=document.elementFromPoint(x,y)?.closest('.current-bank,.current-properties');
   if(!element)return null;
   const card=player.hand.find(card=>card.id===cardId),mode=element.matches('.current-bank')?'bank':'play';
   const reason=state.plays>=3?'You have used all three plays. Pass to end your turn.':mode==='bank'&&!canBank(card)?'Bank money, actions, or properties with a cash value. Cards without a cash value cannot be banked.':mode==='play'&&card?.type==='money'?'Money cards belong in the Bank.':'';
   return {element,mode,allowed:!reason,reason};
  },
  onDrop(cardId,target){
   if(!canSort())return;
   lastCardTap=null;
   if(!target.allowed){showBlockedPlay(target.reason);return;}
   const card=player.hand.find(card=>card.id===cardId);
   if(!card)return;
   const color=target.mode==='play'&&card.type==='property'&&card.colors.length===2?(card.id===selectedCardId?card.colors[previewFlipped?1:0]:card.colors[cardPreferredSide(card.id)?1:0]):null;
   run(()=>play(card,target.mode,color));
  },
  onReorder(ids, {movedId, focusId} = {}) {
   lastCardTap=null;
   if(!canSort() || ids.length !== player.hand.length || new Set(ids).size !== ids.length)return false;
   const byId = new Map(player.hand.map(card => [card.id, card]));
   if(ids.some(id => !byId.has(id)))return false;
   player.hand = ids.map(id => byId.get(id));
   render();
   if(focusId !== undefined){
    const card = document.querySelector(`#game [data-card="${focusId}"]`);
    card?.focus({preventScroll:true});
    const list = $('#game .cards');
    if(card && list){
     const item = card.getBoundingClientRect(), bounds = list.getBoundingClientRect();
     if(item.left < bounds.left)list.scrollLeft -= bounds.left - item.left;
     else if(item.right > bounds.right)list.scrollLeft += item.right - bounds.right;
    }
   }
   showToast(`Card moved to position ${ids.indexOf(movedId) + 1} of ${ids.length}.`);
   return true;
  }
 });
}
// Fit short labels without breaking words; unusually long names can still scroll.
let labelMeasureCanvas;
function fitResponsiveLabels() {
 const nodes=document.querySelectorAll('[data-fit-label],.player h3,.player .group>strong,.player .group>div,.card>strong,.catalog-face>h3,.table-view-heading h2,.wizard-heading h2,#setup-wizard h3,.privacy h2');
 for(const node of nodes){
  if(!node.getClientRects().length)continue;
  node.style.removeProperty('font-size');
  const style=getComputedStyle(node),base=parseFloat(style.fontSize);
  const available=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
  if(available<=0)continue;
  labelMeasureCanvas ||= document.createElement('canvas');
  const ctx=labelMeasureCanvas.getContext('2d');
  if(!ctx)continue;
  ctx.font=`${style.fontWeight} ${base * 0.75}pt ${style.fontFamily}`;
  const width=ctx.measureText(node.textContent).width;
  const minimum=Math.min(base,node.matches('.opponent h3')?10:14);
  if (width > available) {
   const fittedPixels = Math.max(minimum, Math.min(base, base * available / width - .2));
   node.style.fontSize = `${fittedPixels * 0.75}pt`;
  }
  if(node.scrollWidth>node.clientWidth+1){node.tabIndex=0;node.title=node.textContent;node.dataset.scrollLabel='true';}
  else if(node.dataset.scrollLabel){node.removeAttribute('tabindex');node.removeAttribute('title');delete node.dataset.scrollLabel;}
 }
}
const me=()=>state.players[state.turn];
const orderedColors=colors=>[...colors].sort((a,b)=>GROUPS[a].name.localeCompare(GROUPS[b].name));
const tableSeat=()=>me().isAI?Math.max(0,state.players.findIndex(player=>!player.isAI)):state.turn;
function choose(title,options,detail='',actor=state?me():null,required=false,order='value'){
 if(actionTransaction&&actor&&actor!==me()){actionTransaction.locked=true;undoHistory=[];}
 if(actor?.isAI)return Promise.resolve(aiChoice(title,options,actor));
 // Payment choices group Bank before Property before Building. Other
 // monetary choices stay value-first. Keep Cancel/Continue in place.
 const amount=value=>typeof value?.value==='number'?value.value:typeof value?.card?.value==='number'?value.card.value:null;
 const paymentGroup=value=>actor?.bank.includes(value)?0:actor?.props.includes(value)?1:2;
 const valued=options.filter(([,value])=>amount(value)!==null).sort((a,b)=>(order==='payment'?paymentGroup(a[1])-paymentGroup(b[1]):0)||amount(a[1])-amount(b[1])||a[0].localeCompare(b[0]));
 options=options.map(option=>amount(option[1])===null?option:valued.shift());
 return new Promise((resolve,reject)=>{
  const dialog=$('#choice');$('#question').textContent=title;$('#detail').textContent=detail;$('#options').replaceChildren();
  const canCancel=!required&&Boolean(actionTransaction&&!actionTransaction.locked&&actor===me()&&!actor?.isAI);
  const dismiss=()=>{
   if(canCancel){dialog.close();reject(new CancelAction());}
   else if(!actor){dialog.close();resolve(options[0]?.[1]);}
  };
  let close=$('#choice-close');
  if(!close){close=document.createElement('button');close.id='choice-close';close.type='button';close.textContent='Cancel action';dialog.prepend(close);}
  close.hidden=!canCancel&&Boolean(actor);close.textContent=canCancel?'Cancel action':'Close';close.onclick=dismiss;
  for(const [label,value] of options){const button=document.createElement('button');button.textContent=label;button.onclick=()=>{dialog.close();resolve(value)};$('#options').append(button)}
  dialog.oncancel=event=>{event.preventDefault();dismiss()};dialog.showModal();fitResponsiveLabels();
 });
}
function restoreAction(snapshot){
 state=structuredClone(snapshot.game);visible=snapshot.visible;turnHandoff=snapshot.turnHandoff;
 selectedCardIds.clear();snapshot.selected.forEach(id=>selectedCardIds.add(id));selectedCardId=snapshot.selectedId;
 previewFlipped=snapshot.flipped;selectionOwner=me();previewExpanded=false;lastCardTap=null;
 $('#log').innerHTML=state.log.map(entry=>`<li>${esc(entry)}</li>`).join('');
}
function undoLastMove(){
 if(busy||!visible||me().isAI||pendingDrawCount(me())||!undoHistory.length)return;
 const snapshot=undoHistory.pop();
 if(snapshot.game.turn!==state.turn){undoHistory=[];render();return;}
 restoreAction(snapshot);render();showToast('Last move undone. Cards and plays restored.');
 if($('#table-viewer').open)showTableView(tableViewIndex);
}

function log(s,type=toastType(s)){showToast(s,{type});state.log.unshift(s);$('#log').innerHTML=state.log.map(x=>`<li>${esc(x)}</li>`).join('')}
const label=c=>`${c.name} · ${c.value}M${c.color?' · '+GROUPS[c.color].name:''}`;
function completingWildColor(card) {
 if(card.type !== 'property' || card.colors.length < 2)return null;
 return card.colors.find(color => {
  const held = properties(me(), color).filter(property => property !== card);
  return held.length === GROUPS[color].names.length - 1 &&
   (card.value > 0 || held.some(property => property.value > 0));
 }) || null;
}
async function colorFor(c,{smart=false}={}){
 if(c.colors.length===1)return c.colors[0];
 const completing=smart?completingWildColor(c):null;
 return completing || choose('Choose the property color',orderedColors(c.colors).map(k=>[GROUPS[k].name,k]));
}
function cardPreferredSide(id){
 const card=me().hand.find(item=>item.id===id);
 return card?.colors?.length===2 && completingWildColor(card)===card.colors[1];
}
function gameOverHTML(){
 return state?.winner?`<section class="game-over-banner" role="status"><div><h2>${esc(state.winner)} wins!</h2><p>This deal is finished.</p></div><div class="game-over-controls"><button id="game-restart" class="primary" type="button">New game</button><button type="button" class="action-history-button" aria-label="Open move history">History</button><a href="../../index.html" target="_top">Game Library</a></div></section>`:'';
}
function wireGameOverControls(){
 $('#game-restart')?.addEventListener('click',setup);
}
function selectHandCard(card){
 // Switching categories starts a fresh selection; wilds remain properties,
 // while Rent and buildings are action cards, just like their deck types.
 if(me().hand.some(selected=>selectedCardIds.has(selected.id)&&selected.type!==card.type))selectedCardIds.clear();
 selectedCardIds.add(card.id);
}
function browseSelectedCard(direction,focusTarget=null){
 if(busy||!visible||!state||state.winner||me().isAI||document.querySelector('dialog[open]'))return;
 const multiple=selectedCardIds.size>1;
 const hand=multiple?me().hand.filter(card=>selectedCardIds.has(card.id)):me().hand,index=hand.findIndex(card=>card.id===selectedCardId);
 if(index<0||hand.length<2)return;
 const next=(index+direction+hand.length)%hand.length,card=hand[next];
 if(!multiple){selectedCardIds.delete(selectedCardId);selectHandCard(card);}
 selectedCardId=card.id;
 $('.deal-table').dataset.selectedType=card.type;
 previewFlipped=Boolean(cardPreferredSide(selectedCardId));
 const preview=$('.selected-table-card')||$('#preview-open');
 preview.innerHTML=modernFace(card,{flipped:previewFlipped,describeRent:previewExpanded});
 preview.setAttribute('aria-label',previewExpanded?`${card.name} · Card ${next+1} of ${hand.length}${multiple?' selected':''}`:`Read ${card.name} enlarged`);
 if($('#selected-card-help'))$('#selected-card-help').textContent=`${next+1} / ${hand.length}${multiple?' selected':''}`;
 document.querySelectorAll('#game [data-card]').forEach(button=>{const id=Number(button.dataset.card),selected=selectedCardIds.has(id);button.classList.toggle('is-selected',selected);button.classList.toggle('is-active',id===selectedCardId);button.setAttribute('aria-pressed',String(selected));});
 $('#discard-card .discard-label').textContent=`Discard${selectedCardIds.size?` (${selectedCardIds.size})`:''}`;
 $('#deselect').textContent=`Clear${selectedCardIds.size?` (${selectedCardIds.size})`:''}`;
 updateUnavailableControls();fitCompactPreview();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)preview.animate([{transform:`translateX(${direction*28}px)`,opacity:.65},{transform:'translateX(0)',opacity:1}],{duration:170,easing:'cubic-bezier(.2,.7,.2,1)'});
 // Keep the selected thumbnail in view without scrolling the page away from the preview.
 const strip=$('.cards'),thumbnail=$(`[data-card="${selectedCardId}"]`);
 if(strip&&thumbnail){
  const area=strip.getBoundingClientRect(),card=thumbnail.getBoundingClientRect();
  if(card.left<area.left)strip.scrollLeft+=card.left-area.left-4;
  else if(card.right>area.right)strip.scrollLeft+=card.right-area.right+4;
 }
 if(focusTarget)$(focusTarget)?.focus({preventScroll:true});
}
function wireSelectedCardBrowsing(){
 const preview=$('.selected-table-card')||$('#preview-open');
 if(!preview)return;
 attachHorizontalNavigation(preview,direction=>browseSelectedCard(direction),{pointer:false});
 if($('#preview-close'))$('#preview-close').onclick=()=>{previewExpanded=false;lastCardTap=null;render();};
 if($('#preview-previous'))$('#preview-previous').onclick=()=>browseSelectedCard(-1,'#preview-previous');
 if($('#preview-next'))$('#preview-next').onclick=()=>browseSelectedCard(1,'#preview-next');
 preview.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();browseSelectedCard(event.key==='ArrowLeft'?-1:1,'.selected-table-card');
 });
 let gesture=null,suppressClick=false;
 preview.addEventListener('click',event=>{if(suppressClick){event.preventDefault();event.stopImmediatePropagation();suppressClick=false;}},true);
 const reset=()=>{
  gesture=null;
  preview.style.transform='';
  preview.style.transition=matchMedia('(prefers-reduced-motion: reduce)').matches?'none':'transform 140ms ease-out';
 };
 preview.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0||busy||!visible)return;
  suppressClick=false;
  preview.getAnimations().forEach(animation=>animation.cancel());
  gesture={id:event.pointerId,x:event.clientX,y:event.clientY,time:performance.now(),horizontal:false};
  preview.style.transition='none';
  preview.setPointerCapture(event.pointerId);
 });
 preview.addEventListener('pointermove',event=>{
  if(!gesture||event.pointerId!==gesture.id)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  if(!gesture.horizontal&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.5)gesture.horizontal=true;
  if(gesture.horizontal)preview.style.transform=`translate3d(${Math.max(-90,Math.min(90,dx*.55))}px,0,0)`;
 });
 preview.addEventListener('pointercancel',reset);
 preview.addEventListener('lostpointercapture',reset);
 preview.addEventListener('pointerup',event=>{
  const start=gesture;
  if(!start||start.id!==event.pointerId)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  reset();
  const threshold=performance.now()-start.time<250?28:40;
  if(Math.abs(dx)>=threshold&&Math.abs(dx)>Math.abs(dy)*1.5){suppressClick=true;browseSelectedCard(dx<0?1:-1);}
 });
 preview.addEventListener('dragstart',event=>event.preventDefault());
}
function fitTableCards(){
 const table=$('.deal-table'),cards=$('.deal-hand .cards'),preview=$('#preview-open');
 if(!table||!cards)return;
 table.style.removeProperty('--hand-card-width');
 if(preview)preview.style.removeProperty('width');
 // Phone hand size follows screen width, independent of selection or spare height.
 if(innerWidth<=600||table.classList.contains('has-selection'))return;
 const card=cards.querySelector('.modern-hand-card');
 if(!card)return;
 // Spend only unused viewport height, preserving the existing short-screen minimums.
 // Body scrolling must not look like spare space after a card selection.
 const contentBottom=()=>cards.getBoundingClientRect().bottom+document.body.scrollTop+window.scrollY;
 const bottom=contentBottom();
 let spare=Math.max(0,innerHeight-bottom-32);
 if(preview&&innerWidth<=600){
  const current=preview.getBoundingClientRect().width;
  const target=Math.min(144,preview.parentElement.clientWidth,preview.closest(".card-stage").clientHeight*.69,current+spare*.69*.4);
  preview.style.width=`${Math.max(current,target)}px`;
  spare=Math.max(0,innerHeight-contentBottom()-32);
 }
 const width=card.offsetWidth;
 const handTop=cards.getBoundingClientRect().top+document.body.scrollTop+window.scrollY;
 const handPadding=cards.offsetHeight-card.offsetHeight;
 const availableWidth=Math.max(64,(innerHeight-handTop-handPadding-24)*.69);
 const target=Math.min(180,innerWidth*.18,width+spare*.69,availableWidth);
 table.style.setProperty('--hand-card-width',`${Math.max(64,target)}px`);
 // Recheck the complete scroll surface after changing card and preview sizes.
 for(let pass=0;pass<3;pass++){
  const overflow=Math.max(0,document.body.scrollHeight-document.body.clientHeight);
  if(!overflow)break;
  const current=parseFloat(table.style.getPropertyValue('--hand-card-width'));
  if(current<=64)break;
  table.style.setProperty('--hand-card-width',`${Math.max(64,current-(overflow+2)*.69)}px`);
 }
}
function fitCompactPreview(){
 fitTableCards();
 const preview=$('.selected-table-card'),face=preview?.querySelector('.deal-face');
 if(!face)return;
 const width=innerWidth<=600?230:300,height=width/.69;
 preview.style.position='relative';preview.style.width=`${width}px`;preview.style.height=`${height}px`;
 Object.assign(face.style,{position:'absolute',left:'0',top:'0',width:`${width}px`,height:`${height}px`,minHeight:'0',zoom:'1',transform:'none',transformOrigin:'top left'});
 const availableWidth=preview.parentElement.clientWidth-8;
 const overflow=Math.max(0,document.documentElement.scrollHeight-innerHeight);
 const scale=Math.min(1,availableWidth/width,Math.max(.4,(height-overflow-4)/height));
 preview.style.width=`${width*scale}px`;preview.style.height=`${height*scale}px`;
 face.style.transform=`scale(${scale})`;
}

// Native and overlay scrollbars are navigation, not property-inspection targets.
function isTableScrollbar(event,button){
 for(const element of event.composedPath()){
  if(!(element instanceof HTMLElement)||!button.contains(element))continue;
  const style=getComputedStyle(element),rect=element.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)continue;
  const scaleX=rect.width/(element.offsetWidth||1),scaleY=rect.height/(element.offsetHeight||1);
  const horizontal=/(auto|scroll)/.test(style.overflowX)&&element.scrollWidth>element.clientWidth+1;
  const vertical=/(auto|scroll)/.test(style.overflowY)&&element.scrollHeight>element.clientHeight+1;
  const barHeight=Math.max(12,element.offsetHeight-element.clientHeight-parseFloat(style.borderTopWidth)-parseFloat(style.borderBottomWidth))*scaleY;
  const barWidth=Math.max(12,element.offsetWidth-element.clientWidth-parseFloat(style.borderLeftWidth)-parseFloat(style.borderRightWidth))*scaleX;
  if(horizontal&&event.clientY>=rect.bottom-barHeight)return true;
  if(vertical&&(style.direction==='rtl'?event.clientX<=rect.left+barWidth:event.clientX>=rect.right-barWidth))return true;
 }
 return false;
}
function render(){
 requestAnimationFrame(()=>{syncToastViewport();updateGameTimer();});
 completeAutomaticDraws();
 if(state&&!busy)saveGame();
 // Keep the human table mounted throughout background computer actions.
 if(state&&me().isAI&&!state.winner&&$('#game .deal-table')){updateUnavailableControls();return;}
 detachHandSorting();
 detachHandSorting = () => {};
 document.body.classList.toggle('is-ready',!state);
 document.body.classList.toggle('is-finished',Boolean(state?.winner));
 if(!state){
  document.body.classList.remove('is-playing');
  $('#game').innerHTML='<section class="game-ready" aria-labelledby="ready-title"><h2 id="ready-title">Ready to deal?</h2><p>Play against computer opponents or with two to four people on this device.</p><div class="ready-actions"><button type="button" class="primary" id="ready-new">New game</button><button type="button" id="ready-settings" aria-haspopup="dialog">Game Settings</button></div></section>';
  $('#ready-new').onclick=setup;
  $('#ready-settings').onclick=openGameSettings;
  return;
 }
 if(state.winner){
  $('#game').innerHTML=gameOverHTML();
  wireGameOverControls();wireActionHistory();updateGameTimer();
  return;
 }
 queueHandLimit();
 document.body.classList.add('is-playing');
 if(selectionOwner!==me()){selectedCardIds.clear();lastCardTap=null;}
 selectionOwner=me();
 for(const id of selectedCardIds)if(!me().hand.some(card=>card.id===id))selectedCardIds.delete(id);
 if(!selectedCardIds.has(selectedCardId))selectedCardId=[...selectedCardIds].at(-1)??null;
 if(!visible||!me().hand.some(c=>c.id===selectedCardId)){selectedCardId=null;previewFlipped=false;previewExpanded=false;}
 const scroll=$('.cards')?.scrollLeft||0;
 $('#game').innerHTML=gameOverHTML()+modernBoard({...state,turn:tableSeat()},visible&&!me().isAI,selectedCardId,previewFlipped,previewExpanded,turnHandoff,selectedCardIds);
 wireGameOverControls();wireActionHistory();
 if($('.cards'))$('.cards').scrollLeft=scroll;
 $('#reveal')?.addEventListener('click',()=>{visible=true;turnHandoff=false;render()});
 $('#deselect')?.addEventListener('click',()=>{selectedCardIds.clear();selectedCardId=null;previewExpanded=false;previewFlipped=false;lastCardTap=null;render();});
 $('#preview-open')?.addEventListener('click',()=>{previewExpanded=true;lastCardTap=null;render();});
 $('#end').onclick=()=>run(end);
 $('#undo').onclick=undoLastMove;
 $('#discard-card').onclick=()=>run(async()=>{
  const cards=me().hand.filter(card=>selectedCardIds.has(card.id));
  if(!cards.length||!visible||state.winner)return;
  const cost=discardPlayCost(cards.length);
  if(cost>3-state.plays){showToast('Discard uses one play per card. Select fewer cards or Pass to end your turn.');return;}
  const confirmed=await choose(`Discard ${cards.length} selected card${cards.length===1?'':'s'}?`,[['Cancel',false],['Discard selected cards',true]],`These cards go to the discard pile. This uses ${cost} of your ${3-state.plays} remaining plays. ${hardRules()?'Hard difficulty: every discarded card costs one play.':`${cards.length-cost} excess card(s) above seven are free to discard.`}`);
  if(!confirmed)return;
  for(const card of cards){remove(me().hand,card);state.discard.push(card);selectedCardIds.delete(card.id)}
  state.plays+=cost;
  selectedCardId=null;previewExpanded=false;lastCardTap=null;
  log(`${me().name} discarded ${cards.length} card${cards.length===1?'':'s'}.`);
  showToast(`${cards.length} card${cards.length===1?'':'s'} discarded.`);
 });
 const toolsDialog=$('#table-tools-dialog');
 $('#table-tools-open').onclick=()=>{toolsDialog.showModal();$('#table-tools-close').focus();};
 $('#table-tools-close').onclick=()=>toolsDialog.close();
 toolsDialog.addEventListener('click',event=>{if(event.target.closest('.table-tools button'))toolsDialog.close();},true);
 $('#move').onclick=()=>openTableViewer(`properties-${state.turn}`);
 $('#wilds').onclick=()=>run(()=>rearrange());
 $('#table-settings').onclick=openGameSettings;
 $('#flip-card').onclick=()=>{
  if(busy||!visible||state.winner||pendingDrawCount(me())||(handFlipPlayCost()&&state.plays>=3))return;
  if(handFlipPlayCost()){
   undoHistory.push({game:structuredClone(state),visible,turnHandoff,selected:[...selectedCardIds],selectedId:selectedCardId,flipped:previewFlipped});
   if(undoHistory.length>20)undoHistory.shift();
  }
  previewFlipped=!previewFlipped;
  state.plays+=handFlipPlayCost();
  saveGame();render();
  // Two-color wilds turn end over end so the chosen color becomes upright.
  const faces=document.querySelectorAll('.selected-table-card > .deal-face,.modern-hand-card.is-active > .deal-face');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const face of faces)face.animate(
   reduced?[{opacity:.55},{opacity:1}]:[{transform:'rotate(180deg)'},{transform:'rotate(0deg)'}],
   {duration:reduced?100:420,easing:'cubic-bezier(.22,.7,.25,1)'}
  );
  if(handFlipPlayCost()&&state.plays>=3)showToast('All three plays used. Pass to end your turn.');
 };
 for(const [id,mode] of [['bank-card','bank'],['play-card','play']]){
   $('#'+id).onclick=()=>{const card=me().hand.find(c=>c.id===selectedCardId);run(()=>play(card,mode,mode==='play'&&card?.type==='property'&&card.colors.length===2?card.colors[previewFlipped?1:0]:null))};
 }
 document.querySelectorAll('#game [data-card]').forEach(button=>{
  button.onclick=event=>{
   if(busy||state.winner)return;
   const id=Number(button.dataset.card),card=me().hand.find(card=>card.id===id),now=performance.now();
   const doubleTap=event.detail!==0&&lastCardTap?.id===id&&now-lastCardTap.time<=350;
   if(selectedCardId!==id)previewFlipped=Boolean(cardPreferredSide(id));
   if(doubleTap){selectHandCard(card);selectedCardId=id;previewExpanded=true;}
   else if(selectedCardIds.has(id)){selectedCardIds.delete(id);selectedCardId=[...selectedCardIds].at(-1)??null;previewExpanded=false;previewFlipped=selectedCardId!==null&&Boolean(cardPreferredSide(selectedCardId));}
   else{selectHandCard(card);selectedCardId=id;previewExpanded=false;}
   lastCardTap=doubleTap?null:{id,time:now};
   render();
   if(event.detail===0)$(`[data-card="${id}"]`)?.focus({preventScroll:true});
  };
  button.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&Number(button.dataset.card)===selectedCardId&&!busy&&!state.winner){
    event.preventDefault();previewExpanded=true;lastCardTap=null;render();$('.selected-table-card')?.focus({preventScroll:true});
   }
  });
 });
 document.querySelectorAll('#game [data-table-view]').forEach(button=>{
  const own=button.matches('.current-properties');
  let timer,lastTap=0,start,scrollGesture=false;
  const cancel=()=>{clearTimeout(timer);timer=null;};
  const scrolled=()=>{cancel();lastTap=0;scrollGesture=true;};
  const inspect=()=>{cancel();lastTap=0;if(!busy)openTableViewer(button.dataset.tableView)};
  button.onclick=event=>{
   cancel();
   if(isTableScrollbar(event,button)||(event.detail!==0&&scrollGesture)){lastTap=0;return;}
   if(!own){inspect();return;}
   const wild=event.target.closest('[data-table-wild]');
   if(wild){if(!busy&&visible&&!state.winner)run(()=>rearrange(Number(wild.dataset.tableWild)));return;}
   if(event.detail===0){inspect();return;}
   const now=performance.now();if(lastTap&&now-lastTap<400)inspect();else lastTap=now;
  };
  button.onpointerdown=event=>{
   cancel();start=null;scrollGesture=false;
   if(event.button!==0)return;
   if(isTableScrollbar(event,button)){scrolled();return;}
   start={x:event.clientX,y:event.clientY};
   if(own&&['touch','pen'].includes(event.pointerType)&&!event.target.closest('[data-table-wild]'))timer=setTimeout(()=>{scrollGesture=true;inspect();},550);
  };
  button.onpointermove=event=>{if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>10)scrolled()};
  button.addEventListener('scroll',scrolled,true);
  button.addEventListener('wheel',()=>{cancel();lastTap=0;},{passive:true});
  button.addEventListener('pointerup',()=>{cancel();start=null;});
  button.addEventListener('pointercancel',()=>{scrolled();start=null;});
  button.addEventListener('pointerleave',cancel);
  if(own){
   button.oncontextmenu=event=>event.preventDefault();
   button.addEventListener('keydown',event=>{const wild=event.target.closest('[data-table-wild]');if(wild&&['Enter',' '].includes(event.key)){event.preventDefault();if(!busy&&visible&&!state.winner)run(()=>rearrange(Number(wild.dataset.tableWild)));}});
  }
 });
 wireSelectedCardBrowsing();
 updateUnavailableControls();
 wireHandSorting();
 wireDrawDeck();
 updateGameTimer();
 fitResponsiveLabels();
 fitCompactPreview();
}
function queueHandLimit(){
 if(handLimitQueued||busy||!state||state.winner||!visible||me().isAI||me().hand.length<=7||pendingDrawCount(me()))return;
 handLimitQueued=true;
 queueMicrotask(()=>{
  handLimitQueued=false;
  if(state&&!state.winner&&!busy&&visible&&!me().isAI&&me().hand.length>7)void run(()=>enforceHandLimit(me()));
 });
}
async function enforceHandLimit(player){
 while(player.hand.length>7){
  if(actionTransaction){actionTransaction.locked=true;undoHistory=[];}
  const card=await choose(`${player.name}: discard down to seven`,player.hand.map(card=>[label(card),card]),`Choose ${player.hand.length-7} more card(s) to discard before playing. ${hardRules()?'Hard difficulty: each required discard uses one remaining play. You must still reach seven cards if all three plays are used.':'These required discards use no plays.'}`,player,true);
  remove(player.hand,card);state.discard.push(card);selectedCardIds.delete(card.id);
  if(hardRules())state.plays=Math.min(3,state.plays+1);
  log(`${player.name} discarded ${card.name} to reach the seven-card limit.`);saveGame(true);
 }
}
async function takeAITurns(){
 while(state && me().isAI && !state.winner){
  if(actionTransaction)actionTransaction.locked=true;undoHistory=[];
  visible=false;
  await enforceHandLimit(me());
  while(state.plays<3&&!state.winner){
   const eligible={...me(),hand:me().hand.filter(card=>card.action!=='pass'||canPassGo(me().hand,dealSettings.allowPassGoOverflow))};
   const move=aiPlay(eligible,opponents());
   if(!move)break;
   const before=state.plays;
   saveGame(true);
   await play(move.card,move.mode,move.color);
   await enforceHandLimit(me());
   checkWin();saveGame();
   if(state.plays===before)break;
  }
  if(!state.winner)await end();
 }
 if(state?.players.some(p=>p.isAI)&&!me().isAI&&!state.winner)visible=true;
}
async function run(fn){
 if(busy||state.winner)return;
 if(pendingDrawCount(me())&&!me().isAI){showBlockedPlay('Tap the deck to draw your remaining cards first.');return;}
 const actor=me(),turn=state.turn,playsBefore=state.plays;
 const snapshot={game:structuredClone(state),visible,turnHandoff,selected:[...selectedCardIds],selectedId:selectedCardId,flipped:previewFlipped};
 const transaction={locked:false,propertyNotices:[]};actionTransaction=transaction;saveGame(true);busy=true;updateUnavailableControls();
 try{
  await fn();if(visible&&!me().isAI&&!pendingDrawCount(me()))await enforceHandLimit(me());checkWin();if(!state.winner)await takeAITurns();
  if(state.turn!==turn||transaction.locked)undoHistory=[];
  else if(!actor.isAI&&JSON.stringify(state)!==JSON.stringify(snapshot.game))undoHistory.push(snapshot);
  if(undoHistory.length>20)undoHistory.shift();
 }catch(error){
  if(error instanceof CancelAction){restoreAction(snapshot);transaction.propertyNotices=[];showToast('Action cancelled. Cards and plays restored.');}
  else{console.error(error);if(!transaction.locked){restoreAction(snapshot);transaction.propertyNotices=[];}await choose('Unable to play',[['Continue',true]],error.message,null);}
 }finally{
  actionTransaction=null;
  if(state?.players.some(player=>player.isAI)&&!me().isAI)visible=true;
  busy=false;previewExpanded=false;
  if(state.turn!==turn){selectedCardIds.clear();selectedCardId=null;}
  else{for(const id of selectedCardIds)if(!me().hand.some(card=>card.id===id))selectedCardIds.delete(id);if(!selectedCardIds.has(selectedCardId))selectedCardId=[...selectedCardIds].at(-1)??null;}
  previewFlipped=selectedCardId!==null&&Boolean(cardPreferredSide(selectedCardId));render();
  const turnReminder=!state.winner&&state.turn===turn&&!actor.isAI&&playsBefore<3&&state.plays>=3?'All three plays used. Pass to end your turn.':'';
  if(turnReminder)showToast(turnReminder);
  // Report after turn/handoff messages so computer turns cannot erase the result.
  if(transaction.propertyNotices.length)reportPropertyTransfers(transaction.propertyNotices,turnReminder);
 }
}
function checkWin(){if(sets(me()).length>=3&&!state.winner){state.winner=me().name;state.finishedAt=Date.now();log(`${state.winner} wins with three complete colors!`);choose(`${state.winner} wins!`,[['Game summary',true]],'Three complete property sets. Start a new game for a rematch.',null)}}
function use(c){remove(me().hand,c);state.discard.push(c);state.plays++;log(`${me().name} played ${c.name}.`)}
async function defend(target,actor,description){
 visible=false;render();
 if(actor.isAI&&!target.isAI)await choose(`${actor.name} played ${description.split(':')[0]} against you`,[['Continue',true]],description,target);
 let responder=target,other=actor,cancelled=false,responses=0;
 while(true){
  const no=responder.hand.find(c=>c.action==='no');if(!no)return !cancelled;
  if(!responder.isAI&&!state.players.some(p=>p.isAI))await choose(`Pass to ${responder.name}`,[['Ready',true]],'An action response is available. Keep hands private.',responder);
  const yes=await choose(`${responder.name}: Just Say No?`,[['Allow action / stop countering',false],['Play Just Say No',true]],description,responder);
  if(!yes)return !cancelled;
  remove(responder.hand,no);state.discard.push(no);if(responder===me())state.plays++;
  cancelled=!cancelled;log(`${responder.name} played Just Say No.`);
  await showJustSayNo(responder,other,actor,target,description,cancelled,responses>0);responses++;
  [responder,other]=[other,responder];
 }
}
async function pay(p,to,amount){
 visible=false;render();let remaining=amount;
 if(!p.isAI)await choose(p.name+': payment due',[['Ready to pay',true]],`${to.name} is owed ${amount}M. You choose payment; no change is given.`,p);
 while(remaining>0){
  // Keep computer tie-breaks stable; choose() orders the human payment list.
  const assets=[...[...p.bank].sort((a,b)=>b.value-a.value),...p.props.filter(c=>c.value>0).sort((a,b)=>a.value-b.value),...[...p.buildings].sort((a,b)=>a.value-b.value)];
  if(!assets.length)break;
  const c=await choose(`${p.name}: ${remaining}M still owed`,assets.map(c=>[`${p.bank.includes(c)?'Bank':p.props.includes(c)?'Property':'Building'}: ${label(c)}`,c]),'',p,false,'payment');
  if(p.bank.includes(c)){remove(p.bank,c);to.bank.push(c)}
  else if(p.props.includes(c)){remove(p.props,c);to.props.push(c);normalize(p)}
  else{
   remove(p.buildings,c);to.bank.push(c);
   if(c.action==='house')for(const h of p.buildings.filter(x=>x.color===c.color)){remove(p.buildings,h);p.bank.push(h)}
  }
  remaining-=c.value;render();
 }
 log(`${p.name} paid ${amount-Math.max(remaining,0)}M toward ${amount}M owed to ${to.name}.`);
}
async function collect(targets,amount,actionName){for(const p of targets){log(`${me().name} charged ${p.name} ${amount}M for ${actionName}.`,'action');if(await defend(p,me(),`${actionName}: Pay ${amount}M to ${me().name}.`))await pay(p,me(),amount);else log(`${p.name} blocked ${actionName}.`,'action')}}
const opponents=()=>state.players.filter(p=>p!==me());
async function play(c,chosenMode=null,chosenColor=null){if(c&&!me().hand.some(card=>card.id===c.id)){if(!me().isAI)return showBlockedPlay('Only cards in your hand can be played. Banked cards are cash only and cannot return to your hand or be used for their action.');return;}if((!visible&&!me().isAI)||state.plays>=3||!c){if(!me().isAI)return showBlockedPlay(!visible?'Reveal your hand first.':state.plays>=3?'You have used all three plays. Pass to end your turn.':'Select a card to play.');return;}let mode=chosenMode||await choose(label(c),[['Cancel','cancel'],...(canBank(c)?[['Put in bank','bank']]:[]),...(c.type!=='money'?[['Play card','play']]:[])]);if(mode==='cancel')return;if(mode==='bank'){if(!canBank(c)){showBlockedPlay('Bank money, actions, or properties with a cash value. Cards without a cash value cannot be banked.');return;}remove(me().hand,c);me().bank.push(c);state.plays++;log(`${me().name} banked ${c.value}M.`);return}
 if(c.type==='property'){c.color=chosenColor||await colorFor(c,{smart:true});remove(me().hand,c);me().props.push(c);state.plays++;log(`${me().name} laid ${c.name}.`);return}
 const a=c.action,p=me();if(a==='no'||a==='double'){await choose('Keep this card for a response or rent combo',[['OK',true]],a==='no'?'Just Say No is offered when an action targets you.':'Select a Rent card to add one or two Double the Rent cards.');return}
 if(a==='pass'){if(!canPassGo(p.hand,dealSettings.allowPassGoOverflow)){showBlockedPlay('Pass Go would put your hand over seven cards. Play another card first, or enable Allow Pass Go over Seven Cards in Game Settings.');return;}use(c);const count=Math.max(2,5-p.hand.length-pendingDrawCount(p));const automatic=dealCards(p,count);log(automatic?`${p.name} drew ${count} cards.`:`${p.name}: tap the deck to draw ${count} cards.`,'draw');return}
 if(a==='house'||a==='hotel'){const eligible=buildingSets(p,a);if(!eligible.length)return choose('No eligible complete set',[['OK',true]],'Buildings need a complete street-color set. No railroads or utilities. Only one house and one hotel per set; the house must be placed first.');let color=await choose('Build on which set?',orderedColors(eligible).map(k=>[GROUPS[k].name,k]));use(c);remove(state.discard,c);c.color=color;p.buildings.push(c);log(`${p.name} built ${c.name} on ${GROUPS[color].name}.`,'property');return}
 if(a==='rent'){const tenants=opponents().filter(hasPayableAssets);if(!tenants.length){showBlockedPlay('No opponent has payable assets. Rent cannot be charged.');return;}const movable=color=>p.props.filter(card=>card.colors?.length>1&&card.colors.includes(color)&&card.color!==color);
 const rentFor=color=>{if(properties(p,color).length)return rent(p,color);const wild=movable(color)[0];return wild?rent({...p,props:[...p.props.filter(card=>card!==wild),{...wild,color}]},color):0;};
 let colors=c.colors.filter(k=>properties(p,k).length||(state.plays<2&&movable(k).length));if(!colors.length){showBlockedPlay('You need a matching property on the table to charge rent. Properties in your hand or bank do not count.');return;};let color=await choose('Charge rent on which color?',[...colors].sort((a,b)=>rentFor(a)-rentFor(b)||GROUPS[a].name.localeCompare(GROUPS[b].name)).map(k=>[`${GROUPS[k].name}: ${rentFor(k)}M${properties(p,k).length?'':' · move wild: 1 play'}`,k]));if(!properties(p,color).length){
 const wild=await choose('Move a wild to '+GROUPS[color].name+'? Costs 1 play',movable(color).map(card=>[label(card),card]));
 wild.color=color;state.plays++;normalize(p);log(`${p.name} moved a wild to ${GROUPS[color].name}.`,'wild');
 }let targets=c.value===3?[await choose('Choose a tenant',tenants.map(x=>[x.name,x]))]:tenants;let doubles=p.hand.filter(x=>x.action==='double');let max=Math.min(doubles.length,2-state.plays);let n=max>0?await choose('Add Double the Rent?',Array.from({length:max+1},(_,i)=>[`${i} doubler${i===1?'':'s'} · ${rent(p,color)*2**i}M · ${i+1} plays`,i])):0;use(c);for(let i=0;i<n;i++)use(doubles[i]);for(const target of targets){if(hasPayableAssets(target))await collect([target],rent(p,color)*2**n,c.name);else log(`${target.name} has no payable assets and pays 0M rent.`)}return}
 if(a==='debt'||a==='birthday'){let targets=a==='birthday'?opponents():[await choose('Who owes you 5M?',opponents().map(x=>[x.name,x]))];use(c);await collect(targets,a==='debt'?5:2,c.name);return}
 let targets=opponents().flatMap(x=>a==='breaker'?sets(x).map(color=>({p:x,color})):x.props.filter(card=>!complete(x,card.color)).map(card=>({p:x,card})));
 targets.sort((left,right)=>GROUPS[left.color||left.card.color].name.localeCompare(GROUPS[right.color||right.card.color].name)||left.p.name.localeCompare(right.p.name)||(left.card?.name||'').localeCompare(right.card?.name||''));
 if(!targets.length)return choose('No eligible opponent properties',[['OK',true]]);let own;if(a==='forced'){let options=p.props.filter(x=>!complete(p,x.color));if(!options.length)return choose('You need a property outside a full set',[['OK',true]]);own=await choose('Choose your property to give',options.sort((a,b)=>GROUPS[a.color].name.localeCompare(GROUPS[b.color].name)||a.value-b.value||a.name.localeCompare(b.name)).map(x=>[label(x),x]));}
 let t=await choose(a==='breaker'?'Steal which complete set?':'Choose a property',targets.map(t=>[`${t.p.name} · ${t.card?label(t.card):GROUPS[t.color].name}`,t]));
 const requested=a==='breaker'?[...properties(t.p,t.color),...t.p.buildings.filter(card=>card.color===t.color)]:[t.card];
 const description=`${c.name}: ${p.name} will take ${requested.map(label).join('; ')} from ${t.p.name}${own?` and give ${label(own)} to ${t.p.name}` :''}.`;
 use(c);if(!await defend(t.p,p,description)){log(`${t.p.name} blocked ${c.name}.`,'action');return;}
 const taken=a==='breaker'?[...properties(t.p,t.color),...t.p.buildings.filter(card=>card.color===t.color)]:[t.card];
 if(a==='breaker'){
  for(const card of taken){const from=card.type==='property'?t.p.props:t.p.buildings,to=card.type==='property'?p.props:p.buildings;remove(from,card);to.push(card);}
 }else{
  remove(t.p.props,t.card);p.props.push(t.card);
  if(own){remove(p.props,own);t.p.props.push(own)}
 }
 const notice={action:a,title:`${p.name} · ${c.name}`,items:[...taken.map(card=>`Taken from ${t.p.name}: ${label(card)}`),...(own?[`Given to ${t.p.name}: ${label(own)}`]:[])]};
 for(const item of notice.items)log(`${notice.title}: ${item}`);
 if(actionTransaction)actionTransaction.propertyNotices.push(notice);
 else reportPropertyTransfers([notice]);
}
async function rearrange(cardId=null){
 if(!visible||!state||state.winner)return;
 if(state.plays>=3){showToast('You have used all three plays. Pass to end your turn.');return;}
 const wilds=me().props.filter(card=>card.colors.length>1).sort((a,b)=>GROUPS[a.color].name.localeCompare(GROUPS[b.color].name)||a.value-b.value||a.name.localeCompare(b.name));
 if(!wilds.length)return;
 const card=cardId===null?await choose('Move a wild property',[['Cancel',null],...wilds.map(card=>[label(card),card])]):wilds.find(card=>card.id===cardId);
 if(!card)return;
 const detail=`Currently ${GROUPS[card.color].name}. Changing a played wild’s color uses one play dot in every difficulty and may break a complete set. If the set becomes incomplete, its buildings move to your bank.`;
 const color=await choose('Choose the property color',[['Cancel',null],...orderedColors(card.colors).map(color=>[GROUPS[color].name,color])],detail);
 if(color&&color!==card.color){card.color=color;state.plays++;normalize(me());log(`${me().name} moved a wild to ${GROUPS[color].name}.`);}
}
// Outstanding human draws are saved with the player, so reload cannot duplicate them.
const pendingDrawCount=player=>Math.max(0,Number(player?.pendingDraw)||0);
function dealCards(player,count){
 if(dealSettings.automaticDealing||player.isAI){draw(state,player,count);return true;}
 player.pendingDraw=pendingDrawCount(player)+count;
 return false;
}
function completeAutomaticDraws(){
 if(!state||!dealSettings.automaticDealing)return;
 for(const player of state.players){const count=pendingDrawCount(player);if(count){draw(state,player,count);delete player.pendingDraw;}}
}
function wireDrawDeck(){
 const player=me(),pending=pendingDrawCount(player);
 for(const button of document.querySelectorAll('#game .draw-deck')){
  if(pending&&!player.isAI){
   button.setAttribute('aria-label',`Draw a card. ${pending} card${pending===1?'':'s'} still to draw.`);
   button.querySelector('.deck-label').textContent=`Draw (${pending})`;
   button.onclick=drawManualCard;
  }
 }
}
async function drawManualCard(){
 if(busy||!state||state.winner||!visible||me().isAI||!pendingDrawCount(me()))return;
 busy=true;undoHistory=[];
 const player=me(),before=player.hand.length;
 draw(state,player,1);player.pendingDraw--;
 const card=player.hand.length>before?player.hand.at(-1):null;
 if(!card)delete player.pendingDraw;
 if(!player.pendingDraw)delete player.pendingDraw;
 if(card)log(`${player.name} drew a card.`,'draw');
 // Commit the draw before opening the preview. Refresh must not roll it back.
 saveGame();render();
 try{
  if(card)await showDrawnCard(card,pendingDrawCount(player));
  else showToast('The draw pile and discard pile are empty.');
 }finally{busy=false;render();}
}
function showDrawnCard(card,remaining){
 const dialog=$('#drawn-card-dialog');
 let flipped=false;
 const paint=()=>{$('#drawn-card-face').innerHTML=modernFace(card,{flipped,describeRent:true});};
 paint();
 $('#drawn-card-title').textContent='Card drawn';
 $('#drawn-card-remaining').textContent=remaining?`${remaining} more card${remaining===1?'':'s'} to draw. Close, then tap the deck.`:'Added to your hand. Close to continue.';
 const flip=$('#drawn-card-flip');flip.hidden=!(card.type==='property'&&card.colors.length===2);
 flip.onclick=()=>{flipped=!flipped;paint();};
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{dialog.querySelector('.drawn-card-body').scrollTop=0;resolve();},{once:true});
  $('#drawn-card-close').onclick=()=>dialog.close();
  dialog.showModal();
 });
}

async function end(){const ending=me().name;selectedCardIds.clear();selectedCardId=null;lastCardTap=null;await enforceHandLimit(me());state.turn=(state.turn+1)%state.players.length;state.plays=0;visible=false;turnHandoff=true;const count=Math.max(2,5-me().hand.length-pendingDrawCount(me()));const automatic=dealCards(me(),count);log(automatic?`${me().name} drew ${count} cards.`:`${me().name}: tap the deck to draw ${pendingDrawCount(me())} cards.`,'draw');log(`${me().name} begins their turn.`);if(!state.players.some(player=>player.isAI)||!me().isAI)showToast(`${me().name}’s turn.`);saveGame()}
// Size only the setup dialog; never scroll the document in response to keyboard panning.
let setupViewportFrame=0;
let releaseSetupScrollLock=null;
function lockSetupScrolling(){
 releaseSetupScrollLock?.();
 const documents=[document];
 try{if(window.parent!==window&&window.parent.document.querySelector('#gameFrame')===window.frameElement)documents.push(window.parent.document);}catch{}
 const cleanups=documents.map(doc=>{
  const view=doc.defaultView,scrollX=view.scrollX,scrollY=view.scrollY;
  const style=doc.createElement('style');
  style.textContent='html.deal-setup-locked{overflow:hidden!important;overscroll-behavior:none!important}html.deal-setup-locked body{overflow:hidden!important;overscroll-behavior:none!important}';
  doc.head.append(style);doc.documentElement.classList.add('deal-setup-locked');
  // iOS can pan the visual viewport despite overflow:hidden, including across
  // an iframe boundary. Cancel the gesture in both documents while setup owns it.
  let lastTouchY=0;
  const trackTouch=event=>{lastTouchY=event.touches[0]?.clientY||0;};
  const stopPan=event=>{
   const section=event.target.closest?.('#setup-wizard [data-wizard-step]');
   const touchY=event.touches?.[0]?.clientY;
   const delta=typeof touchY==='number'?lastTouchY-touchY:event.deltaY;
   if(typeof touchY==='number')lastTouchY=touchY;
   if(section&&section.scrollHeight>section.clientHeight+1&&
      ((delta>0&&section.scrollTop+section.clientHeight<section.scrollHeight-1)||(delta<0&&section.scrollTop>0)))return;
   if(event.cancelable)event.preventDefault();
  };
  doc.addEventListener('touchstart',trackTouch,{passive:true,capture:true});
  doc.addEventListener('touchmove',stopPan,{passive:false,capture:true});
  doc.addEventListener('wheel',stopPan,{passive:false,capture:true});
  view.scrollTo(0,0);
  return ()=>{
   doc.removeEventListener('touchstart',trackTouch,true);doc.removeEventListener('touchmove',stopPan,true);doc.removeEventListener('wheel',stopPan,true);
   doc.documentElement.classList.remove('deal-setup-locked');style.remove();view.scrollTo(scrollX,scrollY);
  };
 });
 releaseSetupScrollLock=()=>{cleanups.forEach(cleanup=>cleanup());releaseSetupScrollLock=null;};
}
$('#setup-wizard').addEventListener('close',()=>releaseSetupScrollLock?.());
window.addEventListener('pagehide',()=>releaseSetupScrollLock?.());
window.addEventListener('muha-host-leave',()=>releaseSetupScrollLock?.());

function syncSetupViewport(){
 const wizard=$('#setup-wizard');
 let viewport=window.visualViewport, frameTop=0;
 try{if(window.parent!==window){viewport=window.parent.visualViewport;frameTop=window.frameElement.getBoundingClientRect().top;}}catch{}
 const top=0;
 const bottom=Math.min(innerHeight,(viewport?.offsetTop||0)+(viewport?.height||innerHeight)-frameTop);
 wizard.style.setProperty('--setup-top',`${top}px`);
 wizard.style.setProperty('--setup-height',`${Math.max(80,bottom-top)}px`);
}
function scheduleSetupViewport(){
 cancelAnimationFrame(setupViewportFrame);
 setupViewportFrame=requestAnimationFrame(()=>{setupViewportFrame=0;syncSetupViewport();});
}
let setupViewport=window.visualViewport;
try{if(window.parent!==window)setupViewport=window.parent.visualViewport;}catch{}
setupViewport?.addEventListener('resize',scheduleSetupViewport);
setupViewport?.addEventListener('resize',syncToastViewport);
setupViewport?.addEventListener('scroll',syncToastViewport);
window.addEventListener('resize',syncToastViewport);
setupViewport?.addEventListener('scroll',scheduleSetupViewport);
window.addEventListener('resize',scheduleSetupViewport);
window.addEventListener('pagehide',()=>{setupViewport?.removeEventListener('resize',scheduleSetupViewport);setupViewport?.removeEventListener('scroll',scheduleSetupViewport);setupViewport?.removeEventListener('resize',syncToastViewport);setupViewport?.removeEventListener('scroll',syncToastViewport);});
$('#setup-wizard').addEventListener('focusin',scheduleSetupViewport);
function setup() {
  $('#setup-content').innerHTML = `<form class="setup" id="setup-form" novalidate>
    <div class="wizard-panel">
      <section data-wizard-step="1"><h3>Choose your opponents</h3><label for="opponent-mode">Mode <select id="opponent-mode"><option value="ai" selected>Human vs AI</option><option value="human">Human vs human</option></select></label><p>Choose the total number of players. In AI mode, the other seats are computer opponents.</p><label for="count">Players <select id="count" required><option>2</option><option>3</option><option>4</option></select></label><div id="ai-difficulty-field"><label for="ai-difficulty">Difficulty <select id="ai-difficulty" aria-describedby="ai-difficulty-help"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label><p id="ai-difficulty-help">Easy uses the original computer strategy. Normal builds different color sets and targets opponents close to winning. Hard protects sets, saves cash and steals, and charges one play per discard or wild flip. Easy and Normal hand flips are free. Reassigning a played wild costs one play in every difficulty.</p></div></section>
      <section data-wizard-step="2" hidden><h3>Who’s at the table?</h3><p class="setup-required">Enter a different name for everyone. All player names are required.</p><div id="names"></div></section>
      <section data-wizard-step="3" hidden><h3>Ready to deal?</h3><p>Each player gets five private cards. The first player draws two more to start.</p><small class="name-check-reminder">Check that these are the names you want before dealing.</small><ul id="wizard-review"></ul><p id="wizard-replace" hidden>Dealing starts a new game and replaces the current one.</p></section>
    </div>
    <div class="wizard-actions"><button id="wizard-back" type="button" hidden>← Back</button><button id="start" type="submit" class="primary">Continue →</button></div>
  </form>`;
  let wizardStep = 1;
  function showStep(step) {
    wizardStep = step;
    $('#setup-wizard').dataset.step=String(step);
    document.querySelectorAll('[data-wizard-step]').forEach(section=>section.hidden=Number(section.dataset.wizardStep)!==step);
    $('#wizard-progress').textContent = `Step ${step} of 3 · ${['Players', 'Names', 'Review'][step-1]}`;
    $('#wizard-back').hidden = step === 1;
    $('#start').textContent = step === 3 ? (dealSettings.automaticDealing?'Deal the cards →':'Start game →') : 'Continue →';
    $('#wizard-title').focus({preventScroll:true});
    $('#setup-wizard').scrollTop=0;
    syncSetupViewport();
    document.querySelector(`[data-wizard-step="${step}"]`).scrollTop=0;
    fitResponsiveLabels();
  }
  $('#wizard-back').onclick=()=>showStep(wizardStep-1);
  function names() {
    const previous = [...document.querySelectorAll('#names input')].map(input=>input.readOnly ? '' : input.value);
    $('#names').innerHTML = Array.from({length:Number($('#count').value)}, (_,i)=>`
      <label for="player-name-${i}">Player ${i+1} name <span class="required-label">(required)</span></label>
      <input id="player-name-${i}" name="player-${i+1}" required aria-required="true" data-name-limit="12" title="Maximum 12 characters" placeholder="Enter player ${i+1}’s name" aria-describedby="player-error-${i}" autocomplete="off" value="${esc($('#opponent-mode').value==='ai'&&i>0?'Computer '+i:previous[i] || '')}" ${$('#opponent-mode').value==='ai'&&i>0?'readonly aria-label="Computer opponent '+i+'"':''}>
      <p class="setup-error" id="player-error-${i}" hidden></p>`).join('');
    document.querySelectorAll('#names input:not([readonly])').forEach(input=>{
      const exceedsLimit=text=>input.value.length-(input.selectionEnd-input.selectionStart)+text.length>12;
      const warnLimit=()=>showToast('Maximum 12 characters.',{mandatory:true});
      input.addEventListener('beforeinput',event=>{
        if(event.inputType?.startsWith('insert')&&event.data&&exceedsLimit(event.data)){
          event.preventDefault();warnLimit();
        }
      });
      input.addEventListener('paste',event=>{
        const text=event.clipboardData?.getData('text');
        if(text&&exceedsLimit(text)){event.preventDefault();warnLimit();}
      });
    });
    document.querySelectorAll('#names input').forEach(input=>input.addEventListener('input',()=>{
      if(input.value.length>12){input.value=input.value.slice(0,12);showToast('Maximum 12 characters.',{mandatory:true});}
      input.removeAttribute('aria-invalid');
      document.getElementById(input.getAttribute('aria-describedby')).hidden = true;
    }));
  }
  $('#count').onchange = names;
  $('#opponent-mode').onchange = ()=>{const human=$('#opponent-mode').value==='human';$('#ai-difficulty-field').hidden=human;$('#ai-difficulty').disabled=human;names()};
  names();
  showStep(1);
  syncSetupViewport();
  lockSetupScrolling();
  $('#setup-wizard').showModal();
  $('#setup-wizard').scrollTop=0;
  $('#wizard-title').focus({preventScroll:true});
  fitResponsiveLabels();
  let validating = false;
  $('#setup-form').onsubmit = async event => {
    event.preventDefault();
    if (validating) return;
    if(wizardStep === 1) {showStep(2);return;}
    const inputs = [...document.querySelectorAll('#names input')];
    const playerNames = inputs.map(input=>input.value.trim());
    const count = Number($('#count').value);
    const errors = [];
    let firstInvalid;
    if (!Number.isInteger(count) || count < 2 || count > 4 || inputs.length !== count) {
      errors.push('Choose between 2 and 4 players.');
      firstInvalid = $('#count');
    }
    inputs.forEach((input, i)=>{
      const name = playerNames[i];
      const duplicate = name && playerNames.some((other,j)=>j!==i && other.toLocaleLowerCase()===name.toLocaleLowerCase());
      const error = !name ? `Enter a name for Player ${i+1}.` : name.length>12 ? `Player ${i+1}’s name must be 12 characters or fewer.` : duplicate ? `Player ${i+1} needs a different name. Each player name must be unique.` : '';
      const message = document.getElementById(input.getAttribute('aria-describedby'));
      message.textContent = error;
      message.hidden = !error;
      if (error) {
        input.setAttribute('aria-invalid', 'true');
        firstInvalid ||= input;
        errors.push(error);
      } else input.removeAttribute('aria-invalid');
    });
    if (errors.length) {
      validating = true;
      await choose('Finish setting up your game', [['Back to setup', true]], errors.join(' '));
      validating = false;
      firstInvalid.focus();
      return;
    }
    if(wizardStep === 2) {
      $('#wizard-review').innerHTML=playerNames.map((name,index)=>`<li><span>${$('#opponent-mode').value==='ai'&&index>0?`AI opponent · ${({easy:'Easy',normal:'Normal',hard:'Hard'})[$('#ai-difficulty').value]}`:'Player '+(index+1)}</span> <strong>${esc(name)}</strong></li>`).join('');
      $('#wizard-replace').hidden = !state;
      showStep(3);
      return;
    }
    undoHistory=[];
    toastQueue.length=0;clearTimeout(toastTimer);$('#game-toast').hidden=true;
    state = createGame(playerNames,{deal:dealSettings.automaticDealing});
    state.difficulty=$('#opponent-mode').value==='ai'?$('#ai-difficulty').value:'normal';
    state.players.forEach((player,i)=>{player.isAI=$('#opponent-mode').value==='ai'&&i>0;if(player.isAI)player.aiDifficulty=$('#ai-difficulty').value;});
    if(!dealSettings.automaticDealing)for(const player of state.players){if(player.isAI)draw(state,player,5);else player.pendingDraw=5;}
    selectedCardIds.clear();selectedCardId=null;previewFlipped=false;previewExpanded=false;lastCardTap=null;
    $('#setup-wizard').close();
    $('#log').innerHTML='';
    $('.history').hidden=false;
    visible = state.players.some(p=>p.isAI);
    turnHandoff=!visible;
    dealCards(me(),2);
    log(dealSettings.automaticDealing?'Cards dealt. First to three different complete colors wins.':'Game ready. Tap the deck to draw your cards. First to three different complete colors wins.');
    if(state.players.some(p=>p.isAI))log(`Computer difficulty: ${({easy:'Easy',normal:'Normal',hard:'Hard'})[$('#ai-difficulty').value]}.`);
    render();
    if(window.parent!==window)window.parent.postMessage({type:'muha-deal-started'},location.origin);
  };
}
$('#new').onclick=()=>{if(busy||$('#choice').open||$('#setup-wizard').open||$('#table-viewer').open)return;setup()};
$('#wizard-cancel').onclick=()=>$('#setup-wizard').close();
$('#rules').onclick=()=>{if(busy){showToast('Finish the current action or computer turn first.');return;}openTableViewer('rules')};
$('.history').hidden=true;

// A device preference shared by all seats; no hand or game state is stored.
const tableColor = document.querySelector('#table-color');
const tableHex = document.querySelector('#table-hex');
const defaultTableColor = tableColor.defaultValue;
const tableColorKey = 'muha-monopoly-deal-modern-table-color';
function setTableColor(color, { save = true } = {}) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return;
  document.documentElement.style.setProperty('--modern-table-background', color);
  // Use relative luminance to choose readable text on any custom table color.
  const [red, green, blue] = color.slice(1).match(/.{2}/g).map(hex => {
    const channel = parseInt(hex, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  $('#setup-wizard').style.setProperty('--setup-text', luminance > 0.179 ? '#000' : '#fff');
  if(window.parent!==window)window.parent.postMessage({type:'muha-deal-background',color},location.origin);
  tableColor.value = color;
  tableHex.value = color.toUpperCase();
  tableHex.setCustomValidity('');
  tableHex.removeAttribute('aria-invalid');
  document.querySelectorAll('[data-table-color]').forEach(button => {
    const selected = button.dataset.tableColor.toLowerCase() === color.toLowerCase();
    button.setAttribute('aria-pressed', String(selected));
    button.querySelector('.preset-check').textContent = selected ? '✓' : '';
  });
  if (save) {
    try { localStorage.setItem(tableColorKey, color); } catch { /* Storage may be unavailable. */ }
  }
}
tableColor.addEventListener('input', () => setTableColor(tableColor.value));
document.querySelector('#reset-color').addEventListener('click', () => setTableColor(defaultTableColor));

tableHex.addEventListener('input', () => {
  const color = tableHex.value.trim();
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    setTableColor(color);
  } else {
    tableHex.setCustomValidity('Enter # followed by six hex digits, for example #0B211E.');
    tableHex.setAttribute('aria-invalid', 'true');
  }
});
tableHex.addEventListener('change', () => tableHex.reportValidity());

document.querySelectorAll('[data-table-color]').forEach(button => {
  button.addEventListener('click', () => setTableColor(button.dataset.tableColor));
});

// Only public table cards appear here; private hands and the draw order stay hidden.
let tableViewIndex = 0;
function tableViews() {
  const guideViews = [{key:'rules',title:'Rules',description:'A step-by-step guide to playing Monopoly Deal.'},{key:'cards',title:'Cards',description:'Browse every card design. Use the arrows or Left/Right keys.'},{key:'release-notes',title:'Release notes',description:''}];
  if (!state) return guideViews;
  return [
    {key:'discard', kind:'deck', title:'Discard pile', cards:[...state.discard].reverse(), description:'Newest discard first. These cards may return when the draw pile runs out.'},
    ...state.players.flatMap((player, index) => [
      {key:`bank-${index}`, kind:'bank', ownerIndex:index, title:`${player.name}’s bank`, cards:[...player.bank].sort((a,b)=>a.value-b.value||a.name.localeCompare(b.name)), description:`${player.bank.reduce((total, card) => total + card.value, 0)}M in the bank. Money, valued action cards, and valued properties can be banked in every difficulty. Banked cards are cash only and cannot be played or returned to hand.`, bank:true},
      {key:`properties-${index}`, kind:'properties', ownerIndex:index, title:`${player.name}’s properties`, cards:[...player.props].sort((a,b)=>a.value-b.value).concat([...player.buildings].sort((a,b)=>a.value-b.value)), description:`${sets(player).length} of 3 complete colors. Properties and buildings on the table.`}
    ]),
    {key:'activity', title:'Table activity', activity:state.log, description:'Most recent event first.'}, ...guideViews
  ];
}
function showTableView(index) {
  detachCatalogNavigation();detachCatalogNavigation=()=>{};
  const views = tableViews();
  tableViewIndex = (index + views.length) % views.length;
  const view = views[tableViewIndex];
  const modernPublic = state && (view.kind || view.key === 'activity');
  $('#table-viewer').dataset.view = view.key;
  $('#table-viewer').dataset.modernPublic = String(Boolean(modernPublic));
  $('#table-viewer').dataset.guide = String(!modernPublic);
  $('#table-view-title').textContent = modernPublic ? (view.kind === 'deck' ? 'Deck & discard' : view.title) : 'Game guide';
  $('#table-view-description').textContent = view.description;
  $('#table-view-position').textContent = `${tableViewIndex + 1} of ${views.length}`;
  $('#table-view-category').replaceChildren(...views.map((entry, i) => {
    const option = document.createElement('option');
    option.value = i;
    option.textContent = entry.title;
    option.selected = i === tableViewIndex;
    return option;
  }));
  const tools = $('#modern-table-tools');
  const toolsScroll = tools.querySelector('.modern-section-nav')?.scrollLeft || 0;
  tools.innerHTML = modernPublic ? modernViewerTools(state, view) : '';
  tools.hidden = !tools.innerHTML;
  if(tools.querySelector('.modern-section-nav'))tools.querySelector('.modern-section-nav').scrollLeft=toolsScroll;
  tools.querySelectorAll('[data-modern-view]').forEach(button => {
    button.onclick = () => {
      const next = tableViews().findIndex(entry => entry.key === button.dataset.modernView);
      if(next < 0)return;
      const section = button.dataset.modernSection;
      showTableView(next);
      tools.querySelector(`[data-modern-section="${section}"]`)?.focus({preventScroll:true});
      revealModernSection();
    };
  });
  tools.querySelector('#modern-view-owner')?.addEventListener('change', event => {
    const next = tableViews().findIndex(entry => entry.key === `${view.kind}-${event.target.value}`);
    if(next < 0)return;
    showTableView(next);
    $('#modern-view-owner')?.focus({preventScroll:true});
  });
  const content = $('#table-view-content');
  content.setAttribute('aria-label', view.title);
  if (modernPublic) {
    content.innerHTML = modernViewerContent(state, view);
  } else if (view.key === 'release-notes') {
    content.innerHTML = releaseNotesHTML();
  } else if (view.key === 'rules') {
    content.innerHTML = guideRulesHTML();
  } else if (view.key === 'cards') {
    showCardDesign();
  }
  paginateViewer($('#table-viewer'),content);
  if(view.key==='cards')detachCatalogNavigation=attachHorizontalNavigation(content,direction=>{designIndex+=direction;showCardDesign();});
  content.scrollTop = 0;
  $('.table-view-body').scrollTop = 0;
  fitResponsiveLabels();
}
function guideRulesHTML() {
  const topics = GUIDE_RULES.map(([title],index)=>`<li><a href="#guide-rule-${index}" data-guide-topic>${esc(title)}</a></li>`).join('');
  const ruleSection = ([title,items,status],index) => {
    const heading = index === undefined
      ? `<h3>${esc(title)}</h3>`
      : `<h3 id="guide-rule-${index}" tabindex="-1">${esc(title)}</h3>`;
    return `<section${status==='fixed'?' class="guide-fixed-issue"':''}>${heading}${
      status==='fixed'
        ? `<h4>Fixed</h4>${items.map(item=>`<p>${esc(item)}</p>`).join('')}`
        : `<ul>${items.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`
    }</section>`;
  };
  return `<article class="guide-rules"><h2>How to play</h2><details class="guide-topics"><summary>Jump to a rule</summary><ul>${topics}</ul></details>
    ${GUIDE_RULES.map(ruleSection).join('')}
    <details class="guide-reference"><summary>Display and control reference</summary>${GUIDE_REFERENCE.map(entry=>ruleSection(entry)).join('')}</details></article>`;
}

function releaseNotesHTML() {
  const [[current,changes],...history] = RELEASE_NOTES;
  const groups = items => releaseNoteGroups(items).map(([category,bullets])=>
    `<section><h4>${esc(category)}</h4><ul>${bullets.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`).join('');
  return `<article class="guide-rules guide-release-notes">
    <header><h2>What’s New</h2><p>A clearer game guide, consistent card artwork, and updated table tools.</p></header>
    <section class="guide-latest" aria-label="Latest Version"><h3>Latest Version · ${esc(current)}</h3>${groups(changes)}</section>
    <section aria-label="Version History"><h3>Version History</h3>${history.map(([title,items])=>`<details><summary>${esc(title)}</summary>${groups(items)}</details>`).join('')}</section>
    <p><a class="release-history-link" href="../../about.html#monopoly-deal" target="_blank" rel="noopener">Casino game version history</a></p>
  </article>`;
}

function revealModernSection() {
  const button = $('#modern-table-tools [aria-current="page"]');
  const nav = button?.closest('.modern-section-nav');
  if(button && nav){
    const item=button.getBoundingClientRect(),bounds=nav.getBoundingClientRect();
    if(item.left<bounds.left)nav.scrollLeft-=bounds.left-item.left;
    else if(item.right>bounds.right)nav.scrollLeft+=item.right-bounds.right;
  }
  return button;
}
function openTableViewer(key) {
  if ($('#choice').open) return;
  const index = tableViews().findIndex(view=>view.key===key);
  showTableView(Math.max(index, 0));
  if (!$('#table-viewer').open) $('#table-viewer').showModal();
  revealModernSection();
  fitResponsiveLabels();
}
$('#table-view-previous').onclick = () => showTableView(tableViewIndex - 1);
$('#table-view-next').onclick = () => showTableView(tableViewIndex + 1);
$('#table-view-category').onchange = event => {
  showTableView(Number(event.target.value));
  if($('#table-viewer').dataset.modernPublic === 'true')revealModernSection()?.focus({preventScroll:true});
};
$('#table-view-content').addEventListener('click',async event=>{
 const topic=event.target.closest('[data-guide-topic]');
 if(topic){
  event.preventDefault();
  const heading=document.getElementById(topic.hash.slice(1));
  topic.closest('details').open=false;
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:'start'});
  return;
 }
 browsePropertyStack(event);
 const control=event.target.closest('[data-move-wild],[data-change-wild]');
 if(!control||busy||!visible||state?.winner||$('#table-viewer').dataset.view!==`properties-${state.turn}`)return;
 const cardId=Number(control.dataset.moveWild||control.dataset.changeWild),key=`properties-${state.turn}`;
 const card=me().props.find(card=>card.id===cardId),oldColor=card?.color;
 await run(()=>rearrange(cardId));
 if($('#table-viewer').open&&card?.color!==oldColor)showTableView(tableViews().findIndex(view=>view.key===key));
});
$('#table-view-close').onclick = () => $('#table-viewer').close();
$('#table-viewer').addEventListener('keydown', event => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if ($('#table-viewer').dataset.view === 'rules' || $('#table-viewer').dataset.view === 'release-notes') return;
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    if (tableViews()[tableViewIndex].key === 'cards') {designIndex += direction;showCardDesign();} else {
      const buttons=$('#table-viewer .content-page-nav')?.querySelectorAll('button');
      const button=buttons?.[direction<0?0:1];
      if(button&&!button.disabled)button.click();
    }
  }
});

let designIndex = 0;
let designFilter = 'all';
const designs = cardDesigns();
function showCardDesign() {
  const focusedArrow = ['design-previous', 'design-next'].includes(document.activeElement?.id) ? document.activeElement.id : null;
  const filtered = designs.filter(card=>designFilter==='all'||card.type===designFilter);
  designIndex = (designIndex + filtered.length) % filtered.length;
  const card = filtered[designIndex];
  $('#table-view-content').innerHTML = `<div class="catalog-browser-tools"><label for="catalog-type">Type</label><select id="catalog-type"><option value="all">All cards</option><option value="property">Properties</option><option value="action">Action cards</option><option value="money">Money</option></select><span class="catalog-position" aria-live="polite">${designIndex+1} / ${filtered.length}</span><span class="catalog-copy-count">Deck: ${card.copies} ${card.copies===1?'copy':'copies'}</span></div><div class="catalog-stage">
    <button type="button" id="design-previous" class="catalog-arrow" aria-label="Previous card design">‹</button>
    <article class="catalog-face" data-type="${card.type}" data-building="${card.action || ''}" aria-label="${esc(card.name)} card">
      <div class="modern-catalog-face">${modernFace(card,{describeRent:true})}</div>
    </article><button type="button" id="design-next" class="catalog-arrow" aria-label="Next card design">›</button></div>`;
  $('#catalog-type').value=designFilter;
  $('#catalog-type').onchange=event=>{designFilter=event.target.value;designIndex=0;showCardDesign();$('#catalog-type').focus()};
  $('#design-previous').onclick=()=>{designIndex--;showCardDesign()};
  $('#design-next').onclick=()=>{designIndex++;showCardDesign()};
  $('#table-view-content').scrollTop=0;
  if (focusedArrow) document.getElementById(focusedArrow).focus({preventScroll:true});
  fitResponsiveLabels();
}

// Leave typing intact while blocking selection gestures throughout the game.
document.addEventListener('selectstart', event => {
  if (!event.target.closest('input, textarea, [contenteditable="true"], .guide-rules')) event.preventDefault();
});
document.addEventListener('keydown', event => {
  if (event.target.closest('input, textarea, [contenteditable="true"], .guide-rules')) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') event.preventDefault();
});

// One card-table appearance. Saved table colors remain available.
let savedColor;
try { savedColor = localStorage.getItem(tableColorKey); } catch { /* Storage may be unavailable. */ }
setTableColor(/^#[0-9a-f]{6}$/i.test(savedColor) ? savedColor : defaultTableColor, { save: false });
render();

// Refit after rotation, split-screen resizing, browser zoom, or container resizing.
let labelResizeFrame;
function scheduleLabelFit(){cancelAnimationFrame(labelResizeFrame);labelResizeFrame=requestAnimationFrame(()=>{updateGameTimer();fitResponsiveLabels();fitCompactPreview();});}
window.addEventListener('resize',scheduleLabelFit);
window.visualViewport?.addEventListener('resize',scheduleLabelFit);
let lastLabelWidth=-1;
const labelResizeObserver=new ResizeObserver(entries=>{
 const width=entries[0].contentRect.width;
 if(Math.abs(width-lastLabelWidth)>.5){lastLabelWidth=width;scheduleLabelFit();}
});
labelResizeObserver.observe(document.querySelector('main'));

// Planned desktop game management is presentation only; it performs no file I/O.
function upcomingGameSettings(){
 const section=document.createElement('section');
 section.className='upcoming-game-settings';
 section.setAttribute('aria-labelledby','upcoming-title');
 section.innerHTML=`<h3 id="upcoming-title">Coming Soon</h3><p><strong>No Mercy difficulty: planned.</strong> Combine the Monopoly Deal No Mercy edition cards with our Hard rules, including property banking, discard costs, and wild-flip costs. Not playable yet; the complete card list and debt interactions are still being verified.</p><p>Coming soon: game sounds for interactions, card plays, and wild flips, plus more card and interaction animations. These features are planned and are not available yet.</p><p>Named games, saved games, backup, and restore are planned for the desktop app. These features are not available yet. The current deal recovers in this tab after a reload; your current hand visibility is preserved.</p><label for="planned-game-name">Game Name <span>Coming Soon</span></label><input id="planned-game-name" type="text" placeholder="Name your game" disabled aria-describedby="upcoming-title"><div class="upcoming-actions">${['Save Game','Load Game','Backup','Restore'].map(label=>`<button type="button" aria-disabled="true" data-unavailable-reason="${label} is coming soon for the desktop app.">${label}</button>`).join('')}</div>`;
 return section;
}

function openGameSettings(){
 if(busy){showToast('Finish the current action or computer turn first.');return;}
 if(document.querySelector('dialog[open]'))return;
 const dialog=$('#appearance-dialog');
 if(window.parent===window){dialog.querySelector('.settings-content').append(document.querySelector('.table-settings'),document.querySelector('.upcoming-game-settings'));}
 dialog.showModal();
 dialog.querySelector('.settings-content').scrollTop=0;
 dialog.querySelector('button').focus({preventScroll:true});
}
// The same settings dialog is available from the starting screen and utility bar.
{

 const appearance=document.createElement('dialog');
 appearance.id='appearance-dialog';
 appearance.setAttribute('aria-labelledby','appearance-title');
 appearance.innerHTML='<div class="wizard-heading"><h2 id="appearance-title">Game Settings</h2><button type="button">Close</button></div><div class="settings-content"></div>';
 const notifications=document.createElement('fieldset');
 notifications.className='toast-settings';notifications.innerHTML='<legend>Toast Notifications</legend><p>Sly Deal, Forced Deal, and every played Just Say No always show an overlay until dismissed, even when toast notifications are off.</p><label><input type="checkbox" data-toast-type="all"> Enable Toast Notifications</label>'+Object.entries(toastTypes).map(([key,label])=>`<label><input type="checkbox" data-toast-type="${key}"> ${label}</label>`).join('');
 for(const input of notifications.querySelectorAll('input')){
  input.checked=toastPreferences[input.dataset.toastType]!==false;
  input.disabled=input.dataset.toastType!=='all'&&toastPreferences.all===false;
  input.onchange=()=>{
   toastPreferences[input.dataset.toastType]=input.checked;
   try{localStorage.setItem(toastPreferenceKey,JSON.stringify(toastPreferences));}catch{}
   toastQueue.length=0;clearTimeout(toastTimer);$('#game-toast').hidden=true;
   for(const option of notifications.querySelectorAll('input[data-toast-type]:not([data-toast-type=all])'))option.disabled=toastPreferences.all===false;
  };
 }
 const duration=document.createElement('label');
 duration.className='toast-duration-setting';duration.htmlFor='toast-duration';
 duration.innerHTML='Display Duration (seconds)<input id="toast-duration" type="number" min="1" max="30" step="1" inputmode="numeric"><small>1–30 seconds. New routine messages still replace older ones.</small>';
 const durationInput=duration.querySelector('input');durationInput.value=toastDurationSeconds();
 durationInput.onchange=()=>{
  const seconds=Number(durationInput.value);
  if(!durationInput.value||!Number.isFinite(seconds)||seconds<1||seconds>30){durationInput.value=toastDurationSeconds();return;}
  toastPreferences.durationSeconds=seconds;
  try{localStorage.setItem(toastPreferenceKey,JSON.stringify(toastPreferences));}catch{}
 };
 const placement=document.createElement('label');placement.className='toast-placement-setting';placement.htmlFor='toast-placement';
 placement.innerHTML='Notification Position<select id="toast-placement"><option value="table">Beside the Deck (default)</option><option value="footer">Footer</option></select>';
 const placementInput=placement.querySelector('select');placementInput.value=toastPreferences.placement==='footer'?'footer':'table';
 placementInput.onchange=()=>{toastPreferences.placement=placementInput.value;try{localStorage.setItem(toastPreferenceKey,JSON.stringify(toastPreferences));}catch{}syncToastViewport();};
 notifications.prepend(placement,duration);
 const dealing=document.createElement('fieldset');dealing.className='dealing-settings';
 dealing.innerHTML='<legend>Drawing Cards</legend><label><input id="automatic-dealing" type="checkbox"> Automatic Dealing</label><p>On by default. Turn off to tap the deck for each card you are owed. Each drawn card opens full screen with a Close button. Computer opponents always draw automatically.</p>';
 const automaticInput=dealing.querySelector('input');automaticInput.checked=dealSettings.automaticDealing;
 automaticInput.onchange=()=>{
  dealSettings.automaticDealing=automaticInput.checked;
  try{localStorage.setItem(dealSettingsKey,JSON.stringify(dealSettings));}catch{}
  completeAutomaticDraws();if(state)render();
 };
 const overflow=document.createElement('label');
 overflow.innerHTML='<input id="pass-go-overflow" type="checkbox"> Allow Pass Go over Seven Cards';
 const overflowInput=overflow.querySelector('input');overflowInput.checked=dealSettings.allowPassGoOverflow;
 overflowInput.onchange=()=>{dealSettings.allowPassGoOverflow=overflowInput.checked;try{localStorage.setItem(dealSettingsKey,JSON.stringify(dealSettings));}catch{}if(state)render();};
 dealing.append(overflow);
 const display=document.createElement('fieldset');display.className='display-settings';
 display.innerHTML='<legend>Display</legend><label><input id="show-elapsed-time" type="checkbox"> Show Elapsed Game Time</label><p>Help always remains available in the navigation bar. This preference is saved on this device. Hiding elapsed time does not reset the clock.</p>';
 for(const [id,key] of [['show-elapsed-time','showElapsedTime']]){
  const input=display.querySelector('#'+id);input.checked=dealSettings[key];
  input.onchange=()=>{dealSettings[key]=input.checked;try{localStorage.setItem(dealSettingsKey,JSON.stringify(dealSettings));}catch{}updateGameTimer();};
 }
 document.querySelector('.table-settings').append(display);
 document.querySelector('.table-settings').append(dealing,notifications);
 const close=appearance.querySelector('button');
 close.onclick=()=>appearance.close();
 if(window.parent!==window){appearance.querySelector('.settings-content').append(document.querySelector('.table-settings'),upcomingGameSettings());}
 else{
  const settings=document.querySelector('.appearance-settings');settings.querySelector('summary').textContent='Game Settings';settings.append(upcomingGameSettings());
  appearance.addEventListener('close',()=>{settings.append(appearance.querySelector('.table-settings'),appearance.querySelector('.upcoming-game-settings'));});
 }
 document.body.append(appearance);
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin)return;
  if(event.data?.type==='muha-deal-host-ready'){document.documentElement.classList.add('casino-hosted');setTableColor(tableColor.value, { save: false });syncNavigationControls(true);return;}
  if(event.data?.type!=='muha-deal-command')return;
  if(busy){showToast('Finish the current action or computer turn first.');return;}
  if(document.querySelector('dialog[open]'))return;
  if(event.data.command==='new')setup();
  if(event.data.command==='guide')openTableViewer('rules');
  if(event.data.command==='appearance')openGameSettings();
 });
 if(window.parent!==window)window.parent.postMessage({type:'muha-deal-ready'},location.origin);
}

$('#game-settings').onclick=openGameSettings;
if(window.parent!==window)document.querySelector('.appearance-settings').hidden=true;

// A reload restarts only the unfinished action from its last atomic checkpoint.
queueMicrotask(async()=>{
 if(!state||state.winner)return;
 if(me().isAI){await run(async()=>{});}
 else if(recoveredPending)showToast('The unfinished action was cancelled by refresh. Cards and plays are restored; replay it to continue.');
});

function wireActionHistory(){
 document.querySelectorAll('.action-history-button').forEach(button=>button.onclick=()=>{
  if(!state)return;
  let popup=$('#action-history');
  if(!popup){popup=document.createElement('dialog');popup.id='action-history';popup.setAttribute('aria-labelledby','action-history-title');document.body.append(popup);}
  popup.innerHTML=`<div class="wizard-heading"><h2 id="action-history-title">Move history</h2><button type="button" id="action-history-close">Close</button></div>${state.winner?'':`<p>${Math.max(0,3-state.plays)} plays left · Undo ${undoHistory.length?'available':'unavailable'} · ${me().hand.length} cards in hand</p>`}<p class="last-action">Last action: ${esc(lastAction(state))}</p><div class="history-filters"><label>Player<select id="history-player"><option value="">All players</option>${state.players.map(p=>`<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select></label><label>Order<select id="history-order"><option value="newest">Most recent first</option><option value="oldest">Oldest first</option></select></label></div><p id="history-count" role="status"></p><ol></ol>`;
  const showMoves=()=>{
   const player=$('#history-player').value;
   const entries=state.log.map((entry,index)=>({entry,number:state.log.length-index})).filter(({entry})=>!player||entry.startsWith(player+' ' )||entry.startsWith(player+':'));
   if($('#history-order').value==='oldest')entries.reverse();
   popup.querySelector('ol').innerHTML=entries.map(({entry,number})=>`<li value="${number}">${esc(entry)}</li>`).join('');
   $('#history-count').textContent=entries.length?`${entries.length} recorded move${entries.length===1?'':'s'}`:'No matching moves.';
  };
  $('#history-player').onchange=showMoves;$('#history-order').onchange=showMoves;showMoves();
  $('#action-history-close').onclick=()=>popup.close();popup.showModal();$('#action-history-close').focus();
 });
}

// Persist only timing fields into the existing checkpoint. A focus change must
// not commit a partially completed action or clear its recovery marker.
function saveTimerCheckpoint(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
  if(!state||!saved||saved.startedAt!==state.startedAt)return;
  saved.timerPausedMs=state.timerPausedMs;saved.timerPausedAt=state.timerPausedAt;
  sessionStorage.setItem(sessionKey,JSON.stringify(saved));
 }catch{}
}
function syncTimerActivity(active){
 timerActive=active&&!document.hidden&&!timerWindow.document.hidden;
 updateGameTimer();saveTimerCheckpoint();
}
// Focusing the game iframe blurs its host window without leaving the page.
// Only pause when the whole casino document has actually lost focus.
const timerBlur=()=>syncTimerActivity(timerWindow.document.hasFocus()),timerFocus=()=>syncTimerActivity(true);
const timerVisibility=()=>syncTimerActivity(timerWindow.document.hasFocus());
function connectTimerActivity(){
 timerWindow.addEventListener('blur',timerBlur);
 timerWindow.addEventListener('focus',timerFocus);
 if(timerWindow!==window)timerWindow.document.addEventListener('visibilitychange',timerVisibility);
}
connectTimerActivity();
document.addEventListener('visibilitychange',timerVisibility);
// Mobile browsers can open a visible page before reporting window focus.
document.addEventListener('pointerdown',timerFocus,{passive:true});
document.addEventListener('keydown',timerFocus);
window.addEventListener('pagehide',()=>{
 syncTimerActivity(false);
 timerWindow.removeEventListener('blur',timerBlur);
 timerWindow.removeEventListener('focus',timerFocus);
 if(timerWindow!==window)timerWindow.document.removeEventListener('visibilitychange',timerVisibility);
});
window.addEventListener('pageshow',()=>{connectTimerActivity();timerVisibility();});
// Elapsed deal time survives reloads, pauses outside the active window/tab,
// and stops at victory. Use the host window's focus for the casino iframe.

function updateGameTimer(){
 const dots=$('#game .plays-dots');
 const phoneHeading=innerWidth<=600&&!$('.deal-table')?.classList.contains('has-selection')?$('#game .current-seat-heading'):null;
 if(phoneHeading){if(gameTimer.parentElement!==phoneHeading)phoneHeading.insertBefore(gameTimer,phoneHeading.querySelector('#table-tools-open'));}
 else if(dots){if(dots.nextElementSibling!==gameTimer)dots.after(gameTimer);}
 else if(gameTimer.parentElement!==document.body)document.body.append(gameTimer);
 gameTimer.hidden=!state||!dots||!dealSettings.showElapsedTime;
 if(!state)return;
 if(!state.startedAt)state.startedAt=Date.now();
 const now=Date.now();
 if(!state.winner){
  if(!timerActive&&!state.timerPausedAt)state.timerPausedAt=now;
  if(timerActive&&state.timerPausedAt){state.timerPausedMs=(state.timerPausedMs||0)+Math.max(0,now-state.timerPausedAt);delete state.timerPausedAt;}
 }
 if(state.winner&&!state.finishedAt)state.finishedAt=state.timerPausedAt||now;
 const endTime=Math.min(state.finishedAt||now,state.timerPausedAt||now);
 const seconds=Math.max(0,Math.floor((endTime-state.startedAt-(state.timerPausedMs||0))/1000));
 const value=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
 if(!gameTimer.querySelector('.elapsed-value'))gameTimer.innerHTML='<span class="elapsed-label">Time elapsed</span><span class="elapsed-value"></span>';
 const valueNode=gameTimer.querySelector('.elapsed-value');
 if(valueNode.textContent!==value)valueNode.textContent=value;
 gameTimer.setAttribute('aria-label',`Elapsed game time: ${Math.floor(seconds/60)} minutes, ${seconds%60} seconds`);
}
setInterval(updateGameTimer,1000);updateGameTimer();

if(window.parent===window)import('../../shared-help/suite-help.js?build=20261106-just-say-no-v159');
