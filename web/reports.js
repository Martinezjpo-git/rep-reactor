'use strict';

let reviewRequest=null,pendingReview=null;
const reviewMode=()=>ui.reviewMode||'week';
const reviewLabel=mode=>({week:bilingual('Week','Semana'),month:bilingual('Month','Mês'),year:bilingual('Year','Ano')})[mode];
const reportFields={
 weight:['Weight','Peso','kg'],fat:['Body fat','Gordura corporal','%'],lean:['Lean mass','Massa magra','kg'],
 bone:['Bone mass','Massa óssea','kg'],bodyWater:['Body water','Água corporal','kg'],
 neck:['Neck','Pescoço','cm'],shoulders:['Shoulders','Ombros','cm'],chest:['Chest','Peito','cm'],leftArm:['Left arm','Braço esquerdo','cm'],rightArm:['Right arm','Braço direito','cm'],
 waist:['Waist','Cintura','cm'],abdomen:['Abdomen','Abdômen','cm'],hips:['Hips','Quadril','cm'],leftThigh:['Left thigh','Coxa esquerda','cm'],rightThigh:['Right thigh','Coxa direita','cm'],leftCalf:['Left calf','Panturrilha esquerda','cm'],rightCalf:['Right calf','Panturrilha direita','cm'],
 stress:['Stress check-in','Estresse','/5'],nutrition:['Food energy','Energia alimentar','kcal'],protein:['Protein','Proteína','g'],
 carbs:['Carbs','Carboidratos','g'],fatGrams:['Dietary fat','Gordura alimentar','g'],fiber:['Fibre','Fibras','g'],
 sleepHours:['Sleep','Sono','h'],restingBpm:['Resting pulse','Pulso de repouso','bpm'],hrv:['HRV','VFC','ms'],
 steps:['Steps','Passos',''],distanceKm:['Distance','Distância','km'],active:['Active energy','Energia ativa','kcal'],
 totalCalories:['Total burned','Gasto total','kcal'],bmr:['BMR','TMB','kcal/d'],
 respiratory:['Respiratory rate','Freq. respiratória','brpm'],skinTemp:['Skin temp delta','Temp. da pele','°C'],elevation:['Elevation','Elevação','m'],
 loadKg:['Load','Carga','kg'],workingSets:['Working sets','Séries',''],cardioMin:['Cardio','Cardio','min']
};
const reportName=key=>bilingual(...reportFields[key]);
const valued=(rows,key)=>rows.map(row=>row[key]).filter(Number.isFinite);
const totals=new Set(['workingSets','loadKg','cardioMin','steps','distanceKm','active','totalCalories','elevation']);
const bodyFields=['weight','fat','lean','bone','bodyWater','neck','shoulders','chest','leftArm','rightArm','waist','abdomen','hips','leftThigh','rightThigh','leftCalf','rightCalf'];

function periodBounds(mode,offset){
 const now=new Date();
 let start,end;
 if(mode==='week'){
  start=R.shiftDate(R.startWeek(now),offset*7);end=R.shiftDate(start,6);
 }else{
  const month=mode==='month'?now.getMonth()+offset:0;
  const year=now.getFullYear()+(mode==='year'?offset:0);
  start=new Date(year,month,1);end=new Date(year,month+(mode==='month'?1:12),0);
 }
 return {from:R.todayKey(start),to:R.todayKey(end>now?now:end)};
}
function reportRows(from,to){
 const groups=new Map();
 const group=date=>{
  if(!groups.has(date))groups.set(date,{health:[],lifts:[],cardio:[]});
  return groups.get(date);
 };
 const within=x=>x.date>=from&&x.date<=to;
 for(const item of db.health)if(within(item))group(item.date).health.push(item);
 for(const s of db.sessions)if(within(s))group(s.date).lifts.push(s);
 for(const c of db.cardio)if(within(c))group(c.date).cardio.push(c);
 const mass=new Map(weightsBetween(from,to));
 for(const date of [...mass.keys(),...Object.keys(db.measurements||{})])if(date>=from&&date<=to)group(date);
 if(from)for(let d=R.dateOf(from);R.todayKey(d)<=to;d=R.shiftDate(d,1))group(R.todayKey(d));
 return [...groups.keys()].sort().map(date=>{
  const {health,lifts,cardio}=groups.get(date);
  const day=dailyStats(date,health,lifts);
  const activities=separatedActivities(health).filter(x=>(x.category||x.label)!=='Strength training'&&!lifts.some(s=>s.healthId===x.id));
  day.weight=mass.get(date);
  day.sessions=lifts.length;
  day.energy=average(lifts.map(s=>s.before).filter(Number.isFinite));
  day.cardioMin=activities.length||cardio.length?rounded(sumBy(activities,x=>x.value)+sumBy(cardio,c=>c.minutes)):undefined;
  for(const key of [...BODY_PARTS,'stress'])day[key]=db.measurements?.[date]?.[key];
  return day;
 });
}
function summarisePeriod(rows){
 const out={};
 for(const key of [...Object.keys(reportFields),'sessions','energy','sleepEfficiencyPct','meanHourlyBpm','water','vo2','oxygen','floors','sugar','sodiumMg']){
  const values=valued(rows,key);
  if(!values.length)continue;
  const sum=rounded(sumBy(values,x=>x));
  out[key]={days:values.length,mean:average(values)};
  if(totals.has(key)||key==='sessions')out[key].total=sum;
  if(bodyFields.includes(key))Object.assign(out[key],{first:values[0],last:values.at(-1),change:values.length>1?rounded(values.at(-1)-values[0]):undefined});
 }
 return out;
}
function reviewData(mode=reviewMode(),offset=ui.reviewOffset||0){
 const bounds=periodBounds(mode,offset),prior=periodBounds(mode,offset-1);
 const rows=reportRows(bounds.from,bounds.to);
 // Compare a partial period with the same number of days where possible.
 const through=R.todayKey(R.shiftDate(R.dateOf(prior.from),rows.length-1));
 if(through<prior.to)prior.to=through;
 const previous=summarisePeriod(reportRows(prior.from,prior.to));
 return {mode,...bounds,rows,summary:summarisePeriod(rows),previous,prior,id:mode+'-'+bounds.from};
}
function reviewDataset(r){
 const inPeriod=x=>x.date>=r.from&&x.date<=r.to;
 const lifts=new Map(),sports=new Map();
 for(const s of db.sessions.filter(inPeriod))for(const e of s.entries){
  const sets=R.working(e);
  if(!sets.length)continue;
  const name=exerciseName(e.exercise),a=lifts.get(name)||{exercise:name,mode:e.exercise.mode,sets:0,loadKg:0,pulse:[],failure:0};
  a.sets+=sets.length;a.loadKg+=R.entryVolume({...e,sets});a.failure+=sets.filter(t=>t.failed).length;
  for(const t of sets)if(t.watchPulse)a.pulse.push(t.watchPulse.mean);
  lifts.set(name,a);
 }
 for(const x of [...separatedActivities(db.health.filter(inPeriod)),...db.cardio.filter(inPeriod)]){
  const c=cardioSummary(x),a=sports.get(c.activity)||{activity:c.activity,sessions:0,min:0,bpm:[]};
  a.sessions++;a.min+=c.minutes;if(c.meanBpm)a.bpm.push(c.meanBpm);sports.set(c.activity,a);
 }
 return {reviewPeriod:r.id,through:r.to,prior:r.prior,summary:r.summary,previous:r.previous,
  definition:'Daily means ignore missing health data. Weight and body mass kg, circumference cm, food kcal and grams, active energy kcal, distance km, HRV ms, stress and energy self-reported 1–5. Some imported sessions overlap strength. Missing entries are unknown. Load includes warmups in daily totals only.',
  trends:r.mode==='year'?Array.from(new Set(r.rows.map(d=>d.date.slice(0,7))),month=>({month,stats:summarisePeriod(r.rows.filter(d=>d.date.startsWith(month)))})):r.rows,
  lifts:[...lifts.values()].slice(0,100).map(({pulse,...a})=>({...a,watchMeanBpm:average(pulse)})),
  activities:[...sports.values()].slice(0,60).map(({bpm,...a})=>({...a,meanBpm:average(bpm)}))};
}
function healthHub(){
 const last=weightsBetween('',R.todayKey()).at(-1);
 const stats=dailyStats(R.todayKey(),healthOn(R.todayKey()),[]);
 return '<div class="hub"><button type="button" data-act="measure">'+icon('person')+'<span>'+reportName('weight')+'</span><strong>'+displayStat(last?.[1],'kg')+'</strong><small>'+(last?dayLabel(last[0]):bilingual('Add weight','Registrar peso'))+'</small></button>'+
 '<button type="button" data-act="body">'+icon('ruler')+'<span>'+bilingual('Body','Corpo')+'</span><strong>'+displayStat(measureSeries('waist').at(-1)?.[1],'cm')+'</strong><small>'+(measureSeries('waist').length?reportName('waist'):bilingual('Add measurements','Registrar medidas'))+'</small></button>'+
 '<button type="button" data-act="daily">'+icon('activity')+'<span>'+bilingual('Food today','Comida')+'</span><strong>'+displayStat(stats.nutrition,'kcal')+'</strong><small>'+displayStat(stats.protein,'g')+' '+reportName('protein')+'</small></button></div>'+
 '<div class="row">'+button(bilingual('Health reports','Relatórios'),'open-reviews',null,'chart','tonal')+button(bilingual('Morning','Manhã'),'morning',null,'moon','ghost')+'</div>';
}
function measureDialog(date=R.todayKey()){
 const existing=db.measurements?.[date]||{};
 modal(bilingual('Body & stress','Corpo e estresse'),form('measure',
  field(tr('Date'),'<input type="date" required data-measure-date name="date" value="'+esc(date)+'" max="'+R.todayKey()+'">')+
  '<div class="form-grid">'+field(reportName('weight')+' · kg',number('weight',db.settings.weights?.[date]??'',25,400,.01))+
  BODY_PARTS.map(k=>field(reportName(k)+' · cm',number(k,existing[k]??'',10,300,.1))).join('')+'</div>'+
  field(bilingual('Stress · 1 calm to 5 very high','Estresse · 1 tranquilo a 5 muito alto'),select('stress',[['',tr('Skip')],...[1,2,3,4,5].map(i=>[i,i])],existing.stress??''))+
  '<small>'+bilingual('Choose a date to edit. Clear a field to remove your manual reading. Imported measurements stay intact.','Escolha a data para editar. Apague o campo para remover o registro manual. Medidas importadas são preservadas.')+'</small>'));
}
function mealCards(rows){
 const meals=preferred(rows.filter(r=>r.type==='meal')).sort(byTime);
 return meals.length?'<details class="card"><summary>'+bilingual('Meals','Refeições')+' · '+meals.length+'</summary><div class="stack">'+meals.map(m=>
  '<div class="tight"><strong>'+timeLabel(m.time)+' · '+esc(m.label||bilingual('Food entry','Alimento'))+'</strong><small>'+displayStat(m.kcal,'kcal')+' · '+reportName('protein')+' '+displayStat(m.protein,'g')+' · '+reportName('carbs')+' '+displayStat(m.carbs,'g')+' · '+reportName('fatGrams')+' '+displayStat(m.fatGrams,'g')+'</small></div>').join('')+'</div></details>':'';
}
function reviews(){
 const r=reviewData(),saved=db.reviews?.[r.id];
 const plot=key=>{
  const stats=r.summary[key];
  if(!stats)return '';
  const unit=reportFields[key][2],last=stats.last??stats.total??stats.mean;
  const before=r.previous[key],old=before?.last??before?.total??before?.mean;
  const delta=Number.isFinite(old)?rounded(last-old):null;
  const mode=stats.last!=null?bilingual('Latest','Recente'):stats.total!=null?bilingual('Total','Total'):bilingual('Daily mean','Média diária');
  const series=r.mode==='year'?Array.from(new Set(r.rows.map(d=>d.date.slice(0,7))),month=>{
   const block=r.rows.filter(d=>d.date.startsWith(month)),v=summarisePeriod(block)[key];
   return {label:dayLabel(month+'-01',{month:'short'}),value:v?.last??v?.total??v?.mean??null};
  }):r.rows.map(row=>({label:dayLabel(row.date),value:row[key]??null}));
  return '<article class="card tight"><div class="between"><h3>'+reportName(key)+'</h3><strong>'+displayStat(last,unit)+'</strong></div><small>'+mode+' · '+stats.days+'/'+r.rows.length+' '+bilingual('days','dias')+(delta==null?'':' · '+(delta>0?'+':'')+fmt(delta)+' '+bilingual('vs prior','vs anterior'))+'</small>'+
   graph(series,unit||reportName(key),bodyFields.includes(key)?'var(--graph-cyan)':'var(--graph-pink)',bodyFields.includes(key)?Math.max(0,Math.floor(Math.min(...valued(r.rows,key)))-1):0)+'</article>';
 };
 const sectionKeys=[bodyFields,['nutrition','protein','carbs','fatGrams','fiber'],['workingSets','loadKg','steps','distanceKm','cardioMin','active','totalCalories','elevation'],['sleepHours','stress','restingBpm','hrv','respiratory','skinTemp']];
 const labels=[bilingual('Body','Corpo'),bilingual('Food','Comida'),bilingual('Activity','Atividade'),tr('Recovery')];
 const focus=ui.reportFocus||0;
 const body=sectionKeys[focus].map(plot).join('');
 const weight=r.summary.weight;
 const spark=valued(r.rows,'weight');
 const low=Math.min(...spark),span=Math.max(...spark)-low||1;
 const path=spark.map((n,i)=>(i?'L':'M')+(i*300/(spark.length-1)).toFixed(1)+' '+(41-35*(n-low)/span).toFixed(1)).join(' ');
 const trace=spark.length<2?'':'<svg class="mass-curve" viewBox="0 0 300 48" role="img" aria-label="'+reportName('weight')+'"><path fill="currentColor" opacity=".09" d="'+path+' L300 48H0Z"/><path d="'+path+'" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg><div class="between"><small>'+fmt(spark[0])+' kg</small><small>'+fmt(spark.at(-1))+' kg</small></div>';
 return '<div class="stack"><span class="over">REP REACTOR · '+bilingual('HEALTH','SAÚDE')+'</span><h1>'+bilingual('Health reports','Relatórios de saúde')+'</h1>'+
 '<div class="review-tabs">'+['week','month','year'].map(m=>button(reviewLabel(m),'review-mode',m,'',r.mode===m?'primary':'ghost')).join('')+'</div>'+
 '<div class="between">'+iconButton(tr('Back'),'back','review-earlier',null,true)+'<strong>'+esc(dayLabel(r.from)+' – '+dayLabel(r.to,{day:'numeric',month:'short',year:'numeric'}))+'</strong>'+((ui.reviewOffset||0)<0?iconButton(bilingual('Next','Avançar'),'chevron','review-later',null,true):'<span></span>')+'</div>'+
 '<div class="card report-cover stack"><div class="between"><div><small>'+bilingual('Weight change','Variação de peso')+'</small><h2>'+displayStat(weight?.change,'kg')+'</h2></div>'+button(bilingual('Check in','Registrar'),'measure',null,'plus','tonal')+'</div>'+
 trace+'<div class="metrics">'+metric('dumbbell',tr('Working sets'),r.summary.workingSets.total)+metric('moon',tr('Sleep'),displayStat(r.summary.sleepHours?.mean,'h'))+metric('activity',reportName('nutrition'),displayStat(r.summary.nutrition?.mean,'kcal'))+'</div>'+
 '<small>'+bilingual('Averages use recorded days. Compare with the previous period.','Médias usam dias registrados. Comparação com o período anterior.')+'</small></div>'+
 '<div class="row">'+button(bilingual('Gemini review','Análise Gemini'),'review-ai',null,'spark','tonal')+button(bilingual('Export','Exportar'),'workbook',null,'download','ghost')+'</div>'+
 (saved?'<details class="card"><summary>Gemini · '+dayLabel(R.todayKey(new Date(saved.time)))+'</summary><p class="coach-text">'+esc(saved.answer)+'</p></details>':'')+
 '<div class="review-tabs">'+labels.map((label,i)=>button(label,'review-focus',i,'',i===focus?'tonal':'ghost')).join('')+'</div>'+
 (body||'<p class="card">'+bilingual('No readings in this period. Import history or add a check-in.','Sem dados neste período. Importe o histórico ou registre uma medição.')+'</p>')+
 (focus===1?mealCards(db.health.filter(h=>h.date>=r.from&&h.date<=r.to)):'')+
 button('Health Connect','health',null,'heart','tonal')+'</div>';
}

function morningStatus(){
 try{return JSON.parse(window.NativeReactor?.morningStatus?.()||'{}');}catch{return {};}
}
function morningTraining(){
 return {asOf:R.todayKey(),lastWeek:db.sessions.filter(s=>s.date>=daysAgo(6)).map(s=>({date:s.date,sets:R.countSets(s),kg:rounded(R.volume(s)),energy:s.before})),
  checkIns:Object.entries(db.measurements||{}).filter(([d,v])=>d>=daysAgo(6)&&v.stress).map(([date,v])=>({date,stress:v.stress})),
  weightKg:weightsBetween('',R.todayKey()).at(-1)?.[1]};
}
function historyTools(){
 return '<div class="card tight"><h3>'+bilingual('Earlier records','Histórico anterior')+'</h3><small>'+bilingual(
  'Standard refresh reads 29 days. Allow history to read older shared records. Large imports may take several minutes or hit Android quotas.',
  'A atualização padrão lê 29 dias. Permita o histórico para ler dados anteriores. Importações grandes podem levar minutos ou atingir a cota do Android.')+'</small>'+
 button(healthState.history?bilingual('Import all history','Importar todo o histórico'):bilingual('Allow history','Permitir histórico'),'read-history',null,'history','tonal')+'</div>';
}
function morningDialog(){
 refreshHealth();
 const p=morningStatus();
 const box=(name,label,on)=>'<label class="check-line"><input type="checkbox" name="'+name+'" '+(on?'checked':'')+'> '+esc(label)+'</label>';
 modal(bilingual('Morning review','Resumo da manhã'),form('morning',
  box('daily',bilingual('Morning notification','Notificação matinal'),p.time)+
  field(bilingual('Local time','Horário local'),'<input type="time" name="time" value="'+esc(p.time||'06:00')+'">')+
  box('refresh',bilingual('Refresh health data about every 3 hours','Atualizar a saúde a cada 3 horas'),p.refresh)+
  (!healthState.background?button(bilingual('Allow background reads','Permitir leitura em segundo plano'),'allow-background',null,'heart','tonal'):'')+
  '<small>'+bilingual('Android can delay jobs. Without background access, open the app to refresh.','O Android pode atrasar tarefas. Sem acesso em segundo plano, abra o app para atualizar.')+'</small>'+
  (window.NativeReactor?.coachModel?.()?box('ai',bilingual('Automatically update AI Body Battery & daily review','Atualizar Bateria Corporal IA e resumo diário automaticamente'),p.ai)+
  '<small>'+bilingual('Allows recurring Gemini requests without a prompt (morning + daytime every ~3 hours when 3-hour refresh is enabled). Shares recent weight, sleep, pulse, HRV, steps, food and active calories, lifting totals, energy and stress ratings. Google terms and charges apply. Disable here at any time.','Permite envios recorrentes ao Gemini sem confirmação (manhã + dia a cada ~3 h quando a atualização de 3 h estiver ativa). Compartilha peso, sono, pulso, VFC, passos, calorias, totais de treino, energia e estresse. Valem os termos e tarifas do Google. Desative aqui quando quiser.')+'</small>':'')));
}
window.receiveMorning=()=>{
 if(healthRequest)return;
 const raw=window.NativeReactor?.morningData?.();
 if(!raw||raw==='error')return;
 try{
  const data=JSON.parse(raw);
  if(data.readAt>(db.settings.healthSync||0)){
   healthRequest={owner:db,automatic:true};
   window.onNativeHealthData(data);
  }
 }catch{healthRequest=null;}
};
const reviewSubmissions={
 measure(form,data){
  const date=data.get('date'),weight=Number(data.get('weight'));
  const measurements=db.measurements??={},weights=db.settings.weights??={};
  const values={};
  for(const k of [...BODY_PARTS,'stress'])if(Number(data.get(k)))values[k]=Number(data.get(k));
  if(Object.keys(values).length)measurements[date]=values;else delete measurements[date];
  if(weight)weights[date]=weight;else delete weights[date];
  db.settings.bodyMass=weights[Object.keys(weights).sort().at(-1)]??null;
  if(save()){close();render();toast(bilingual('Saved.','Salvo.'));checkGoals();}
 },
 morning(form,data){
  const time=data.has('daily')?data.get('time'):'';
  if(time)window.NativeReactor?.allowAlerts?.();
  window.NativeReactor?.scheduleMorning?.(time,data.has('refresh'),data.has('ai'));
  if(time&&data.has('ai'))window.NativeReactor?.morningContext?.(JSON.stringify(morningTraining()));
  close();toast(tr('Preferences saved.'));
 }
};
const reviewActions={
 measure(){measureDialog();},
 morning:morningDialog,
 'read-history'(){startHealthImport(false,true);},
 'allow-background'(){window.NativeReactor?.requestHealth?.('["background"]');},
 'open-reviews'(){screen('reviews');},
 'review-mode'(mode){ui.reviewMode=mode;ui.reviewOffset=0;render();},
 'review-focus'(i){ui.reportFocus=Number(i);render();},
 'review-earlier'(){ui.reviewOffset=(ui.reviewOffset||0)-1;render();},
 'review-later'(){ui.reviewOffset=Math.min(0,(ui.reviewOffset||0)+1);render();},
 'review-ai'(){
  if(coachBusy)return;
  const period=reviewData();
  reviewRequest=reviewDataset(period);
  coachAnswer=db.reviews?.[period.id]?.answer||'';
  coachDialog();
 },
 workbook(){exportDialog();},
 'save-workbook'(){createWorkbook(false);},
 'drive-workbook'(){createWorkbook(true);},
 'open-sheet'(id){window.NativeReactor?.openSheet?.(id);}
};
document.addEventListener('change',e=>{if(e.target.hasAttribute('data-measure-date')&&e.target.value)measureDialog(e.target.value);});
