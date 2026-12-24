'use strict';

/* The workout screen. One set is open at a time and logs with a single tap. */

const hasOpenSets=e=>e.sets.some(t=>!t.done);
const isRunning=t=>!!t.started&&!t.ended&&!t.done;
const runningSet=s=>{
 for(const e of s?.entries||[])for(const t of e.sets)if(isRunning(t))return {e,t};
 return null;
};
const setUnit=x=>x.mode==='timed'?tr('sec'):tr('reps');
const loadStep=x=>x.step>0?x.step:2.5;

/* The exercise that the phone, the notification and the watch all point at. */
function currentEntry(s){
 if(!s)return null;
 const start=Math.max(0,s.entries.findIndex(e=>e.id===(s.focusId||s.watchEntry)));
 return [...s.entries.slice(start),...s.entries.slice(0,start)].find(hasOpenSets)||null;
}
function currentSet(e){
 return e?.sets.find(isRunning)||e?.sets.find(t=>!t.done)||null;
}
function focusEntry(s,id){
 ui.reveal=true;
 s.focusId=id;
 if(id)s.watchEntry=id;
 ui.openSet=null;
}
/* Supersets: exercises that share a mark take turns, and rest comes after the round. */
const groupOf=(s,e)=>e?.superset?s.entries.filter(x=>x.superset===e.superset):[];
function pairNext(s,e){
 const group=groupOf(s,e);
 if(group.length<2)return null;
 const at=group.indexOf(e);
 for(let k=1;k<=group.length;k++){
  const entry=group[(at+k)%group.length];
  if(hasOpenSets(entry))return {entry,round:at+k>=group.length};
 }
 return null;
}
/* A round rests as long as its most demanding exercise asks for. */
const restFor=(s,e)=>Math.max(...[e,...groupOf(s,e)].map(x=>x?.exercise.rest||db.settings.rest));
function advance(s,e){
 const pair=pairNext(s,e);
 if(pair&&pair.entry!==e){
  if(s.focusId)focusEntry(s,pair.entry.id);
  else s.watchEntry=pair.entry.id;
  return pair.entry;
 }
 if(hasOpenSets(e))return null;
 const next=currentEntry(s);
 if(!next)return null;
 if(s.focusId)focusEntry(s,next.id);
 else s.watchEntry=next.id;
 return next;
}

/* Rest */
function startRest(s,from=Date.now(),seconds=db.settings.rest){
 s.restEnd=from+seconds*1000;
 s.restTotal=seconds;
}
function restAfterSet(s,e,from){
 const pair=pairNext(s,e);
 if(db.settings.autoRest!==false&&s.entries.some(hasOpenSets)&&(!pair||pair.round))startRest(s,from,restFor(s,e));
 else delete s.restEnd;
}

/* Marks a set as finished. Every surface (screen, notification, watch) ends up here. */
function completeSet(s,e,t,at=Date.now()){
 if(t.started&&!t.ended&&at>=t.started)t.ended=at;
 t.done=true;
 if(!ui.editSession){
  t.loggedAt=at;
  restAfterSet(s,e,at);
 }
 carryForward(e,t);
}
function reopenSet(t){
 t.done=false;
 for(const key of ['started','ended','loggedAt','watchPulse'])delete t[key];
}
function lastLogged(s){
 let last=null;
 for(const e of s?.entries||[])for(const t of e.sets)
  if(t.done&&t.loggedAt&&(!last||t.loggedAt>last.t.loggedAt))last={e,t};
 return last;
}

const setText=(x,t)=>(usesLoad(x)?(t.kg===''||t.kg==null?'—':fmt(R.num(t.kg)))+' kg × ':'')+(t.reps===''?'—':t.reps)+(x.mode==='timed'?' s':'');
const lastTimeCache={sessions:null,byId:new Map()};
function lastTime(exercise){
 if(lastTimeCache.sessions!==db.sessions||lastTimeCache.size!==db.sessions.length){
  lastTimeCache.sessions=db.sessions;
  lastTimeCache.size=db.sessions.length;
  lastTimeCache.byId.clear();
 }
 if(!lastTimeCache.byId.has(exercise.id)){
  const prior=R.planHistory(db,exercise.id)[0]?.entry;
  lastTimeCache.byId.set(exercise.id,prior?R.working(prior):[]);
 }
 return lastTimeCache.byId.get(exercise.id);
}
function lastTimeText(e,t){
 const prior=lastTime(e.exercise);
 if(!prior.length||t?.warm)return '';
 const index=e.sets.filter(x=>x.warm===!!t?.warm).indexOf(t);
 return setText(e.exercise,prior[index]||prior.at(-1));
}

/* Screen */
function timerBar(s){
 const resting=(s.restEnd||0)>Date.now();
 return '<div class="timer'+(resting?' resting':'')+'" id="timer"><div class="timer-row">'+
  '<div class="clock"><small id="goal-label"></small><strong id="elapsed" aria-hidden="true">00:00</strong></div>'+
  '<div class="clock rest"><small>'+tr('Rest')+'</small><strong id="rest-clock" aria-hidden="true">—</strong></div>'+
  '<div class="row nowrap">'+(resting
   ?button('+30 s','rest-add',30,'','tonal')+button(bilingual('Skip','Pular'),'rest-reset',null,'','tonal')
   :button(tr('Rest'),'rest',null,'timer','tonal'))+'</div></div>'+
  '<div class="rest-track"><i id="rest-fill"></i></div></div>';
}

const setDots=e=>'<span class="set-dots" aria-hidden="true">'+e.sets.map(t=>'<i class="'+(t.done?'done':t.warm?'warm':'')+'"></i>').join('')+'</span>';

function exerciseStrip(s){
 if(s.entries.length<2)return '';
 return '<div class="exercise-strip" id="strip"><button type="button" class="strip-item all'+(s.focusId?'':' on')+'" aria-label="'+esc(bilingual('All exercises','Todos os exercícios'))+'"'+keyOfButton('focus-entry','')+'>'+icon('stack')+'</button>'+
 s.entries.map((e,i)=>{
  const id=demoId(e.exercise),on=e.id===s.focusId,done=!hasOpenSets(e);
  return '<button type="button" class="strip-item'+(on?' on':'')+(done?' done':'')+'" aria-pressed="'+on+'" aria-label="'+esc((i+1)+' · '+exerciseName(e.exercise)+' · '+e.sets.filter(t=>t.done).length+'/'+e.sets.length)+'"'+keyOfButton('focus-entry',e.id)+'>'+
   (id?'<img alt="" width="46" height="42" decoding="async" src="exercises/'+id+'-thumb.jpg">':icon('dumbbell'))+
   (done?'<b>'+icon('check')+'</b>':'')+setDots(e)+'</button>';
 }).join('')+'</div>';
}

function energyChips(name,value,act){
 const labels=['1 · Drained','2 · Low','3 · Okay','4 · Good','5 · Energised'];
 return '<div class="scale" role="group">'+labels.map((label,i)=>
  '<button type="button" class="'+(value===i+1?'on':'')+'" aria-pressed="'+(value===i+1)+'"'+keyOfButton(act,name+'|'+(i+1))+'><b>'+(i+1)+'</b><small>'+esc(tr(label).split(' · ')[1])+'</small></button>').join('')+'</div>';
}

function stepper(e,t,key){
 const x=e.exercise,isLoad=key==='kg',token=e.id+'|'+t.id;
 const index=e.sets.indexOf(t)+1;
 const cfg=' data-entry="'+esc(e.id)+'" data-set="'+esc(t.id)+'" data-set-field="'+key+'"';
 const label=isLoad?tr('Set {0} kilograms',index):tr(x.mode==='timed'?'Set {0} seconds':'Set {0} reps',index);
 const step=isLoad?loadStep(x):x.mode==='timed'?5:1;
 const nudge=(sign,text)=>'<button type="button" class="nudge" aria-label="'+esc((sign<0?bilingual('Less','Menos'):bilingual('More','Mais'))+' · '+label)+'"'+keyOfButton('nudge',token+'|'+key+'|'+sign*step)+'>'+text+'</button>';
 return '<div class="stepper">'+nudge(-1,'−')+'<div class="stepper-value"><input type="number" enterkeyhint="done" '+(isLoad
   ?'step=".001" min="0" max="3000" inputmode="decimal" placeholder="—" value="'+esc(t.kg)+'"'
   :'step="1" min="0" max="'+(x.mode==='timed'?2147483647:3600)+'" inputmode="numeric" value="'+esc(t.reps)+'"')+' aria-label="'+esc(label)+'"'+cfg+'>'+
  (isLoad?'<button type="button" class="unit" aria-label="'+esc(bilingual('Choose weight','Escolher carga'))+'"'+keyOfButton('choose-load',token)+'>kg ▾</button>'
   :'<span class="unit">'+esc(setUnit(x))+'</span>')+'</div>'+nudge(1,'+')+'</div>';
}

/* Which sets ask for a rating: every working set, the last one of the exercise, or none. */
function asksRir(e,t){
 const mode=db.settings.rirMode||'all';
 if(t.warm||e.kind==='warmup'||e.exercise.mode==='timed'||mode==='off')return false;
 return mode==='all'||!e.sets.some(o=>o!==t&&!o.done&&!o.warm);
}
/* On the open set a tap on a number logs it. On a finished set it corrects the rating. */
function rirChips(t,token,logs=false){
 const choice=(value,label,on)=>'<button type="button" class="'+(on?'on':'')+(value==='fail'?' fail':'')+'"'+(logs?' aria-label="'+esc((value==='fail'?tr('Fail'):label+' RIR')+' · '+bilingual('log the set','registrar a série'))+'"':' aria-pressed="'+on+'"')+keyOfButton(logs?'log-rir':'rate-set',token+'|'+value)+'>'+label+'</button>';
 return '<div class="rir'+(logs?' logs':'')+'" role="group" aria-label="'+esc(tr('Reps in reserve'))+'"><small title="'+esc(tr('Reps in reserve'))+'">RIR</small>'+
  [0,1,2,3,4].map(n=>choice(n,n===4?'4+':n,!t.failed&&String(t.rir)===String(n))).join('')+
  choice('fail',tr('Fail'),!!t.failed)+'</div>';
}

const logLabel=(x,t)=>t.kg===''&&usesLoad(x)?bilingual('Enter the weight','Digite a carga'):bilingual('Log ','Registrar ')+setText(x,t);

function openSetPanel(s,e,t){
 const x=e.exercise,token=e.id+'|'+t.id,editing=!!ui.editSession;
 const group=e.sets.filter(o=>o.warm===t.warm);
 const title=(t.warm?tr('Warm-up'):tr('Set'))+' '+(group.indexOf(t)+1);
 const prior=lastTimeText(e,t),hint=editing?'':recordHint(e,t);
 const running=isRunning(t);
 return '<div class="set-now'+(t.done?' saved':'')+'" id="set-'+esc(t.id)+'"><div class="between"><strong>'+esc(title)+' <small>/ '+group.length+'</small></strong>'+
  (prior?'<small>'+bilingual('Last time ','Última vez ')+'<b>'+esc(prior)+'</b></small>':'')+
  iconButton(tr('Set options'),'more','set-options',token,true)+'</div>'+
  (hint?'<small class="record-hint" data-record>'+icon('trophy')+' '+esc(hint)+'</small>':'<small class="record-hint" data-record hidden></small>')+
  '<div class="steppers'+(usesLoad(x)?'':' single')+'">'+(usesLoad(x)?stepper(e,t,'kg'):'')+stepper(e,t,'reps')+'</div>'+
  plateLine(e,t)+
  (editing||t.done?rirChips(t,token):asksRir(e,t)?'<div class="rir-ask"><strong data-log-label>'+esc(logLabel(x,t))+'</strong><small>'+bilingual('Tap the reps you had left','Toque nas repetições que sobraram')+'</small></div>'+rirChips(t,token,true):'')+
  (t.done
   ?'<div class="row nowrap">'+button(tr('Undo'),'done',token,'history','tonal')+button(bilingual('Done','Pronto'),'close-set',null,'check','primary grow')+'</div>'
   :'<div class="row nowrap">'+(!editing&&asksRir(e,t)?'<button type="button" class="btn tonal log-btn quiet grow"'+keyOfButton('done',token)+'>'+icon('check')+'<span>'+bilingual('Log without rating','Registrar sem avaliar')+'</span></button>'
    :'<button type="button" class="btn primary log-btn grow"'+keyOfButton('done',token)+'>'+icon('check')+'<span data-log-label>'+esc(logLabel(x,t))+'</span></button>')+
    (editing?'':running?'<strong class="effort" data-effort-start="'+t.started+'">00:00</strong>'
     :iconButton(tr('Start set'),'timer','begin-set',token))+'</div>')+
  setTimerNote(t)+'</div>';
}

function setLine(e,t){
 const x=e.exercise,token=e.id+'|'+t.id;
 const group=e.sets.filter(o=>o.warm===t.warm);
 const rating=t.failed?tr('Fail'):t.rir!==''&&t.rir!=null?t.rir+' RIR':'';
 return '<button type="button" class="set-line'+(t.done?' recorded':'')+'" id="set-'+esc(t.id)+'"'+keyOfButton('open-set',token)+'>'+
  '<span class="set-index'+(t.warm?' warm':'')+'">'+(t.done?icon('check'):t.warm?tr('W'):group.indexOf(t)+1)+'</span>'+
  '<strong class="grow">'+esc(setText(x,t))+'</strong><small>'+esc(rating)+'</small>'+icon('edit')+'</button>';
}

function entryCard(s,e,index){
 const x=e.exercise,editing=!!ui.editSession;
 const suggested=editing||e.kind==='warmup'?null:R.progression(db,x,Math.max(1,e.sets.filter(t=>!t.warm).length),tr,fmt);
 const hint=x.mode==='paired'?tr(equipmentFor(x)==='dumbbell'||!R.preset(x.id)?'Per dumbbell':'Load per side'):x.mode==='side'||x.mode==='bodySide'?tr('Reps per side'):x.mode==='timed'?tr('Seconds'):x.mode==='assisted'?tr('Assistance in kg'):tr(x.primary);
 const chosen=e.sets.find(t=>t.id===ui.openSet)||(editing?null:currentSet(e));
 const canApply=suggested?.increase&&e.sets.some(t=>!t.done&&!t.warm&&R.num(t.kg)!==suggested.weight);
 return '<article class="card stack" id="entry-'+esc(e.id)+'"><div class="between"><span class="row nowrap grow">'+exerciseThumb(x,index+1,'entry|'+e.id)+
  '<span class="grow"><h3>'+esc(exerciseName(x))+'</h3><small>'+esc(hint)+' · '+x.min+'–'+x.max+' '+setUnit(x)+'</small></span></span>'+
  iconButton(tr('Exercise actions'),'swap','entry-options',e.id,true)+'</div>'+
  (editing?'':pairNote(s,e))+
  (!editing&&e.raisedFrom!=null&&e.sets.some(t=>!t.done&&!t.warm&&R.num(t.kg)===suggested.weight)?'<div class="between raised"><span class="tag good">'+signed(suggested.weight-e.raisedFrom,'kg')+'</span><small class="grow">'+bilingual('Raised for you','Aumentado')+'</small>'+button(bilingual('Keep ','Manter ')+fmt(e.raisedFrom)+' kg','keep-load',e.id,'','ghost')+'</div>':'')+
  (canApply?button(tr('Apply suggested weight')+' · '+fmt(suggested.weight)+' kg','apply',e.id,'arrowup','tonal full'):'')+
  '<div class="set-list">'+e.sets.map(t=>t===chosen?openSetPanel(s,e,t):setLine(e,t)).join('')+'</div>'+
  (editing?'':swapRow(e))+
  (suggested?'<details class="suggest"><summary>'+icon('spark')+'<span class="grow"><strong>'+esc(suggested.title)+'</strong> '+(suggested.increase?'<b>'+fmt(suggested.weight)+' kg</b>':'')+'</span></summary><p>'+esc(suggested.detail)+'</p>'+(suggested.from?'<small>'+esc(suggested.from)+'</small>':'')+'</details>':'')+
  '<div class="row">'+button(tr('Add set'),'add-set',e.id,'plus','ghost')+button(tr('Warm-up'),'add-warm',e.id,'plus','ghost')+'</div>'+
  '<details class="subtle-details" '+(e.note?'open':'')+'><summary>'+tr('Exercise note')+'</summary><textarea data-entry-note="'+esc(e.id)+'" maxlength="2000" placeholder="'+tr('Seat height, grip or setup')+'">'+esc(e.note)+'</textarea></details></article>';
}

function overviewRow(e){
 const next=currentSet(e);
 return '<div class="exercise-row">'+exerciseThumb(e.exercise,0,'entry|'+e.id)+'<button type="button" class="row-btn'+(next?'':' is-done')+'"'+keyOfButton('focus-entry',e.id)+'><span class="grow"><strong>'+esc(exerciseName(e.exercise))+'</strong><br><small>'+
  (next?esc(setText(e.exercise,next)):bilingual('Done','Concluído'))+'</small>'+setDots(e)+'</span>'+icon(next?'chevron':'check')+'</button></div>';
}

function work(){
 const s=active();
 if(!s)return train();
 const editing=!!ui.editSession;
 const subtitle='<p class="muted" id="work-total">'+esc(workTotal(s))+'</p>';
 const title='<div class="work-title"><h1>'+esc(editing?tr('Edit workout'):sessionLabel(s))+'</h1>'+(editing?'<p class="muted">'+tr('Adjust sets, energy or the workout date.')+'</p>':subtitle)+'</div>';
 const checkIn='<div class="field"><span>'+tr('Energy before')+'</span>'+energyChips('before',s.before,'energy')+'</div>'+
  '<div class="field"><span>'+tr('Energy after')+'</span>'+energyChips('after',s.after,'energy')+'</div>'+
  '<textarea data-session-field="note" aria-label="'+esc(tr('Workout notes'))+'" maxlength="2000" placeholder="'+esc(tr('How did the session feel?'))+'">'+esc(s.note)+'</textarea>';
 const nothing=empty('dumbbell',tr('Add your first exercise'),tr('Choose an exercise from your library or create one during the workout.'),button(tr('Add exercise'),'pick-session',null,'plus','primary'));
 if(editing)return '<div class="editing">'+title+'</div><div class="card stack">'+field(tr('Workout date'),'<input type="date" data-session-field="date" value="'+esc(s.date)+'" max="'+R.todayKey()+'">')+checkIn+'</div>'+
  section(tr('Exercises'),button(tr('Add exercise'),'pick-session',null,'plus','ghost'))+
  '<div class="stack">'+(s.entries.map((e,i)=>entryCard(s,e,i)).join('')||nothing)+
  button(tr('Save changes'),'commit-edit',null,'check','primary full')+button(tr('Cancel edit'),'report',s.id,'','ghost')+'</div>';
 const focused=s.entries.find(e=>e.id===s.focusId);
 const complete=s.entries.length>0&&!s.entries.some(hasOpenSets);
 const fresh=!R.countSets(s);
 return timerBar(s)+title+exerciseStrip(s)+
  (complete?'<div class="card violet stack all-done"><h3>'+icon('trophy')+' '+bilingual('Every set is logged','Todas as séries registradas')+'</h3><small>'+bilingual('How is your energy now? One tap finishes the workout.','Como está sua energia agora? Um toque conclui o treino.')+'</small>'+energyChips('after',s.after,'finish-with')+button(bilingual('Finish without rating','Concluir sem avaliar'),'finish-with','after|',null,'ghost full')+'</div>':'')+
  (focused?entryCard(s,focused,s.entries.indexOf(focused)):s.entries.length?'<div class="tight">'+s.entries.map(overviewRow).join('')+'</div>':nothing)+
  (fresh&&!s.before?'<div class="card tight energy-now"><small>'+bilingual('How is your energy? Optional','Como está sua energia? Opcional')+'</small>'+energyChips('before',s.before,'energy')+'</div>':'')+
  (s.before?'<div id="coach" class="suggest">'+esc(coaching(s))+'</div>':'')+
  (fresh?mobility(s,false):'')+
  '<div class="row work-tools">'+(s.entries.length?button(tr('Add exercise'),'pick-session',null,'plus','tonal'):'')+
  (window.NativeReactor?.openWatch?button(bilingual('Open on watch','Abrir no relógio'),'open-watch',null,'watch','ghost'):'')+'</div>'+
  '<details class="card"><summary>'+tr('Workout check-in')+'</summary><div class="stack">'+checkIn+'</div></details>'+
  '<div class="stack work-end">'+button(tr('Finish workout'),'finish',null,'check','primary full')+button(tr('Discard workout'),'discard-confirm',null,'','warn')+'</div>';
}

const workTotal=s=>R.countSets(s)+tr(' working sets logged · ')+fmt(R.volume(s))+' kg';

function setTimerNote(t){
 return t.started&&t.ended?'<small>'+esc(tr('Effort duration'))+' · '+secondsText(Math.round((t.ended-t.started)/1000))+'</small>':'';
}

function secondsText(total){
 const s=Math.max(0,Math.floor(total)),pad=n=>String(n).padStart(2,'0');
 return s>=3600?Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60):pad(Math.floor(s/60))+':'+pad(s%60);
}

function updateClock(){
 const draft=db.draft;
 if(!draft||ui.page!=='work'||ui.editSession)return;
 const now=Date.now();
 document.querySelectorAll('[data-effort-start]').forEach(node=>{node.textContent=secondsText((now-Number(node.dataset.effortStart))/1000);});
 const clock=$('elapsed'),rest=$('rest-clock'),bar=$('timer');
 if(!clock||!rest||!bar)return;
 const elapsed=Math.max(0,Math.floor((now-draft.started)/1000));
 clock.textContent=secondsText(elapsed);
 const reached=elapsed>=db.settings.minutes*60;
 clock.classList.toggle('goal-met',reached);
 $('goal-label').textContent=(reached?bilingual('Goal met','Meta atingida'):bilingual('Goal','Meta'))+' · '+db.settings.minutes+' min';
 const left=Math.max(0,(draft.restEnd||0)-now);
 if(bar.classList.contains('resting')!==left>0){
  bar.outerHTML=timerBar(draft);
  if(!left&&!window.NativeReactor?.live)haptic('finish');
  updateClock();
  return;
 }
 rest.textContent=left?secondsText(Math.ceil(left/1000)):draft.restEnd?tr('Ready'):'—';
 $('rest-fill').style.width=left?Math.min(100,left/((draft.restTotal||db.settings.rest)*10))+'%':'0';
}

function afterRenderWork(){
 const strip=$('strip'),on=strip?.querySelector('.on');
 if(on)strip.scrollLeft=on.offsetLeft-(strip.clientWidth-on.offsetWidth)/2;
 if(ui.editSession||!ui.reveal)return;
 // The button that logs the set must never need a scroll.
 ui.reveal=false;
 const main=$('main'),panel=main.querySelector('.set-now');
 if(!panel){main.scrollTop=0;return;}
 const gap=panel.getBoundingClientRect().bottom+10-main.getBoundingClientRect().bottom;
 if(gap>0)main.scrollTop+=gap;
}

/* Editing without rebuilding the page, so the keyboard and caret stay put. */
const invalidated=new Set();
function changeSet(field){
 const {entry:id,set,setField:key}=field.dataset;
 const e=entry(id),t=e?.sets.find(s=>s.id===set);
 if(!t)return;
 t[key]=field.value;
 if(key==='kg')t.custom=true;
 const valid=field.validity.valid&&!validateSet(t,e.exercise);
 if(t.done&&!valid){t.done=false;invalidated.add(t.id);}
 else if(valid&&invalidated.delete(t.id))t.done=true;
 if(t.done)carryForward(e,t);
 refreshSet(e,t);
 if(!ui.editSession)saveSoon();
}
function refreshSet(e,t){
 const panel=$('set-'+t.id);
 const label=panel?.querySelector('[data-log-label]');
 if(label)label.textContent=logLabel(e.exercise,t);
 const plates=panel?.querySelector('[data-plates] span');
 if(plates)plates.textContent=plateText(e.exercise,t.kg)||bilingual('Plates','Anilhas');
 const record=panel?.querySelector('[data-record]'),hint=ui.editSession?'':recordHint(e,t);
 if(record){record.hidden=!hint;record.innerHTML=icon('trophy')+' '+esc(hint);}
 if($('work-total')&&!ui.editSession)$('work-total').textContent=workTotal(active());
}
function nudge(token){
 const [id,set,key,delta]=token.split('|'),e=entry(id),t=e?.sets.find(s=>s.id===set);
 if(!t)return;
 let base=t[key];
 if(key==='kg'&&base==='')base=lastTime(e.exercise).at(-1)?.kg??0;
 const limit=key==='kg'?3000:e.exercise.mode==='timed'?86400:3600;
 t[key]=clamp(+(R.num(base)+Number(delta)).toFixed(3),0,limit);
 if(key==='kg')t.custom=true;
 if(t.done&&validateSet(t,e.exercise))t[key]=base;
 if(t.done)carryForward(e,t);
 const field=$('set-'+t.id)?.querySelector('[data-set-field='+key+']');
 if(field)field.value=t[key];
 refreshSet(e,t);
 if(!ui.editSession)saveSoon();
}

/* Two quick taps in the same place must not log two sets. */
let lastTap=0;
function tapLog(token,value){
 const [a,b]=token.split('|'),e=entry(a),t=e?.sets.find(x=>x.id===b);
 if(!t)return;
 if(!t.done){
  const now=performance.now();
  if(now-lastTap<ui.tapGap)return;
  lastTap=now;
  if(value!==undefined){
   const before={failed:t.failed,rir:t.rir};
   t.failed=value==='fail';t.rir=t.failed?'':value;
   logSet(token);
   if(!t.done)Object.assign(t,before);
   return;
  }
 }
 logSet(token);
}
window.onVolumeKey=()=>{
 if(ui.page!=='work'||ui.editSession||$('dialog').open||!db.draft)return false;
 const e=db.draft.entries.find(x=>x.id===db.draft.focusId)||currentEntry(db.draft),t=e?.sets.find(x=>x.id===ui.openSet&&!x.done)||currentSet(e);
 if(!t||t.done)return false;
 haptic('heavy');tapLog(e.id+'|'+t.id);
 return true;
};

/* Substitutes: what you used in this place before, then the ones saved in the routine, then close relatives. */
const swapCache={key:'',list:[]};
function alternatives(e,count=3){
 const s=active(),key=e.id+e.exercise.id+db.sessions.length+s.entries.length;
 if(swapCache.key===key)return swapCache.list;
 const here=new Set([e.exercise.id,...s.entries.map(x=>x.exercise.id)]),score=new Map();
 const add=(id,points)=>{if(id&&!here.has(id)&&ex(id))score.set(id,(score.get(id)||0)+points);};
 for(const old of db.sessions.slice(-60)){
  if(old.entries.some(x=>x.slotId===e.slotId&&x.exercise.id===e.exercise.id))continue;
  for(const x of old.entries)if(x.slotId===e.slotId)add(x.exercise.id,100);
 }
 for(const slot of routine(s.routine)?.slots||[])if(slot.kind==='swap'&&slot.replaces===e.exercise.id)add(slot.exercise,60);
 const used=new Set(db.sessions.slice(-60).flatMap(o=>o.entries.map(x=>x.exercise.id))),groups=new Set(e.exercise.secondary),own=equipmentFor(e.exercise);
 const words=new Set(e.exercise.name.toLowerCase().split(/[^a-z]+/).filter(w=>w.length>3));
 for(const x of db.exercises){
  if(x.primary!==e.exercise.primary||usesLoad(x)!==usesLoad(e.exercise)||x.mode==='timed')continue;
  const shared=x.secondary.filter(g=>groups.has(g)).length,extra=x.secondary.length+groups.size-2*shared;
  add(x.id,10+4*shared-3*extra+(used.has(x.id)?12:0)+(equipmentFor(x)!==own?2:0)+3*x.name.toLowerCase().split(/[^a-z]+/).filter(w=>words.has(w)).length);
 }
 swapCache.key=key;
 swapCache.list=[...score].sort((a,b)=>b[1]-a[1]).slice(0,count).map(([id])=>ex(id));
 return swapCache.list;
}
function swapRow(e){
 if(e.sets.some(t=>t.done||t.started))return '';
 const list=alternatives(e);
 return list.length?'<div class="swap-row"><small>'+bilingual('Taken?','Ocupado?')+'</small>'+list.map(x=>chip(exerciseName(x),'swap-now',e.id+'|'+x.id)).join('')+'</div>':'';
}
function pairNote(s,e){
 const others=groupOf(s,e).filter(x=>x!==e);
 return others.length?'<small class="pair-note">'+icon('swap')+' '+bilingual('Superset with ','Supersérie com ')+esc(others.map(x=>exerciseName(x.exercise)).join(', '))+'</small>':'';
}
/* Remembered in the routine, so the pair is ready next time. */
function setPair(s,e,mark){
 const other=s.entries[s.entries.indexOf(e)+1],group=groupOf(s,e);
 const targets=mark?[e,other,...groupOf(s,other)]:group;
 for(const x of targets)if(mark)x.superset=mark;else delete x.superset;
 const slots=routine(s.routine)?.slots||[];
 for(const x of targets){const slot=slots.find(o=>o.id===x.slotId);if(slot){if(mark)slot.superset=mark;else delete slot.superset;}}
}
function setRest(exercise,seconds){
 const x=ex(exercise),value=seconds>0?seconds:undefined;
 for(const item of [x,...(db.draft?.entries||[]).filter(e=>e.exercise.id===exercise).map(e=>e.exercise)])if(item){if(value)item.rest=value;else delete item.rest;}
}
function restChoices(e){
 const choices=[0,45,60,90,120,150,180,240];
 return '<div class="stack"><strong>'+bilingual('Rest after this exercise','Descanso após este exercício')+'</strong><div class="part-chips">'+choices.map(n=>chip(n?secondsText(n):bilingual('Default ','Padrão ')+secondsText(db.settings.rest),'entry-rest',e.id+'|'+n,(e.exercise.rest||0)===n)).join('')+'</div></div>';
}

function logSet(token){
 const [a,b]=token.split('|'),s=active(),e=entry(a),t=e?.sets.find(x=>x.id===b);
 if(!t)return;
 if(t.done){
  reopenSet(t);
  delete s.restEnd;
  ui.openSet=t.id;
  close();updateWork();
  return;
 }
 const other=!ui.editSession&&runningSet(s);
 if(other&&other.t!==t){
  toast(tr('End the current set first.'));
  focusEntry(s,other.e.id);updateWork();
  return;
 }
 const issue=validateSet(t,e.exercise);
 if(issue){
  toast(issue);
  const missing=$('set-'+t.id)?.querySelector('[data-set-field='+(usesLoad(e.exercise)&&t.kg===''?'kg':'reps')+']');
  missing?.focus();
  return;
 }
 const record=ui.editSession?'':setRecord(e,t);
 completeSet(s,e,t);
 invalidated.delete(t.id);
 ui.openSet=null;ui.reveal=true;
 const next=ui.editSession?null:advance(s,e);
 if(next)$('main').scrollTop=0;
 updateWork();
 if(record)haptic('finish');
 if(!ui.editSession)toast((record?'🏆 '+record+(next?' · ':''):'')+(record&&!next?'':next?bilingual('Next · ','Próximo · ')+exerciseName(next.exercise):setText(e.exercise,t)+' ✓'),tr('Undo'),()=>{
  const row=db.draft?.entries.find(x=>x.id===a);
  if(!row?.sets.some(x=>x.id===b&&x.done))return;
  focusEntry(db.draft,db.draft.focusId?a:'');
  logSet(token);
 });
}

function addSet(id,warm){
 const e=entry(id);
 if(!e)return;
 const previous=[...e.sets].reverse().find(t=>t.done&&t.warm===warm)||[...e.sets].reverse().find(t=>t.warm===warm);
 const fresh={id:R.uid(),kg:previous?previous.kg:'',reps:previous?.reps||e.exercise.min,rir:'',failed:false,done:false,warm};
 const firstWorking=e.sets.findIndex(t=>!t.warm);
 if(warm)e.sets.splice(firstWorking<0?e.sets.length:firstWorking,0,fresh);
 else e.sets.push(fresh);
 if(warm||ui.editSession)ui.openSet=fresh.id;
 updateWork();
}

function finishDialog(){
 const s=db.draft;
 if(!s)return;
 const running=runningSet(s);
 if(running){focusEntry(s,running.e.id);updateWork();toast(tr('End the current set first.'));return;}
 if(!s.entries.some(e=>e.sets.some(t=>t.done))){toast(bilingual('Log at least one set first.','Registre pelo menos uma série.'));return;}
 const open=sumBy(s.entries,e=>e.sets.filter(t=>!t.done).length);
 modal(tr('Finish workout'),'<div class="stack"><p class="muted">'+esc(workTotal(s))+(open?' · '+open+' '+bilingual('planned sets not logged','séries planejadas sem registro'):'')+'</p>'+
  '<strong>'+bilingual('Energy now? Tap to finish.','Energia agora? Toque para concluir.')+'</strong>'+energyChips('after',s.after,'finish-with')+
  button(bilingual('Finish without rating','Concluir sem avaliar'),'finish-with','after|',null,'tonal full')+'</div>');
}
function finishWorkout(after){
 const s=db.draft;
 if(!s)return;
 const issue=s.entries.flatMap(e=>e.sets.filter(t=>t.done).map(t=>validateSet(t,e.exercise))).find(Boolean);
 if(issue){toast(issue);return;}
 const previous=JSON.stringify(s);
 if(after)s.after=after;
 s.entries=s.entries.filter(e=>e.sets.some(t=>t.done));
 // A workout left open overnight should end at its last set, not when it was finally closed.
 const last=lastLogged(s)?.t.loggedAt;
 const forgotten=last&&Date.now()-last>45*60000;
 s.ended=forgotten?last+60000:Date.now();
 for(const key of ['restEnd','restTotal','focusId','watchEntry'])delete s[key];
 for(const e of s.entries)delete e.raisedFrom;
 db.sessions.push(s);db.draft=null;
 if(!save()){db.sessions.pop();db.draft=JSON.parse(previous);return;}
 close();haptic('finish');showReport(s.id);checkGoals();backupIfDue();
 if(forgotten)toast(bilingual('Ended at your last logged set.','Encerrado na última série registrada.'));
}

function validateSet(set,exercise){
 const reps=Number(set.reps),weight=Number(set.kg);
 if(set.reps===''||!Number.isInteger(reps)||reps<0||reps>(exercise.mode==='timed'?2147483647:3600)||(!set.failed&&reps<1))return tr('Enter completed reps or seconds. Zero is allowed after a missed rep.');
 if(usesLoad(exercise)&&(set.kg===''||set.kg==null||!Number.isFinite(weight)||weight<0||weight>3000))return tr('Enter a valid load in kilograms.');
 return '';
}
function updateWork(){if(!ui.editSession)saveDraft();render();}

const workoutActions={
 nudge,
 done(token){tapLog(token);},
 'log-rir'(token){const [a,b,value]=token.split('|');tapLog(a+'|'+b,value);},
 'swap-now'(token){
  const [id,to]=token.split('|'),s=active(),old=entry(id),at=s?.entries.indexOf(old);
  if(!old||!ex(to))return;
  addToWorkout(ex(to),'replacement',id);
  toast(exerciseName(ex(to))+' ✓',tr('Undo'),()=>{const now=active()?.entries[at];if(!now||now.sets.some(t=>t.done))return;s.entries.splice(at,1,old);focusEntry(s,old.id);updateWork();});
 },
 'keep-load'(id){
  const e=entry(id),prior=e&&R.working(R.planHistory(db,e.exercise.id)[0]?.entry||{sets:[]});
  if(!e)return;
  e.sets.filter(t=>!t.done&&!t.warm).forEach((t,i)=>{t.kg=e.raisedFrom;t.reps=(prior[i]||prior.at(-1))?.reps??t.reps;});
  delete e.raisedFrom;updateWork();
 },
 pair(id){
  const s=active(),e=entry(id),other=s?.entries[s.entries.indexOf(e)+1];
  if(!e||!other)return;
  setPair(s,e,e.superset||other.superset||R.uid());
  close();save();updateWork();toast(bilingual('Superset. Rest comes after each round.','Supersérie. O descanso vem após cada volta.'));
 },
 unpair(id){const s=active(),e=entry(id);if(!e)return;setPair(s,e,'');close();save();updateWork();},
 'entry-rest'(token){
  const [id,n]=token.split('|'),e=entry(id);
  if(!e)return;
  setRest(e.exercise.id,Number(n));close();save();updateWork();
 },
 'open-set'(token){ui.openSet=token.split('|')[1];render();},
 'close-set'(){ui.openSet=null;updateWork();},
 'rate-set'(token){
  const [a,b,value]=token.split('|'),t=entry(a)?.sets.find(x=>x.id===b);
  if(!t)return;
  if(value==='fail')t.failed=!t.failed;
  else{t.failed=false;t.rir=String(t.rir)===value?'':value;}
  if(t.failed)t.rir='';
  const group=$('set-'+b)?.querySelector('.rir');
  if(group)group.outerHTML=rirChips(t,a+'|'+b);
  if(!ui.editSession)saveSoon();
 },
 'set-options'(id){
  const [a,b]=id.split('|'),e=entry(a),t=e?.sets.find(x=>x.id===b);
  if(!t)return;
  modal(tr('Set options'),'<div class="stack">'+(t.done?button(tr('Undo'),'done',id,'history','tonal full'):'')+
   button(t.warm?tr('Mark as working set'):tr('Mark as warm-up'),'toggle-warm',id,'stack','tonal full')+button(tr('Delete set'),'delete-set',id,'','warn full')+'</div>');
 },
 'toggle-warm'(id){const [a,b]=id.split('|'),t=entry(a)?.sets.find(x=>x.id===b);if(t)t.warm=!t.warm;close();updateWork();},
 'delete-set'(id){const [a,b]=id.split('|'),e=entry(a);if(e)e.sets=e.sets.filter(t=>t.id!==b);close();updateWork();},
 'add-set'(id){addSet(id,false);},
 'add-warm'(id){addSet(id,true);},
 'begin-set':beginSet,
 'choose-load':chooseLoad,
 'use-load'(token){
  const [id,set,kg]=token.split('|'),e=entry(id),t=e?.sets.find(s=>s.id===set);
  if(!t)return;
  t.kg=Number(kg);t.custom=true;
  if(t.done)carryForward(e,t);
  close();updateWork();
 },
 apply(id){
  const e=entry(id);
  if(!e)return;
  const rec=R.progression(db,e.exercise,Math.max(1,e.sets.filter(t=>!t.warm).length));
  if(rec.increase)e.sets.filter(t=>!t.done&&!t.warm).forEach(t=>{t.kg=rec.weight;t.reps=e.exercise.min;});
  updateWork();
 },
 energy(token){
  const [name,value]=token.split('|'),s=active();
  if(!s||!['before','after'].includes(name))return;
  s[name]=s[name]===Number(value)?null:Number(value);
  updateWork();
 },
 finish:finishDialog,
 'finish-with'(token){finishWorkout(Number(token.split('|')[1])||null);},
 rest(){const s=db.draft;if(s){const e=currentEntry(s);startRest(s,Date.now(),e?restFor(s,e):db.settings.rest);updateWork();}},
 'rest-add'(seconds){
  const s=db.draft;
  if(!s)return;
  s.restEnd=Math.max(Date.now(),s.restEnd||0)+Number(seconds)*1000;
  s.restTotal=Math.max(s.restTotal||0,(s.restEnd-Date.now())/1000);
  updateWork();
  const last=lastLogged(s),planned=last&&restFor(s,last.e),wanted=last&&clamp(Math.round((s.restEnd-last.t.loggedAt)/15000)*15,15,600);
  if(last&&wanted>planned)toast(bilingual('Always rest ','Sempre descansar ')+secondsText(wanted)+bilingual(' after ',' após ')+exerciseName(last.e.exercise)+'?',bilingual('Yes','Sim'),()=>{setRest(last.e.exercise.id,wanted);save();updateWork();});
 },
 'rest-reset'(){if(db.draft){delete db.draft.restEnd;updateWork();}},
 'focus-entry'(id){
  const s=active();
  if(!s)return;
  focusEntry(s,id);
  $('main').scrollTop=0;updateWork();
 },
 'open-watch'(){
  window.NativeReactor?.openWatch?.();
  toast(bilingual('Opening on your watch…','Abrindo no relógio…'));
 }
};
