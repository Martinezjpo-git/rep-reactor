'use strict';

const bilingual=(en,pt)=>language==='pt-BR'?pt:en;
const usesLoad=x=>R.isWeighted(x.mode)||x.mode==='assisted';
function carryForward(e,t){
 const next=e.sets.slice(e.sets.indexOf(t)+1).find(s=>s.warm===t.warm);
 if(!next||next.done||next.started||next.custom||!usesLoad(e.exercise))return;
 next.kg=t.kg;
 const field=$('set-'+next.id)?.querySelector('[data-set-field=kg]');
 if(field)field.value=t.kg;
}

function acceptSet(e,t){
 if(validateSet(t,e.exercise)||t.started&&!t.ended)return;
 if(!t.done){
  t.done=true;
  if(!ui.editSession&&!t.loggedAt)t.loggedAt=Date.now();
  if(typeof haptic==='function')haptic('tick');
 }
 carryForward(e,t);
}

// Preserve the active input, keyboard and caret while updating the row.
function changeSet(field,confirm=false){
 const {entry:id,set,setField:key}=field.dataset;
 const e=entry(id),t=e?.sets.find(s=>s.id===set);
 if(!t)return;
 t[key]=field.value;
 if(key==='kg')t.custom=true;
 if(!field.validity.valid)t.done=false;
 if(field.validity.valid&&(key==='kg'||key==='reps')){
  if(validateSet(t,e.exercise))t.done=false;
  else if(t.custom||!usesLoad(e.exercise)||confirm||t.done)acceptSet(e,t);
 }
 const row=$('set-'+set);
 row.classList.toggle('recorded',t.done);
 row.querySelector('.set-effort')?.toggleAttribute('hidden',t.done&&!t.started);
 const total=$('main').querySelector('.page-heading p');
 if(total&&!ui.editSession)total.textContent=R.countSets(active())+tr(' working sets logged · ')+fmt(R.volume(active()))+' kg';
 if(!ui.editSession)save();
}

function chooseLoad(token){
 const [id,set]=token.split('|'),e=entry(id),t=e?.sets.find(s=>s.id===set);
 if(!t)return;
 const kg=t.kg;
 const weights=Array.from({length:161},(_,i)=>i*2.5);
 modal(exerciseName(e.exercise),'<div class="stack"><small>Technogym · '+bilingual('Use the load shown on your machine. Type any other value in the kg field.','Use a carga indicada na máquina. Digite outro valor no campo kg.')+'</small>'+
 (kg!==''?button(bilingual('Use ','Usar ')+fmt(kg)+' kg','use-load',token+'|'+kg,'check','primary full'):'')+
 '<div class="weights">'+weights.map(w=>button(fmt(w),'use-load',token+'|'+w,'',Number(kg)===w&&kg!==''?'primary':'tonal')).join('')+'</div></div>');
 const selected=$('dialog').querySelector('.weights .primary');
 if(selected)selected.parentNode.scrollTop=selected.offsetTop-90;
}

function coaching(s){
 const level=s.before;
 const ready=level===5?s.entries.filter(e=>e.kind!=='warmup'&&R.progression(db,e.exercise,e.sets.filter(t=>!t.warm).length,tr,fmt)?.increase):[];
 if(!level)return bilingual('How do you feel? Pick your energy for a session plan.','Como você está? Escolha sua energia para ajustar o treino.');
 if(level===1)return bilingual('Recovery day · Try a gentle warm-up. Rest if you still feel drained.','Recuperação · Aqueça de leve. Descanse se o cansaço continuar.');
 if(level===2)return bilingual('Short session · Reduce the load or skip a set. Keep 3–4 reps in reserve.','Treino curto · Reduza a carga ou pule uma série. Reserve 3–4 repetições.');
 if(level===3)return bilingual('Consistency · Repeat your last weights with 2–3 reps in reserve.','Consistência · Repita as cargas com 2–3 repetições em reserva.');
 if(level===5&&ready.length)return bilingual('Personal best opportunity · If warm-ups feel smooth, try the suggested increase on ','Chance de recorde · Se o aquecimento for fácil, tente o aumento sugerido em ')+exerciseName(ready[0].exercise)+'.';
 return bilingual('Build gradually · Aim for one extra clean rep within your target range. Stop before form breaks.','Progrida aos poucos · Tente uma repetição extra dentro da meta. Pare antes de perder a técnica.');
}

function mobility(s,after){
 const regions=s.entries.filter(e=>!after||e.sets.some(t=>t.done)).map(e=>e.exercise.primary);
 const legs=regions.some(r=>R.REGIONS.indexOf(r)>=10);
 const upper=regions.some(r=>R.REGIONS.indexOf(r)<10);
 return '<div class="suggest"><strong>'+bilingual(after?'Cool down':'Warm up',after?'Desacelere':'Aqueça')+'</strong><p>'+
 (after?bilingual('Walk slowly, then stretch gently for 20 s per side. ','Caminhe devagar e alongue por 20 s de cada lado. '):bilingual('Start with a light set and 8 easy reps of each movement. ','Comece com uma série leve e 8 repetições de cada movimento. '))+
 (legs?after?bilingual('Quad and calf stretches. ','Alongue quadríceps e panturrilhas. '):bilingual('Leg swings and hip circles. ','Balanços de perna e círculos com o quadril. '):'')+
 (upper?after?bilingual('Doorway chest stretch and overhead reach.','Alongue o peito na porta e estique os braços para cima.'):bilingual('Arm circles and shoulder rotations.','Círculos com os braços e rotações dos ombros.'):'')+'</p></div>';
}

function focusControls(s,index){
 if(!s.entries.length)return '';
 const move=(i,reverse)=>iconButton(reverse?tr('Back'):bilingual('Next','Avançar'),reverse?'back':'chevron','focus-entry',s.entries[i].id);
 return '<div class="between focus-bar">'+button(index<0?bilingual('Focus','Foco'):bilingual('All exercises','Todos'), 'focus-entry',index<0?(watchPosition(s)?.entry||s.entries[0].id):'',index<0?'focus':'','tonal')+
 (index<0?'':'<div class="row nowrap">'+(index?move(index-1,true):'')+'<strong>'+(index+1)+' / '+s.entries.length+'</strong>'+(index<s.entries.length-1?move(index+1,false):'')+'</div>')+'</div>';
}

const trainingActions={
 'choose-load':chooseLoad,
 'use-load'(token){
  const [id,set,kg]=token.split('|'),e=entry(id),t=e?.sets.find(s=>s.id===set);
  if(!t)return;
  t.kg=kg;t.custom=true;
  acceptSet(e,t);
  close();updateWork();
 },
 'focus-entry'(id){
  const s=active();
  s.focusId=id;
  if(id)s.watchEntry=id;
  updateWork();$('main').scrollTop=0;
 }
};

let lastAlert='';
window.refreshAlerts=()=>{
 lastAlert='';
 syncAlerts();
};
window.resumeDraft=()=>{
 if(db.draft&&!ui.editSession)actions.resume();
};
window.onWorkoutNotifAction=act=>{
 if(!db.draft||ui.editSession)return;
 actions.resume();
 const s=db.draft;
 const cur=s.entries.find(e=>e.id===s.focusId)||s.entries.find(e=>e.sets.some(t=>!t.done))||s.entries[0];
 if(act==='log'&&cur){
  const nextSet=cur.sets.find(t=>!t.done);
  if(nextSet){
   if(!validateSet(nextSet,cur.exercise)){
    acceptSet(cur,nextSet);
    s.restUntil=Date.now()+(db.settings.rest||90)*1000;
    save();updateWork();toast(bilingual('Set logged · Rest started','Série registrada · Descanso iniciado'));
   }else{
    s.focusId=cur.id;updateWork();toast(bilingual('Enter reps/load to log set','Informe reps/carga para registrar'));
   }
  }
 }else if(act==='rest'){
  s.restUntil=Date.now()+(db.settings.rest||90)*1000;
  save();updateWork();toast(bilingual('Rest timer started','Descanso iniciado'));
 }
};
function syncAlerts(){
 if(!window.NativeReactor?.alerts)return;
 const s=db.draft,plan={};
 if(db.settings.reminder){
  plan.time=db.settings.reminder;
  plan.tip=bilingual('Check your energy and warm up before lifting.','Avalie sua energia e aqueça antes do treino.');
  const label=id=>{
   const r=routine(id);
   return r&&!r.archived?routineLabel(r):'';
  };
  db.schedule.week.forEach((id,i)=>plan['day'+(i+1)]=label(id));
  for(const [key,id] of Object.entries(db.schedule.dates))if(key>=R.todayKey())plan[key]=label(id);
  for(const item of db.sessions)if(item.date>=R.todayKey())plan[item.date]='';
  if(s)plan[s.date]='';
 }
 const current=s?.entries.find(e=>e.id===s.focusId)||s?.entries.find(e=>e.sets.some(t=>!t.done))||s?.entries[0];
 const doneInCur=current?current.sets.filter(t=>t.done&&!t.warm).length:0;
 const totalInCur=current?current.sets.filter(t=>!t.warm).length:0;
 const exTitle=s?(current?exerciseName(current.exercise)+(totalInCur?' · '+doneInCur+'/'+totalInCur:''):sessionLabel(s)):'';
 const payload=JSON.stringify({plan,title:exTitle,start:s?.started,
  text:s?[sessionLabel(s),R.countSets(s)+' '+tr('Working sets'),fmt(R.volume(s))+' kg'].filter(Boolean).join(' · '):''});
 if(lastAlert!==payload){NativeReactor.alerts(payload);lastAlert=payload;}
}

function trainFeedbackCard(){
 const last=[...db.sessions].sort((a,b)=>b.ended-a.ended)[0];
 if(!last)return '';
 const summary=liftSummary(last);
 const prevSame=db.sessions.filter(x=>x.id!==last.id&&x.ended<last.ended&&x.routineId===last.routineId).sort((a,b)=>b.ended-a.ended)[0];
 const volDelta=prevSame&&R.volume(prevSame)>0?Math.round(100*(R.volume(last)/R.volume(prevSame)-1)):null;
 const rows=summary.lifts.slice(0,4).map(l=>{
  const maxKg=Math.max(0,...l.working.map(w=>w.kg||0));
  const fails=l.working.filter(w=>w.failed).length;
  const rirs=l.working.map(w=>w.rir).filter(x=>x!=null);
  const ests=l.working.map(w=>w.inferredEffort).filter(Boolean);
  const effTag=fails?bilingual(fails+' failed',fails+' falha'):rirs.length?bilingual('avg '+rounded(sumBy(rirs,x=>x)/rirs.length)+' RIR','média '+rounded(sumBy(rirs,x=>x)/rirs.length)+' RIR'):(ests[0]||'');
  return '<div class="between"><span class="wrap"><strong>'+esc(l.exercise)+'</strong><small> · '+(maxKg?fmt(maxKg)+' kg':'BW')+(effTag?' · '+esc(effTag):'')+'</small></span>'+(l.intervalBpm?'<span class="tag cyan">♥ '+Math.round(l.intervalBpm)+'</span>':'')+'</div>';
 }).join('');
 return '<div class="card stack"><div class="between"><h3>'+bilingual('Last workout feedback','Feedback do último treino')+'</h3>'+
  (volDelta!=null?'<span class="tag '+(volDelta>=0?'good':'pink')+'">'+(volDelta>=0?'+':'')+volDelta+'% '+bilingual('vs prev','vs ant.')+'</span>':'')+'</div>'+
  '<small>'+esc(sessionLabel(last))+' · '+dayLabel(last.date)+
  (summary.linkedWorkout?' · ♥ '+fmt(summary.linkedWorkout.avgBpm||0)+' bpm ('+esc(summary.linkedWorkout.label)+')':'')+'</small>'+
  rows+'</div>';
}
