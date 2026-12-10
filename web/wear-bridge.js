'use strict';

let wearTimer=0;

function watchPosition(workout){
 if(!workout)return null;
 const unfinished=workout.entries.filter(entry=>entry.sets.some(set=>!set.done));
 const current=unfinished.find(e=>e.sets.some(s=>!s.done&&s.started&&!s.ended))||unfinished.find(e=>e.id===workout.watchEntry)||unfinished[0];
 if(!current)return null;
 const index=unfinished.indexOf(current);
 const set=current.sets.find(set=>!set.done&&set.started&&!set.ended)||current.sets.find(set=>!set.done);
 const next=unfinished[index+1]||(index>0?unfinished[0]:null);
 const weighted=R.isWeighted(current.exercise.mode)||current.exercise.mode==='assisted';
 return {
  entry:current.id,set:set.id,name:exerciseName(current.exercise),
  mode:current.exercise.mode,number:current.sets.indexOf(set)+1,sets:current.sets.length,
  target:R.num(set.reps),kg:weighted&&set.kg!==''?R.num(set.kg):null,needsLoad:weighted&&set.kg==='',
  warm:set.warm,started:set.ended?0:set.started||0,next:next?exerciseName(next.exercise):''
 };
}

function syncWatch(){
 if(!window.NativeReactor?.publishWear)return;
 clearTimeout(wearTimer);
 wearTimer=setTimeout(()=>{
  const workout=db.draft;
  const reps=workout?.entries.reduce((sum,e)=>sum+(e.exercise.mode==='timed'?0:e.sets.reduce((n,s)=>n+(s.done?R.num(s.reps):0),0)),0)||0;
  window.NativeReactor.publishWear(JSON.stringify({
   session:workout?.id||'',started:workout?.started||0,rest:workout?.restEnd||0,
   workout:workout?sessionName(workout):'',current:watchPosition(workout),
   reps,completedSets:workout?R.countSets(workout):0,volume:workout?R.volume(workout):0,mass:db.settings.bodyMass||null,
   restSeconds:db.settings.rest,language,acks:Array.isArray(db.watchAcks)?db.watchAcks:[]
  }));
 },140);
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

window.onWearReady=syncWatch;
window.onWearData=(data)=>{
 if(!data||typeof data!=='object'||typeof data.session!=='string'||!data.session)return;
 const draft=db.draft;
 const workout=draft?.id===data.session?draft:session(data.session);
 const before=workout?.watchSummary;
 const telemetry=workout&&summarizeWatch(data,workout);
 const command=data.command;
 if(!command||typeof command.id!=='string'||!/^[a-z0-9-]{1,80}$/i.test(command.id)){
  if(telemetry){
   if(!save())workout.watchSummary=before;
   else if(ui.page==='report'&&ui.detail===workout.id)render();
  }
  return;
 }
 const priorAcks=Array.isArray(db.watchAcks)?db.watchAcks:[];
 if(priorAcks.some(item=>item.id===command.id)){
  if(telemetry&&!save())workout.watchSummary=before;
  syncWatch();
  return;
 }
 const current=watchPosition(draft);
 let result='stale';
 let changed=null;
 let restEnd;
 if(draft?.id===data.session&&current?.entry===command.entry&&current.set===command.set){
  const selected=draft.entries.find(e=>e.id===current.entry);
  const set=selected.sets.find(s=>s.id===current.set);
  if(Number.isInteger(command.reps)&&command.reps>=1&&command.reps<=3600&&!validateSet({...set,reps:command.reps},selected.exercise)){
   changed={set,reps:set.reps,started:set.started,ended:set.ended};
   restEnd=draft.restEnd;
   set.reps=command.reps;
   set.done=true;
   const now=Date.now();
   const end=Number.isFinite(command.ended)&&command.ended>=draft.started&&command.ended<=now+5000?Math.min(now,command.ended):now;
   if(!set.started&&Number.isFinite(command.started)&&command.started>=draft.started&&command.started<=end)set.started=command.started;
   closeEffort(set,draft,end);
   result='logged';
  }else result='invalid';
 }
 db.watchAcks=[...priorAcks,{id:command.id,result}].slice(-16);
 if(!save()){
  db.watchAcks=priorAcks;
  if(telemetry)workout.watchSummary=before;
  if(changed){
   changed.set.reps=changed.reps;
   changed.set.done=false;
   changed.set.started=changed.started;
   changed.set.ended=changed.ended;
   draft.restEnd=restEnd;
  }
  syncWatch();
  return;
 }
 if(changed&&ui.page==='work'&&!ui.editSession)render();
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
 return '<div class="card stack"><h3>'+tr('Wear OS companion')+'</h3><p class="muted">'+
 tr('Install the companion on the paired watch, then start a workout on the phone. Body weight enables the calorie estimate.')+'</p>'+
 form('wear-settings',field(tr('Body weight for estimate (kg)'),number('mass',db.settings.bodyMass??'',25,400,.1)))+'</div>';
}

function saveWearSettings(formElement,data){
 const raw=data.get('mass');
 const mass=raw===''?null:Number(raw);
 if(mass!==null&&(!Number.isFinite(mass)||mass<25||mass>400))return;
 const previous=db.settings.bodyMass;
 db.settings.bodyMass=mass;
 if(!save()){db.settings.bodyMass=previous;return;}
 toast(tr('Preferences saved.'));
}

function chooseWatchExercise(id){
 const workout=db.draft;
 if(!workout||!workout.entries.some(e=>e.id===id&&e.sets.some(s=>!s.done)))return;
 const previous=workout.watchEntry;
 workout.watchEntry=id;
 if(!save()){workout.watchEntry=previous;return;}
 toast(tr('Exercise selected on the watch.'));
}
