'use strict';

const samsung='com.sec.android.app.shealth';
// Workouts this app sent to Health Connect come back on the next import.
const OWN_SOURCE='com.repreactor.app';
const byTime=(a,b)=>a.time-b.time;
const timeLabel=time=>new Date(time).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});
const sumBy=(items,get)=>items.reduce((n,x)=>n+get(x),0);
let healthIndex=null;
function indexed(){
 if(healthIndex?.rows!==db.health||healthIndex.size!==db.health.length){
  const type=new Map(),date=new Map();
  for(const row of db.health){
   type.get(row.type)?.push(row)||type.set(row.type,[row]);
   date.get(row.date)?.push(row)||date.set(row.date,[row]);
  }
  healthIndex={rows:db.health,size:db.health.length,type,date};
 }
 return healthIndex;
}
const healthOf=type=>indexed().type.get(type)||[];
const healthOn=date=>indexed().date.get(date)||[];
function preferred(rows){
 const source=rows.find(x=>x.source===samsung)?.source||rows[0]?.source;
 return rows.filter(x=>x.source===source);
}

function profilePanel(){
 const p=db.settings;
 return '<div class="card stack"><h3>'+bilingual('Body measurements','Medidas corporais')+'</h3>'+
 form('profile','<div class="form-grid">'+
 field(bilingual('Weight (kg)','Peso (kg)'),number('mass',p.bodyMass??'',25,400,.1))+
 field(bilingual('Height (cm)','Altura (cm)'),number('height',p.height??'',100,250,.1))+
 field(bilingual('Age (years)','Idade (anos)'),number('age',p.age??'',18,100))+
 field(bilingual('Sex, for resting energy','Sexo, para energia de repouso'),select('sex',[['',bilingual('Not set','Não informado')],['male',bilingual('Male','Masculino')],['female',bilingual('Female','Feminino')]],p.sex||''))+
 field(bilingual('Max heart rate, if measured','FC máxima, se medida'),number('hrMax',p.hrMax??'',120,230))+
 field(bilingual('Measurement date','Data da medição'),'<input required type="date" name="date" value="'+R.todayKey()+'" max="'+R.todayKey()+'">')+'</div>'+
 '<small>'+bilingual('Save a dated weigh-in or import weight and height from Health Connect. Age sets your heart-rate zones.','Salve uma pesagem ou importe peso e altura do Health Connect. A idade define suas zonas cardíacas.')+'</small>')+'</div>'+
 '<div class="card stack"><h3>'+bilingual('Workout notifications','Notificações de treino')+'</h3>'+
 form('alerts',field(bilingual('Calendar reminder · clear to disable','Lembrete da agenda · apague para desativar'),'<input type="time" name="time" value="'+esc(p.reminder||'')+'">')+
 '<small>'+bilingual('Allow notifications to return to an active workout. Reminders follow your calendar and skip rest days. Android may delay delivery.','Permita notificações para voltar ao treino. Os lembretes seguem a agenda e ignoram descansos. O Android pode atrasar a entrega.')+'</small>')+'</div>';
}
function saveProfile(form,data){
 const p=db.settings;
 p.height=Number(data.get('height'))||null;
 p.age=Number(data.get('age'))||null;
 p.sex=Object.hasOwn(SEX_TERM,data.get('sex'))?data.get('sex'):null;
 p.hrMax=Number(data.get('hrMax'))||null;
 const mass=Number(data.get('mass'));
 const date=data.get('date');
 const weights=p.weights??={};
 if(mass)weights[date]=mass;
 else delete weights[date];
 p.bodyMass=weights[Object.keys(weights).sort().at(-1)]??null;
 if(save()){render();toast(tr('Preferences saved.'));checkGoals();}
}
function weightsBetween(from,to){
 const daily=new Map();
 for(const row of healthOf('weight').filter(r=>r.date>=from&&r.date<=to).sort(byTime))daily.set(row.date,row.value);
 for(const [date,value] of Object.entries(db.settings.weights||{}))
  if(date>=from&&date<=to)daily.set(date,value);
 return [...daily].sort(([a],[b])=>a.localeCompare(b));
}
function weightChart(from,to){
 const rows=weightsBetween(from,to);
 const change=rows.length>1?rows.at(-1)[1]-rows[0][1]:null;
 return '<div class="card tight"><strong>'+bilingual('Body weight','Peso corporal')+' · '+(rows.length?fmt(rows.at(-1)[1])+' kg':'—')+
 (change===null?'':' ('+(change>0?'+':'')+fmt(change)+' kg)')+'</strong>'+
 (rows.length?graph(rows.map(([date,value])=>({label:dayLabel(date),value})),'kg','var(--graph-cyan)',Math.floor(Math.min(...rows.map(r=>r[1])))-1):
 '<small>'+bilingual('Add a weigh-in in Settings or import from Health Connect.','Registre o peso em Configurações ou importe do Health Connect.')+'</small>')+'</div>';
}
function monthlyReview(){
 const offset=ui.reviewMonth||0,now=new Date();
 const start=new Date(now.getFullYear(),now.getMonth()+offset,1);
 const from=R.todayKey(start),to=R.todayKey(new Date(start.getFullYear(),start.getMonth()+1,0));
 const sessions=db.sessions.filter(x=>x.date>=from&&x.date<=to);
 return section(bilingual('Monthly review','Resumo mensal'))+'<div class="between">'+iconButton(tr('Back'),'back','review-prev',null,true)+
 '<strong>'+dayLabel(from,{month:'long',year:'numeric'})+'</strong>'+(offset<0?iconButton(bilingual('Next','Avançar'),'chevron','review-next',null,true):'')+'</div>'+
 '<div class="stack"><div class="metrics">'+metric('calendar',tr('Lifting sessions'),sessions.length)+metric('stack',tr('Working sets'),sumBy(sessions,R.countSets))+metric('dumbbell',tr('Logged load'),fmt(sumBy(sessions,R.volume))+' kg')+'</div>'+weightChart(from,to)+'</div>';
}

function sessionOverlap(s,h){
 return Math.max(0,Math.min(s.ended,h.time+h.value*60000)-Math.max(s.started,h.time));
}
function matchesFor(s){
 return healthOf('exercise').filter(h=>h.source!==OWN_SOURCE&&sessionOverlap(s,h)>0&&!db.sessions.some(x=>x!==s&&x.healthId===h.id))
  .sort((a,b)=>sessionOverlap(s,b)-sessionOverlap(s,a));
}
function linkedSession(s,choices){
 if(s.healthId==='off')return;
 if(s.healthId)return choices.find(h=>h.id===s.healthId);
 if(!choices.length)return;
 const liftLike=h=>{
  const text=((h.category||'')+' '+(h.label||'')).toLowerCase();
  return /strength|weight|machine|lift|circuit|gym|other workout|exercise|muscul|treino|peso/.test(text);
 };
 // A walk to the gym that touches the first minute of lifting is not the lifting session.
 const cardio=h=>/walk|run|bik|hik|swim|row|elliptical|stair|caminh|corrid/.test((h.category||h.label||'').toLowerCase());
 const covers=h=>sessionOverlap(s,h)>=.5*Math.min(s.ended-s.started,h.value*60000);
 const match=choices.find(h=>liftLike(h)&&!cardio(h))||(choices.length===1&&!cardio(choices[0])&&covers(choices[0])?choices[0]:null);
 if(!match)return;
 if(db.sessions.some(other=>other!==s&&sessionOverlap(other,match)>sessionOverlap(s,match)))return;
 return match;
}
/*
 * Energy. 3.5 METs is the 2024 Adult Compendium value for weight training with 8-15 reps (code 02054)
 * and 5 METs its value for squats and deadlifts (02052). Both describe whole sessions, rests included,
 * so the whole session counts. Heart rate is left out on purpose: it rises far more than oxygen use when lifting.
 * Active energy is what the session costs on top of resting. tests/maths.py checks this against a lab study.
 */
const SESSION_MET=3.5,HEAVY_MET=5,LONG_REST=5;
const isHeavy=x=>R.isWeighted(x.mode)&&/squat|deadlift/i.test(x.name);
const SEX_TERM={male:5,female:-161};
/* kcal per minute at rest: Mifflin-St Jeor 1990, or 1 kcal per kg per hour while height or age is missing. */
function restingRate(kg,cm,age,sex){
 if(!(kg>0))return null;
 return cm&&age?(10*kg+6.25*cm-5*age+(SEX_TERM[sex]??-78))/1440:kg/60;
}
function bodyProfile(date=R.todayKey()){
 const p=db.settings,within=(n,low,high)=>n>=low&&n<=high?n:null;
 const kg=within(weightsBetween('',date).at(-1)?.[1]??p.bodyMass??weightsBetween(date,R.todayKey())[0]?.[1],25,400);
 const cm=within(p.height||[...healthOf('height')].sort(byTime).at(-1)?.value,100,250);
 const measured=[...healthOf('bmr')].filter(r=>r.date<=date).sort(byTime).at(-1)?.value;
 return {kg,cm,age:p.age||null,resting:measured>600&&measured<5000?measured/1440:restingRate(kg,cm,p.age,p.sex)};
}
/* Minutes of training up to the last set. A pause longer than five minutes counts as five. */
function trainingMinutes(s){
 const logs=s.entries.flatMap(e=>e.sets.filter(t=>t.done).map(t=>({e,at:t.ended||t.loggedAt||0}))).sort((a,b)=>a.at-b.at);
 const perEntry=new Map(),whole=Math.max(0,((s.ended||Date.now())-s.started)/60000);
 const add=(e,minutes)=>perEntry.set(e,(perEntry.get(e)||0)+minutes);
 if(!logs.length)return {minutes:0,perEntry,timed:true};
 let last=s.started,minutes=0;
 for(const {e,at} of logs){
  const gap=at?clamp((at-last)/60000,0,LONG_REST):0;
  add(e,gap);minutes+=gap;
  if(at)last=Math.max(last,at);
 }
 // Sets typed in afterwards carry no useful times.
 if(logs.every(l=>l.at)&&minutes>=logs.length*.75)return {minutes,perEntry,timed:true};
 perEntry.clear();
 const each=whole>=logs.length*.75?Math.min(LONG_REST,whole/logs.length):2.5;
 for(const {e} of logs)add(e,each);
 return {minutes:each*logs.length,perEntry,timed:false};
}
function estimateSessionCalories(s){
 const choices=matchesFor(s),match=linkedSession(s,choices);
 const body=bodyProfile(s.date),time=trainingMinutes(s),estimates=new Map();
 for(const [e,minutes] of time.perEntry){
  const met=isHeavy(e.exercise)?HEAVY_MET:SESSION_MET;
  estimates.set(e,{minutes,sets:e.sets.filter(t=>t.done).length,kcal:body.kg?Math.max(0,met*body.kg/60-body.resting)*minutes:null});
 }
 const total=body.kg?sumBy([...estimates.values()],x=>x.kcal):null;
 return {choices,match,body,estimates,minutes:time.minutes,timed:time.timed,
  totalKcal:total===null?null:Math.round(total),low:total===null?null:Math.round(total*.75),high:total===null?null:Math.round(total*1.25)};
}
/* Tanaka 2001 (208 - 0.7 x age), replaced by a known maximum. Null without either, so no zone is invented. */
function maxHeartRate(){
 const p=db.settings;
 return p.hrMax||(p.age?Math.round(208-.7*p.age):null);
}
const kcalText=n=>n===null?'—':'≈ '+fmt(n)+' kcal';

function calorieReport(s){
 const r=estimateSessionCalories(s);
 const menu=field(bilingual('Link an exercise session','Vincular uma sessão'),select('session-link',[
  ['',bilingual('Automatic','Automático')],['off',bilingual('Unlinked','Desvinculado')],
  ...r.choices.map(h=>[h.id,healthSource(h.source)+' · '+tr(h.label||'Exercise')+' · '+timeLabel(h.time)+' · '+fmt(Math.round(h.value))+' min'])
 ],s.healthId||'','data-link-session'));
 const measured=r.match?.active>0?'<div class="between"><span>'+esc(healthSource(r.match.source))+'</span><strong>'+fmt(Math.round(r.match.active))+' kcal</strong></div>':'';
 const rows=s.entries.filter(e=>r.estimates.has(e)).map(e=>{
  const x=r.estimates.get(e);
  return '<div class="between"><span>'+esc(exerciseName(e.exercise))+' <small>'+x.sets+' '+tr('sets')+' · '+fmt(Math.round(x.minutes))+' min</small></span><strong>'+kcalText(x.kcal===null?null:Math.round(x.kcal))+'</strong></div>';
 }).join('');
 const body='<div class="stack">'+menu+measured+
  (r.totalKcal===null?'<p>'+bilingual('Add your weight to see an estimate.','Informe seu peso para ver a estimativa.')+'</p>'+button(bilingual('Add weight','Registrar peso'),'measure',null,'plus','tonal')
   :'<div class="between"><strong>'+kcalText(r.totalKcal)+'</strong><small>'+bilingual('likely ','provável ')+fmt(r.low)+'–'+fmt(r.high)+'</small></div>')+rows+
  '<small>'+bilingual('Energy above resting for '+fmt(Math.round(r.minutes))+' min of training, rests included.'+(r.timed?'':' Set times were missing, so the time is estimated.')+' Uses 3.5 METs, or 5 for squats and deadlifts. People differ by about a quarter either way. Heart rate is not used because lifting raises it more than energy use.',
   'Energia acima do repouso em '+fmt(Math.round(r.minutes))+' min de treino, com descansos.'+(r.timed?'':' Faltavam horários, então o tempo é estimado.')+' Usa 3,5 METs, ou 5 em agachamento e levantamento terra. As pessoas variam cerca de um quarto. A frequência cardíaca não é usada porque a musculação a eleva mais que o gasto.')+'</small></div>';
 return '<details class="card collapsible-card"><summary class="between"><span>'+icon('activity')+' '+bilingual('Active calories','Calorias ativas')+'</span><strong class="cyan">'+kcalText(r.totalKcal)+'</strong></summary>'+body+'</details>';
}

function recoveryOverview(days,lifts,manual,health,steps){
 const daily=type=>days.flatMap(date=>preferred(health.filter(x=>x.date===date&&x.type===type)));
 const distance=daily('distance'),hours=daily('hour');
 const nights=daily('sleep').filter(x=>x.interval>0).sort(byTime);
 const latest=nights.at(-1);
 const linked=new Set(lifts.map(s=>linkedSession(s,matchesFor(s))?.id).filter(Boolean));
 const activities=new Map();
 function add(label,minutes,end){
  const row=activities.get(label)||{minutes:0,end:0,last:0};
  row.minutes+=minutes;
  if(row.end<end){row.end=end;row.last=minutes;}
  activities.set(label,row);
 }
 for(const row of separatedActivities(health)){
  if(!linked.has(row.id)&&(row.category||row.label)!=='Strength training')add(tr(row.category&&row.category!=='Exercise session'?row.category:row.label||'Exercise'),row.value,row.time+row.value*60000);
 }
 for(const row of manual)add(row.activity,row.minutes,row.ended);
 const muscles=new Map();
 for(const s of lifts){
  const regions=R.regions([s]);
  for(const [name,r] of Object.entries(regions)){
   if(!r.direct&&!r.secondary)continue;
   const m=muscles.get(name)||{end:0,sets:0};
   m.sets+=r.direct;
   if(s.ended>m.end){
    m.end=s.ended;
    m.window=!r.direct?24:r.direct>=6||r.effortCount&&r.effort/r.effortCount>=4?72:48;
   }
   muscles.set(name,m);
  }
 }
 const stage=(name,detail,end,windowHours)=>{
  const elapsed=Math.max(0,(Date.now()-end)/3600000);
  const remain=Math.max(0,Math.ceil(windowHours-elapsed));
  const ready=remain===0;
  const badge=ready?'<span class="tag good">'+bilingual('Ready','Pronto')+'</span>':(elapsed>=windowHours*0.5?'<span class="tag cyan">'+bilingual('Light OK','Leve OK')+'</span>':'<span class="tag pink">'+bilingual('Recovering','Recuperando')+'</span>');
  const note=ready?bilingual('Ready for your next session','Pronto para o próximo treino'):bilingual('Rest ~'+remain+' h more before next heavy session','Descanse ~'+remain+' h antes do próximo treino pesado');
  return '<div class="tight"><div class="between"><strong>'+esc(name)+'</strong>'+badge+'</div>'+
   '<progress max="'+windowHours+'" value="'+Math.min(elapsed,windowHours)+'"></progress><small>'+esc(note)+' · '+esc(detail)+'</small></div>';
 };
 const peaks=days.map(date=>{
  const peak=hours.filter(h=>h.date===date).sort((a,b)=>b.value-a.value)[0];
  return '<div class="between"><small>'+esc(dayLabel(date,{weekday:'short'}))+'</small><strong>'+(peak?timeLabel(peak.time)+' · '+fmt(peak.value)+' '+tr('steps'):'—')+'</strong></div>';
 }).join('');
 const stepsAvailable=steps.some(p=>p.value!==null);
 const sleepCard=()=>{
  const allSleep=preferred(health.filter(x=>x.type==='sleep')).sort(byTime);
  const night=allSleep.at(-1);
  if(!night)return '';
  const totalMin=Math.round(night.value||0);
  const deep=night.deepMin||0,rem=night.remMin||0,light=night.lightMin||0,awake=night.awakeMin||0;
  const stageSum=deep+rem+light+awake;
  const eff=night.interval>0?Math.round(night.value/night.interval*100):null;
  const hrvRow=preferred(health.filter(x=>x.date===night.date&&(x.type==='sleepHrv'||x.type==='hrv'))).at(-1);
  const rhrRow=preferred(health.filter(x=>x.date===night.date&&(x.type==='resting'||x.type==='restingDerived'))).at(-1);
  const respRow=preferred(health.filter(x=>x.date===night.date&&x.type==='respiratory')).at(-1);
  const tempRow=preferred(health.filter(x=>x.date===night.date&&x.type==='skinTemp')).at(-1);
  const bar=stageSum>0?'<div class="sleep-bar" role="img" aria-label="Sleep stages">'+
   (deep?'<span class="st-deep" style="flex:'+deep+'"></span>':'')+
   (rem?'<span class="st-rem" style="flex:'+rem+'"></span>':'')+
   (light?'<span class="st-light" style="flex:'+light+'"></span>':'')+
   (awake?'<span class="st-awake" style="flex:'+awake+'"></span>':'')+
   '</div><div class="legend">'+
   '<span><i class="dot" style="background:var(--purple)"></i>'+bilingual('Deep','Profundo')+' '+deep+'m ('+Math.round(100*deep/stageSum)+'%)</span>'+
   '<span><i class="dot" style="background:var(--cyan)"></i>REM '+rem+'m ('+Math.round(100*rem/stageSum)+'%)</span>'+
   '<span><i class="dot" style="background:var(--pink)"></i>'+bilingual('Light','Leve')+' '+light+'m ('+Math.round(100*light/stageSum)+'%)</span>'+
   '<span><i class="dot" style="background:var(--orange)"></i>'+bilingual('Awake','Acordado')+' '+awake+'m</span></div>':'';
  return '<div class="card stack sleep-arch"><div class="between"><strong>'+icon('bed-double')+' '+bilingual('Sleep breakdown','Análise do sono')+' · '+dayLabel(night.date)+'</strong>'+(eff!=null?'<span class="tag good">'+eff+'% '+bilingual('eff.','efic.')+'</span>':'')+'</div>'+
   '<div class="between"><h2>'+fmt(rounded(totalMin/60))+' h</h2><small>'+(night.start?timeLabel(night.start)+' → '+timeLabel(night.time):'')+'</small></div>'+
   bar+
   '<div class="row">'+(rhrRow?'<span class="tag cyan">♥ '+bilingual('Sleep RHR','FC sono')+' '+Math.round(rhrRow.value)+' bpm</span>':'')+
   (hrvRow?'<span class="tag pink">'+bilingual('Sleep HRV','VFC sono')+' '+Math.round(hrvRow.value)+' ms</span>':'')+
   (respRow?'<span class="tag">'+bilingual('Resp.','Resp.')+' '+fmt(rounded(respRow.value))+' brpm</span>':'')+
   (tempRow?'<span class="tag">'+(tempRow.value>=0?'+':'')+fmt(rounded(tempRow.value))+' °C</span>':'')+'</div>'+
   (typeof aiCue==='function'?aiCue('sleep'):'')+'</div>';
 };
 return '<div class="stack">'+
 '<div class="metrics">'+metric('dumbbell',tr('Logged load'),fmt(sumBy(lifts,R.volume))+' kg')+metric('footprints',tr('Steps'),stepsAvailable?fmt(sumBy(steps,p=>p.value)):'—')+
 metric('activity',tr('Distance'),distance.length?fmt(sumBy(distance,x=>x.value))+' km':'—')+'</div>'+
 sleepCard()+
 section(bilingual('Rest until next session','Descanso até o próximo treino'))+
 '<div class="card stack"><small>'+bilingual('Estimated recovery countdown per muscle group and activity based on your latest logged effort.','Contagem estimada de recuperação por grupo muscular e atividade com base no último treino.')+'</small>'+
 [...activities].map(([name,row])=>stage(name,fmt(row.minutes)+' min',row.end,row.last<30?12:row.last<60?24:48)).join('')+
 [...muscles].map(([name,m])=>stage(tr(name),m.sets?m.sets+' '+tr('Working sets'):bilingual('Indirect','Indireto'),m.end,m.window)).join('')+
 (!activities.size&&!muscles.size?'<small>'+bilingual('Log a workout or import exercise sessions.','Registre um treino ou importe sessões.')+'</small>':'')+'</div>'+
 '<details class="card"><summary>'+bilingual('Peak step hours','Horários de pico de passos')+'</summary><div class="stack">'+peaks+
 '<small>'+bilingual('Grouped by start hour for intervals up to 60 min.','Agrupados pela hora de início para intervalos de até 60 min.')+'</small></div></details></div>';
}
