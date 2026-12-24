'use strict';

const bilingual=(en,pt)=>language==='pt-BR'?pt:en;
const usesLoad=x=>R.isWeighted(x.mode)||x.mode==='assisted';
/* The load just used becomes the plan for the remaining sets, unless one was set by hand. */
function carryForward(e,t){
 if(!usesLoad(e.exercise))return;
 for(const next of e.sets.slice(e.sets.indexOf(t)+1)){
  if(next.warm!==t.warm)continue;
  if(next.done||next.started||next.custom)break;
  next.kg=t.kg;
 }
}

function chooseLoad(token){
 const [id,set]=token.split('|'),e=entry(id),t=e?.sets.find(s=>s.id===set);
 if(!t)return;
 const kg=t.kg;
 const weights=Array.from({length:161},(_,i)=>i*2.5);
 modal(exerciseName(e.exercise),'<div class="stack"><small>Technogym · '+bilingual('Use the load shown on your machine. Type any other value in the kg field.','Use a carga indicada na máquina. Digite outro valor no campo kg.')+'</small>'+
 '<div class="weights">'+weights.map(w=>button(fmt(w),'use-load',token+'|'+w,'',Number(kg)===w&&kg!==''?'primary':'tonal')).join('')+'</div></div>');
 const list=$('dialog').querySelector('.weights'),near=list.children[Math.min(160,Math.round(R.num(kg||lastTime(e.exercise).at(-1)?.kg)/2.5))];
 list.scrollTop=near.offsetTop-90;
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

let lastAlert='';
window.refreshAlerts=()=>{
 lastAlert='';
 syncAlerts();
};
window.resumeDraft=()=>{
 if(db.draft&&!ui.editSession)actions.resume();
};
/* Home-screen widget, app shortcut and reminder: straight into today's workout. */
window.startPlanned=()=>{
 if(ui.editSession)return;
 close();
 const next=R.nextRoutine(db);
 if(db.draft)actions.resume();
 else if(next&&!db.sessions.some(s=>s.date===R.todayKey()&&s.routine===next.id))openWorkout(next.id);
 else screen('train');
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
 const payload=JSON.stringify({plan,live:!!s});
 if(lastAlert!==payload){NativeReactor.alerts(payload);lastAlert=payload;}
}

function trainFeedbackCard(){
 const last=[...db.sessions].sort((a,b)=>b.ended-a.ended)[0];
 if(!last)return '';
 const summary=liftSummary(last);
 const prevSame=db.sessions.filter(x=>x.id!==last.id&&x.ended<last.ended&&x.routine===last.routine).sort((a,b)=>b.ended-a.ended)[0];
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
