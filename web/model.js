'use strict';

const REGIONS = ['Chest','Shoulders','Triceps','Biceps','Forearms','Traps','Upper back','Lats','Abs','Obliques','Glutes','Quads','Hamstrings','Adductors','Abductors','Calves','Lower back'];
const TARGETS = [12,8,6,4,0,2,6,8,2,2,4,8,6,2,2,4,0];
const EXERCISES = [
 // id, name, primary, secondary, rep floor, ceiling, kg increment, tracking
 ['press','Chest press · machine','Chest','Triceps,Shoulders',6,10,2.5],
 ['fly','Pec fly · machine','Chest','',10,15,2.5],
 ['shoulder','Shoulder press · machine','Shoulders','Triceps',8,12,2.5],
 ['lateral','Cable lateral raise','Shoulders','',12,20,1.25,'side'],
 ['shrug','Dumbbell shrug','Traps','Forearms',10,15,2,'paired'],
 ['pushdown','Rope pushdown','Triceps','',10,15,2.5],
 ['eztri','EZ-bar triceps extension','Triceps','',8,12,2.5],
 ['french','French dumbbell extension','Triceps','',10,15,2],
 ['incline','Incline chest press · machine','Chest','Shoulders,Triceps',8,12,2.5],
 ['overhead','Cable overhead extension','Triceps','',10,15,2.5],
 ['face','Face pull','Shoulders','Traps,Upper back',12,20,2.5],
 ['lat','Lat pulldown','Lats','Biceps,Upper back',8,12,2.5],
 ['low','Low row','Upper back','Lats,Biceps',8,12,2.5],
 ['high','High row','Upper back','Lats,Biceps',8,12,2.5],
 ['crunch','Ab crunch · machine','Abs','',10,15,2.5],
 ['ropecrunch','Rope crunch','Abs','',10,15,2.5],
 ['bird','Bird dog','Abs','Glutes,Lower back',8,12,0,'bodySide'],
 ['ropecurl','Rope biceps curl','Biceps','Forearms',10,15,2.5],
 ['ezcurl','EZ-bar biceps curl','Biceps','Forearms',8,12,2.5],
 ['hammer','Hammer curl','Biceps','Forearms',10,15,2,'side'],
 ['wood','Cable woodchopper','Obliques','Abs',10,15,2.5,'side'],
 ['straight','Straight-arm cable pulldown','Lats','',10,15,2.5],
 ['neutral','Neutral-grip lat pulldown','Lats','Biceps,Upper back',8,12,2.5],
 ['onearm','Single-arm cable row','Lats','Upper back,Biceps',10,15,2.5,'side'],
 ['extension','Leg extension','Quads','',10,15,2.5],
 ['curl','Leg curl','Hamstrings','',10,15,2.5],
 ['adductor','Hip adduction','Adductors','',12,20,2.5],
 ['abductor','Hip abduction','Abductors','Glutes',12,20,2.5],
 ['dead','Booty Builder deadlift','Hamstrings','Glutes,Lower back',6,10,2.5],
 ['hip','Hip thrust · machine','Glutes','Hamstrings',8,12,2.5],
 ['calf','Calf raise · machine','Calves','',10,15,2.5],
 ['leg','Horizontal leg press','Quads','Glutes,Adductors',8,12,2.5]
];
const CATALOG = typeof module !== 'undefined' ? require('./gym-catalog.js') : GYM_CATALOG;
const STARTER_EQUIPMENT = {
 press:'machine', fly:'machine', shoulder:'machine', lateral:'cable', shrug:'dumbbell',
 pushdown:'cable', eztri:'barbell', french:'dumbbell', incline:'machine', overhead:'cable',
 face:'cable', lat:'cable', low:'cable', high:'machine', crunch:'machine', ropecrunch:'cable',
 bird:'bodyweight', ropecurl:'cable', ezcurl:'barbell', hammer:'dumbbell', wood:'cable',
 straight:'cable', neutral:'cable', onearm:'cable', extension:'machine', curl:'machine',
 adductor:'machine', abductor:'machine', dead:'machine', hip:'machine', calf:'machine', leg:'machine'
};
const starter = EXERCISES.map(([id,name,primary,groups,min,max,step,mode])=>({
 exercise:{id,name,primary,secondary:groups.split(',').filter(Boolean),min,max,step,mode:mode||'weighted',note:''},
 equipment:STARTER_EQUIPMENT[id]
}));
const gym = CATALOG.map(([id,name,portuguese,primary,secondary,mode,min,max,step,equipment,frames])=>({
 exercise:{id,name,primary,secondary,mode,min,max,step,note:''}, portuguese, equipment, frames
}));
const presets = [...starter,...gym];
const byPreset = new Map(presets.map(item=>[item.exercise.id,item]));
const preset = (id)=>byPreset.get(id);
const isPresetName = (exercise)=>preset(exercise.id)?.exercise.name===exercise.name;
const gymImages = ()=>Object.fromEntries(gym.map(({exercise,frames})=>[exercise.id,[frames,false,exercise.name]]));
function withCatalog(state) {
 const ids=new Set(state.exercises.map(exercise=>exercise.id));
 const missing=presets.filter(({exercise})=>!ids.has(exercise.id));
 if(!missing.length)return state;
 return {...state,exercises:[...state.exercises,...missing.map(({exercise})=>({...exercise,secondary:[...exercise.secondary]}))]};
}
const PLAN = [
 ['A1','Push','Chest · Shoulders · Triceps',[['press',3],['incline',2],['shoulder',2],['fly',2],['lateral',2],['shrug',1],['pushdown',1],['eztri',1],['french',1],['overhead',1,'optional']]],
 ['B1','Pull','Back width · Biceps · Abs',[['lat',3],['low',3],['straight',2],['face',2],['ezcurl',2],['crunch',2],['bird',2,'warmup'],['ropecurl',2,'swap','ezcurl']]],
 ['C1','Legs','Leg press focus',[['leg',3],['dead',2],['hip',2],['curl',2],['extension',2],['calf',2],['adductor',2],['abductor',2,'optional']]],
 ['A2','Push','Chest · Shoulders · Triceps',[['incline',3],['press',2],['shoulder',2],['fly',2],['lateral',2],['shrug',1],['pushdown',1],['eztri',1],['french',1],['overhead',1,'optional']]],
 ['B2','Pull','Upper back · Biceps · Abs',[['high',3],['neutral',3],['onearm',2],['face',2],['hammer',2],['wood',2],['ropecurl',2,'swap','hammer'],['ropecrunch',2,'swap','wood'],['bird',2,'warmup']]],
 ['C2','Legs','Deadlift focus',[['dead',3],['leg',2],['hip',2],['curl',2],['extension',2],['calf',2],['abductor',2],['adductor',2,'optional']]]
];
const STARTER_IDS = PLAN.map(([id])=>id);
const defaultSchedule = ()=>({week:[...STARTER_IDS,null],dates:{}});
const isStarterRoutine = (id)=>STARTER_IDS.includes(id);
const dayIndex = (date)=>(date.getDay()+6)%7;
function withSchedule(state) {
 if(state.schedule)return state;
 const schedule=defaultSchedule();
 const existing=new Set(state.routines.map(r=>r.id));
 schedule.week=schedule.week.map(id=>existing.has(id)?id:null);
 return {...state,schedule};
}

function plannedRoutine(state, date) {
 const {week,dates}=state.schedule||defaultSchedule();
 const key=todayKey(date);
 const id=Object.hasOwn(dates,key)?dates[key]:week[dayIndex(date)];
 return id?state.routines.find(r=>r.id===id&&!r.archived)||null:null;
}
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MODES = {weighted:'Weight × reps',side:'Weight × reps per side',paired:'Weight per side × reps',body:'Bodyweight reps',bodySide:'Bodyweight reps per side',assisted:'Assistance × reps',timed:'Time in seconds'};
const COMPARISONS = [
 ['capybara','capybaras',55],['wombat','wombats',27],['emperor penguin','emperor penguins',30],['giant panda','giant pandas',100],['gorilla','gorillas',160],['grizzly bear','grizzly bears',270],['giraffe','giraffes',850],['hippo','hippos',1500],['white rhino','white rhinos',2300],['African elephant','African elephants',5000],
 ['koala','koalas',10],['echidna','echidnas',4],['Tasmanian devil','Tasmanian devils',8],['emu','emus',40],['red kangaroo','red kangaroos',65],['cassowary','cassowaries',52],['hairy-nosed wombat','hairy-nosed wombats',30],['saltwater crocodile','saltwater crocodiles',450],
 ['kettlebell','kettlebells',24],['bumper plate','bumper plates',20],['Olympic barbell','Olympic barbells',20],['bag of dog food','bags of dog food',15],['sack of potatoes','sacks of potatoes',25],['washing machine','washing machines',70],['fridge','fridges',90],['upright piano','upright pianos',220],['pool table','pool tables',350],['grand piano','grand pianos',450],
 ['BMX bike','BMX bikes',12],['shopping trolley','shopping trolleys',20],['go-kart','go-karts',145],['scooter','scooters',110],['touring motorcycle','touring motorcycles',360],['compact hatchback','compact hatchbacks',1150],['forklift','forklifts',3800],['city bus','city buses',12000],
 ['arcade cabinet','arcade cabinets',115],['pinball machine','pinball machines',130],['jukebox','jukeboxes',145],['CRT television','CRT televisions',45],['lunar rover','lunar rovers',210],['movie robot costume','movie robot costumes',32],['fictional neon mech','fictional neon mechs',7200],
 ['giant pumpkin','giant pumpkins',500],['wheel of cheese','wheels of cheese',38],['crate of mangoes','crates of mangoes',8],['barrel of syrup','barrels of syrup',260],['vending machine','vending machines',320],['garden gnome','garden gnomes',5],['concrete dinosaur','concrete dinosaurs',680],['pallet of bricks','pallets of bricks',1100]
];

const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const num = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const todayKey = (date = new Date()) => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const dateOf = (key) => new Date(key + 'T12:00:00');
const startWeek = (date) => {
 const d = new Date(date);
 d.setHours(0,0,0,0);
 d.setDate(d.getDate() - (d.getDay()+6)%7);
 return d;
};
const shiftDate = (date, days) => {
 const d = new Date(date);
 d.setDate(d.getDate()+days);
 return d;
};
function initial() {
 return withCatalog({
  version:1,
  exercises:[],
  routines:PLAN.map(([id,name,focus,slots])=>({id,name,focus,slots:slots.map(([exercise,sets,kind,replaces])=>({id:uid(),exercise,sets,kind:kind||'work',replaces:replaces||''}))})),
  sessions:[], cardio:[], health:[], draft:null, schedule:defaultSchedule(),
  settings:{rotation:'calendar',rest:90,minutes:60,theme:'dark',language:'en',targets:Object.fromEntries(REGIONS.map((region,i)=>[region,TARGETS[i]]))}
 });
}

const working = (entry) => entry.sets.filter(set=>set.done && !set.warm);
const isWeighted = (mode) => ['weighted','side','paired'].includes(mode);
function entryVolume(entry) {
 const mode = entry.exercise.mode;
 if(!isWeighted(mode)) return 0;
 return entry.sets.filter(set=>set.done).reduce((sum,set)=>sum+num(set.kg)*num(set.reps)*(mode==='side'||mode==='paired'?2:1),0);
}
const volume = (session) => session.entries.reduce((sum,entry)=>sum+entryVolume(entry),0);
const countSets = (session) => session.entries.reduce((sum,entry)=>sum+working(entry).length,0);
function nextRoutine(state, date = new Date()) {
 const planned=plannedRoutine(state,date);
 const schedule=state.schedule||defaultSchedule();
 if(!planned||state.settings.rotation!=='cycle'||Object.hasOwn(schedule.dates,todayKey(date)))return planned;
 const available=new Set(state.routines.filter(r=>!r.archived).map(r=>r.id));
 const sequence=[...new Set(schedule.week.filter(id=>available.has(id)))];
 if(!sequence.length)return planned;
 const last=state.sessions.filter(s=>sequence.includes(s.routine)&&s.date<=todayKey(date)).sort((a,b)=>b.ended-a.ended)[0];
 const next=sequence[(sequence.indexOf(last?.routine)+1)%sequence.length];
 return state.routines.find(r=>r.id===next)||planned;
}
function history(state, exercise, routine, exclude='') {
 return state.sessions.filter(s=>s.id!==exclude && (!routine||s.routine===routine))
  .sort((a,b)=>b.ended-a.ended)
  .flatMap(session=>session.entries.filter(e=>e.exercise.id===exercise && working(e).length).map(entry=>({session,entry})));
}
/* A lighter week is a rest, so it says nothing about the next weight. */
const planHistory = (state, id) => {
 const all=history(state,id), full=all.filter(h=>!h.session.light);
 return full.length?full:all;
};
function progression(state, exercise, planned, translate=(text,...values)=>text.replace(/\{(\d+)\}/g,(_,i)=>values[i]), format=String) {
 const source = planHistory(state,exercise.id)[0];
 if(!source) return {title:translate('Set a baseline'),detail:translate('Choose a comfortable starting point and log your working sets.')};
 const sets = working(source.entry);
 const effective = sets.slice(0,planned);
 const weight = num(effective[0].kg);
 const isSame = effective.every(s=>num(s.kg)===weight);
 const evidence = effective.map(s=> s.reps+' '+(exercise.mode==='timed'?translate('sec'):translate('reps'))+(s.failed?translate(' · failed'):s.rir!==''&&s.rir!=null?' · '+s.rir+' RIR':'')).join(' / ');
 const label = isStarterRoutine(source.session.routine)?source.session.routine:source.session.routine==='Free'?translate('Freestyle'):source.session.name;
 const from = label+' · '+source.session.date+' · '+evidence;
 const strain = sets.some(s=>s.failed || String(s.rir)==='0');
 if(strain) return {title:translate('Hold steady'),detail:translate('A set reached failure or zero reps in reserve.'),from,weight};
 if(!isSame && (isWeighted(exercise.mode)||exercise.mode==='assisted')) return {title:translate('Repeat your set loads'),detail:translate('Your last session used several loads. Compare sets individually before increasing.'),from};
 const reached = effective.length>=planned && effective.every(s=>num(s.reps)>=exercise.max);
 // The last set is the hardest one, so its rating decides. Earlier ratings may be missing but not lower.
 const rated = s=>s.rir!==''&&s.rir!=null;
 const reserve = effective.length>0&&rated(effective.at(-1)) && effective.every(s=>!rated(s)||num(s.rir)>=1);
 if(reached && reserve && exercise.step>0 && (isWeighted(exercise.mode)||exercise.mode==='assisted')){
  const proposed = +(weight+(exercise.mode==='assisted'?-exercise.step:exercise.step)).toFixed(3);
  if(proposed>=0 && proposed!==weight) return {title:exercise.mode==='assisted'?translate('Use less assistance'):translate('Increase the weight'),detail:translate('{0} → {1} kg. Aim for {2}–{3} reps.',format(weight),format(proposed),exercise.min,exercise.max),from,weight:proposed,increase:true};
 }
 if(reached){
  const detail = !reserve?translate('Log at least one rep in reserve on your last set to confirm the next increase.'):translate('You reached the top of your range. Repeat it, or adjust the target in the exercise library.');
  return {title:translate('Confirm the top of your range'),detail,from,weight};
 }
 return {title:exercise.mode==='timed'?translate('Build time'):translate('Build reps'),detail:translate('Keep the same setup. Aim to add {0} where you have room.',exercise.mode==='timed'?translate('a few seconds'):translate('one clean rep')),from,weight};
}
function entryFor(state, exercise, slot, light=false) {
 const last = planHistory(state,exercise.id)[0]?.entry;
 const previous = last ? working(last) : [];
 const sets = Array.from({length:slot.sets},(_,i)=>{
  const prior = previous[i] || previous.at(-1);
  return {id:uid(),kg:prior?.kg??'',reps:prior?.reps??exercise.min,rir:'',failed:false,done:false,warm:slot.kind==='warmup'};
 });
 // An increase that was earned last time is filled in, and the old weight is kept for one tap back.
 const plan = !light && last && slot.kind!=='warmup' && state.settings.autoIncrease!==false ? progression(state,exercise,Math.max(1,slot.sets)) : null;
 const raised = plan?.increase ? {raisedFrom:num(previous[0]?.kg)} : {};
 if(plan?.increase) for(const set of sets){ set.kg=plan.weight; set.reps=exercise.min; }
 return {id:uid(),slotId:slot.id,exercise:{...exercise,secondary:[...exercise.secondary]},sets,note:last?.note||exercise.note||'',kind:slot.kind,...(slot.superset?{superset:slot.superset}:{}),...raised};
}
/* A short session keeps the first four exercises at two sets each. */
function createSession(state, routine, short=false) {
 // During a lighter week the weights stay and the sets are halved.
 const light=!!state.settings.lightUntil&&todayKey()<=state.settings.lightUntil;
 return {id:uid(),routine:routine?.id||'Free',name:routine?.name||'Freestyle',customTitle:routine?.customTitle||false,date:todayKey(),started:Date.now(),ended:null,before:null,after:null,note:'',
  ...(short?{short:true}:{}),...(light?{light:true}:{}),
  entries:(routine?.slots||[]).filter(slot=>slot.kind==='work').slice(0,short?4:undefined).map(slot=>short?{...slot,sets:Math.min(2,slot.sets)}:slot).map(slot=>light?{...slot,sets:Math.ceil(slot.sets/2)}:slot).flatMap(slot=>{
   const ex=state.exercises.find(x=>x.id===slot.exercise);
   return ex?[entryFor(state,ex,slot,light)]:[];
  })};
}
function regions(sessions, displayName=(exercise)=>exercise.name) {
 const result = Object.fromEntries(REGIONS.map(r=>[r,{direct:0,secondary:0,effort:0,effortCount:0,byExercise:Object.create(null)}]));
 for(const session of sessions) for(const entry of session.entries) for(const set of working(entry)){
  const name=displayName(entry.exercise);
  const effort = set.failed?5:set.rir!==''&&set.rir!=null?5-Math.min(4,num(set.rir)):null;
  const contribute = (region, main) => {
   if(!result[region]) return;
   const item=result[region];
   item[main?'direct':'secondary']++;
   item.byExercise[name]=(item.byExercise[name]||0)+1;
   if(effort!==null&&main){item.effort+=effort;item.effortCount++;}
  };
  contribute(entry.exercise.primary,true);
  for(const region of entry.exercise.secondary) if(region!==entry.exercise.primary) contribute(region,false);
 }
 return result;
}
function compare(kg, seed=0) {
 if(!(kg>0)) return null;
 const candidates = COMPARISONS.filter(([, ,mass])=>kg/mass>=0.35&&kg/mass<=35);
 const pool = candidates.length?candidates:[kg<COMPARISONS[16][2]?COMPARISONS.reduce((a,b)=>a[2]<b[2]?a:b):COMPARISONS[35]];
 const [name,plural,mass] = pool[((seed%pool.length)+pool.length)%pool.length];
 const amount=kg/mass;
 const label=amount>=2?Math.round(amount).toLocaleString():amount>=0.45&&amount<=0.55?'half':amount>=0.95&&amount<=1.05?'one':amount.toFixed(1);
 return {name,amount,label:label==='half'?'half '+(/^[aeiou]/i.test(name)?'an ':'a ')+name:label+' '+(label==='one'?name:plural),mass,another:pool.length>1};
}
function best(entry) {
 const sets = working(entry);
 const mode = entry.exercise.mode;
 const hasLoad = isWeighted(mode)||mode==='assisted';
 return sets.reduce((result,s)=>{
  const kg=num(s.kg), reps=num(s.reps);
  const score=mode==='assisted'?-kg:hasLoad?kg:reps;
  return !result||score>result.score||(score===result.score&&reps>result.reps)?{score,kg,reps}:result;
 },null);
}
function records(state,session,translate=(text)=>text,displayName=(exercise)=>exercise.name,format=String) {
 const out=[];
 const ids=[...new Set(session.entries.map(e=>e.exercise.id))];
 for(const id of ids){
  const current=session.entries.filter(e=>e.exercise.id===id);
  const exercise=current[0].exercise;
  const old=history(state,id,null,session.id).filter(p=>p.session.ended<session.ended);
  const prior=old.flatMap(p=>working(p.entry));
  const now=current.flatMap(working);
  if(!prior.length||!now.length)continue;
  const mode=exercise.mode;
  const name=displayName(exercise);
  if(!isWeighted(mode)&&mode!=='assisted'){
   const high=Math.max(...now.map(t=>num(t.reps)));
   if(high>Math.max(...prior.map(t=>num(t.reps)))){
    out.push({name,detail:(mode==='timed'?translate('Time record · '):translate('Rep record · '))+high+(mode==='timed'?' '+translate('sec'):' '+translate('reps'))});
   }
   continue;
  }
  const loadRank=(t)=>num(t.kg)*(mode==='assisted'?-1:1);
  const high=now.reduce((a,b)=>loadRank(b)>loadRank(a)||loadRank(b)===loadRank(a)&&num(b.reps)>num(a.reps)?b:a);
  if(loadRank(high)>Math.max(...prior.map(loadRank))){
   out.push({name,detail:(mode==='assisted'?translate('Assistance record · '):translate('Load record · '))+format(high.kg)+' kg × '+high.reps});
  }
  const byLoad=new Map();
  for(const set of now){
   const load=num(set.kg);
   byLoad.set(load,Math.max(byLoad.get(load)||0,num(set.reps)));
  }
  for(const [load,reps] of byLoad){
   const peers=prior.filter(s=>num(s.kg)===load);
   if(peers.length&&reps>Math.max(...peers.map(s=>num(s.reps)))){
    out.push({name,detail:translate('Rep record · ')+format(load)+' kg × '+reps});
   }
  }
 }
 return out;
}
/* Epley. Studies find rep-based estimates hold up to about 10 reps to failure, so there is none beyond that. */
function e1rm(kg, reps, rir='') {
 const w=num(kg), r=num(reps)+(rir===''||rir==null?0:num(rir));
 if(!(w>0)||!(num(reps)>=1)||r>10) return null;
 return r===1?w:+(w*(1+r/30)).toFixed(1);
}
function countAllRecords(state) {
 let total=0;
 const bestLoad=new Map(), bestReps=new Map();
 for(const s of [...state.sessions].sort((a,b)=>a.ended-b.ended)){
  for(const e of s.entries){
   const sets=working(e);
   if(!sets.length) continue;
   const id=e.exercise.id, mode=e.exercise.mode;
   if(!isWeighted(mode)&&mode!=='assisted'){
    const high=Math.max(...sets.map(t=>num(t.reps)));
    if(bestReps.has(id)&&high>bestReps.get(id)) total++;
    bestReps.set(id,Math.max(bestReps.get(id)||0,high));
   }else{
    const rank=(t)=>num(t.kg)*(mode==='assisted'?-1:1);
    const high=Math.max(...sets.map(rank));
    if(bestLoad.has(id)&&high>bestLoad.get(id)) total++;
    if(!bestLoad.has(id)||high>bestLoad.get(id)) bestLoad.set(id,high);
    const map=bestReps.get(id)||new Map();
    for(const t of sets){
     const k=num(t.kg), r=num(t.reps);
     if(map.has(k)&&r>map.get(k)) total++;
     if(!map.has(k)||r>map.get(k)) map.set(k,r);
    }
    bestReps.set(id,map);
   }
  }
 }
 return total;
}
const Reactor = {withSchedule,isStarterRoutine,dayIndex,plannedRoutine,preset,isPresetName,withCatalog,gymImages,REGIONS,TARGETS,DAYS,MODES,uid,num,todayKey,dateOf,startWeek,shiftDate,initial,working,isWeighted,entryVolume,volume,countSets,nextRoutine,history,planHistory,progression,entryFor,createSession,regions,compare,best,records,e1rm,countAllRecords};
if(typeof module!=='undefined') module.exports=Reactor;
