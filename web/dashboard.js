'use strict';

const healthExtra={
 lean:['Lean mass','Massa magra','kg'],bodyWater:['Body water','Água corporal','kg'],bone:['Bone mass','Massa óssea','kg'],
 active:['Active calories','Calorias ativas','kcal'],hrv:['HRV · RMSSD','VFC · RMSSD','ms'],
 oxygen:['Oxygen saturation','Saturação de oxigênio','%'],vo2:['VO₂ max','VO₂ máximo','ml/kg/min'],
 fat:['Body fat','Gordura corporal','%'],water:['Water logged','Água registrada','L'],
 nutrition:['Food logged','Alimentação','kcal'],protein:['Protein','Proteína','g'],floors:['Floors','Andares','']
};
const statName=id=>bilingual(...healthExtra[id]);
const rounded=n=>Number.isFinite(n)?Math.round(n*10)/10:undefined;
const average=values=>values.length?rounded(sumBy(values,x=>x)/values.length):undefined;
const displayStat=(n,unit='')=>Number.isFinite(n)?fmt(n)+(unit?' '+unit:''):'—';
const daysAgo=i=>R.todayKey(R.shiftDate(new Date(),-i));

function dailyStats(date,rows,lifts){
 const byType=id=>preferred(rows.filter(r=>r.type===id));
 const total=id=>{
  const data=byType(id);
  return data.length?rounded(sumBy(data,x=>x.value)):undefined;
 };
 const pulse=byType('pulseHour'),movement=byType('hour');
 const peak=movement.slice().sort((a,b)=>b.value-a.value)[0];
 const sleep=byType('sleep');
 const stats={date,stress:db.measurements?.[date]?.stress,sleepHours:rounded(total('sleep')/60),steps:total('steps'),distanceKm:total('distance'),
  restingBpm:total('resting'),meanHourlyBpm:average(pulse.map(x=>x.value)),
  peakStepHour:peak?new Date(peak.time).getHours():undefined,
  activeHours:movement.length?movement.filter(x=>x.value>=250).length:undefined,
  workingSets:sumBy(lifts,R.countSets),loadKg:rounded(sumBy(lifts,R.volume))};
 if(sleep.length&&sleep.every(x=>x.interval>0))
  stats.sleepEfficiencyPct=rounded(100*total('sleep')/sumBy(sleep,x=>x.interval));
 for(const id of Object.keys(healthExtra))stats[id]=total(id);
 const meals=byType('meal');
 if(meals.length)for(const [key,field] of Object.entries({nutrition:'kcal',protein:'protein',carbs:'carbs',fatGrams:'fatGrams',fiber:'fiber',sugar:'sugar',sodiumMg:'sodiumMg'})){
  const recorded=meals.filter(m=>Number.isFinite(m[field]));
  stats[key]=recorded.length?rounded(sumBy(recorded,m=>m[field])):undefined;
 }
 for(const key of ['lean','bone','bodyWater','fatReading']){
  const row=byType(key).sort(byTime).at(-1);
  if(row)stats[key==='fatReading'?'fat':key]=rounded(row.value);
 }
 stats.meanHourlyBpm??=total('pulseDay');
 return stats;
}

function recentDays(){
 const map=new Map(Array.from({length:28},(_,i)=>[daysAgo(i),[]]));
 for(const row of db.health)map.get(row.date)?.push(row);
 return [...map].map(([date,rows])=>dailyStats(date,rows,db.sessions.filter(x=>x.date===date)));
}

function personalNotes(days){
 const t=days[0],notes=[];
 const baseline=key=>{
  const readings=days.slice(1,15).map(d=>d[key]).filter(Number.isFinite);
  return readings.length>=4?average(readings):undefined;
 };
 const usualSleep=baseline('sleepHours'),usualPulse=baseline('restingBpm');
 if(t.sleepHours<=usualSleep-1)notes.push(bilingual(
  'Sleep was '+fmt(rounded(usualSleep-t.sleepHours))+' h below your recent average. Try an easier warm-up and reassess your energy.',
  'Você dormiu '+fmt(rounded(usualSleep-t.sleepHours))+' h abaixo da média recente. Aqueça de leve e reavalie a energia.'));
 if(t.restingBpm>=usualPulse+7)notes.push(bilingual(
  'Resting pulse is above your recent '+fmt(usualPulse)+' bpm average. Check how you feel before increasing intensity.',
  'O pulso de repouso está acima da média recente de '+fmt(usualPulse)+' bpm. Avalie como se sente antes de intensificar.'));
 const prior=days.slice(1,8),older=days.slice(8,15);
 const volume=block=>sumBy(block,d=>d.loadKg);
 if(volume(older)>0&&volume(prior)>1.2*volume(older))notes.push(bilingual(
  'Logged load rose '+fmt(Math.round(100*(volume(prior)/volume(older)-1)))+'% across the last two full seven-day periods. Check soreness before adding sets.',
  'A carga subiu '+fmt(Math.round(100*(volume(prior)/volume(older)-1)))+'% nos últimos dois períodos de sete dias. Confira a dor muscular antes de adicionar séries.'));
 const planned=R.nextRoutine(db);
 if(planned){
  const regions=new Set(planned.slots.filter(slot=>slot.kind==='work').map(slot=>ex(slot.exercise)?.primary));
  const recent=db.sessions.filter(s=>s.ended>Date.now()-36*3600000&&s.ended<=Date.now());
  const repeat=[...new Set(recent.flatMap(s=>s.entries.filter(e=>regions.has(e.exercise.primary)&&R.working(e).length).map(e=>tr(e.exercise.primary))))];
  if(repeat.length&&!t.workingSets)notes.push(bilingual('Today repeats muscles trained in the last 36 h. Check soreness before adding load. ','Hoje você repete músculos treinados nas últimas 36 h. Avalie o desconforto antes de subir a carga. ')+repeat.join(', '));
 }
 const hours=prior.map(x=>x.peakStepHour).filter(Number.isFinite);
 if(hours.length>=3){
  const hour=hours.sort((a,b)=>a-b)[Math.floor(hours.length/2)];
  notes.push(bilingual('Your typical busiest hour starts at '+hour+':00. Try a short walk earlier to spread movement through the day.',
   'Seu horário de pico típico começa às '+hour+'h. Experimente caminhar antes para distribuir o movimento.'));
 }
 if(!notes.length)notes.push(t.sleepHours!=null?bilingual('Rate your energy before and after lifting. Compare it with sleep over the next week.','Avalie sua energia antes e depois do treino. Compare com o sono durante a semana.'):
  bilingual('Import your latest sleep and activity. Four recorded days build a personal baseline.','Importe sono e atividade recentes. Quatro dias registrados criam uma referência pessoal.'));
 return notes.slice(0,3);
}

function dailyDashboard(){
 const days=recentDays(),today=days[0];
 const latest=db.settings.healthSync;
 return section(bilingual('Daily snapshot','Resumo diário'),button('Health Connect','health',null,'heart','ghost'))+
 '<div class="card stack daily"><div class="metrics">'+metric('moon',tr('Sleep'),displayStat(today.sleepHours,'h'))+
 metric('footprints',tr('Steps'),displayStat(today.steps))+metric('heart',tr('Resting heart rate'),displayStat(today.restingBpm,'bpm'))+'</div>'+
 '<small>'+bilingual('Last import','Última importação')+' · '+(Number.isFinite(latest)?dayLabel(R.todayKey(new Date(latest)))+' '+timeLabel(latest):'—')+'</small>'+
 personalNotes(days).map(n=>'<p>'+esc(n)+'</p>').join('')+
 '<div class="row">'+button(bilingual('View daily report','Relatório diário'),'daily',null,'activity','tonal')+button('Gemini','coach',null,'spark','ghost')+'</div></div>';
}

function separatedActivities(rows){
 const seen=[];
 for(const row of rows.filter(x=>x.type==='exercise').sort((a,b)=>Number(b.source===samsung)-Number(a.source===samsung))){
  if(seen.some(x=>x.source!==row.source&&(x.category||x.label)===(row.category||row.label)&&
    Math.min(x.time+x.value*60000,row.time+row.value*60000)-Math.max(x.time,row.time)>.8*Math.min(x.value,row.value)*60000))continue;
  seen.push(row);
 }
 return seen.sort((a,b)=>b.time-a.time);
}
function cardioSummary(row){
 return {date:row.date,activity:row.category&&row.category!=='Exercise session'?row.category:row.label||row.activity||'Exercise',
  minutes:rounded(row.value??row.minutes),km:rounded(Number(row.distance)||undefined),steps:row.steps,
  meanBpm:rounded(row.avgBpm||Number(row.bpm)||undefined),peakBpm:row.maxBpm,activeKcal:rounded(row.active),effort:row.effort||undefined};
}
function activityReport(row){
 const a=cardioSummary(row);
 const peers=separatedActivities(db.health).filter(h=>h.time<row.time&&cardioSummary(h).activity===a.activity).slice(0,5);
 const typical=average(peers.map(h=>h.value));
 const pace=a.km>0&&a.minutes>0?rounded(a.km*60/a.minutes):undefined;
 const detail=[displayStat(a.minutes,'min'),displayStat(a.km,'km'),displayStat(pace,'km/h'),displayStat(a.steps,tr('steps')),displayStat(a.activeKcal,'kcal')].filter(x=>x!=='—');
 return '<div class="card tight"><h3>'+esc(tr(a.activity))+'</h3><small>'+esc(healthSource(row.source))+' · '+timeLabel(row.time)+'</small><strong>'+detail.join(' · ')+'</strong>'+
 (a.meanBpm?'<small>'+bilingual('Average / peak','Média / pico')+' · '+fmt(a.meanBpm)+' / '+displayStat(a.peakBpm,'bpm')+'</small>':'')+
 (peers.length>=2?'<p>'+bilingual('Previous sessions averaged ','Sessões anteriores duraram em média ')+fmt(typical)+' min · '+(a.minutes>typical*1.25?bilingual('Longer than usual. Keep your next outing easy if tired.','Mais longo que o habitual. Pegue leve se estiver cansado.'):bilingual('Compare effort on a similar route next time.','Compare o esforço em um percurso semelhante.'))+'</p>':'')+'</div>';
}

function dailyReport(offset=0){
 ui.dailyOffset=clamp(offset,0,27);
 const day=recentDays()[ui.dailyOffset],rows=db.health.filter(r=>r.date===day.date);
 const series=type=>{
  const items=preferred(rows.filter(x=>x.type===type));
  return Array.from({length:24},(_,i)=>{
   const bucket=items.filter(x=>new Date(x.time).getHours()===i);
   return {label:i+'h',value:bucket.length?(type==='hour'?sumBy(bucket,x=>x.value):average(bucket.map(x=>x.value))):null};
  });
 };
 const extra=Object.keys(healthExtra).filter(id=>Number.isFinite(day[id])).map(id=>'<div class="between"><small>'+statName(id)+'</small><strong>'+displayStat(day[id],healthExtra[id][2])+'</strong></div>').join('');
 const sessions=separatedActivities(rows);
 modal(bilingual('Daily report','Relatório diário'),'<div class="stack"><div class="between">'+
 (ui.dailyOffset<27?iconButton(tr('Back'),'back','daily-older',null,true):'')+'<h3>'+dayLabel(day.date)+'</h3>'+
 (ui.dailyOffset?iconButton(bilingual('Next','Avançar'),'chevron','daily-newer',null,true):'')+'</div>'+
 '<div class="metrics">'+metric('dumbbell',tr('Logged load'),fmt(day.loadKg)+' kg')+metric('stack',tr('Working sets'),day.workingSets)+metric('activity',tr('Distance'),displayStat(day.distanceKm,'km'))+'</div>'+
 '<div class="card stack"><strong>'+tr('Daily steps')+' · '+displayStat(day.steps)+'</strong>'+graph(series('hour'),tr('steps'),'var(--graph-cyan)')+
 '<strong>'+bilingual('Hourly heart rate','Pulso por hora')+' · '+displayStat(day.meanHourlyBpm,'bpm')+'</strong>'+graph(series('pulseHour'),'bpm','var(--graph-pink)',40)+
 '<small>'+bilingual('Local hours. Gaps indicate missing readings. Heart rate shows hourly averages.','Horas locais. Lacunas indicam dados ausentes. Pulso em médias horárias.')+'</small></div>'+
 '<div class="card stack"><div class="between">'+tr('Sleep')+'<strong>'+displayStat(day.sleepHours,'h')+' · '+displayStat(day.sleepEfficiencyPct,'%')+'</strong></div><div class="between">'+tr('Resting heart rate')+'<strong>'+displayStat(day.restingBpm,'bpm')+'</strong></div>'+extra+'</div>'+
 mealCards(rows)+sessions.map(activityReport).join('')+
 db.cardio.filter(c=>c.date===day.date).map(c=>'<div class="card tight"><strong>'+esc(c.activity)+'</strong><small>'+[c.minutes+' min',c.distance?fmt(c.distance)+' km':'',c.bpm?fmt(c.bpm)+' bpm':''].filter(Boolean).join(' · ')+'</small></div>').join('')+
 button('Gemini','coach',null,'spark','tonal')+'</div>');
}

function liftSummary(s){
 const match=linkedSession(s,matchesFor(s));
 const samples=match?db.health.filter(h=>h.type==='heart-window'&&h.source===match.source&&h.time>=match.time&&h.time<match.time+match.value*60000):[];
 const windows=new Map();
 let last=s.started;
 for(const {e,t,end} of s.entries.flatMap(e=>e.sets.filter(t=>t.done&&(t.ended||t.loggedAt)).map(t=>({e,t,end:t.ended||t.loggedAt}))).sort((a,b)=>a.end-b.end)){
  const start=Math.max(last,t.started||end-90000);
  last=end;
  if(t.warm)continue;
  if(t.watchPulse){const list=windows.get(e)||[];list.push(t.watchPulse.mean);windows.set(e,list);continue;}
  const points=samples.filter(h=>h.time>=start&&h.time<end&&h.time<s.ended);
  if(points.length<2)continue;
  const series=windows.get(e)||[];
  series.push(...points.map(h=>h.value));windows.set(e,series);
 }
 return {date:s.date,minutes:rounded((s.ended-s.started)/60000),energyBefore:s.before,energyAfter:s.after,
  totalLoadKg:rounded(R.volume(s)),watchBpm:s.watchSummary?.bpm,watchKcal:s.watchSummary?.kcal,
  lifts:s.entries.filter(e=>R.working(e).length).map(e=>({
   exercise:exerciseName(e.exercise),muscle:e.exercise.primary,mode:e.exercise.mode,
   intervalBpm:average(windows.get(e)||[]),working:R.working(e).map(t=>({meanBpm:t.watchPulse?.mean,peakBpm:t.watchPulse?.peak,kg:t.kg===''?undefined:Number(t.kg),
    repsOrSeconds:Number(t.reps),rir:t.rir===''?undefined:Number(t.rir),failed:t.failed||undefined}))
  }))};
}
function liftPulse(s){
 const lifts=liftSummary(s).lifts.filter(l=>l.intervalBpm);
 return lifts.length?'<div class="card stack"><h3>'+bilingual('Pulse during working sets','Pulso nas séries de trabalho')+'</h3>'+
 lifts.map(l=>'<div class="between"><span>'+esc(l.exercise)+'</span><strong>'+fmt(l.intervalBpm)+' bpm</strong></div>').join('')+
 '<small>'+bilingual('Average of matched samples. Untimed entries include up to 90 s before logging.','Média das amostras correspondentes. Séries sem cronômetro incluem até 90 s antes do registro.')+'</small></div>':'';
}

function coachingDataset(){
 const days=recentDays(),from=days[13].date;
 const recent=x=>x.date>=from&&x.date<=days[0].date;
 const history=db.sessions.filter(recent).sort((a,b)=>b.ended-a.ended);
 const planned=R.nextRoutine(db);
 const dateWeights=weightsBetween(from,R.todayKey());
 const availableWeight=weightsBetween('',R.todayKey()).at(-1)?.[1];
 const series=days.slice(0,14).map(day=>Object.fromEntries(Object.entries(day).filter(([,v])=>v!=null)));
 const hourly=db.health.filter(h=>h.date===R.todayKey()&&['hour','pulseHour'].includes(h.type));
 const byHour=type=>preferred(hourly.filter(h=>h.type===type)).map(h=>[new Date(h.time).getHours(),rounded(h.value)]);
 const live=localBodyBattery(days);
 return {
  context:{today:R.todayKey(),localHour:new Date().getHours(),partialDay:true,age:db.settings.age,
   localBatteryEstimate:live.score,
   heightCm:db.settings.height||rounded(db.health.find(h=>h.type==='height')?.value),
   weightKg:availableWeight??db.settings.bodyMass,datedWeightsKg:dateWeights,
   energyNow:db.draft?.before,plannedRoutine:planned?routineLabel(planned):'Rest day',
   plannedMuscles:[...new Set((planned?.slots||[]).filter(slot=>slot.kind==='work').map(slot=>ex(slot.exercise)?.primary))]},
  definitions:'Most recent 14 days. Missing values unknown. localBatteryEstimate is a heuristic 0-100 baseline. active = active kcal, nutrition = food kcal, water L, protein g, oxygen and fat %, hrv RMSSD ms, vo2 ml/kg/min, activeHours = hours with 250+ steps. Load includes warmups. Paired loads per side. Assisted kg = assistance. Interval pulse includes up to 90s before untimed logging. Session summaries may overlap daily totals or manual logs.',
  days:series,todayByLocalHour:{steps:byHour('hour'),meanBpm:byHour('pulseHour')},
  importedSessions:separatedActivities(db.health.filter(recent)).slice(0,60).map(cardioSummary),
  manualCardio:db.cardio.filter(recent).slice(-30).map(cardioSummary),
  strength:history.slice(0,14).map(liftSummary)
 };
}

function parseCoachReply(raw){
 if(!raw||typeof raw!=='string')return null;
 if(raw.startsWith('Gemini HTTP')||raw.startsWith('Could not')||raw.startsWith('Falha'))return null;
 let s=raw.trim();
 if(s.startsWith('```'))s=s.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
 const start=s.indexOf('{'),end=s.lastIndexOf('}');
 if(start>=0&&end>start){
  try{
   const o=JSON.parse(s.slice(start,end+1));
   if(o&&(Number.isFinite(Number(o.battery))||o.headline||Array.isArray(o.today))){
    return {
     battery:Number.isFinite(Number(o.battery))?clamp(Math.round(Number(o.battery)),5,100):null,
     status:typeof o.status==='string'?o.status.slice(0,24):'',
     trend:['charging','steady','draining'].includes(o.trend)?o.trend:'steady',
     headline:typeof o.headline==='string'?o.headline:'',
     today:Array.isArray(o.today)?o.today.filter(x=>typeof x==='string'&&x.trim()).slice(0,3):[],
     train:typeof o.train==='string'?o.train:'',
     recovery:typeof o.recovery==='string'?o.recovery:'',
     nutrition:typeof o.nutrition==='string'?o.nutrition:'',
     habit:typeof o.habit==='string'?o.habit:''
    };
   }
  }catch{}
 }
 return {plain:s};
}

function liveDrainScore(today){
 const hour=new Date().getHours()+new Date().getMinutes()/60;
 const awake=Math.max(0,hour-6.5);
 const sets=(today.workingSets||0)+(db.draft?R.countSets(db.draft):0);
 const steps=today.steps||0;
 const active=today.active||0;
 return Math.min(48,awake*1.35 + (steps/1000)*1.3 + sets*0.85 + (active/150));
}

function localBodyBattery(days){
 const t=days[0]||{};
 const base=key=>{
  const vals=days.slice(1,15).map(d=>d[key]).filter(Number.isFinite);
  return vals.length>=3?average(vals):undefined;
 };
 let charge=74;
 const refSleep=base('sleepHours')??7.5;
 if(Number.isFinite(t.sleepHours))charge+=clamp((t.sleepHours-refSleep)*10,-26,18);
 if(Number.isFinite(t.sleepEfficiencyPct))charge+=clamp((t.sleepEfficiencyPct-85)*0.45,-10,8);
 const refHr=base('restingBpm');
 if(Number.isFinite(t.restingBpm)&&Number.isFinite(refHr))charge+=clamp((refHr-t.restingBpm)*1.8,-14,10);
 const refHrv=base('hrv');
 if(Number.isFinite(t.hrv)&&Number.isFinite(refHrv)&&refHrv>0)charge+=clamp(((t.hrv-refHrv)/refHrv)*30,-12,12);
 if(Number.isFinite(t.stress))charge-=(t.stress-2)*4.5;
 if(Number.isFinite(db.draft?.before))charge+=(db.draft.before-3)*5;
 const drain=liveDrainScore(t);
 const score=clamp(Math.round(charge-drain),5,100);
 const status=score>=75?bilingual('Charged','Carregado'):score>=50?bilingual('Steady','Estável'):score>=30?bilingual('Paced','Moderado'):bilingual('Low','Baixa');
 const trend=drain>18?'draining':score>=75?'charging':'steady';
 return {score,drain,status,trend};
}

function activeCoach(days=recentDays()){
 const todayKey=R.todayKey();
 let saved=db.coach?.date===todayKey?db.coach:null;
 const morning=morningStatus();
 if(morning.reply&&morning.date===todayKey){
  const mTime=Number(morning.replyTime)||Date.now();
  if(!saved||mTime>(saved.time||0)){
   const parsed=parseCoachReply(morning.reply);
   if(parsed){
    const live=localBodyBattery(days);
    saved={...parsed,date:todayKey,time:mTime,drainAtFetch:live.drain,raw:morning.reply};
    db.coach=saved;
    save();
   }
  }
 }
 return saved;
}

function batteryState(days=recentDays()){
 const live=localBodyBattery(days);
 const ai=activeCoach(days);
 if(ai&&Number.isFinite(ai.battery)){
  const delta=Math.max(0,live.drain-(ai.drainAtFetch??live.drain));
  const score=clamp(Math.round(ai.battery-delta),5,100);
  const status=score>=75?(ai.status||bilingual('Charged','Carregado')):score>=50?(ai.status||bilingual('Steady','Estável')):score>=30?bilingual('Paced','Moderado'):bilingual('Low','Baixa');
  return {score,status,trend:delta>4?'draining':(ai.trend||live.trend),ai,isAi:true,liveDelta:Math.round(delta)};
 }
 return {score:live.score,status:live.status,trend:live.trend,ai,isAi:false,liveDelta:0};
}

function batteryColor(score){
 return score>=70?'var(--green)':score>=45?'var(--cyan)':score>=25?'var(--orange)':'var(--danger)';
}

function bodyBatteryCard(){
 const days=recentDays(),st=batteryState(days),c=batteryColor(st.score);
 const r=34,circ=2*Math.PI*r,offset=circ*(1-st.score/100);
 const model=window.NativeReactor?.coachModel?.();
 const trendIcon=st.trend==='charging'?'↗':st.trend==='draining'?'↘':'→';
 const ai=st.ai;
 const headline=ai?.headline||(ai?.plain?ai.plain.split(/(?<=[.!?])\s+/)[0]:personalNotes(days)[0]);
 const bullets=ai?.today?.length?ai.today:personalNotes(days).slice(0,3);
 const meta=st.isAi
  ?(bilingual('AI · ','IA · ')+timeLabel(ai.time)+(st.liveDelta>0?bilingual(' · live -'+st.liveDelta,' · ao vivo -'+st.liveDelta):bilingual(' · live',' · ao vivo')))
  :bilingual('Live estimate · tap AI to supercharge','Estimativa ao vivo · toque em IA para turbinar');
 const actionBtn=coachBusy
  ?'<button type="button" class="btn tonal" disabled>'+icon('spark')+' '+bilingual('Updating…','Atualizando…')+'</button>'
  :(model
   ?button(st.isAi?bilingual('Refresh AI','Atualizar IA'):bilingual('Supercharge with AI','Turbinar com IA'),'coach-refresh',null,'spark','tonal')
   :button(bilingual('Set up Gemini','Configurar Gemini'),'coach-settings',null,'spark','tonal'));
 return '<section class="card battery-card stack" aria-label="'+bilingual('AI Body Battery','Bateria Corporal IA')+'">'+
  '<div class="battery-head">'+
   '<div class="battery-ring" style="--ring:'+c+'">'+
    '<svg viewBox="0 0 84 84" aria-hidden="true">'+
     '<circle class="ring-track" cx="42" cy="42" r="'+r+'"/>'+
     '<circle class="ring-fill" cx="42" cy="42" r="'+r+'" stroke-dasharray="'+circ.toFixed(1)+'" stroke-dashoffset="'+offset.toFixed(1)+'"/>'+
    '</svg>'+
    '<div class="ring-val"><strong class="mono">'+st.score+'</strong><span>%</span></div>'+
   '</div>'+
   '<div class="battery-copy grow">'+
    '<div class="row"><span class="over">'+icon('spark')+' '+bilingual('Body Battery','Bateria Corporal')+'</span>'+
     '<span class="tag '+(st.score>=70?'good':st.score>=45?'cyan':'pink')+'">'+esc(st.status)+' '+trendIcon+'</span></div>'+
    '<p class="battery-headline">'+esc(headline)+'</p>'+
    '<small>'+esc(meta)+'</small>'+
   '</div>'+
  '</div>'+
  (bullets.length?'<ul class="battery-points">'+bullets.map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul>':'')+
  (ai?.habit?'<div class="battery-habit"><small>'+icon('bolt')+' '+esc(ai.habit)+'</small></div>':'')+
  '<div class="between">'+actionBtn+button(bilingual('Details','Detalhes'),'coach',null,'gear','ghost')+'</div>'+
 '</section>';
}

function aiCue(slot){
 const st=batteryState();
 const text=st.ai?.[slot];
 if(!text)return '';
 const titles={
  train:bilingual('AI training cue','Dica de treino IA'),
  recovery:bilingual('AI recovery insight','Análise de recuperação IA'),
  nutrition:bilingual('AI fuel & habit','Combustível e hábito IA')
 };
 const tone=slot==='recovery'?'cyan':slot==='nutrition'?'pink':'';
 return '<div class="card tight ai-cue '+tone+'"><div class="between"><span class="over">'+icon('spark')+' '+titles[slot]+'</span>'+
  '<span class="tag '+(st.score>=70?'good':st.score>=45?'cyan':'pink')+'">⚡ '+st.score+'%</span></div>'+
  '<p>'+esc(text)+'</p>'+
  (slot==='nutrition'&&st.ai?.habit?'<small>'+esc(st.ai.habit)+'</small>':'')+'</div>';
}

let coachAnswer='',coachBusy=false;
function coachDialog(){
 const model=window.NativeReactor?.coachModel?.();
 const dataset=reviewRequest||coachingDataset();
 let summary=JSON.stringify(dataset,null,1);
 if(summary.length>100000)summary=JSON.stringify(dataset);
 const ai=reviewRequest?null:activeCoach();
 const displayAnswer=reviewRequest?coachAnswer:(coachAnswer&&!parseCoachReply(coachAnswer)?coachAnswer:ai?(ai.headline+'\n\n'+(ai.today||[]).map(x=>'• '+x).join('\n')+(ai.train?'\n\nTrain: '+ai.train:'')+(ai.recovery?'\nRecovery: '+ai.recovery:'')+(ai.nutrition?'\nFuel: '+ai.nutrition:'')):coachAnswer);
 modal(bilingual('Gemini coach','Treinador Gemini'),'<div class="stack"><p>'+bilingual(
  'Review the selected summary, including exercise names. Notes, API key and raw pulse samples are excluded. Only send information you are comfortable sharing with Google.',
  'Revise o resumo selecionado, incluindo nomes de exercícios. O resumo exclui notas, chave e amostras brutas. Envie somente o que quiser compartilhar com o Google.')+'</p>'+
 (displayAnswer?'<div class="card tight"><strong>'+bilingual('Last response · AI can make mistakes','Última resposta · A IA pode errar')+'</strong><p class="coach-text">'+esc(displayAnswer)+'</p></div>':'')+
 '<details class="card"><summary>'+bilingual('Review exact data','Revisar dados exatos')+'</summary><pre id="coach-data" class="coach-text">'+esc(summary)+'</pre></details>'+
 (coachBusy?'<p>'+bilingual('Waiting for Gemini…','Aguardando o Gemini…')+'</p>':
 (model?'<small>'+esc(model)+'</small>'+button(bilingual('Review and send','Revisar e enviar'),'coach-send',null,'spark','primary full'):'')+
 button(model?bilingual('Manage key and model','Gerenciar chave e modelo'):bilingual('Set up Gemini','Configurar Gemini'),'coach-settings',null,'gear','tonal full'))+'</div>');
}
window.onCoach=answer=>{
 if(answer===null)pendingReview=reviewRequest?.reviewPeriod;
 const ok=answer&&!answer.startsWith('Gemini HTTP')&&!answer.startsWith('Could not')&&!answer.startsWith('Falha');
 if(ok&&pendingReview){
  (db.reviews??={})[pendingReview]={answer,time:Date.now()};save();
  if(ui.page==='reviews')render();
 }else if(ok&&!pendingReview){
  const parsed=parseCoachReply(answer);
  if(parsed){
   const live=localBodyBattery(recentDays());
   db.coach={...parsed,date:R.todayKey(),time:Date.now(),drainAtFetch:live.drain,raw:answer};
   save();
   updateWidget();
  }
 }
 if(answer!==null)pendingReview=null;
 coachBusy=answer===null;
 coachAnswer=answer||'';
 if($('dialog').open&&$('coach-data'))coachDialog();
 else{
  if(ui.page==='today'||ui.page==='train'||ui.page==='recovery'||ui.page==='insights')render();
  if(answer&&!ok)toast(answer);
  else if(ok)toast(bilingual('AI Body Battery updated.','Bateria Corporal IA atualizada.'));
 }
};
window.openDashboard=()=>{if(!ui.editSession){close();screen('today');}};
const dashboardActions={
 daily(){dailyReport();},
 'daily-older'(){dailyReport(ui.dailyOffset+1);},
 'daily-newer'(){dailyReport(ui.dailyOffset-1);},
 coach(){if(reviewRequest&&!coachBusy){reviewRequest=null;coachAnswer='';}coachDialog();},
 'coach-refresh'(){
  if(coachBusy)return;
  if(!window.NativeReactor?.coachModel?.()){dashboardActions['coach-settings']();return;}
  reviewRequest=null;
  const dataset=coachingDataset();
  let summary=JSON.stringify(dataset);
  if(summary.length>100000){toast(bilingual('Summary too large.','Resumo muito grande.'));return;}
  if(window.NativeReactor?.askCoachDirect)NativeReactor.askCoachDirect(summary);
  else window.NativeReactor?.askCoach?.(summary);
 },
 'coach-settings'(){
  if(window.NativeReactor?.coachSettings)NativeReactor.coachSettings();
  else toast(bilingual('Set up Gemini in the Android app.','Configure o Gemini no app Android.'));
 },
 'coach-send'(){
  const data=$('coach-data')?.textContent;
  if(!data||coachBusy)return;
  if(data.length>100000){toast(bilingual('Summary too large.','Resumo muito grande.'));return;}
  window.NativeReactor?.askCoach?.(data);
 }
};

let widgetTimer;
function updateWidget(){
 if(!window.NativeReactor?.widget)return;
 clearTimeout(widgetTimer);
 widgetTimer=setTimeout(()=>{
  const date=R.todayKey(),today=db.sessions.filter(s=>s.date===date);
  const stats=dailyStats(date,db.health.filter(h=>h.date===date),today);
  const live=db.draft;
  const st=batteryState();
  const snapshot={date,live:!!live,battery:st.score,
   vitals:['⚡ '+st.score+'%',tr('Sleep')+' '+displayStat(stats.sleepHours,'h'),displayStat(stats.steps)+' '+tr('steps'),displayStat(stats.restingBpm,'bpm')].join('  ·  '),
   load:(live?R.countSets(live):stats.workingSets)+' '+tr('Working sets')+'  ·  '+fmt(live?R.volume(live):stats.loadKg)+' kg'};
  for(let i=0;i<7;i++){
   const plan=R.nextRoutine(db,R.shiftDate(new Date(),i));
   snapshot[daysAgo(-i)]=plan?routineLabel(plan):tr('Rest day');
  }
  if(live)snapshot[date]=tr('Resume')+' · '+sessionLabel(live);
  else if(today.length)snapshot[date]=tr('Session complete');
  NativeReactor.widget(JSON.stringify(snapshot));
  if(morningStatus().ai)NativeReactor.morningContext?.(JSON.stringify(morningTraining()));
 },180);
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&ui.page==='today'&&!$('dialog').open){render();updateWidget();}
});
