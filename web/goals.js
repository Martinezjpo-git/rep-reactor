'use strict';

/* Goals, forecasts and the encouragement around them. Every number shown comes from logged data. */

const DAY=86400000;
const dayNumber=key=>Math.round(R.dateOf(key).getTime()/DAY);
const addDays=(key,n)=>R.todayKey(R.shiftDate(R.dateOf(key),n));
/* Two-sided 80% Student t, by degrees of freedom. */
const T80=[0,3.078,1.886,1.638,1.533,1.476,1.44,1.415,1.397,1.383,1.372,1.363,1.356,1.35,1.345,1.341,1.337,1.333,1.33,1.328,1.325];
/* How far back a trend looks, what it needs before it says anything, and how far ahead it may speak. In days. */
const TREND={weight:{back:42,points:4,span:10,ahead:182},measure:{back:120,points:3,span:21,ahead:182},lift:{back:84,points:4,span:14,ahead:112}};

/* Least squares over [days from today, value]. */
function fitLine(points){
 const n=points.length;
 if(n<3)return null;
 const mx=sumBy(points,p=>p[0])/n,my=sumBy(points,p=>p[1])/n;
 const sxx=sumBy(points,p=>(p[0]-mx)**2);
 if(!sxx)return null;
 const slope=sumBy(points,p=>(p[0]-mx)*(p[1]-my))/sxx,at=x=>my+slope*(x-mx);
 const variance=sumBy(points,p=>(p[1]-at(p[0]))**2)/(n-2),t=T80[Math.min(20,n-2)];
 return {n,slope,at,slopeError:t*Math.sqrt(variance/sxx),band:x=>t*Math.sqrt(variance*(1/n+(x-mx)**2/sxx))};
}
function trendFor(kind,series){
 const rule=TREND[kind],today=dayNumber(R.todayKey());
 const points=series.map(([date,value])=>[dayNumber(date)-today,value]).filter(([x])=>x<=0&&x>=-rule.back);
 if(points.length<rule.points||points.at(-1)[0]-points[0][0]<rule.span)return null;
 return fitLine(points);
}

/* Goal: {id,kind:'weight'|'measure'|'lift'|'sessions',key,start,target,created,by,best} */
const goalKind=g=>g.kind;
const lowerIsBetter=g=>g.target<g.start;
const isAssisted=g=>g.kind==='lift'&&ex(g.key)?.mode==='assisted';
function goalUnit(g){
 if(g.kind==='weight')return 'kg';
 if(g.kind==='measure')return 'cm';
 if(g.kind==='sessions')return bilingual('per week','por semana');
 const x=ex(g.key);
 return x&&usesLoad(x)?'kg':x?.mode==='timed'?tr('sec'):tr('reps');
}
function goalSeries(g){
 if(g.kind==='weight')return weightsBetween('',R.todayKey());
 if(g.kind==='measure')return measureSeries(g.key);
 if(g.kind!=='lift')return [];
 const byDate=new Map();
 for(const {session:s,entry:e} of R.history(db,g.key)){
  const best=R.best(e);
  if(!best)continue;
  const value=usesLoad(e.exercise)?best.kg:best.reps,old=byDate.get(s.date);
  byDate.set(s.date,old===undefined?value:isAssisted(g)?Math.min(old,value):Math.max(old,value));
 }
 return [...byDate].sort(([a],[b])=>a.localeCompare(b));
}
const goalName=g=>g.kind==='weight'?reportName('weight'):g.kind==='measure'?reportName(g.key):g.kind==='sessions'?bilingual('Workouts each week','Treinos por semana'):exerciseName(ex(g.key))||tr('Exercise');
const goalTitle=g=>goalName(g)+(g.kind==='sessions'?' · ':' → ')+fmt(g.target)+(g.kind==='sessions'?'':' '+goalUnit(g));

const weeklyGoal=()=>(db.goals||[]).find(g=>g.kind==='sessions')?.target||Math.max(1,plannedWeek(R.startWeek(new Date())).filter(p=>p.routine).length||3);

function goalState(g){
 const today=R.todayKey();
 if(g.kind==='sessions'){
  const done=weekSessions().list.length;
  return {current:done,progress:clamp(done/g.target,0,1),status:done>=g.target?'done':'moving'};
 }
 const series=goalSeries(g),current=series.at(-1)?.[1]??g.start,down=lowerIsBetter(g),sign=down?-1:1;
 const span=g.target-g.start,progress=span?clamp((current-g.start)/span,0,1):1;
 const out={series,current,progress,down,left:Math.abs(g.target-current),trend:trendFor(g.kind,series),status:'new'};
 const daysLeft=g.by?dayNumber(g.by)-dayNumber(today):null;
 out.daysLeft=daysLeft;
 if(g.by){
  const total=Math.max(1,dayNumber(g.by)-dayNumber(g.created));
  out.planned=g.start+span*clamp((dayNumber(today)-dayNumber(g.created))/total,0,1);
  if(daysLeft>0)out.needed=(g.target-current)/(daysLeft/7);
 }
 if((g.target-current)*sign<=0)return {...out,status:'done',progress:1};
 if(daysLeft!==null&&daysLeft<0)out.status='late';
 if(!out.trend)return out;
 const t=out.trend,remaining=(g.target-t.at(0))*sign,rate=t.slope*sign;
 out.perWeek=t.slope*7;
 if(rate<=0){out.status=out.status==='late'?'late':rate+t.slopeError>=0?'flat':'away';return out;}
 const limit=TREND[g.kind].ahead,reach=r=>r>0?Math.max(1,Math.ceil(remaining/r)):Infinity;
 out.eta=reach(rate);
 out.early=reach(rate+t.slopeError);
 out.latest=reach(rate-t.slopeError);
 out.far=out.eta>limit;
 if(out.status!=='late')out.status=daysLeft===null?'moving':out.eta<=daysLeft+3?'on':'behind';
 return out;
}

const shortDate=key=>dayLabel(key,{day:'numeric',month:'short',...(key.slice(0,4)===R.todayKey().slice(0,4)?{}:{year:'numeric'})});
const signed=(n,unit)=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(rounded(n)))+' '+unit;
const STATUS={new:['Getting started','Começando',''],moving:['Moving','Avançando','cyan'],on:['On track','No ritmo','good'],behind:['Behind the plan','Atrás do plano','pink'],flat:['Holding steady','Estável',''],away:['Drifting','Se afastando','pink'],late:['Date passed','Data passou','pink'],done:['Reached','Alcançada','good']};

/* What to say about it: where it stands, then one thing to do. */
function goalMessage(g,s=goalState(g)){
 const unit=goalUnit(g),today=R.todayKey();
 if(s.status==='done')return bilingual('You got there. Set the next one when you are ready.','Você chegou lá. Defina a próxima quando quiser.');
 const next=goalNextStep(g);
 if(!s.trend){
  const rule=TREND[g.kind],need=Math.max(0,rule.points-s.series.length);
  return (need?bilingual(need+' more '+(g.kind==='lift'?'session'+(need>1?'s':''):'reading'+(need>1?'s':''))+' and a forecast appears here.','Mais '+need+' registro'+(need>1?'s':'')+' e a previsão aparece aqui.')
   :bilingual('A forecast needs readings spread over '+rule.span+' days.','A previsão precisa de registros ao longo de '+rule.span+' dias.'))+' '+next;
 }
 const pace=signed(s.perWeek,unit)+bilingual(' a week',' por semana');
 if(s.status==='flat'||s.status==='away')return bilingual('Recent trend: ','Tendência recente: ')+pace+'. '+next;
 const eta=s.far?bilingual('That is more than '+Math.round(TREND[g.kind].ahead/30)+' months away, too far to forecast honestly.','Isso fica a mais de '+Math.round(TREND[g.kind].ahead/30)+' meses, longe demais para prever.')
  :bilingual('At this pace: ','Nesse ritmo: ')+(s.early===s.eta?shortDate(addDays(today,s.eta)):s.latest-s.eta>TREND[g.kind].ahead?bilingual('around ','por volta de ')+shortDate(addDays(today,s.eta))+bilingual(', but the trend is still noisy',', mas a tendência ainda oscila'):shortDate(addDays(today,s.early))+bilingual(' to ',' a ')+shortDate(addDays(today,s.latest)))+'.';
 const gap=s.status==='behind'&&s.needed!==undefined?' '+bilingual('Your date needs ','Sua data exige ')+signed(s.needed,unit)+bilingual(' a week. Moving it is fine too.',' por semana. Mudar a data também vale.'):'';
 return bilingual('Trend: ','Tendência: ')+pace+'. '+eta+gap+(s.status==='on'?'':' '+next);
}
function goalNextStep(g){
 if(g.kind==='lift'){
  const x=ex(g.key);
  if(!x)return '';
  const plan=R.progression(db,x,3,tr,fmt);
  return plan.increase?bilingual('Next time: ','Próxima vez: ')+fmt(plan.weight)+' kg × '+x.min+'.':plan.title+'. '+plan.detail;
 }
 if(g.kind==='weight')return bilingual('Weigh in at the same time of day, a few times a week. Single days jump around.','Pese-se no mesmo horário, algumas vezes por semana. Dias isolados variam.');
 return bilingual('Measure every two weeks, at the same spot.','Meça a cada duas semanas, no mesmo ponto.');
}

function goalChart(g,s){
 if(s.series.length<2)return '';
 const today=dayNumber(R.todayKey()),limit=TREND[g.kind].ahead;
 const from=Math.max(dayNumber(s.series[0][0]),Math.min(dayNumber(g.created),today-TREND[g.kind].back)-7);
 const horizon=Math.min(limit,Math.max(21,s.daysLeft>0?s.daysLeft+7:0,Number.isFinite(s.eta)&&!s.far?s.eta+7:0));
 const to=today+horizon,seen=s.series.filter(([d])=>dayNumber(d)>=from);
 const line=s.trend?[0,.25,.5,.75,1].map(f=>{const x=horizon*f,v=s.trend.at(x),b=s.trend.band(x);return [x+today,v,v-b,v+b];}):[];
 const values=[...seen.map(p=>p[1]),g.target,g.start];
 const range=Math.max(...values)-Math.min(...values)||1,low=Math.min(...values)-range*.18,high=Math.max(...values)+range*.18;
 const W=360,H=150,left=36,right=350,top=10,bottom=122;
 const X=d=>(left+(d-from)/(to-from)*(right-left)).toFixed(1),Y=v=>(bottom-(clamp(v,low,high)-low)/(high-low)*(bottom-top)).toFixed(1);
 const plan=g.by&&dayNumber(g.by)>from?'<path d="M'+X(Math.max(from,dayNumber(g.created)))+' '+Y(g.start)+'L'+X(Math.min(to,dayNumber(g.by)))+' '+Y(g.start+(g.target-g.start)*(Math.min(to,dayNumber(g.by))-dayNumber(g.created))/Math.max(1,dayNumber(g.by)-dayNumber(g.created)))+'" stroke="var(--dim)" stroke-dasharray="2 5" stroke-width="1.6" fill="none"/>':'';
 const cone=line.length?'<path d="M'+line.map(p=>X(p[0])+' '+Y(p[3])).join('L')+'L'+[...line].reverse().map(p=>X(p[0])+' '+Y(p[2])).join('L')+'Z" fill="var(--graph-pink)" opacity=".16"/><path d="M'+line.map(p=>X(p[0])+' '+Y(p[1])).join('L')+'" stroke="var(--graph-pink)" stroke-width="2.4" stroke-dasharray="6 5" fill="none"/>':'';
 return '<svg class="graph goal-graph" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(goalTitle(g))+'">'+
  '<path d="M'+left+' '+Y(g.target)+'H'+right+'" stroke="var(--green)" stroke-width="1.6"/><text x="0" y="'+(Number(Y(g.target))+4)+'">'+fmt(g.target)+'</text>'+
  (Math.abs(Y(s.current)-Y(g.target))>14?'<text x="0" y="'+(Number(Y(s.current))+4)+'">'+fmt(rounded(s.current))+'</text>':'')+
  '<path d="M'+X(today)+' '+top+'V'+bottom+'" stroke="var(--graph-grid)"/>'+plan+cone+
  (seen.length>1?'<path d="M'+seen.map(([d,v])=>X(dayNumber(d))+' '+Y(v)).join('L')+'" stroke="var(--graph-cyan)" stroke-width="2.4" stroke-linejoin="round" fill="none"/>':'')+
  seen.slice(-14).map(([d,v],i,all)=>'<circle cx="'+X(dayNumber(d))+'" cy="'+Y(v)+'" r="'+(i===all.length-1?4.5:2.6)+'" fill="var(--graph-cyan)"/>').join('')+
  '<text x="'+left+'" y="142">'+esc(shortDate(addDays(R.todayKey(),from-today)))+'</text><text x="'+X(today)+'" y="142" text-anchor="middle">'+bilingual('Today','Hoje')+'</text><text x="'+right+'" y="142" text-anchor="end">'+esc(shortDate(addDays(R.todayKey(),horizon)))+'</text></svg>';
}
const progressBar=p=>'<div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(p*100)+'"><i style="width:'+Math.round(p*100)+'%"></i>'+[25,50,75].map(n=>'<b class="'+(p*100>=n?'hit':'')+'" style="left:'+n+'%"></b>').join('')+'</div>';
const statusTag=s=>'<span class="tag '+STATUS[s.status][2]+'">'+bilingual(...STATUS[s.status])+'</span>';

function goalCard(g){
 const s=goalState(g),unit=goalUnit(g);
 if(g.kind==='sessions')return '<article class="card stack"><div class="between"><h3>'+esc(goalTitle(g))+'</h3>'+iconButton(bilingual('Goal options','Opções da meta'),'more','goal-options',g.id,true)+'</div>'+progressBar(s.progress)+'<small>'+s.current+' / '+g.target+' '+bilingual('this week','nesta semana')+'</small></article>';
 return '<article class="card stack goal-card"><div class="between"><h3>'+esc(goalTitle(g))+'</h3>'+iconButton(bilingual('Goal options','Opções da meta'),'more','goal-options',g.id,true)+'</div>'+
  '<div class="between"><strong class="goal-now">'+fmt(rounded(s.current))+' '+esc(unit)+'</strong>'+statusTag(s)+'</div>'+progressBar(s.progress)+
  '<div class="between"><small>'+bilingual('Started at ','Início ')+fmt(rounded(g.start))+'</small><small>'+Math.round(s.progress*100)+'%'+(s.status==='done'?'':' · '+fmt(rounded(s.left))+' '+esc(unit)+' '+bilingual('to go','restantes'))+(g.by?' · '+shortDate(g.by):'')+'</small></div>'+
  goalChart(g,s)+(s.planned!==undefined&&s.status!=='done'?'<small>'+bilingual('Plan for today: ','Plano para hoje: ')+'<b>'+fmt(rounded(s.planned))+' '+esc(unit)+'</b></small>':'')+
  '<p>'+esc(goalMessage(g,s))+'</p>'+(s.status==='done'?button(bilingual('Set the next goal','Definir a próxima'),'goal-next',g.id,'target','primary full'):'')+'</article>';
}
function goalsPage(){
 const goals=db.goals||[];
 return heading(bilingual('Where you are heading','Para onde você vai'),bilingual('Goals','Metas'))+
  '<div class="stack">'+goals.map(goalCard).join('')+
  (goals.length?'':empty('target',bilingual('Pick something to work towards','Escolha algo para buscar'),bilingual('You get a plan, a forecast from your own numbers and a nudge when it drifts.','Você recebe um plano, uma previsão com seus números e um aviso quando desviar.')))+
  '<div class="card stack"><h3>'+bilingual('Add a goal','Nova meta')+'</h3><div class="goal-kinds">'+
  [['lift','dumbbell',bilingual('A lift','Uma carga')],['weight','person',reportName('weight')],['measure','ruler',bilingual('A measurement','Uma medida')],['sessions','calendar',bilingual('Workouts a week','Treinos por semana')]]
   .map(([kind,ico,label])=>button(label,'goal-new',kind,ico,'tonal')).join('')+'</div></div>'+motivationCard()+
  (goals.length?'<small>'+bilingual('Forecasts draw a straight line through your recent results. The shaded area covers the likely trend 8 times in 10. Strength gains slow down with time, so treat a lift forecast as the early end.','A previsão traça uma reta pelos resultados recentes. A área sombreada cobre a tendência provável em 8 de 10 casos. O ganho de força desacelera, então considere a previsão de carga otimista.')+'</small>':'')+'</div>';
}

function goalForm(kind,goal=null,preset={}){
 const today=R.todayKey(),key=goal?.key||preset.key||'';
 const lifts=db.exercises.filter(x=>R.history(db,x.id).length).sort(exerciseSort);
 if(kind==='lift'&&!lifts.length){modal(bilingual('Lift goal','Meta de carga'),empty('dumbbell',bilingual('Log a workout first','Registre um treino primeiro'),bilingual('Then pick any lift you have done.','Depois escolha um exercício já feito.')));return;}
 const target=preset.target??goal?.target??'',by=goal?.by||'';
 const which=kind==='lift'?field(tr('Exercise'),select('key',lifts.map(x=>{const v=goalSeries({kind:'lift',key:x.id}).at(-1)?.[1];return [x.id,exerciseName(x)+' · '+fmt(v)+' '+goalUnit({kind:'lift',key:x.id})];}),key||lifts[0].id))
  :kind==='measure'?field(bilingual('Body part','Parte do corpo'),select('key',BODY_PARTS.map(p=>[p,reportName(p)+(measureSeries(p).length?' · '+fmt(measureSeries(p).at(-1)[1])+' cm':'')]),key||'waist')):'';
 const label=kind==='sessions'?bilingual('Workouts per week','Treinos por semana'):kind==='lift'?bilingual('Target (kg, reps or seconds)','Alvo (kg, repetições ou segundos)'):bilingual('Target','Alvo')+' ('+(kind==='weight'?'kg':'cm')+')';
 const now=kind==='weight'?weightsBetween('',today).at(-1)?.[1]:null;
 const start=kind==='weight'&&!now||kind==='measure'?field(bilingual('Now','Agora')+' ('+(kind==='weight'?'kg':'cm')+')'+(kind==='measure'?bilingual(' · leave empty to use the last reading',' · vazio usa a última medida'):''),number('start','',kind==='weight'?25:10,kind==='weight'?400:300,.1,kind==='weight')):'';
 modal(goal?bilingual('Edit goal','Editar meta'):bilingual('New goal','Nova meta'),form('goal',which+(now?'<p class="muted">'+bilingual('Now: ','Agora: ')+fmt(now)+' kg</p>':'')+start+
  field(label,kind==='sessions'?number('target',target||weeklyGoal(),1,14,1,true):number('target',target,.5,3000,.1,true))+
  (kind==='sessions'?'':field(bilingual('By when (optional)','Até quando (opcional)'),'<input type="date" name="by" min="'+today+'" value="'+esc(by)+'">')),
  tr('Save'),'data-kind="'+kind+'" data-id="'+esc(goal?.id||'')+'"'));
}
/* Slower loss kept more muscle and strength in athletes (Garthe 2011), and athletes are usually told 0.5-1 kg a week. */
function weightGoalIssue(start,target,by){
 const cm=bodyProfile().cm;
 if(target<start&&cm&&target/(cm/100)**2<18.5)return {stop:true,text:bilingual('That is below the healthy weight range for your height. Please choose a higher target, or set this one with your doctor.','Isso fica abaixo da faixa saudável para sua altura. Escolha um alvo maior ou defina com seu médico.')};
 if(target<start&&by){
  const weeks=(dayNumber(by)-dayNumber(R.todayKey()))/7,rate=(start-target)/Math.max(.1,weeks)/start;
  if(rate>.01)return {by:addDays(R.todayKey(),Math.ceil(Math.log(target/start)/Math.log(1-.007)*7)),text:bilingual('That needs '+fmt(rounded((start-target)/Math.max(.1,weeks)))+' kg a week. Losing about 0.7% a week kept more muscle and strength in a trial of 24 athletes.','Isso exige '+fmt(rounded((start-target)/Math.max(.1,weeks)))+' kg por semana. Perder cerca de 0,7% por semana preservou mais músculo e força em um estudo com 24 atletas.')};
 }
 return null;
}
let pendingGoal=null;
function saveGoal(element,data){
 const kind=element.dataset.kind,prior=(db.goals||[]).find(g=>g.id===element.dataset.id);
 const target=Number(data.get('target')),key=data.get('key')||'',by=data.get('by')||null,today=R.todayKey();
 if(!(target>0)||kind==='sessions'&&!Number.isInteger(target))return;
 let start=target;
 if(kind!=='sessions'){
  const typed=Number(data.get('start'));
  start=typed||goalSeries({kind,key}).at(-1)?.[1];
  if(!start){toast(bilingual('Add a current reading first.','Registre um valor atual primeiro.'));return;}
  if(typed&&kind==='weight')(db.settings.weights??={})[today]=typed;
  if(typed&&kind==='measure')((db.measurements??={})[today]??={})[key]=typed;
  if(target===start){toast(bilingual('You are already there. Pick a new target.','Você já está nesse valor. Escolha outro alvo.'));return;}
 }
 const same=prior&&prior.key===key&&prior.kind===kind;
 const goal={id:prior?.id||R.uid(),kind,key,start:same&&(prior.target<prior.start)===(target<prior.start)?prior.start:start,target,created:same?prior.created:today,by,best:0};
 const issue=kind==='weight'?weightGoalIssue(start,target,by):null;
 if(issue?.stop){toast(issue.text);return;}
 if(issue){
  pendingGoal=goal;
  modal(bilingual('A gentler date?','Uma data mais tranquila?'),'<div class="stack"><p>'+esc(issue.text)+'</p>'+button(bilingual('Use ','Usar ')+shortDate(issue.by),'goal-commit',issue.by,'check','primary full')+button(bilingual('Keep my date','Manter minha data'),'goal-commit',by,'','ghost full')+'</div>');
  return;
 }
 commitGoal(goal);
}
function commitGoal(goal){
 const goals=db.goals||[],before=db.goals;
 goal.best=milestone(goalState(goal).progress);
 db.goals=goals.some(g=>g.id===goal.id)?goals.map(g=>g.id===goal.id?goal:g):goal.kind==='sessions'?[goal,...goals.filter(g=>g.kind!=='sessions')]:[...goals,goal];
 if(!save()){db.goals=before;return;}
 close();screen('goals',true);
 toast(bilingual('Goal set. One session at a time.','Meta definida. Um treino de cada vez.'));
}

/* Milestones */
const milestone=p=>p>=1?100:p>=.75?75:p>=.5?50:p>=.25?25:0;
function checkGoals(){
 const reached=[];
 for(const g of db.goals||[]){
  if(g.kind==='sessions')continue;
  const now=milestone(goalState(g).progress);
  if(now>(g.best||0)){g.best=now;reached.push({g,now});}
 }
 if(!reached.length)return;
 save();
 const top=reached.sort((a,b)=>b.now-a.now)[0];
 celebrate(top.now===100?bilingual('Goal reached: ','Meta alcançada: ')+goalTitle(top.g):top.now+'% · '+goalTitle(top.g));
}
function celebrate(text){
 toast('🏆 '+text);
 haptic('finish');
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const box=document.createElement('div');
 box.className='confetti';
 box.setAttribute('aria-hidden','true');
 box.innerHTML=Array.from({length:26},(_,i)=>'<i style="left:'+((i*37)%100)+'%;animation-delay:'+(i%7)*60+'ms;background:var(--'+['pink','cyan','green','purple','orange'][i%5]+')"></i>').join('');
 document.body.append(box);
 setTimeout(()=>box.remove(),2400);
}

/* Records while lifting */
function priorSets(exercise){
 lastTime(exercise);
 const cache=lastTimeCache.all??=new Map();
 if(lastTimeCache.stamp!==lastTimeCache.sessions){cache.clear();lastTimeCache.stamp=lastTimeCache.sessions;}
 if(!cache.has(exercise.id))cache.set(exercise.id,R.history(db,exercise.id).flatMap(h=>R.working(h.entry)));
 return cache.get(exercise.id);
}
function setRecord(e,t){
 const x=e.exercise,prior=[...priorSets(x),...e.sets.filter(o=>o!==t&&o.done&&!o.warm)];
 if(t.warm||!priorSets(x).length)return '';
 const reps=R.num(t.reps),kg=R.num(t.kg);
 if(!usesLoad(x))return reps>Math.max(...prior.map(p=>R.num(p.reps)))?bilingual('Most ','Recorde de ')+setUnit(x)+bilingual(' yet',''):'';
 if(x.mode==='assisted')return kg<Math.min(...prior.map(p=>R.num(p.kg)))?bilingual('Least assistance yet','Menor assistência até hoje'):'';
 if(kg>Math.max(...prior.map(p=>R.num(p.kg))))return bilingual('Heaviest yet','Maior carga até hoje');
 const same=prior.filter(p=>R.num(p.kg)>=kg);
 return prior.some(p=>R.num(p.kg)===kg)&&reps>Math.max(...same.map(p=>R.num(p.reps)))?bilingual('Most reps at ','Mais repetições com ')+fmt(kg)+' kg':'';
}
function recordHint(e,t){
 const x=e.exercise;
 if(t.warm||t.done||!usesLoad(x)||x.mode==='assisted'||t.kg==='')return '';
 const same=priorSets(x).filter(p=>R.num(p.kg)===R.num(t.kg));
 if(!same.length)return '';
 const best=Math.max(...priorSets(x).filter(p=>R.num(p.kg)>=R.num(t.kg)).map(p=>R.num(p.reps)));
 return best<x.max?bilingual('Record at this weight: '+best+' reps. '+(best+1)+' beats it.','Recorde nessa carga: '+best+' repetições. '+(best+1)+' supera.'):'';
}

/* Today */
function expectedMinutes(r){
 const past=db.sessions.filter(s=>s.routine===r.id&&!s.short).sort((a,b)=>b.ended-a.ended).slice(0,3).map(s=>(s.ended-s.started)/60000).filter(m=>m>=5&&m<=240).sort((a,b)=>a-b);
 return past.length?Math.round(past[Math.floor(past.length/2)]/5)*5:null;
}
function readyLifts(r){
 return r.slots.filter(slot=>slot.kind==='work').map(slot=>({x:ex(slot.exercise),sets:slot.sets})).filter(({x,sets})=>x&&R.progression(db,x,sets,tr,fmt).increase).map(({x})=>x);
}
function outlook(r){
 const minutes=expectedMinutes(r),ready=readyLifts(r);
 return [minutes&&bilingual('About '+minutes+' min','Cerca de '+minutes+' min'),ready.length&&bilingual(ready.length+(ready.length===1?' lift is':' lifts are')+' ready to go up',ready.length+(ready.length===1?' carga pronta':' cargas prontas')+' para subir')].filter(Boolean).join(' · ');
}
function weekMessage(){
 const target=weeklyGoal(),{list}=weekSessions(),done=list.length,left=target-done,days=7-R.dayIndex(new Date())-(list.some(s=>s.date===R.todayKey())?1:0);
 const last=[...db.sessions].sort((a,b)=>b.ended-a.ended)[0],gap=last?dayNumber(R.todayKey())-dayNumber(last.date):null;
 if(!last)return bilingual('Your first workout sets the baseline. Nothing to beat yet.','Seu primeiro treino define a base. Ainda não há o que superar.');
 if(left<=0)return done>target?bilingual('Goal met with '+(done-target)+' to spare. Rest counts too.','Meta batida com '+(done-target)+' de sobra. Descanso também conta.'):bilingual('Week complete. Rest counts too.','Semana completa. Descanso também conta.');
 if(gap>=6)return bilingual('It has been '+gap+' days. Start lighter than last time and just get one in.','Faz '+gap+' dias. Comece mais leve que da última vez e faça só um treino.');
 if(left>days)return bilingual(left+' to go and '+days+' day'+(days===1?'':'s')+' left. '+(done?'What you did still counts.':'One is better than none.'),'Faltam '+left+' e resta'+(days===1?' ':'m ')+days+' dia'+(days===1?'':'s')+'. '+(done?'O que você fez já conta.':'Um é melhor que nenhum.'));
 return bilingual(left+' to go, '+days+' days to do it.','Faltam '+left+', com '+days+' dias.');
}
function goalsToday(){
 const target=weeklyGoal(),done=weekSessions().list.length,p=clamp(done/target,0,1),around=2*Math.PI*30;
 const goals=(db.goals||[]).filter(g=>g.kind!=='sessions').slice(0,3);
 return '<section class="card stack goals-today"><div class="row nowrap"><div class="week-ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle class="ring-track" cx="36" cy="36" r="30"/><circle class="ring-fill" cx="36" cy="36" r="30" stroke-dasharray="'+around.toFixed(1)+'" stroke-dashoffset="'+(around*(1-p)).toFixed(1)+'"/></svg><strong>'+done+'<small>/'+target+'</small></strong></div>'+
  '<div class="grow"><h3>'+bilingual('This week','Esta semana')+'</h3><small>'+esc(weekMessage())+'</small></div></div>'+
  goals.map(g=>{const s=goalState(g);return '<button type="button" class="goal-row"'+keyOfButton('goals',g.id)+'><span class="between"><strong>'+esc(goalTitle(g))+'</strong>'+statusTag(s)+'</span>'+progressBar(s.progress)+'<small>'+fmt(rounded(s.current))+' '+esc(goalUnit(g))+(s.eta&&!s.far&&s.status!=='done'?' · '+bilingual('forecast ','previsão ')+shortDate(addDays(R.todayKey(),s.eta)):'')+'</small></button>';}).join('')+
  button(goals.length?bilingual('All goals','Todas as metas'):bilingual('Set a goal','Definir uma meta'),'goals',null,'target',goals.length?'ghost':'tonal full')+'</section>';
}
/* Monday to Wednesday: what last week looked like. */
function weekRecap(){
 const last=weekSessions(-1),before=weekSessions(-2);
 if(R.dayIndex(new Date())>2||!last.list.length||db.settings.recapSeen===last.from)return '';
 const load=sumBy(last.list,R.volume),old=sumBy(before.list,R.volume),change=old?Math.round(100*(load/old-1)):null;
 const names=[...new Set(last.list.flatMap(s=>R.records(db,s,tr,exerciseName,fmt)).map(r=>r.name))];
 return '<section class="card violet stack recap"><div class="between"><h3>'+bilingual('Last week','Semana passada')+'</h3>'+iconButton(tr('Close'),'x','recap-close',last.from,true)+'</div>'+
  '<div class="metrics">'+metric('calendar',tr('Lifting sessions'),last.list.length)+metric('dumbbell',tr('Logged load'),fmt(Math.round(load))+' kg')+metric('trophy',tr('New records'),names.length)+'</div>'+
  '<p>'+esc((names.length?bilingual('New bests: ','Novos recordes: ')+names.slice(0,3).join(', ')+(names.length>3?' +'+(names.length-3):'')+'. ':'')+(change===null?'':bilingual('Load ','Carga ')+(change>=0?'+':'−')+Math.abs(change)+bilingual('% on the week before.','% em relação à anterior.')))+'</p></section>';
}

/* Report */
function goalReport(s){
 const lifts=new Set(s.entries.map(e=>e.exercise.id)),goals=(db.goals||[]).filter(g=>g.kind==='lift'&&lifts.has(g.key));
 const latest=!db.sessions.some(o=>o.ended>s.ended);
 const up=latest?s.entries.filter(e=>e.kind!=='warmup').map(e=>({e,p:R.progression(db,e.exercise,R.working(e).length||1,tr,fmt)})).filter(({p})=>p.increase):[];
 return (goals.length?section(bilingual('Towards your goals','Rumo às suas metas'))+'<div class="stack">'+goals.map(g=>{const t=goalState(g);return '<div class="card tight"><div class="between"><strong>'+esc(goalTitle(g))+'</strong>'+statusTag(t)+'</div>'+progressBar(t.progress)+'<small>'+esc(goalMessage(g,t))+'</small></div>';}).join('')+'</div>':'')+
  (up.length?section(bilingual('Next time','Próxima vez'))+'<div class="card tight">'+up.map(({e,p})=>'<div class="between"><span>'+esc(exerciseName(e.exercise))+'</span><strong class="cyan">'+fmt(p.weight)+' kg × '+e.exercise.min+'–'+e.exercise.max+'</strong></div>').join('')+'</div>':'');
}

const goalActions={
 goals(){close();screen('goals');},
 'goal-new'(kind){goalForm(kind);},
 'goal-next'(id){const g=db.goals.find(x=>x.id===id);if(g)goalForm(g.kind,null,{key:g.key});},
 'goal-commit'(by){if(pendingGoal)commitGoal({...pendingGoal,by:by||null});pendingGoal=null;},
 'goal-options'(id){
  const g=db.goals.find(x=>x.id===id);
  if(g)modal(goalTitle(g),'<div class="stack">'+button(tr('Edit'),'goal-edit',id,'edit','tonal full')+button(bilingual('Remove goal','Remover meta'),'goal-remove',id,'','warn full')+'</div>');
 },
 'goal-edit'(id){const g=db.goals.find(x=>x.id===id);if(g)goalForm(g.kind,g);},
 'goal-remove'(id){const old=db.goals;db.goals=old.filter(g=>g.id!==id);if(!save()){db.goals=old;return;}close();render();toast(bilingual('Goal removed.','Meta removida.'),tr('Undo'),()=>{db.goals=old;save();render();});},
 'recap-close'(from){db.settings.recapSeen=from;save();render();},
 'start-quick'(id){openWorkout(id,true);}
};
