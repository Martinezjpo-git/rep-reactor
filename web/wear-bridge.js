'use strict';

/*
 * One live snapshot feeds the notification and the watch. Both send commands back,
 * each with its own ID, and applyCommand is the only place that acts on them.
 * wear/shared/.../LiveSession.java mirrors these rules so both keep working while the phone screen is closed.
 */
const FLAG={done:1,warm:2,failed:4,custom:8};
let wearTimer=0;
let watchSeen=null;

/* Position in the shape that watch app 1.7 understands. */
function watchPosition(workout){
 const current=currentEntry(workout),set=currentSet(current);
 if(!set)return null;
 const unfinished=workout.entries.filter(hasOpenSets);
 const index=unfinished.indexOf(current);
 const next=unfinished[index+1]||(index>0?unfinished[0]:null);
 const weighted=usesLoad(current.exercise);
 return {
  entry:current.id,set:set.id,name:exerciseName(current.exercise),
  mode:current.exercise.mode,number:current.sets.indexOf(set)+1,sets:current.sets.length,
  setStates:current.sets.map(s=>s.done?'d':s===set?'c':s.warm?'w':'u').join(''),
  target:R.num(set.reps),kg:weighted&&set.kg!==''?R.num(set.kg):null,needsLoad:weighted&&set.kg==='',
  warm:set.warm,started:isRunning(set)?set.started:0,next:next?exerciseName(next.exercise):'',
  exercises:unfinished.slice(0,24).map(e=>({id:e.id,name:exerciseName(e.exercise),done:e.sets.filter(s=>s.done).length,total:e.sets.length}))
 };
}

/* Wrist motion shows repetitions when the hands move with the load. Legs on a machine leave them still. */
const LOWER=['Glutes','Quads','Hamstrings','Adductors','Abductors','Calves','Abs','Obliques','Lower back'];
function wristMoves(x){
 if(x.mode==='side'||x.mode==='bodySide'||x.mode==='timed')return false;
 return !LOWER.includes(x.primary)||['barbell','dumbbell','kettlebell'].includes(equipmentFor(x));
}

function livePayload(){
 const w=db.draft;
 const last=lastLogged(w),body=w?bodyProfile():null,effort=w?estimateSessionCalories(w):null;
 return {
  session:w?.id||'',started:w?.started||0,rest:w?.restEnd||0,restTotal:w?.restTotal||db.settings.rest,
  workout:w?sessionName(w):'',label:w?sessionLabel(w):'',current:watchPosition(w),
  focus:currentEntry(w)?.id||'',lastLog:last?{entry:last.e.id,set:last.t.id}:null,
  entries:(w?.entries||[]).map(e=>{
   const set=currentSet(e);
   return {id:e.id,name:exerciseName(e.exercise),mode:e.exercise.mode,step:loadStep(e.exercise),rest:e.exercise.rest||db.settings.rest,superset:e.superset||'',wrist:wristMoves(e.exercise),last:set?lastTimeText(e,set):'',
    sets:e.sets.map(t=>[t.id,t.kg===''||t.kg==null?null:R.num(t.kg),R.num(t.reps),
     (t.done?FLAG.done:0)|(t.warm?FLAG.warm:0)|(t.failed?FLAG.failed:0)|(t.custom?FLAG.custom:0),
     t.rir===''||t.rir==null?-1:R.num(t.rir),isRunning(t)?t.started:0])};
  }),
  reps:w?sumBy(w.entries,e=>e.exercise.mode==='timed'?0:sumBy(e.sets,t=>t.done?R.num(t.reps):0)):0,
  completedSets:w?R.countSets(w):0,volume:w?R.volume(w):0,
  mass:body?.kg??null,resting:body?.resting??null,activeMinutes:effort?.minutes||0,activeKcal:effort?.totalKcal??null,lastLogAt:last?.t.loggedAt||w?.started||0,
  hrMax:maxHeartRate(),
  goalMinutes:db.settings.minutes,restSeconds:db.settings.rest,
  autoRest:db.settings.autoRest!==false,lockScreen:db.settings.lockScreen!==false,restAlert:db.settings.restAlert!==false,askRir:db.settings.rirMode||'all',
  language,acks:Array.isArray(db.watchAcks)?db.watchAcks:[]
 };
}
function syncWatch(){
 if(!window.NativeReactor?.live&&!window.NativeReactor?.publishWear)return;
 clearTimeout(wearTimer);
 wearTimer=setTimeout(publishLive,60);
}
function publishLive(){
 clearTimeout(wearTimer);
 const payload=JSON.stringify(livePayload());
 if(window.NativeReactor?.live)NativeReactor.live(payload);
 else window.NativeReactor?.publishWear?.(payload);
}

function summarizeWatch(result,workout){
 const pulse=Number.isFinite(result.bpm)&&result.bpm>=40&&result.bpm<=220?Math.round(result.bpm):null;
 const kcal=Number.isInteger(result.kcal)&&result.kcal>=0&&result.kcal<=10000?result.kcal:null;
 const sent=result.sent;
 // Only use a snapshot made during the corresponding workout.
 if(!Number.isFinite(sent)||sent<workout.started||sent>Date.now()+60000||sent>(workout.ended||Infinity)+20000||
    sent<=(workout.watchSummary?.sent||0)||(pulse===null&&kcal===null))return false;
 workout.watchSummary={sent,bpm:pulse??workout.watchSummary?.bpm??null,kcal:kcal??workout.watchSummary?.kcal??null};
 return true;
}

/* Returns the acknowledgement. The caller saves. */
function applyCommand(c,sessionId){
 const w=db.draft;
 if(!w||(c.session||sessionId)!==w.id)return 'stale';
 const focus=typeof c.switchEntry==='string'?c.switchEntry:c.type==='focus'?c.entry:null;
 if(focus!==null){
  const target=w.entries.find(e=>e.id===focus);
  if(!target||!hasOpenSets(target))return 'stale';
  if(w.focusId)focusEntry(w,focus);else w.watchEntry=focus;
  return 'switched';
 }
 if(c.type==='rest'){
  const until=Number(c.until);
  if(!Number.isFinite(until)||until>Date.now()+3600000)return 'invalid';
  if(until<=Date.now())delete w.restEnd;
  else{w.restEnd=until;w.restTotal=Math.max(c.total||0,w.restTotal||0,(until-Date.now())/1000);}
  return 'rest';
 }
 const e=w.entries.find(x=>x.id===c.entry),t=e?.sets.find(x=>x.id===c.set);
 if(!t)return 'stale';
 if(c.type==='undo'){
  if(!t.done)return 'stale';
  reopenSet(t);
  delete w.restEnd;
  if(w.focusId)focusEntry(w,e.id);else w.watchEntry=e.id;
  return 'undone';
 }
 // A rating for a set that is already logged, tapped during the rest after it.
 if(c.type==='rate'){
  if(!t.done||c.failed!==true&&![0,1,2,3,4].includes(c.rir))return 'stale';
  t.failed=c.failed===true;t.rir=t.failed?'':String(c.rir);
  return 'rated';
 }
 if(t.done)return 'stale';
 const kg=usesLoad(e.exercise)&&Number.isFinite(c.kg)?c.kg:t.kg;
 if(c.type==='edit'){
  const reps=Number.isInteger(c.reps)?c.reps:t.reps;
  if(kg!==''&&(kg<0||kg>3000)||reps<0||reps>2147483647)return 'invalid';
  if(kg!==''&&(t.kg===''||R.num(t.kg)!==kg||c.custom===true))t.custom=true;
  t.kg=kg;t.reps=reps;
  return 'edited';
 }
 const failed=typeof c.failed==='boolean'?c.failed:Number.isInteger(c.rir)?false:t.failed;
 const rir=failed?'':[0,1,2,3,4].includes(c.rir)?String(c.rir):t.rir;
 if(!Number.isInteger(c.reps)||validateSet({...t,kg,reps:c.reps,failed},e.exercise))return 'invalid';
 const now=Date.now();
 const end=Number.isFinite(c.ended)&&c.ended>=w.started&&c.ended<=now+5000?Math.min(now,c.ended):now;
 Object.assign(t,{kg,reps:c.reps,failed,rir});
 if(!t.started&&Number.isFinite(c.started)&&c.started>=w.started&&c.started<=end)t.started=c.started;
 const pulse=c.pulse;
 if(t.started&&pulse&&[pulse.mean,pulse.peak,pulse.n,pulse.first,pulse.last].every(Number.isInteger)&&
    pulse.mean>=40&&pulse.peak<=220&&pulse.peak>=pulse.mean&&pulse.n>=2&&pulse.first>=t.started-2000&&
    pulse.last>pulse.first&&pulse.last<=end+2000&&pulse.n<=(end-t.started)/1000+3)
  t.watchPulse={mean:pulse.mean,peak:pulse.peak,n:pulse.n,first:pulse.first,last:pulse.last};
 completeSet(w,e,t,end);
 if(ui.openSet===t.id)ui.openSet=null;
 advance(w,e);
 return 'logged';
}

/* Runs a batch once. A repeated ID is acknowledged again without being applied twice. */
function runCommands(commands,sessionId=''){
 const known=new Set((db.watchAcks||[]).map(a=>a.id));
 const fresh=commands.filter(c=>c&&typeof c==='object'&&typeof c.id==='string'&&/^[a-z0-9-]{1,80}$/i.test(c.id)&&!known.has(c.id)&&known.add(c.id));
 if(!fresh.length)return false;
 const before=JSON.stringify(db.draft),acks=db.watchAcks;
 const results=fresh.map(c=>({id:c.id,result:applyCommand(c,sessionId)}));
 db.watchAcks=[...(acks||[]),...results].slice(-64);
 if(!saveDraft()){
  db.draft=JSON.parse(before);
  db.watchAcks=acks;
  syncWatch();
  return false;
 }
 if(results.some(r=>r.result!=='stale'&&r.result!=='invalid'))renderQuietly();
 return true;
}
/* Do not pull the page out from under someone who is typing. */
function renderQuietly(){
 if(ui.page!=='work'||ui.editSession)return;
 ui.reveal=true;
 const field=document.activeElement;
 if(field?.matches?.('main input,main textarea'))field.addEventListener('blur',()=>setTimeout(()=>{if(ui.page==='work')render();},0),{once:true});
 else render();
}

window.onWearReady=()=>publishLive();
/* Notification taps that were queued natively. */
window.onLiveCommands=commands=>{
 if(!Array.isArray(commands))return;
 flushDraft();
 runCommands(commands);
 publishLive();
};
window.onWearData=data=>{
 if(!data||typeof data!=='object')return;
 if(typeof data.app==='string')watchSeen={version:data.app,at:Number(data.sent)||0};
 if(typeof data.session!=='string'||!data.session)return;
 const draft=db.draft;
 const workout=draft?.id===data.session?draft:session(data.session);
 const before=workout?.watchSummary;
 if(workout&&summarizeWatch(data,workout)){
  if(!(workout===draft?saveDraft():save()))workout.watchSummary=before;
  else if(ui.page==='report'&&ui.detail===workout.id)render();
 }
 const commands=[...(Array.isArray(data.commands)?data.commands:[]),...(data.command?[data.command]:[])];
 if(!commands.length)return;
 flushDraft();
 runCommands(commands,data.session);
 publishLive();
};

function watchSummary(session){
 const summary=session.watchSummary;
 if(!summary)return '';
 const details=[];
 if(Number.isFinite(summary.bpm))details.push(metric('heart',tr('Watch average heart rate'),summary.bpm+' bpm'));
 if(Number.isFinite(summary.kcal))details.push(metric('bolt',tr('Estimated watch calories'),summary.kcal+' kcal'));
 return details.length?section(tr('Wear OS'))+'<div class="metrics">'+details.join('')+'</div>':'';
}

function watchSettings(){
 const native=window.NativeReactor;
 const seen=watchSeen?bilingual('Watch app '+watchSeen.version+' · last contact ','App do relógio '+watchSeen.version+' · último contato ')+(watchSeen.at?dayLabel(R.todayKey(new Date(watchSeen.at)))+' '+timeLabel(watchSeen.at):'—')
  :bilingual('No contact from the watch app yet.','Ainda sem contato do app do relógio.');
 return '<div class="card stack"><h3>'+icon('watch')+' '+tr('Wear OS companion')+'</h3><p class="muted">'+
 tr('Install the companion on the paired watch, then start a workout on the phone. Body weight enables the calorie estimate.')+'</p><small>'+esc(seen)+'</small>'+
 (native?.watchInstaller?button(bilingual('Install or update the watch app','Instalar ou atualizar no relógio'),'watch-installer',null,'download','tonal full'):'')+
 (native?.openWatch?button(bilingual('Open on watch','Abrir no relógio'),'open-watch',null,'watch','ghost full'):'')+'</div>';
}
