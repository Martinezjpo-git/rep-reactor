'use strict';

const FULL_DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const routineName=(item)=>R.isStarterRoutine(item.id)&&!item.customTitle?tr(item.name):item.name;
const routineLabel=(item)=>R.isStarterRoutine(item.id)?item.id+' · '+routineName(item):routineName(item);
const sessionName=(item)=>item.routine==='Free'?tr('Freestyle'):R.isStarterRoutine(item.routine)&&!item.customTitle?tr(item.name):item.name;
const sessionLabel=(item)=>R.isStarterRoutine(item.routine)?item.routine+' · '+sessionName(item):sessionName(item);
const activeRoutines=()=>db.routines.filter(r=>!r.archived);
const monthStart=(date)=>new Date(date.getFullYear(),date.getMonth(),1);
const dayFull=(date)=>date.toLocaleDateString(locale(),{weekday:'long',month:'long',day:'numeric'});

function editRoutine(id=''){
 const item=routine(id);
 modal(item?tr('Edit routine'):tr('New routine'),form('routine',
  field(tr('Routine name'),input('name',item?routineName(item):'',tr('e.g. Full body'),true))+
  field(tr('Description (optional)'),input('focus',item?.focus||'',tr('e.g. Legs and core'))),
  item?tr('Save changes'):tr('Create routine'),'data-routine="'+esc(id)+'"')+
  (item?button(item.archived?tr('Restore routine'):tr('Archive routine'),'archive-routine',id,item.archived?'refresh':'x','tonal full'):''));
}

function saveRoutine(formElement,data){
 const id=formElement.dataset.routine;
 const prior=routine(id);
 const entered=data.get('name').trim();
 if(!entered){toast(tr('Enter a routine name.'));return;}
 const unchanged=prior&&routineName(prior)===entered;
 const item={
  id:prior?.id||'routine-'+R.uid(),
  name:unchanged?prior.name:entered,
  focus:data.get('focus').trim(),
  slots:prior?.slots||[],
  archived:prior?.archived||false
 };
 if(R.isStarterRoutine(item.id)&&(!unchanged||prior?.customTitle))item.customTitle=true;
 const previous=db.routines;
 db.routines=prior?previous.map(r=>r.id===id?item:r):[...previous,item];
 if(!save()){db.routines=previous;return;}
 ui.routine=item.id;
 close();
 screen('routine');
}

function archiveRoutine(id){
 const item=routine(id);
 if(!item)return;
 const wasArchived=!!item.archived;
 if(!wasArchived){
  confirmAction(tr('Archive routine?'),tr('Archived routines are hidden from your active plan. Their workout history stays available.'),'commit-archive',id,tr('Archive routine'));
  return;
 }
 setArchived(item,false);
}

function setArchived(item,archived){
 if(!item)return;
 const prior=item.archived;
 item.archived=archived;
 if(!save()){item.archived=prior;return;}
 close();
 if(archived)screen('train');
 else render();
 toast(tr(archived?'Routine archived.':'Routine restored.'));
}

function plannedWeek(start){
 return R.DAYS.map((_,i)=>{
  const date=R.shiftDate(start,i);
  return {date,key:R.todayKey(date),routine:R.plannedRoutine(db,date)};
 });
}

function calendarDate(key){
 const date=key?R.dateOf(key):new Date();
 ui.calendarDay=R.todayKey(date);
 ui.calendarMonth=R.todayKey(monthStart(date));
 screen('calendar',ui.page==='calendar');
}

function moveCalendarMonth(delta){
 const base=R.dateOf(ui.calendarMonth||R.todayKey(monthStart(new Date())));
 calendarDate(R.todayKey(new Date(base.getFullYear(),base.getMonth()+delta,1)));
}

function calendar(){
 const today=new Date();
 const month=R.dateOf(ui.calendarMonth||R.todayKey(monthStart(today)));
 const first=monthStart(month);
 const count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
 const selected=ui.calendarDay||R.todayKey(today);
 const todayKey=R.todayKey(today);
 const allStrength=new Set(db.sessions.map(s=>s.date));
 const allCardio=new Set(db.cardio.map(s=>s.date));
 const dayHeaders=R.DAYS.map(day=>'<span>'+esc(tr(day))+'</span>').join('');
 const leading=Array.from({length:R.dayIndex(first)},()=>'<span class="calendar-blank"></span>').join('');
 const cells=Array.from({length:count},(_,i)=>{
  const date=R.shiftDate(first,i);
  const key=R.todayKey(date);
  const showPlan=key>=todayKey||Object.hasOwn(db.schedule.dates,key);
  const plan=showPlan?R.plannedRoutine(db,date):null;
  const workoutDone=allStrength.has(key);
  const cardioDone=allCardio.has(key);
  const label=[dayFull(date),plan&&routineLabel(plan),workoutDone&&tr('Workout logged'),cardioDone&&tr('Cardio logged')].filter(Boolean).join(' · ');
  const cls='calendar-cell'+(key===selected?' selected':'')+(key===todayKey?' current':'');
  return '<button type="button" class="'+cls+'" aria-label="'+esc(label)+'" aria-pressed="'+(key===selected)+'"'+keyOfButton('calendar-date',key)+'>'+
   '<span>'+date.getDate()+'</span>'+
   (plan?'<small class="calendar-assignment" aria-hidden="true">'+esc(R.isStarterRoutine(plan.id)?plan.id:routineName(plan))+'</small>':'')+
   '<span class="calendar-dots" aria-hidden="true">'+
   (plan?'<i class="planned-dot"></i>':'')+(workoutDone?'<i class="logged-dot"></i>':'')+(cardioDone?'<i class="cardio-dot"></i>':'')+'</span></button>';
 }).join('');
 return heading(tr('Training plan'),tr('Calendar'),tr('See your planned routines and the workouts you logged.'))+
 '<div class="card stack"><div class="between">'+iconButton(tr('Previous month'),'back','previous-month',null,true)+
 '<h2 class="calendar-month">'+esc(first.toLocaleDateString(locale(),{month:'long',year:'numeric'}))+'</h2>'+
 iconButton(tr('Next month'),'chevron','next-month',null,true)+'</div>'+
 '<div class="calendar-grid" aria-label="'+esc(tr('Month view'))+'">'+dayHeaders+leading+cells+'</div>'+
 '<div class="calendar-legend"><span><i class="planned-dot"></i>'+tr('Planned')+'</span><span><i class="logged-dot"></i>'+tr('Workout logged')+'</span><span><i class="cardio-dot"></i>'+tr('Cardio logged')+'</span></div></div>'+
 calendarDetail(selected)+section(tr('Repeating weekly schedule'),button(tr('Edit week'),'edit-week',null,'edit','ghost'))+
 '<div class="card calendar-week">'+FULL_DAYS.map((day,i)=>{
  const planned=weeklyRoutine(i);
  return '<div><span>'+esc(tr(day))+'</span><strong>'+esc(planned?routineLabel(planned):tr('Rest day'))+'</strong></div>';
 }).join('')+'</div>';
}

function weeklyRoutine(index){
 const item=routine(db.schedule.week[index]);
 return item&&!item.archived?item:null;
}

function calendarDetail(key){
 const date=R.dateOf(key);
 const overridden=Object.hasOwn(db.schedule.dates,key);
 const today=R.todayKey();
 const showPlan=key>=today||overridden;
 const planned=showPlan?R.plannedRoutine(db,date):null;
 const workouts=db.sessions.filter(s=>s.date===key).sort((a,b)=>b.ended-a.ended);
 const cardio=db.cardio.filter(s=>s.date===key);
 const open=key===today&&!workouts.some(s=>s.routine===planned?.id);
 const activity=workouts.length||cardio.length;
 const planLabel=overridden?'Date-specific plan':'Weekly plan';
 return section(dayFull(date),button(tr('Plan this date'),'plan-date',key,'edit','ghost'))+
 '<div class="card stack">'+
 (showPlan?'<div class="between"><div><span class="date-label">'+esc(tr(planLabel))+'</span>'+
 '<h3>'+esc(planned?routineLabel(planned):tr('Rest day'))+'</h3></div>'+
 (planned?button(tr(open?'Start workout':'Open routine'),open?'start':'routine',planned.id,open?'bolt':'chevron','tonal'):'')+'</div>':
 '<h3>'+tr(activity?'Logged activity':'No activity logged')+'</h3>')+
 workouts.map(item=>tile('dumbbell',sessionLabel(item),fmt(R.volume(item))+' kg','report',item.id,'pink')).join('')+
 cardio.map(item=>tile('run',item.activity,item.minutes+' min','cardio',item.id,'cyan')).join('')+'</div>';
}

function scheduleChoices(value){
 const available=activeRoutines();
 const current=routine(value);
 if(current?.archived)available.push(current);
 return [['rest',tr('Rest day')],...available.map(r=>[r.id,routineLabel(r)+(r.archived?' · '+tr('Archived'):'')])];
}

function editWeek(){
 const fields=FULL_DAYS.map((day,i)=>{
  const value=db.schedule.week[i]||'rest';
  return field(tr(day),select('day-'+i,scheduleChoices(value),value));
 }).join('');
 modal(tr('Repeating weekly schedule'),form('weekly-schedule',
  '<p class="muted">'+tr('Choose a routine or a rest day for each day of the week.')+'</p><div class="calendar-form">'+fields+'</div>',
  tr('Save week')));
}

function editCalendarDate(key){
 const date=R.dateOf(key);
 const override=db.schedule.dates[key];
 const value=Object.hasOwn(db.schedule.dates,key)?override||'rest':'weekly';
 const usual=weeklyRoutine(R.dayIndex(date));
 const choices=[['weekly',tr('Follow weekly schedule')+' · '+(usual?routineLabel(usual):tr('Rest day'))],...scheduleChoices(override)];
 modal(dayFull(date),form('calendar-date',
  field(tr('Plan for this date'),select('plan',choices,value)),
  tr('Save date'),'data-date="'+esc(key)+'"'));
}

function saveWeek(formElement,data){
 const week=FULL_DAYS.map((_,i)=>data.get('day-'+i)).map(id=>routine(id)?id:null);
 commitSchedule({...db.schedule,week});
}

function saveCalendarDate(formElement,data){
 const key=formElement.dataset.date;
 const choice=data.get('plan');
 const dates={...db.schedule.dates};
 if(choice==='weekly')delete dates[key];
 else dates[key]=routine(choice)?choice:null;
 commitSchedule({...db.schedule,dates});
}

function commitSchedule(schedule){
 const prior=db.schedule;
 db.schedule=schedule;
 if(!save()){db.schedule=prior;return;}
 close();
 render();
 toast(tr('Calendar updated.'));
}
