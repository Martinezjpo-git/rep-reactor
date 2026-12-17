'use strict';

const samsung='com.sec.android.app.shealth';
const byTime=(a,b)=>a.time-b.time;
const timeLabel=time=>new Date(time).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'});
const sumBy=(items,get)=>items.reduce((n,x)=>n+get(x),0);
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
 field(bilingual('Measurement date','Data da medição'),'<input required type="date" name="date" value="'+R.todayKey()+'" max="'+R.todayKey()+'">')+'</div>'+
 '<small>'+bilingual('Save a dated weigh-in or import weight and height from Health Connect. Age is used for adult estimates.','Salve uma pesagem ou importe peso e altura do Health Connect. A idade é usada nas estimativas para adultos.')+'</small>')+'</div>'+
 '<div class="card stack"><h3>'+bilingual('Workout notifications','Notificações de treino')+'</h3>'+
 form('alerts',field(bilingual('Calendar reminder · clear to disable','Lembrete da agenda · apague para desativar'),'<input type="time" name="time" value="'+esc(p.reminder||'')+'">')+
 '<small>'+bilingual('Allow notifications to return to an active workout. Reminders follow your calendar and skip rest days. Android may delay delivery.','Permita notificações para voltar ao treino. Os lembretes seguem a agenda e ignoram descansos. O Android pode atrasar a entrega.')+'</small>')+'</div>';
}
function saveProfile(form,data){
 const p=db.settings;
 p.height=Number(data.get('height'))||null;
 p.age=Number(data.get('age'))||null;
 const mass=Number(data.get('mass'));
 const date=data.get('date');
 const weights=p.weights??={};
 if(mass)weights[date]=mass;
 else delete weights[date];
 p.bodyMass=weights[Object.keys(weights).sort().at(-1)]??null;
 if(save()){render();toast(tr('Preferences saved.'));}
}
function weightsBetween(from,to){
 const daily=new Map();
 for(const row of db.health.filter(r=>r.type==='weight'&&r.date>=from&&r.date<=to).sort(byTime))daily.set(row.date,row.value);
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
 return db.health.filter(h=>h.type==='exercise'&&sessionOverlap(s,h)>0&&!db.sessions.some(x=>x!==s&&x.healthId===h.id))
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
 const match=choices.find(liftLike)||(choices.length===1?choices[0]:null);
 if(!match)return;
 if(db.sessions.some(other=>other!==s&&sessionOverlap(other,match)>sessionOverlap(s,match)))return;
 return match;
}
function calorieReport(s){
 const choices=matchesFor(s);
 const match=linkedSession(s,choices);
 const menu=field(bilingual('Link an exercise session','Vincular uma sessão'),select('session-link',[
  ['',bilingual('Auto · single overlap','Auto · uma coincidência')],['off',bilingual('Unlinked','Desvinculado')],
  ...choices.map(h=>[h.id,healthSource(h.source)+' · '+tr(h.label||'Exercise')+' · '+timeLabel(h.time)+' · '+fmt(h.value)+' min'])
 ],s.healthId||'','data-link-session'));
 let html=section(bilingual('Estimated active calories','Calorias ativas estimadas'))+'<div class="card stack">'+menu;
 const direct=s.entries.some(e=>e.sets.some(t=>t.done&&t.watchPulse));
 if(!match&&!direct)return html+'<small>'+bilingual('Import overlapping exercise and heart rate records, then pick a session. Linking is local.','Importe exercícios e frequência cardíaca do horário e escolha uma sessão. O vínculo é local.')+'</small></div>';
 const p=db.settings;
 const kg=weightsBetween('',s.date).at(-1)?.[1]??p.bodyMass??weightsBetween(s.date,R.todayKey())[0]?.[1];
 const cm=p.height||db.health.filter(h=>h.type==='height').sort(byTime).at(-1)?.value;
 const age=p.age;
 if(match)html+='<small>'+esc(healthSource(match.source)+' · '+tr(match.label||'Exercise')+' · '+timeLabel(match.time))+'</small>';
 if(!(kg>=25&&kg<=400&&cm>=100&&cm<=250&&age>=18&&age<=100))
  return html+'<small>'+bilingual('Add weight, height and age in Settings.','Adicione peso, altura e idade em Configurações.')+'</small></div>';
 html+='<small>'+fmt(kg)+' kg · '+fmt(cm)+' cm · '+fmt(age)+' '+bilingual('years','anos')+'</small>';
 if(direct)html+='<small>Galaxy Watch · '+bilingual('Direct set readings','Leituras diretas por série')+'</small>';
 const samples=match?db.health.filter(h=>h.type==='heart-window'&&h.time>=Math.max(s.started,match.time)&&h.time<Math.min(s.ended,match.time+match.value*60000)):[];
 const pulse=samples.filter(h=>h.source===match.source);
 const estimates=new Map();
 const ends=s.entries.flatMap(e=>e.sets.filter(t=>t.done&&(t.ended||t.loggedAt)).map(t=>({e,t,end:t.ended||t.loggedAt}))).sort((a,b)=>a.end-b.end);
 let previous=s.started;
 for(const {e,t,end} of ends){
  const watch=t.watchPulse;
  if(!watch&&!match)continue;
  const start=Math.max(previous,t.started||end-90000,watch?s.started:match.time);
  previous=end;
  const stop=Math.min(end,watch?s.ended:match.time+match.value*60000,s.ended);
  if(stop<=start)continue;
  const readings=pulse.filter(h=>h.time>=start&&h.time<stop).sort(byTime);
  if(watch?(watch.first-start>35000||stop-watch.last>35000||(stop-start)/watch.n>35000):readings.length<2||readings[0].time-start>35000||stop-readings.at(-1).time>35000||
     readings.some((r,i)=>i&&r.time-readings[i-1].time>45000))continue;
  const bpm=watch?watch.mean:sumBy(readings,r=>r.value)/readings.length;
  // Mifflin-St Jeor midpoint, scaled by a rough 3.5–6 MET lifting intensity.
  const rest=(10*kg+6.25*cm-5*age-78)/1440;
  const met=3.5+2.5*clamp((bpm/(208-.7*age)-.5)/.35,0,1);
  const row=estimates.get(e)||{kcal:0,n:0,seconds:0};
  row.kcal+=Math.max(0,rest)*(met-1)*(stop-start)/60000;
  row.seconds+=(stop-start)/1000;
  row.n++;
  estimates.set(e,row);
 }
 if(!pulse.length&&!direct)html+='<small>'+bilingual('No matching heart rate from this source. Sync your tracker and import again.','Sem pulso correspondente desta fonte. Sincronize e importe novamente.')+'</small>';
 if(estimates.size)html+='<strong>≈ '+fmt(Math.round(sumBy([...estimates.values()],x=>x.kcal)))+' kcal · '+bilingual('matched intervals','intervalos correspondentes')+'</strong>';
 for(const e of s.entries){
  const row=estimates.get(e);
  html+='<div class="between"><span>'+esc(exerciseName(e.exercise))+'</span><strong>'+(row?'≈ '+fmt(Math.round(row.kcal))+' kcal':'—')+'</strong></div>'+
   (row?'<small>'+row.n+'/'+e.sets.filter(t=>t.done).length+' · '+secondsText(Math.round(row.seconds))+'</small>':'');
 }
 return html+'<small>'+bilingual('Rough estimate using heart rate and body measurements. Untimed sets use up to 90 s before entry, which can include rest. Gaps mean insufficient readings. Reimport after finishing.','Estimativa aproximada por pulso e medidas corporais. Séries sem cronômetro usam até 90 s antes do registro, incluindo possíveis pausas. Lacunas indicam poucos dados. Importe de novo após terminar.')+'</small></div>';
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
   (hrvRow?'<span class="tag pink">'+bilingual('Sleep HRV','VFC sono')+' '+Math.round(hrvRow.value)+' ms</span>':'')+'</div>'+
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
