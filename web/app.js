'use strict';
const R=Reactor;
const STORAGE='rep-reactor-v1';
const THEMES=['system','light','dark'];
const LANGUAGES=['en','pt-BR'];
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
let nativeNight=window.NativeReactor?.systemDark?.();
let appliedAppearance;
function applyAppearance(){
 const mode=db.settings.theme||'system';
 const dark=mode==='system'?(nativeNight??systemTheme.matches):mode==='dark';
 const key=dark+'|'+(db.settings.language||'en');
 if(key===appliedAppearance)return;
 appliedAppearance=key;
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=dark?'#100c16':'#f7f8fc';
 setLanguage(db.settings.language);
 window.NativeReactor?.setAppearance?.(dark,language);
}
systemTheme.addEventListener('change',applyAppearance);
window.onNativeSystemTheme=(dark)=>{nativeNight=dark;applyAppearance();};

const $=(id)=>document.getElementById(id);
const haptic=(kind='tap')=>{try{window.NativeReactor?.haptic?.(kind);}catch{}};
const esc=(value)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const fmt=(value)=>new Intl.NumberFormat(locale(),{maximumFractionDigits:2}).format(value);
const dayLabel=(key,options={month:'short',day:'numeric'})=>R.dateOf(key).toLocaleDateString(locale(),options);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const kindLabel={work:'Working',optional:'Optional',warmup:'Warm-up',swap:'Substitute'};
const tabs=[['today','Today','home'],['train','Train','dumbbell'],['calendar','Calendar','calendar'],['insights','Progress','chart'],['recovery','Recovery','heart'],['history','History','history']];
const read=()=>{try{const data=JSON.parse(localStorage.getItem(STORAGE));return data?.version===1&&Array.isArray(data.exercises)?R.withSchedule(R.withCatalog(data)):R.initial();}catch{return R.initial();}};
let db=read();
let archivedRows=null;
if(window.NativeReactor?.historyData){
 const raw=NativeReactor.historyData();
 try{if(raw){db.health=JSON.parse(raw);archivedRows=db.health;}}
 catch{archivedRows=db.health;setTimeout(()=>toast(bilingual('Could not load health archive.','Falha ao abrir o histórico de saúde.')),500);}
}
let ui={page:'today',routine:'',detail:'',week:0,region:'Chest',chartExercise:'',chartRoutine:'all',chartMetric:'best',period:'all',timelineLimit:40,comparison:0,calendarDay:'',calendarMonth:'',editSession:null};
let toastTimeout=0;
let previewReturn=null;
let healthState={available:false,permissions:[]};
let dragSlot=null;
let dragPointer=null;
const kindName=(kind)=>tr(kindLabel[kind]);
const kindOptions=()=>Object.keys(kindLabel).map(key=>[key,kindName(key)]);
function portugueseName(exercise){
 if(!R.isPresetName(exercise))return exercise.name;
 return R.preset(exercise.id)?.portuguese||PT_BR[exercise.name]||exercise.name;
}
const exerciseName=(exercise)=>exercise&&(language==='pt-BR'?portugueseName(exercise):exercise.name);
const equipmentFor=(exercise)=>R.preset(exercise.id)?.equipment||'other';
const EQUIPMENT_LABELS={
 machine:'Machine', cable:'Cable', barbell:'Barbell', dumbbell:'Dumbbells',
 kettlebell:'Kettlebell', bodyweight:'Bodyweight', band:'Resistance band', other:'Other equipment'
};
const exerciseInfo=(exercise)=>{
 const equipment=R.preset(exercise.id)?.equipment;
 return [tr(exercise.primary),equipment&&tr(EQUIPMENT_LABELS[equipment]),tr(R.MODES[exercise.mode])].filter(Boolean).join(' · ');
};
const exerciseSort=(a,b)=>exerciseName(a).localeCompare(exerciseName(b),locale());
const searchKey=(text)=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
function matchesExercise(exercise, query){
 const muscles=[exercise.primary,...exercise.secondary];
 const equipment=EQUIPMENT_LABELS[equipmentFor(exercise)];
 const names=[exercise.name,portugueseName(exercise),equipment,PT_BR[equipment],...muscles,...muscles.map(r=>PT_BR[r])];
 const haystack=searchKey(names.join(' '));
 return searchKey(query.trim()).split(/\s+/).every(word=>haystack.includes(word));
}
const EXERCISE_CATEGORIES=[
 ['chest','Chest',['Chest']],
 ['back','Back muscles',['Lats','Upper back','Lower back','Traps']],
 ['shoulders','Shoulders',['Shoulders']],
 ['arms','Arms',['Biceps','Triceps','Forearms']],
 ['legs','Legs and glutes',['Quads','Hamstrings','Glutes','Adductors','Abductors','Calves']],
 ['core','Core',['Abs','Obliques']]
];
const categoriesByMuscle=new Map(EXERCISE_CATEGORIES.flatMap(group=>group[2].map(muscle=>[muscle,group])));
const PAGE_SIZE=30;
const newCatalogView=()=>({query:'',muscle:'',equipment:'',limit:PAGE_SIZE,multiple:false,selected:[]});
const catalogViews={library:newCatalogView(),picker:newCatalogView()};
const routine=(id)=>db.routines.find(item=>item.id===id);
const ex=(id)=>db.exercises.find(item=>item.id===id);
const session=(id)=>db.sessions.find(item=>item.id===id);
const active=()=>ui.editSession||db.draft;
const entry=(id)=>active()?.entries.find(item=>item.id===id);
const keyOfButton=(act,id)=>' data-act="'+esc(act)+'"'+(id==null?'':' data-id="'+esc(id)+'"');
const button=(label,act,id,ico='',style='')=>'<button type="button" class="btn '+style+'"'+keyOfButton(act,id)+'>'+ (ico?icon(ico):'')+esc(label)+'</button>';
const iconButton=(label,ico,act,id,small=false)=>'<button type="button" class="icon-btn'+(small?' small':'')+'" title="'+esc(label)+'" aria-label="'+esc(label)+'"'+keyOfButton(act,id)+'>'+icon(ico)+'</button>';
const chip=(label,act,id,on=false)=>'<button type="button" class="chip '+(on?'on':'')+'" aria-pressed="'+on+'"'+keyOfButton(act,id)+'>'+esc(label)+'</button>';
const section=(title,action='')=>'<div class="section-head"><h2>'+esc(title)+'</h2>'+action+'</div>';
const heading=(label,title,description='')=>'<div class="page-heading"><span class="over">'+esc(label)+'</span><h1>'+esc(title)+'</h1>'+(description?'<p class="muted">'+esc(description)+'</p>':'')+'</div>';
const field=(label,html)=>'<label class="field">'+esc(label)+html.replace(/<(input|select|textarea)\b/,'<$1 aria-label="'+esc(label)+'"')+'</label>';
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(label)+'</option>';
const options=(data,selected)=>data.map(([value,label])=>option(value,label,selected)).join('');
const number=(name,value,min,max,step=1,required=false)=>'<input type="number" name="'+name+'" value="'+esc(value)+'" min="'+min+'" max="'+max+'" step="'+step+'" '+(required?'required ':'')+'inputmode="'+(step===1?'numeric':'decimal')+'">';
const select=(name,items,value,extra='')=>'<select name="'+name+'" '+extra+'>'+options(items,value)+'</select>';
const input=(name,value,placeholder='',required=false)=>'<input name="'+name+'" value="'+esc(value)+'" maxlength="95" placeholder="'+esc(placeholder)+'" '+(required?'required':'')+'>';
const notes=(name,value,placeholder)=>'<textarea name="'+name+'" maxlength="2000" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea>';
const empty=(ico,title,detail,cta='')=>'<div class="card empty"><span class="tile-icon">'+icon(ico)+'</span><h3>'+esc(title)+'</h3><p class="muted">'+esc(detail)+'</p>'+cta+'</div>';
const metric=(ico,label,value)=>'<div class="metric">'+icon(ico)+'<strong>'+esc(value)+'</strong><small>'+esc(label)+'</small></div>';
const tile=(ico,title,detail,act,id,tone='')=>'<button type="button" class="row-btn"'+keyOfButton(act,id)+'><span class="row nowrap grow"><span class="tile-icon '+tone+'">'+icon(ico)+'</span><span class="grow"><strong>'+esc(title)+'</strong><br><small>'+esc(detail)+'</small></span></span>'+icon('chevron')+'</button>';
function appearancePanel(){
 return '<div class="card stack"><h3>'+tr('Appearance')+'</h3><div class="form-grid">'+
 field(tr('Theme'),select('theme',[['system',tr('Follow system')],['light',tr('Light')],['dark',tr('Dark')]],db.settings.theme||'dark','data-appearance="theme"'))+
 field(tr('Language'),select('language',[['en','English'],['pt-BR','Português (Brasil)']],db.settings.language||'en','data-appearance="language"'))+
 '</div></div>';
}

function changeAppearance(field){
 const key=field.dataset.appearance;
 const allowed=key==='theme'?THEMES:LANGUAGES;
 if(!allowed.includes(field.value))return;
 const previous=db.settings[key];
 db.settings[key]=field.value;
 if(!save())db.settings[key]=previous;
 render();
 document.querySelector('[data-appearance="'+key+'"]')?.focus({preventScroll:true});
}

function demoId(exercise){
 const id=exercise.demo??exercise.id;
 return Object.hasOwn(EXERCISE_IMAGES,id)?id:null;
}

function exerciseThumb(exercise,index,scope='library|'+exercise.id){
 const id=demoId(exercise);
 const label=esc(tr('View demonstration for {0}',exerciseName(exercise)));
 return '<button class="exercise-thumb" type="button" aria-label="'+label+'"'+keyOfButton('demonstration',scope)+'>'+
 (id?'<img alt="" width="61" height="56" decoding="async" loading="lazy" src="exercises/'+id+'-thumb.jpg"><span class="photo-badge">'+icon('photo')+'</span>':icon('dumbbell'))+
 (index?'<span class="set-badge">'+index+'</span>':'')+'</button>';
}

function exerciseRow(exercise,detail,act,id,selected){
 const selection=selected===undefined?'':' aria-pressed="'+selected+'"';
 return '<div class="exercise-row">'+exerciseThumb(exercise)+ '<button type="button" class="row-btn'+(selected?' is-picked':'')+'"'+keyOfButton(act,id)+selection+
 '><span class="grow"><strong>'+esc(exerciseName(exercise))+'</strong><br><small>'+esc(detail)+'</small></span>'+
 icon(selected===undefined?'chevron':selected?'check':'plus')+'</button></div>';
}

function photoField(exercise){
 const choices=Object.keys(EXERCISE_IMAGES).map(id=>[id,exerciseName(ex(id))||tr(EXERCISE_IMAGES[id][2])]);
 choices.sort((a,b)=>a[1].localeCompare(b[1],locale()));
 return field(tr('Photo reference'),select('demo',[['default',tr('Use exercise default')],['none',tr('No photo reference')],...choices],exercise.demo||'default'));
}

function showDemonstration(exercise){
 const id=demoId(exercise);
 if(!id){modal(exerciseName(exercise),empty('photo',tr('No photo reference'),tr('No demonstration is linked to this exercise.')));return;}
 const [count,variant,name]=EXERCISE_IMAGES[id];
 const portuguese=portugueseName(exercise);
 const alternate=language==='pt-BR'?exercise.name:portuguese;
 const bilingual=portuguese!==exercise.name;
 const referenceName=language==='pt-BR'?(R.preset(id)?.portuguese||tr(name)):name;
 const related=variant||id!==exercise.id;
 const frames=Array.from({length:count},(_,index)=>{
  const label=tr('Photo {0} of {1}',index+1,count);
  return '<figure><div class="photo-stage"><img src="exercises/'+id+'-'+index+'.jpg" alt="'+esc(referenceName+' · '+label)+'" decoding="async"></div>'+
   (count>1?'<figcaption>'+esc(label)+'</figcaption>':'')+'</figure>';
 }).join('');
 modal(exerciseName(exercise),
 (bilingual?'<p class="muted">'+esc((language==='pt-BR'?'English':'Português (Brasil)')+' · '+alternate)+'</p>':'')+
 '<div class="exercise-frames">'+frames+'</div>'+
 (related?'<div class="card flat tight"><h3>'+tr('Reference variation')+'</h3><small>'+esc(referenceName)+'</small>'+
 '<p class="muted">'+tr('The photo illustrates a related movement. The machine or setup may differ from yours.')+'</p></div>':'')+
 '<small class="demo-credit">'+tr(id==='bird'?'Bird dog photo by PTPioneer · CC BY 2.0.':'Exercise DB photos · The Unlicense.')+'</small>');
}

const CREDIT_LINKS={
 dataset:'https://github.com/yuhonas/free-exercise-db',
 'bird-author':'https://www.ptpioneer.com/',
 'bird-photo':'https://commons.wikimedia.org/wiki/File:Bird_dog_exercise.jpg',
 'bird-license':'https://creativecommons.org/licenses/by/2.0/'
};

function showImageCredits(){
 modal(tr('Image credits'),'<div class="stack"><p class="muted">'+tr('Credits for resized demonstration photos and their licenses.')+'</p>'+
 '<div class="card flat tight"><h3>Free Exercise DB</h3><small>The Unlicense</small>'+button('Free Exercise DB','credit-link','dataset','','ghost')+'</div>'+
 '<div class="card flat tight"><h3>PTPioneer</h3><small>'+tr('Bird dog photo by PTPioneer · CC BY 2.0.')+'</small><div class="row">'+
 button('PTPioneer','credit-link','bird-author','','ghost')+button('Wikimedia Commons','credit-link','bird-photo','','ghost')+
 button('CC BY 2.0','credit-link','bird-license','','ghost')+'</div></div></div>');
}

function save(){
 try{
  const native=window.NativeReactor?.storeHistory;
  if(native&&archivedRows!==db.health){
   if(!NativeReactor.storeHistory(JSON.stringify(db.health)))throw new Error('Archive');
   archivedRows=db.health;
  }
  localStorage.setItem(STORAGE,JSON.stringify(native?{...db,health:[]}:db));syncWatch();syncAlerts();updateWidget();return true;}
 catch{toast(tr("Device storage is full. Make a backup before making more changes."));return false;}
}
function toast(message){
 const item=$('toast');
 item.textContent=message;item.classList.add('show');clearTimeout(toastTimeout);
 toastTimeout=setTimeout(()=>item.classList.remove('show'),3000);
}
const navStack=[];
function tabIndex(page){
 const t={reviews:'insights',routine:'train',library:'train',work:'train',report:'history',settings:'today'}[page]||page;
 return tabs.findIndex(x=>x[0]===t);
}
function screen(page, keep=false, fromBack=false){
 if(ui.page!=='work' || page!=='work')ui.editSession=null;
 const prev=ui.page;
 if(!fromBack&&prev&&prev!==page){
  if(navStack[navStack.length-1]!==prev)navStack.push(prev);
  if(navStack.length>20)navStack.shift();
 }
 const oldIdx=tabIndex(prev),newIdx=tabIndex(page);
 ui.slide=oldIdx>=0&&newIdx>=0&&oldIdx!==newIdx?(newIdx>oldIdx?'left':'right'):'';
 ui.page=page;
 render();
 if(!keep)$('main').scrollTop=0;
}
function modal(title,content){
 const dialog=$('dialog');
 dialog.innerHTML='<div class="modal"><div class="between"><h2>'+esc(title)+'</h2>'+iconButton(tr("Close"),'x','close',null,true)+'</div>'+content+'</div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function close(){
 if(previewReturn){
  const back=previewReturn;
  previewReturn=null;
  picker(back.scope,back.id,back.view);
  $('picker-filter')?.focus();
  return;
 }
 if($('dialog').open)$('dialog').close();
}
function form(action,body,label=tr("Save"),extra=''){
 return '<form data-form="'+action+'" '+extra+' class="stack">'+body+'<button class="btn primary full" type="submit">'+icon('check')+esc(label)+'</button></form>';
}
function confirmAction(title,detail,act,id,label){
 modal(title,'<p class="muted">'+esc(detail)+'</p><div class="row">'+button(tr("Cancel"),'close',null,'','tonal')+button(label,act,id,'','warn')+'</div>');
}
function showReport(id){ui.detail=id;ui.comparison=0;screen('report');}
let shareState={sessionId:'',photo:null,square:false,showAnimal:true,dim:0.58};
function shareCardOptions(s){
 const kg=R.volume(s);
 const dailySeed=[...String(s.date||'')].reduce((a,c)=>a*31+c.charCodeAt(0),7);
 const comparison=R.compare(kg,dailySeed);
 const records=R.records(db,s,tr,exerciseName,fmt);
 const minutes=Math.max(0,Math.floor((s.ended-s.started)/60000));
 const duration=minutes?minutes+' min':'<1 min';
 const cal=estimateSessionCalories(s);
 const topRegions=Object.entries(R.regions([s],exerciseName)).filter(([,r])=>r.direct>0).sort((a,b)=>b[1].direct-a[1].direct).slice(0,3).map(([k])=>tr(k));
 return {
  photo:shareState.photo,square:shareState.square,showAnimal:shareState.showAnimal,dim:shareState.dim,
  dateText:dayLabel(s.date,{weekday:'short',month:'short',day:'numeric'}),
  title:sessionLabel(s),
  animalName:comparison?.name||'',
  loadText:fmt(kg)+' kg',
  loadSub:tr('Total logged load'),
  comparisonText:comparison?tr('About')+' '+comparisonLabel(comparison):'',
  stats:[
   {value:String(R.countSets(s)),label:tr('Working sets'),color:'#72e7ec'},
   {value:duration,label:tr('Duration'),color:'#fbf3ff'},
   {value:'~'+fmt(cal.totalKcal),label:'kcal',color:'#ff77d6'},
   {value:records.length?'🏆 '+records.length:String(s.entries.filter(e=>e.sets.some(t=>t.done)).length),label:records.length?tr('New records'):bilingual('Exercises','Exercícios'),color:'#92f2c3'}
  ],
  footerLeft:topRegions.join(' · '),
  footerRight:'Rep Reactor'
 };
}
function renderSharePreview(){
 const canvas=$('share-canvas'),s=session(shareState.sessionId);
 if(canvas&&s)drawShareCard(canvas,shareCardOptions(s));
}
function openShareDialog(id){
 const s=session(id);
 if(!s)return;
 shareState.sessionId=id;
 modal(bilingual('Share workout','Compartilhar treino'),'<div class="stack">'+
  '<canvas id="share-canvas" class="share-canvas"></canvas>'+
  '<div class="row">'+
   button(shareState.photo?bilingual('Change photo','Trocar foto'):bilingual('Add your photo','Adicionar foto'),'share-photo',null,'photo','tonal')+
   (shareState.photo?button(bilingual('Remove photo','Remover foto'),'share-photo-clear',null,'x','ghost'):'')+
   button(shareState.square?'4:5':'1:1','share-format',null,'focus','ghost')+
  '</div>'+
  (shareState.photo?field(bilingual('Photo dim','Escurecer foto'),'<input type="range" id="share-dim" min="0.2" max="0.85" step="0.05" value="'+shareState.dim+'">'):'')+
  '<label class="check-line"><input type="checkbox" id="share-animal" '+(shareState.showAnimal?'checked':'')+'> '+bilingual('Show animal comparison','Mostrar comparação animal')+'</label>'+
  '<div class="row">'+button(bilingual('Share','Compartilhar'),'share-send',null,'share','primary grow')+button(bilingual('Save PNG','Salvar PNG'),'share-save',null,'download','tonal')+'</div>'+
 '</div>');
 requestAnimationFrame(renderSharePreview);
}
function render(){
 applyAppearance();
 syncWatch();
 $('nav').setAttribute('aria-label',tr('Main navigation'));
 const activeTab={reviews:'insights',routine:'train',library:'train',work:'train',report:'history',settings:'today'}[ui.page]||ui.page;
 const back={reviews:'insights',routine:'train',library:'train',report:'history',settings:'today',work:ui.editSession?'report':'train'}[ui.page];
 const right=ui.page==='work'&&active()?button(ui.editSession?tr("Save"):tr("Finish"),ui.editSession?'commit-edit':'finish',null,'check','tonal'):iconButton(tr("Settings"),'gear','nav','settings');
 $('header').innerHTML='<div class="brand"><span class="brand-mark">'+icon('bolt')+'</span><span>Rep <em>Reactor</em></span></div><div class="top-actions">'+(back?iconButton(tr('Back'),'back','nav',back):'')+right+'</div>';
 $('nav').innerHTML=tabs.map(([id,label,ico])=>'<button type="button" class="'+(id===activeTab?'on':'')+'" '+(id===activeTab?'aria-current="page"':'')+keyOfButton('nav',id)+'><span>'+icon(ico)+'</span>'+esc(tr(label))+'</button>').join('');
 const renderer={reviews:reviews,today:today,train:train,routine:routinePage,work:work,calendar:calendar,insights:insights,recovery:recovery,history:historyPage,report:report,settings:settings,library:library}[ui.page]||today;
 const main=$('main');
 main.dataset.page=ui.page;
 main.classList.toggle('focused',ui.page==='work'&&!!active()?.entries.some(e=>e.id===active().focusId));
 main.classList.toggle('steady',ui.page==='work'&&!!active()?.before&&active().before<=3);
 main.classList.remove('slide-left','slide-right');
 if(ui.slide){void main.offsetWidth;main.classList.add('slide-'+ui.slide);ui.slide='';}
 main.innerHTML=renderer();
 updateClock();
}
function weekSessions(offset=0){
 const start=R.startWeek(new Date());
 start.setDate(start.getDate()+offset*7);
 const from=R.todayKey(start), to=R.todayKey(R.shiftDate(start,6));
 return {start,from,to,list:db.sessions.filter(item=>item.date>=from&&item.date<=to)};
}
function motivationCard(){
 const {start,list}=weekSessions();
 const plans=plannedWeek(start).filter(p=>p.routine).length;
 const goal=Math.max(1,plans||4);
 const done=list.length;
 const totalSessions=db.sessions.length;
 const totalKg=db.sessions.reduce((sum,s)=>sum+R.volume(s),0);
 const totalPrs=R.countAllRecords(db);
 let streak=0;
 for(let w=0;w<26;w++){
  if(weekSessions(-w).list.length>0)streak++;
  else if(w>0)break;
 }
 const xp=totalSessions*50+totalPrs*25+Math.floor(totalKg/1000)*10;
 const level=Math.floor(xp/250)+1;
 const levelPct=Math.round((xp%250)/2.5);
 const ranks=[[1,bilingual('Rookie','Iniciante')],[3,bilingual('Iron Builder','Construtor')],[6,bilingual('Reactor Core','Núcleo Ativo')],[10,bilingual('Heavy Lifter','Pesado')],[15,bilingual('Titan','Titã')],[25,bilingual('Apex Legend','Lenda Ápice')]];
 const rankName=[...ranks].reverse().find(([min])=>level>=min)?.[1]||ranks[0][1];
 const milestones=[
  [totalSessions>=1,bilingual('First Lift','1º Treino'),'good',totalSessions+'/1'],
  [totalSessions>=10,bilingual('10 Workouts','10 Treinos'),'cyan',totalSessions+'/10'],
  [totalSessions>=25,bilingual('25 Club','Clube 25'),'pink',totalSessions+'/25'],
  [totalSessions>=50,bilingual('50 Veteran','Veterano 50'),'good',totalSessions+'/50'],
  [totalKg>=10000,bilingual('10t Lifted','10t Movidas'),'cyan',fmt(Math.round(totalKg/1000))+'/10t'],
  [totalKg>=50000,bilingual('50t Titan','Titã 50t'),'pink',fmt(Math.round(totalKg/1000))+'/50t'],
  [totalKg>=100000,bilingual('100t Legend','Lenda 100t'),'good',fmt(Math.round(totalKg/1000))+'/100t'],
  [totalPrs>=3,bilingual(totalPrs+' PRs',totalPrs+' Recordes'),'pink',totalPrs+'/3 PRs'],
  [streak>=3,bilingual(streak+'w Streak',streak+' sem. seguidas'),'good',streak+'/3w']
 ];
 const unlocked=milestones.filter(m=>m[0]);
 const nextTwo=milestones.filter(m=>!m[0]).slice(0,2);
 const msg=done>=goal?bilingual('Weekly goal smashed! Keep the momentum going.','Meta semanal batida! Continue nesse ritmo.')
  :bilingual((goal-done)+' more workout'+(goal-done===1?'':'s')+' to hit your weekly goal.','Falta'+(goal-done===1?' ':'m ')+(goal-done)+' treino'+(goal-done===1?'':'s')+' para bater sua meta semanal.');
 return '<div class="card stack motivation-card"><div class="between"><h3>'+icon('trophy')+' '+bilingual('Goals & Trophies','Metas e Troféus')+'</h3>'+
  (streak?'<span class="tag good">🔥 '+streak+'w</span>':'')+'</div>'+
  '<div class="rank-bar"><div class="between"><small><strong>'+bilingual('Lv. ','Nv. ')+level+' · '+esc(rankName)+'</strong></small><small class="mono">'+fmt(xp)+' XP</small></div><progress max="100" value="'+levelPct+'"></progress></div>'+
  '<div class="tight"><div class="between"><small>'+bilingual('Weekly goal','Meta semanal')+'</small><strong>'+done+' / '+goal+'</strong></div>'+
  '<progress max="'+goal+'" value="'+Math.min(done,goal)+'"></progress><small>'+esc(msg)+'</small></div>'+
  '<div class="trophy-row">'+
  unlocked.map(([,label,tone])=>'<span class="trophy-pill '+tone+'">'+icon('trophy')+' '+esc(label)+'</span>').join('')+
  nextTwo.map(([,label,,prog])=>'<span class="trophy-pill locked">'+icon('trophy')+' '+esc(label)+' · '+esc(prog)+'</span>').join('')+
  '</div></div>';
}
function today(){
 const now=new Date();
 const next=R.nextRoutine(db,now);
 const {start,list}=weekSessions();
 const date=R.todayKey(now);
 const existing=list.filter(s=>s.date===date).sort((a,b)=>b.ended-a.ended)[0];
 const doneSets=list.reduce((total,s)=>total+R.countSets(s),0);
 const kg=list.reduce((total,s)=>total+R.volume(s),0);
 const plans=plannedWeek(start);
 const week=plans.map(({key,routine:plan},i)=>{
  const label=tr(R.DAYS[i]);
  const completed=list.some(s=>s.date===key);
  const name=plan?routineLabel(plan):tr('Rest day');
  const mark=plan?(R.isStarterRoutine(plan.id)?plan.id:icon('dumbbell')):'—';
  const accessible=label+' · '+name+(completed?' · '+tr('Workout logged'):'');
  return '<button type="button" class="day '+(key===date?' active':'')+(completed?' done':'')+(!plan?' rest':'')+'"'+keyOfButton('calendar-date',key)+' aria-label="'+esc(accessible)+'">'+label+'<b>'+(completed?'✓':mark)+'</b></button>';
 }).join('');
 const hairline=db.draft?tr("Workout in progress"):existing?tr("Session complete"):next?tr("On the plan"):tr("Rest day");
 const heroName=db.draft?sessionLabel(db.draft):existing?sessionLabel(existing):next?routineLabel(next):tr('Recovery day');
 const heroText=db.draft?tr('Your sets are saved as you go.'):existing?fmt(R.volume(existing))+tr(' kg logged today'):next?tr(next.focus):tr('Check in, log cardio, or take the day off.');
 const heroButton=db.draft?button(tr("Resume workout"),'resume',null,'bolt','primary'):existing?button(tr("View report"),'report',existing.id,'bolt','primary'):next?button(tr("Start workout"),'start',next.id,'bolt','primary'):button(tr("Open recovery"),'nav','recovery','heart','primary');
 const last=[...db.sessions].sort((a,b)=>b.ended-a.ended)[0];
 const days=recentDays();
 return heading(now.toLocaleDateString(locale(),{weekday:'long',month:'long',day:'numeric'}),tr("Ready to lift?"))+
 '<div class="hero">'+heroArt+'<div class="hero-copy"><span class="over">'+hairline+'</span><h2>'+esc(heroName)+'</h2><p>'+esc(heroText)+'</p>'+heroButton+'</div></div>'+
 bodyBatteryCard(days)+
 motivationCard()+
 healthHub()+dailyDashboard(days)+section(tr("Training week"),button(tr("Calendar"),'calendar-date',null,'calendar','ghost'))+'<div class="week">'+week+'</div>'+
 section(tr("This week"),button(tr("Progress"),'nav','insights','chart','ghost'))+'<div class="metrics">'+metric('calendar',tr("Lifting sessions"),list.length)+metric('stack',tr("Working sets"),doneSets)+metric('dumbbell',tr("Total load"),fmt(kg)+' kg')+'</div>'+
 section(tr("Quick actions"))+'<div class="tight">'+(last?tile('bolt',tr("Last Reactor Report"),dayLabel(last.date)+' · '+fmt(R.volume(last))+' kg','report',last.id,'pink'):'')+tile('person',tr("Exercise library"),db.exercises.length+tr(" exercises · Add your own"),'nav','library')+tile('run',tr("Log cardio"),tr("Keep it alongside your lifting"),'cardio',null,'cyan')+'</div>';
}
function train(){
 const upcoming=R.nextRoutine(db);
 const card=(r)=>{
  const regular=r.slots.filter(s=>s.kind==='work');
  const count=regular.length===1?tr('1 exercise'):tr('{0} exercises',fmt(regular.length));
  const label=R.isStarterRoutine(r.id)?r.id:routineName(r);
  return '<div class="card between"><div class="row nowrap grow"><span class="tile-icon '+(r.archived?'':'pink')+'">'+
   (R.isStarterRoutine(r.id)?esc(r.id):icon('dumbbell'))+'</span><div class="grow"><h3>'+esc(routineName(r))+
   (upcoming?.id===r.id?' <span class="tag pink">'+tr('Next')+'</span>':'')+'</h3><small>'+esc(count)+'</small></div></div>'+
   iconButton(tr('Open ')+label,'chevron','routine',r.id,true)+'</div>';
 };
 const archived=db.routines.filter(r=>r.archived);
 return heading(tr('Training plan'),tr('Train'),tr('Build your own routines and place them on your training calendar.'))+
 '<div class="row">'+button(tr('New routine'),'edit-routine',null,'plus','primary')+
 button(tr('Calendar'),'calendar-date',null,'calendar','tonal')+'</div>'+
 (db.draft?'<div class="card violet between"><div><h3>'+tr('Workout in progress')+'</h3><small>'+esc(sessionLabel(db.draft))+'</small></div>'+
 button(tr('Resume'),'resume',null,'bolt','primary')+'</div>':'')+
 aiCue('train')+
 trainFeedbackCard()+
 section(tr('Your routines'),button(tr('Freestyle'),'start','Free','plus','ghost'))+
 '<div class="stack">'+(activeRoutines().map(card).join('')||empty('dumbbell',tr('No active routines'),tr('Create or restore a routine to add it to your plan.')))+'</div>'+
 (archived.length?'<details class="card"><summary>'+tr('Archived routines')+'</summary><div class="stack">'+archived.map(card).join('')+'</div></details>':'')+
 section(tr('Manage exercises'))+tile('person',tr('Exercise library'),tr('Edit muscles, progression and tracking'),'nav','library');
}
function routinePage(){
 const r=routine(ui.routine);
 if(!r)return train();
 const rows=r.slots.map((slot,i)=>{
  const exercise=ex(slot.exercise);
  if(!exercise)return '';
  const swap=slot.kind==='swap'&&slot.replaces?exerciseName(ex(slot.replaces)):'';
  const row='<span class="grow"><h3>'+esc(exerciseName(exercise))+'</h3><small>'+esc(tr(exercise.primary))+' · '+slot.sets+' × '+exercise.min+'–'+exercise.max+(swap?tr(" · Replaces ")+esc(swap):'')+'</small></span>';
  return '<div class="card stack" draggable="true" data-slot="'+esc(slot.id)+'"><div class="between">'+exerciseThumb(exercise)+row+'<span class="tag '+(slot.kind==='optional'?'pink':'')+'">'+kindName(slot.kind)+'</span></div><div class="row">'+button(tr("Edit"),'edit-slot',slot.id,'edit','ghost')+"<span class=\"grow\"></span><span class=\"drag-handle icon-btn small\" data-drag-handle title=\""+tr("Drag to reorder")+"\" aria-hidden=\"true\">"+icon('grip')+'</span>'+iconButton(tr("Move up"),'arrowup','move-up',slot.id,true)+iconButton(tr("Move down"),'arrowdown','move-down',slot.id,true)+'</div></div>';
 }).join('');
 const subtitle=r.focus?(R.isStarterRoutine(r.id)?tr(r.focus):r.focus):'';
 return heading(r.archived?tr('Archived'):R.isStarterRoutine(r.id)?r.id:tr('Custom routine'),routineName(r),subtitle)+
 '<div class="row">'+
 (!r.archived?button(tr('Start workout'),'start',r.id,'bolt','primary')+button(tr('Add exercise'),'pick-routine',r.id,'plus','tonal'):'')+
 button(tr('Edit routine'),'edit-routine',r.id,'edit','ghost')+'</div>'+
 section(tr('Exercise order'))+'<div class="stack">'+(rows||empty('dumbbell',tr('No exercises'),tr('Add an exercise to start building this routine.')))+'</div>';
}
function openWorkout(rid){
 const selected=routine(rid);
 if(rid!=='Free'&&(!selected||selected.archived))return;
 if(db.draft){modal(tr("Workout in progress"),"<p class=\"muted\">"+tr("Resume your saved workout or discard it before starting another.")+"</p><div class=\"row\">"+button(tr("Resume"),'resume',null,'bolt','primary')+button(tr("Discard"),'discard-confirm',null,'','warn')+'</div>');return;}
 ui.editSession=null;
 db.draft=R.createSession(db,selected);
 window.NativeReactor?.allowAlerts?.();
 save();close();screen('work');
}
const secondsText=(s)=>Math.floor(s/60).toString().padStart(2,'0')+':'+String(s%60).padStart(2,'0');
function updateClock(){
 const draft=db.draft;
 if(!draft || ui.page!=='work' || ui.editSession)return;
 document.querySelectorAll('[data-effort-start]').forEach(node=>{node.textContent=secondsText(Math.max(0,Math.floor((Date.now()-Number(node.dataset.effortStart))/1000)));});
 const elapsed=Math.max(0,Math.floor((Date.now()-draft.started)/1000));
 const remaining=Math.max(0,Math.ceil(((draft.restEnd||0)-Date.now())/1000));
 const clock=$('elapsed'), rest=$('rest-clock');
 if(clock){clock.textContent=secondsText(elapsed);const reached=elapsed>=db.settings.minutes*60;
  clock.classList.toggle('goal-met',reached);
  $('goal-label').textContent=(reached?bilingual('Goal met','Meta atingida'):bilingual('Goal','Meta'))+' · '+db.settings.minutes+' min';}
 if(rest)rest.textContent=remaining?secondsText(remaining):draft.restEnd?tr("Ready"):'—';
}
function energy(name,value,scope){
 return '<select name="'+name+'" data-session-field="'+name+'" '+scope+'>'+options([['',tr("Skip")],[1,tr("1 · Drained")],[2,tr("2 · Low")],[3,tr("3 · Okay")],[4,tr("4 · Good")],[5,tr("5 · Energised")]],value??'')+'</select>';
}
function work(){
 const s=active();
 if(!s)return train();
 const editing=!!ui.editSession;
 const top=editing?'': '<div class="timer between"><div class="row nowrap">'+icon('timer')+"<div><small id='goal-label'>"+bilingual("Goal","Meta")+" "+db.settings.minutes+" min</small><br><strong id=\"elapsed\" aria-hidden=\"true\">00:00</strong></div></div><div class=\"row nowrap\"><div class=\"right\"><small>"+tr("Rest")+"</small><br><strong id=\"rest-clock\" aria-hidden=\"true\">—</strong></div>"+button(tr("Start rest"),'rest',null,'timer','tonal')+(s.restEnd?iconButton(tr("Clear timer"),'x','rest-reset',null,true):'')+'</div></div>';
 const index=s.entries.findIndex(e=>e.id===s.focusId);
 const cards=index<0?s.entries.map((e,i)=>entryCard(s,e,i)).join(''):entryCard(s,s.entries[index],index);
 const dateEdit=editing?field(tr("Workout date"),'<input type="date" data-session-field="date" value="'+esc(s.date)+'" max="'+R.todayKey()+'">'):'';
 return top+heading(editing?tr("History correction"):s.routine==='Free'?tr("Freestyle workout"):tr('Workout'),editing?tr("Edit workout"):sessionLabel(s),editing?tr("Adjust sets, energy or the workout date."):R.countSets(s)+tr(" working sets logged · ")+fmt(R.volume(s))+' kg')+
 (index<0?'':'<details><summary>'+tr('Workout check-in')+'</summary>')+
 '<div class="card stack"><div class="form-grid">'+field(tr("Energy before"),energy('before',s.before,''))+field(tr("Energy after"),energy('after',s.after,''))+dateEdit+'</div><details class="subtle-details" '+(s.note?'open':'')+"><summary>"+tr("Workout notes")+"</summary><textarea data-session-field=\"note\" maxlength=\"2000\" placeholder=\""+tr("How did the session feel?")+"\">"+esc(s.note)+'</textarea></details></div>'+
 (editing?'':'<div id="coach" class="suggest">'+esc(coaching(s))+'</div>'+mobility(s,false))+
 '<small class="set-guide">'+bilingual('Type a load to save. For a suggested weight use ▾ or Enter. Tap a set number to undo.','Digite a carga para salvar. Para uma sugestão use ▾ ou Enter. Toque no número da série para desfazer.')+'</small>'+
 (index<0?'':'</details>')+focusControls(s,index)+
 (index<0?section(tr("Exercises"),button(tr("Add exercise"),'pick-session',null,'plus','ghost')):'')+'<div class="stack">'+(cards||empty('dumbbell',tr("Add your first exercise"),tr("Choose an exercise from your library or create one during the workout.")))+'</div>'+
 (index>=0?button(tr('Add exercise'),'pick-session',null,'plus','ghost'):'')+
 section(editing?tr("Save correction"):tr("Finish workout"))+'<div class="stack">'+button(editing?tr("Save changes"):tr("Review & finish"),editing?'commit-edit':'finish',null,'check','primary full')+(editing?button(tr("Cancel edit"),'report',s.id,'','ghost'):button(tr("Discard workout"),'discard-confirm',null,'','warn'))+'</div>';
}
function entryCard(s,e,index){
 const x=e.exercise, sets=e.sets;
 const weighted=R.isWeighted(x.mode)||x.mode==='assisted';
 const suggested=ui.editSession||e.kind==='warmup'?null:R.progression(db,x,Math.max(1,sets.filter(set=>!set.warm).length),tr,fmt);
 const hint=x.mode==='paired'?tr(equipmentFor(x)==='dumbbell'||!R.preset(x.id)?'Per dumbbell':'Load per side'):x.mode==='side'||x.mode==='bodySide'?tr("Reps per side"):x.mode==='timed'?tr("Seconds"):x.mode==='assisted'?tr("Assistance in kg"):tr(x.primary);
 const grid=sets.map((set,i)=>{
  const cfg=' data-entry="'+esc(e.id)+'" data-set="'+esc(set.id)+'"';
  const token=e.id+'|'+set.id;
  const rirs=[['','—'],[0,'0'],[1,'1'],[2,'2'],[3,'3'],[4,'4+']];
  return '<div class="set-grid '+(set.done?'recorded':'')+'" id="set-'+esc(set.id)+'">'+
   '<button type="button" class="set-index '+(set.warm?'warm':'')+"\" aria-label=\""+esc(tr('Set {0} options',i+1))+'"'+keyOfButton('set-options',token)+'>'+(set.warm?tr('W'):i+1)+'</button>'+
   (weighted?'<div class="load-field"><input type="number" step=".001" min="0" max="3000" value="'+esc(set.kg)+"\" placeholder=\"—\" inputmode=\"decimal\" aria-label=\""+esc(tr('Set {0} kilograms',i+1))+'" data-set-field="kg"'+cfg+'><button type="button" aria-label="'+bilingual('Choose weight','Escolher carga')+'"'+keyOfButton('choose-load',token)+'>▾</button></div>':'<small class="right">—</small>')+
   '<input type="number" step="1" min="0" max="'+(x.mode==='timed'?2147483647:3600)+'" value="'+esc(set.reps)+"\" inputmode=\"numeric\" aria-label=\""+esc(tr(x.mode==='timed'?'Set {0} seconds':'Set {0} reps',i+1))+'" data-set-field="reps"'+cfg+'>'+
   "<select aria-label=\""+esc(tr('Set {0} reps in reserve',i+1))+'" data-set-field="rir"'+cfg+'>'+options(rirs,set.rir)+'</select>'+
   '<button type="button" class="failure '+(set.failed?'on':'')+"\" aria-label=\""+esc(tr('Set {0} failed rep',i+1))+'" aria-pressed="'+set.failed+'"'+keyOfButton('failure',token)+">"+tr("Fail")+"</button>"+
   setTimerControl(e,set,token)+'</div>';
 }).join('');
 return '<article class="card stack" id="entry-'+esc(e.id)+'"><div class="between"><span class="row nowrap grow">'+exerciseThumb(x,index+1,'entry|'+e.id)+'<span class="grow"><h3>'+esc(exerciseName(x))+'</h3><small>'+esc(hint)+' · '+x.min+'–'+x.max+' '+(x.mode==='timed'?tr('sec'):tr('reps'))+'</small></span></span>'+iconButton(tr("Exercise actions"),'swap','entry-options',e.id,true)+'</div>'+
 (suggested?'<div class="suggest"><strong>'+icon('spark')+' '+esc(suggested.title)+'</strong><p>'+esc(suggested.detail)+'</p>'+(suggested.from?'<small>'+esc(suggested.from)+'</small>':'')+(suggested.increase?'<div>'+button(tr("Apply suggested weight"),'apply',e.id,'arrowup','ghost')+'</div>':'')+'</div>':'')+
 "<div class=\"tight\"><div class=\"set-grid head\"><span>"+tr("Set")+"</span><span>"+(weighted?'kg':tr("Load"))+'</span><span>'+(x.mode==='timed'?tr("Secs"):tr("Reps"))+"</span><span>RIR</span><span>"+tr("Miss")+"</span></div>"+grid+'</div>'+
 '<div class="row">'+button(tr("Add set"),'add-set',e.id,'plus','ghost')+button(tr("Warm-up"),'add-warm',e.id,'plus','ghost')+button(tr("Copy set"),'copy-set',e.id,'copy','ghost')+(window.NativeReactor?.publishWear&&!ui.editSession&&sets.some(s=>!s.done)?button(tr('Show on watch'),'show-on-watch',e.id,'timer','ghost'):'')+'</div>'+
 '<details class="subtle-details" '+(e.note?'open':'')+"><summary>"+tr("Exercise note")+"</summary><textarea data-entry-note=\""+esc(e.id)+"\" maxlength=\"2000\" placeholder=\""+tr("Seat height, grip or setup")+"\">"+esc(e.note)+'</textarea></details></article>';
}
function validateSet(set,exercise){
 const weighted=R.isWeighted(exercise.mode)||exercise.mode==='assisted';
 const reps=Number(set.reps);
 const weight=Number(set.kg);
 if(set.reps===''||!Number.isInteger(reps)||reps<0||reps>(exercise.mode==="timed"?2147483647:3600)||(!set.failed&&reps<1))return tr("Enter completed reps or seconds. Zero is allowed after a missed rep.");
 if(weighted&&(set.kg===''||!Number.isFinite(weight)||weight<0||weight>3000))return tr("Enter a valid load in kilograms.");
 return '';
}
function updateWork(){if(!ui.editSession)save();render();}
function finishDialog(){
 const s=db.draft;
 if(s?.entries.some(e=>e.sets.some(t=>t.started&&!t.ended&&!t.done))){toast(tr('End the current set first.'));return;}
 if(!s||!s.entries.some(e=>e.sets.some(t=>t.done))){toast(bilingual('Enter a weight or reps first.','Digite a carga ou as repetições primeiro.'));return;}
 modal(tr("Finish workout"),form('finish',field(tr("Energy after"),select('after',[['',tr("Skip")],[1,tr("1 · Drained")],[2,tr("2 · Low")],[3,tr("3 · Okay")],[4,tr("4 · Good")],[5,tr("5 · Energised")]],s.after??''))+ '<p class="muted">'+R.countSets(s)+tr(" working sets · ")+esc(fmt(R.volume(s))+' kg')+'</p>',tr("Finish & view report")));
}
function catalogFilters(panel){
 const view=catalogViews[panel];
 const selectAttrs=(key)=>'data-catalog="'+panel+'" data-facet="'+key+'"';
 const categories=EXERCISE_CATEGORIES.map(([id,label,muscles])=>
  '<optgroup label="'+esc(tr(label))+'">'+option('category:'+id,tr('{0} (whole category)',tr(label)),view.muscle)+
  muscles.map(muscle=>option(muscle,tr(muscle),view.muscle)).join('')+'</optgroup>'
 ).join('');
 const menu='<select name="'+panel+'-muscle" '+selectAttrs('muscle')+'>'+option('',tr('All categories'),view.muscle)+categories+'</select>';
 const equipmentChoices=[['',tr('Any equipment')],...Object.entries(EQUIPMENT_LABELS).map(([key,label])=>[key,tr(label)])];
 return '<div class="form-grid">'+field(tr('Category or muscle'),menu)+
 field(tr('Equipment'),select(panel+'-equipment',equipmentChoices,view.equipment,selectAttrs('equipment')))+
 '</div>';
}

function catalogRows(panel,scope='',id=''){
 const view=catalogViews[panel];
 const selectedGroup=view.muscle.startsWith('category:')?view.muscle.slice(9):'';
 const matches=db.exercises.filter(exercise=>{
  const group=categoriesByMuscle.get(exercise.primary);
  return (!view.muscle||(selectedGroup?selectedGroup===group?.[0]:exercise.primary===view.muscle))&&
   (!view.equipment||equipmentFor(exercise)===view.equipment)&&matchesExercise(exercise,view.query);
 }).sort(exerciseSort);
 if(!matches.length)return empty('dumbbell',tr('No matches'),tr('Try a different name or muscle.'));
 const row=(exercise)=>panel==='library'
  ?exerciseRow(exercise,exerciseInfo(exercise),'edit-ex',exercise.id)
  :view.multiple
   ?exerciseRow(exercise,exerciseInfo(exercise),'toggle-exercise',exercise.id,view.selected.includes(exercise.id))
   :exerciseRow(exercise,exerciseInfo(exercise),'pick-ex',scope+'|'+id+'|'+exercise.id);
 const groups=new Map(EXERCISE_CATEGORIES.map(([category,label])=>[category,{label,list:[]}]));
 for(const exercise of matches){
  const group=categoriesByMuscle.get(exercise.primary);
  if(group)groups.get(group[0]).list.push(exercise);
 }
 let remaining=view.limit;
 const rows=[...groups.values()].map(({label,list})=>{
  if(!list.length||!remaining)return '';
  const visible=list.slice(0,remaining);
  remaining-=visible.length;
  return '<h3 class="catalog-category">'+esc(tr(label))+'</h3>'+visible.map(row).join('');
 }).join('');
 const count=matches.length;
 const caption=count===1?tr('1 exercise found'):tr('{0} exercises found',fmt(count));
 return '<small role="status">'+esc(caption)+'</small>'+rows+
 (count>view.limit?button(tr('Show more exercises'),'more-exercises',panel,'plus','tonal full'):'');
}

function pickerBatch(){
 const view=catalogViews.picker;
 const count=view.selected.length;
 return '<div class="row">'+button(tr(view.multiple?'Select one at a time':'Select multiple'),'picker-multiple',null,'stack','tonal')+
 (view.multiple&&count?button(tr('Add selected ({0})',fmt(count)),'add-selected',null,'check','primary'):'')+'</div>';
}

function refreshCatalog(panel){
 const list=$(panel+'-list');
 if(!list)return;
 const search=$(panel+'-filter');
 list.innerHTML=catalogRows(panel,search.dataset.scope,search.dataset.context);
 const controls=panel==='picker'&&$('picker-batch');
 if(controls)controls.innerHTML=pickerBatch();
}

function library(){
 const view=catalogViews.library;
 return heading(tr('Training setup'),tr('Exercise library'),tr('Manage the movements, equipment and targets you use at the gym.'))+
 '<div class="row">'+button(tr('Create custom'),'custom','library','plus','primary')+'</div>'+
 section(tr('All exercises'))+'<div class="tight">'+
 field(tr('Filter exercises'),'<input id="library-filter" type="search" data-catalog="library" placeholder="'+esc(tr('Search in English or Portuguese'))+'" value="'+esc(view.query)+'">')+
 catalogFilters('library')+
 '<div id="library-list" class="stack">'+catalogRows('library')+'</div></div>';
}

function picker(scope,id,view=newCatalogView()){
 catalogViews.picker=view;
 const r=scope==='routine'?routine(id):routine(active()?.routine);
 const e=scope==='replacement'?entry(id):null;
 const context=(scope==='routine'?id:scope==='replacement'?id:'').replaceAll('|','');
 const quick=(r?.slots||[]).filter(slot=>scope==='session'?['optional','warmup'].includes(slot.kind):scope==='replacement'?slot.kind==='swap'&&slot.replaces===e?.exercise.id:false).filter(slot=>ex(slot.exercise)&&!active()?.entries.some(e=>e.slotId===slot.id));
 const suggestions=quick.length?'<div class="tight"><h3>'+ (scope==='session'?tr('From this routine'):tr('Saved substitutes'))+'</h3>'+quick.map(slot=>exerciseRow(ex(slot.exercise),kindName(slot.kind)+' · '+slot.sets+tr(' sets'),'use-quick',scope+'|'+context+'|'+slot.id)).join('')+'</div>':'';
 modal(scope==='replacement'?tr('Substitute exercise'):tr('Add exercise'),button(tr('Create custom'),'custom',scope+'|'+context,'plus','primary full')+suggestions+
 (scope==='routine'?'<div id="picker-batch">'+pickerBatch()+'</div>':'')+
 field(tr('Find an exercise'),'<input id="picker-filter" type="search" data-catalog="picker" data-scope="'+esc(scope)+'" data-context="'+esc(context)+'" placeholder="'+esc(tr('Search in English or Portuguese'))+'" value="'+esc(view.query)+'">')+
 catalogFilters('picker')+'<div class="tight" id="picker-list">'+catalogRows('picker',scope,context)+'</div>');
}

function exerciseForm(scope,id,existing){
 const x=existing||{name:'',primary:'Chest',secondary:[],mode:'weighted',min:8,max:12,step:2.5,note:''};
 const source=scope==='routine'?id:'';
 const activeContent=scope==='session'||scope==='replacement'?
 '<label class="check-line"><input name="useToday" type="checkbox" checked> '+(scope==='replacement'?tr("Substitute in this workout"):tr("Add to this workout"))+'</label>':'';
 const routineBoxes=activeRoutines().map(r=>'<label><input type="checkbox" name="routines" value="'+esc(r.id)+'" '+(r.id===source?'checked':'')+'> '+esc(routineLabel(r))+'</label>').join('');
 const destination=existing?'':"<div class=\"card flat stack\"><h3>"+tr("Where it goes")+"</h3>"+activeContent+'<div class="check-grid">'+routineBoxes+"</div><small>"+tr("Choose any routines, or keep it in your exercise library.")+"</small><div class=\"form-grid\">"+
 field(tr("Slot type"),select('kind',kindOptions(),'work'))+field(tr("Number of sets"),number('sets',2,1,20,1,true))+
 field(tr("Position"),select('position',[['end',tr("End of routine")],['start',tr("Start of routine")],...Array.from({length:12},(_,i)=>[i+1,tr("After exercise ")+(i+1)])],'end'))+
 field(tr("Substitute for"),select('replaces',[['',tr("Choose exercise")],...db.exercises.map(e=>[e.id,exerciseName(e)])],''))+'</div></div>';
 const components=field(tr("Exercise name"),input('name',exerciseName(x),tr("e.g. Single-arm machine row"),true))+
 '<div class="form-grid">'+field(tr("Main muscle"),select('primary',R.REGIONS.map(r=>[r,tr(r)]),x.primary))+field(tr("Tracking"),select('mode',Object.entries(R.MODES).map(([key,label])=>[key,tr(label)]),x.mode))+'</div>'+
 '<details class="subtle-details" '+(x.secondary.length?'open':'')+"><summary>"+tr("Secondary muscles")+"</summary><div class=\"check-grid\">"+R.REGIONS.map(r=>'<label><input type="checkbox" name="secondary" value="'+esc(r)+'" '+(x.secondary.includes(r)?'checked':'')+'> '+esc(tr(r))+'</label>').join('')+'</div></details>'+
 '<div class="form-grid">'+field(tr("Lower target (reps or sec)"),number('min',x.min,1,2147483647,1,true))+field(tr("Upper target (reps or sec)"),number('max',x.max,1,2147483647,1,true))+field(tr("Load increment in kg"),number('step',x.step,0,100,.001,true))+'</div>'+
 field(tr("Equipment and setup notes"),notes('note',x.note,tr("Seat height, handle, gym or machine name")))+photoField(x)+destination;
 modal(existing?tr("Edit exercise"):tr("Create custom exercise"),form('exercise',components,existing?tr("Save changes"):tr("Save exercise"),'data-scope="'+esc(scope)+'" data-id="'+esc(id||'')+'" data-exercise="'+esc(existing?.id||'')+'"')+
 (existing?button(tr("Create separate variant"),'variant',existing.id,'copy','tonal full'):''));
}
function slotForm(r,x,slot){
 const current=slot||{sets:2,kind:'work',replaces:''};
 const count=r.slots.length;
 const positions=[['end',tr("End of routine")],['start',tr("Start of routine")],...Array.from({length:count},(_,i)=>[i+1,tr("After exercise ")+(i+1)])];
 const currentIndex=slot?r.slots.indexOf(slot):count;
 modal(slot?tr("Edit routine slot"):tr("Add to ")+r.id,form('slot','<p class="muted">'+esc(exerciseName(x))+'</p><div class="form-grid">'+field(tr("Number of sets"),number('sets',current.sets,1,20,1,true))+
 field(tr("Slot type"),select('kind',kindOptions(),current.kind))+field(tr("Position"),select('position',positions,currentIndex===0?'start':currentIndex===count?'end':currentIndex))+
 field(tr("Substitute for"),select('replaces',[['',tr("Choose exercise")],...r.slots.filter(s=>s.exercise!==x.id&&s.kind==='work').map(s=>[s.exercise,exerciseName(ex(s.exercise))||s.exercise])],current.replaces))+'</div>',
 tr("Save slot"),'data-routine="'+esc(r.id)+'" data-exercise="'+esc(x.id)+'" data-slot="'+esc(slot?.id||'')+'"')+(slot?button(tr("Remove slot"),'delete-slot',slot.id,'','warn full'):''));
}
function insertSlot(r,slot,pos){
 const where=pos==='end'?r.slots.length:pos==='start'?0:clamp(Number(pos),0,r.slots.length);
 r.slots.splice(where,0,slot);
}
function moveSlot(id,direction){
 const r=routine(ui.routine), i=r?.slots.findIndex(s=>s.id===id);
 if(!r||i<0||!r.slots[i+direction])return;
 const [slot]=r.slots.splice(i,1);r.slots.splice(i+direction,0,slot);
 save();render();
}
function addToWorkout(x,scope,id,slot=null){
 const s=active();
 if(!s||!x)return;
 const old=scope==='replacement'?entry(id):null;
 const replacement=slot||{id:old?.slotId||R.uid(),sets:old?.sets.filter(t=>!t.warm).length||2,kind:'work'};
 const item=R.entryFor(db,x,replacement);
 if(!item.note)item.note=x.note;
 if(old){
  const index=s.entries.indexOf(old);
  if(old.sets.some(t=>t.done)){
   s.entries.splice(index+1,0,item);
   toast(tr("Substitute added. Your completed sets were kept."));
  }else s.entries.splice(index,1,item);
 }else s.entries.push(item);
 if(s.focusId)s.focusId=item.id;
 close();updateWork();
 requestAnimationFrame(()=>$('entry-'+item.id)?.scrollIntoView({block:'start'}));
}
function bodyPanel(data,isWeekly,complete){
 const r=ui.region,d=data[r];
 const targets=isWeekly?db.settings.targets:null;
 const target=targets?.[r]||0;
 const load=d.effortCount?fmt(d.effort/d.effortCount)+' / 5':tr("No effort logged");
 const scheduled=isWeekly&&!complete&&target>d.direct?scheduleRegion(r):'';
 const state= !isWeekly?'':target===0?tr("No direct set target"):d.direct>=target?tr("Weekly target met"):complete?tr("Below weekly target"):scheduled||tr("Weekly target in progress");
 return '<div class="card stack">'+bodyMap(data,targets,r,complete)+
 "<div class=\"legend\"><span><i class=\"dot\" style=\"background:#f471d4\"></i>"+tr("Direct")+"</span><span><i class=\"dot\" style=\"background:#8353ac\"></i>"+tr("Secondary only")+"</span>"+(isWeekly?"<span><i class=\"dot\" style=\"background:#74dfce\"></i>"+tr("Target met")+"</span>"+(complete?"<span><i class=\"dot\" style=\"background:#84566b\"></i>"+tr("Below target")+"</span>":''):'')+'</div>'+
 '<div class="line"></div><div class="between">'+
 select('region-detail',R.REGIONS.map(region=>[region,tr(region)]),r,"aria-label=\""+tr("Muscle region")+"\" data-region-select")+
 (state?'<span class="tag '+(target&&d.direct>=target?'good':'')+'">'+esc(state)+'</span>':'')+'</div>'+
 '<div class="metrics">'+metric('stack',target?tr("Direct / target"):tr("Direct sets"),d.direct+(target?' / '+target:''))+metric('person',tr("Secondary sets"),d.secondary)+metric('bolt',tr("Mean effort"),d.effortCount?load:'—')+'</div>'+
 '<div class="tight">'+(Object.entries(d.byExercise).map(([name,count])=>'<small>'+esc(name)+' · '+count+' '+(count===1?tr('set'):tr('sets'))+'</small>').join('')||"<small>"+tr("No work logged for this region.")+"</small>")+'</div></div>';
}
function scheduleRegion(region){
 const today=R.todayKey();
 const next=plannedWeek(R.startWeek(new Date())).filter(({key,routine})=>
  key>today&&routine?.slots.some(s=>s.kind==='work'&&ex(s.exercise)?.primary===region)
 );
 return next.length?tr('Scheduled ')+next.map(({date})=>tr(R.DAYS[R.dayIndex(date)])).join(', '):'';
}
function effortPanel(data){
 const rows=R.REGIONS.filter(r=>data[r].effortCount).map(r=>{
  const d=data[r],n=d.effort/d.effortCount;
  return '<button type="button" class="region bar-row"'+keyOfButton('region',r)+'><span>'+esc(tr(r))+'</span><span class="bar-track"><span class="bar-fill cyan" style="display:block;width:'+(n*20)+'%"></span></span><b>'+fmt(n)+' / 5</b></button>';
 });
 return "<div class=\"card stack\"><small>"+tr("Working-set effort by main muscle. 5 means failure or zero reps left, and 1 means four or more reps left.")+"</small>"+
 (rows.length?'<div class="effort-list">'+rows.join('')+'</div>':"<p class=\"muted\">"+tr("Log reps in reserve or a missed rep to see effort here.")+"</p>")+'</div>';
}
function insights(){
 const w=weekSessions(ui.week);
 const wdata=R.regions(w.list,exerciseName);
 const complete=ui.week<0||!plannedWeek(w.start).some(item=>item.key>=R.todayKey()&&item.routine);
 const total=w.list.reduce((sum,s)=>sum+R.volume(s),0);
 const plans=ui.week===0?plannedWeek(w.start).filter(item=>item.routine):[];
 const workoutDates=new Set(w.list.map(s=>s.date));
 const completed=plans.filter(item=>workoutDates.has(item.key)).length;
 const plannedLabel=plans.length?tr('Planned workout days'):tr('Lifting sessions');
 const low=R.REGIONS.filter(r=>db.settings.targets[r]>0&&wdata[r].direct<db.settings.targets[r]);
 const strain=new Map();
 for(const s of w.list)for(const e of s.entries){
  const n=R.working(e).filter(t=>t.failed||String(t.rir)==='0').length;
  if(n)strain.set(exerciseName(e.exercise),(strain.get(exerciseName(e.exercise))||0)+n);
 }
 const misses=[...strain.values()].reduce((a,b)=>a+b,0);
 const repeats=[...strain].filter(([,n])=>n>=2).map(([name])=>name);
 const progressed=[...new Set(w.list.flatMap(s=>R.records(db,s,tr,exerciseName,fmt)).map(r=>r.name))];
 const prevWeekVol=weekSessions(ui.week-1).list.reduce((sum,s)=>sum+R.volume(s),0);
 const weekDelta=prevWeekVol>0&&total>0?Math.round(100*(total/prevWeekVol-1)):null;
 const pushSets=['Chest','Shoulders','Triceps'].reduce((a,r)=>a+wdata[r].direct,0);
 const pullSets=['Lats','Upper back','Lower back','Traps','Biceps'].reduce((a,r)=>a+wdata[r].direct,0);
 const legSets=['Quads','Hamstrings','Glutes','Calves','Abductors','Adductors'].reduce((a,r)=>a+wdata[r].direct,0);
 return heading(tr("Training analytics"),tr("Progress"),tr("Review muscle coverage and compare the lifts you repeat."))+
 '<div class="between"><div><span class="date-label">'+(ui.week===0?tr("THIS WEEK"):esc(dayLabel(w.from)+' – '+dayLabel(w.to)))+"</span><h2>"+tr("Weekly review")+"</h2></div><div class=\"row nowrap\">"+iconButton(tr("Previous week"),'back','week-prev',null,true)+(ui.week<0?iconButton(tr("Next week"),'chevron','week-next',null,true):'')+'</div></div>'+
 '<div class="metrics" style="margin-top:10px">'+metric('calendar',plannedLabel,plans.length?completed+' / '+plans.length:w.list.length)+metric('stack',tr("Working sets"),w.list.reduce((sum,s)=>sum+R.countSets(s),0))+metric('dumbbell',tr("Logged load"),fmt(total)+' kg')+'</div>'+
 '<div class="card tight" style="margin-top:9px">'+(plans.length?'<small>'+esc(tr('{0} of {1} planned days had a workout',completed,plans.length))+'</small>':'')+
 (weekDelta!=null?'<small>'+bilingual('Volume vs prior week: ','Volume vs semana anterior: ')+'<strong>'+(weekDelta>=0?'+':'')+weekDelta+'%</strong></small>':'')+
 (pushSets+pullSets+legSets>0?'<small>'+bilingual('Balance · ','Equilíbrio · ')+'Push '+pushSets+' · Pull '+pullSets+' · Legs '+legSets+' '+tr('sets')+'</small>':'')+
 '<small>'+misses+tr(" working sets at zero reps in reserve or marked failed")+'</small>'+
 (repeats.length?"<small>"+tr("Review before adding load:")+" "+esc(repeats.join(', '))+'</small>':'')+
 (progressed.length?"<small>"+tr("New records:")+" "+esc(progressed.join(', '))+'</small>':'')+
 (complete&&low.length?"<small>"+tr("Below direct-set target:")+" "+esc(low.map(r=>tr(r)).join(', '))+'</small>':'')+'</div>'+
 aiCue('nutrition')+healthHub()+weightChart(w.from,w.to)+monthlyReview()+section(tr("Muscle coverage"),button(tr("Targets"),'targets',null,'gear','ghost'))+bodyPanel(wdata,true,complete)+section(tr("Effort by region"))+effortPanel(wdata)+
 section(tr("Weekly training volume"))+weeklyChart(ui.week)+section(tr("Lift trends"))+liftChart();
}
function weeklyChart(offset){
 const points=Array.from({length:8},(_,i)=>{
  const w=weekSessions(offset-7+i);
  return {label:dayLabel(w.from),value:w.list.length?w.list.reduce((sum,s)=>sum+R.volume(s),0):null};
 });
 return '<div class="card stack">'+graph(points,'kg')+"<small>"+tr("External load × completed reps, including logged warm-ups.")+"</small></div>";
}
function liftChart(){
 const used=new Map();
 for(const s of db.sessions)for(const e of s.entries)if(R.working(e).length)used.set(e.exercise.id,ex(e.exercise.id)||e.exercise);
 const ordered=[...used.values()].sort((a,b)=>tr(a.primary).localeCompare(tr(b.primary))||exerciseSort(a,b));
 const choice=used.get(ui.chartExercise)||ordered[0];
 if(!choice)return empty('chart',tr("No exercises"),bilingual('Complete working sets to start a chart.','Conclua séries de trabalho para iniciar o gráfico.'));
 const all=R.history(db,choice.id);
 const last=all[0]?.session.routine;
 const id=ui.chartRoutine==='same'?last:ui.chartRoutine;
 const filtered=all.filter(p=>id==='all'||!id||p.session.routine===id).slice(0,12).reverse();
 const mode=choice.mode;
 const loadMode=R.isWeighted(mode)||mode==='assisted';
 const weights=[...new Set(filtered.flatMap(({entry})=>R.working(entry).map(t=>R.num(t.kg))))].sort((a,b)=>a-b);
 const at=ui.period==='all'?R.num(R.best(filtered.at(-1)?.entry||{exercise:choice,sets:[]})?.kg):R.num(ui.period);
 const metricId=loadMode?ui.chartMetric:'best';
 const unit=metricId==='reps'?tr('reps'):loadMode?'kg':mode==='timed'?tr('seconds'):tr('reps');
 const points=filtered.map(({session:s,entry:e})=>{
  const vals=metricId==='reps'?R.working(e).filter(t=>R.num(t.kg)===at).map(t=>R.num(t.reps))
   :metricId==='e1rm'?R.working(e).map(t=>R.e1rm(t.kg,t.reps)).filter(Boolean)
   :[loadMode?R.best(e).kg:R.best(e).reps];
  return {label:dayLabel(s.date),value:vals.length?Math.max(...vals):null};
 });
 return '<div class="card stack">'+field(tr("Exercise"),select('chart-ex',ordered.map(x=>[x.id,tr(x.primary)+" · "+exerciseName(x)]),choice.id,'data-chart="exercise"'))+
 '<div class="form-grid">'+field(tr("Compare sessions"),select('chart-routine',[['same',last?tr("Same routine · ")+sessionLabel(all[0].session):tr("Same routine")],['all',tr("All routines")],...db.routines.map(r=>[r.id,routineLabel(r)]),['Free',tr('Freestyle')]],ui.chartRoutine,'data-chart="routine"'))+
 (loadMode?field(tr("Measure"),select('chart-metric',[['best',mode==='assisted'?tr("Lowest assistance"):tr("Top working weight")],['e1rm',bilingual('Estimated 1RM','1RM estimado')],['reps',tr("Reps at a weight")]],ui.chartMetric,'data-chart="metric"')):'')+'</div>'+
 (metricId==='reps'&&weights.length?field(tr("Weight in kg"),select('chart-at',weights.map(w=>[w,fmt(w)+' kg']),at,'data-chart="at"')):'')+graph(points,unit,'var(--graph-cyan)')+'</div>';
}
function exerciseTrendGraph(s,e){
 const weighted=R.isWeighted(e.exercise.mode)||e.exercise.mode==='assisted';
 const metricOf=entry=>weighted?R.entryVolume(entry):sumBy(R.working(entry),t=>R.num(t.reps));
 const unit=weighted?'kg':(e.exercise.mode==='timed'?tr('sec'):tr('reps'));
 const hist=db.sessions
  .filter(x=>x.ended<=s.ended)
  .sort((a,b)=>a.ended-b.ended)
  .map(x=>({s:x,e:x.entries.find(en=>en.exercise.id===e.exercise.id&&R.working(en).length)}))
  .filter(x=>x.e)
  .slice(-5);
 if(!hist.length)return '';
 const pts=hist.map(x=>({label:x.s.id===s.id?bilingual('Now','Hoje'):dayLabel(x.s.date,{day:'numeric',month:'short'}),value:metricOf(x.e)}));
 let proj=null;
 if(pts.length>=2){
  const n=pts.length,mx=(n-1)/2,my=sumBy(pts,p=>p.value)/n;
  let num=0,den=0;
  pts.forEach((p,i)=>{num+=(i-mx)*(p.value-my);den+=(i-mx)*(i-mx);});
  const slope=den?num/den:0;
  proj=Math.max(pts.at(-1).value*0.95,Math.round((pts.at(-1).value+Math.max(slope,pts.at(-1).value*0.025))*10)/10);
 }else if(pts.length===1&&pts[0].value>0){
  proj=Math.round(pts[0].value*1.03*10)/10;
 }
 const curVal=pts.at(-1).value;
 const prevVal=pts.length>=2?pts.at(-2).value:null;
 const delta=prevVal>0?Math.round(100*(curVal/prevVal-1)):null;
 return '<div class="tight"><div class="between"><small>'+bilingual('Effort trend','Tendência de esforço')+' ('+esc(unit)+')</small>'+
  '<small>'+(delta!=null?(delta>=0?'+':'')+delta+'% '+bilingual('vs prev','vs ant.')+' · ':'')+bilingual('Next ~','Próx ~')+fmt(Math.round(proj||curVal))+' '+esc(unit)+'</small></div>'+
  trendGraph(pts,unit,proj)+'</div>';
}
function report(){
 const s=session(ui.detail);
 if(!s)return historyPage();
 const kg=R.volume(s);
 const dailySeed=[...String(s.date||'')].reduce((a,c)=>a*31+c.charCodeAt(0),7);
 const comparison=R.compare(kg,dailySeed);
 const records=R.records(db,s,tr,exerciseName,fmt);
 const prNames=new Set(records.map(r=>r.name));
 const minutes=Math.max(0,Math.floor((s.ended-s.started)/60000));
 const duration=minutes?minutes+' min':'<1 min';
 const cal=estimateSessionCalories(s);
 const match=cal.match;
 const prevSame=db.sessions.filter(x=>x.id!==s.id&&x.ended<s.ended&&x.routineId===s.routineId).sort((a,b)=>b.ended-a.ended)[0];
 const volDelta=prevSame&&R.volume(prevSame)>0?Math.round(100*(kg/R.volume(prevSame)-1)):null;
 const samples=match
  ?db.health.filter(h=>h.type==='heart-window'&&h.source===match.source&&h.time>=match.time-15000&&h.time<=match.time+match.value*60000+15000)
  :db.health.filter(h=>h.type==='heart-window'&&h.time>=s.started-15000&&h.time<=s.ended+15000);
 const pace=minutes>0?Math.round(kg/minutes):0;
 const topRegions=Object.entries(R.regions([s],exerciseName)).filter(([,r])=>r.direct>0).sort((a,b)=>b[1].direct-a[1].direct).slice(0,3).map(([k])=>tr(k));
 let topLift={name:'',kg:0,reps:0};
 const effortLevels=[];
 let prevSetEnd=s.started;
 const doneEntries=s.entries.filter(e=>e.sets.some(t=>t.done));
 const logCards=doneEntries.map(e=>{
  const exName=exerciseName(e.exercise);
  const isPb=prNames.has(exName);
  const setRows=e.sets.filter(t=>t.done).map(t=>{
   const w=R.num(t.kg);
   if(!t.warm&&w>topLift.kg)topLift={name:exName,kg:w,reps:R.num(t.reps)};
   const pulse=setMatchedPulse(s,e,t,samples,prevSetEnd);
   if(t.ended||t.loggedAt)prevSetEnd=t.ended||t.loggedAt;
   const eff=t.warm?null:estimateSetEffort(s,e,t,pulse);
   if(eff?.level)effortLevels.push(eff.level);
   return '<small>'+esc(t.warm?tr("Warm-up · "):'')+esc(R.isWeighted(e.exercise.mode)||e.exercise.mode==='assisted'?t.kg+' kg × ':'')+esc(t.reps+' '+(e.exercise.mode==='timed'?tr('sec'):tr('reps')))+
    (t.rir!==''?' · '+esc(t.rir)+' RIR':(eff?.inferred?' · '+esc(eff.label):''))+
    (pulse?' · ♥ '+fmt(pulse.mean)+(pulse.peak?' / '+fmt(pulse.peak):'')+' bpm':'')+
    (t.failed?tr(" · Missed rep"):'')+'</small>';
  }).join('');
  return '<div class="card flat tight"><div class="between"><h3>'+esc(exName)+'</h3>'+
   (isPb?'<span class="pb-badge">'+icon('trophy')+' PB</span>':'')+'</div>'+
   exerciseTrendGraph(s,e)+setRows+(e.note?'<small class="wrap">'+esc(e.note)+'</small>':'')+'</div>';
 }).join('');
 const avgEff=effortLevels.length?rounded(sumBy(effortLevels,x=>x)/effortLevels.length):null;
 const topE1rm=topLift.kg?R.e1rm(topLift.kg,topLift.reps):null;
 const overviewCard='<div class="card stack workout-overview"><div class="between"><h3>'+bilingual('Workout overview','Resumo do treino')+'</h3>'+
  (volDelta!=null?'<span class="tag '+(volDelta>=0?'good':'pink')+'">'+(volDelta>=0?'+':'')+volDelta+'% '+bilingual('vs last','vs anterior')+'</span>':'')+'</div>'+
  '<div class="overview-grid">'+
   '<div><small>'+bilingual('Est. calories','Calorias est.')+'</small><strong>≈ '+fmt(cal.totalKcal)+' kcal</strong></div>'+
   '<div><small>'+bilingual('Pace','Ritmo')+'</small><strong>'+(pace?fmt(pace)+' kg/min':'—')+'</strong></div>'+
   '<div><small>'+bilingual('Avg effort','Esforço méd.')+'</small><strong>'+(avgEff?fmt(avgEff)+' / 5':'—')+'</strong></div>'+
   '<div><small>'+bilingual('Top lift','Maior carga')+'</small><strong>'+(topLift.kg?fmt(topLift.kg)+' kg'+(topE1rm?' · 1RM ~'+fmt(topE1rm):''):'—')+'</strong></div>'+
  '</div>'+
  (match?'<div class="row"><span class="tag cyan">♥ '+bilingual('Avg','Méd')+' '+displayStat(rounded(match.avgBpm),'bpm')+'</span>'+
   (match.maxBpm?'<span class="tag pink">'+bilingual('Peak','Pico')+' '+match.maxBpm+' bpm</span>':'')+
   (match.active?'<span class="tag good">'+fmt(Math.round(match.active))+' kcal (Samsung)</span>':'')+
   '<small>'+esc(match.label||match.category)+'</small></div>':'')+
  (topRegions.length?'<small>'+bilingual('Focus muscles: ','Músculos foco: ')+'<strong>'+esc(topRegions.join(' · '))+'</strong>'+(topLift.kg?' · '+esc(topLift.name):'')+'</small>':'')+
  '<p>'+esc(bilingual(
   R.countSets(s)+' working sets across '+doneEntries.length+' exercises in '+duration+(records.length?' with '+records.length+' new personal best'+(records.length>1?'s':'')+' 🏆!':'.')+
   (volDelta!=null?(volDelta>0?' Volume climbed '+volDelta+'% over your previous '+sessionLabel(s)+'.':volDelta<0?' Lighter session ('+volDelta+'% vs last) — smart recovery pacing.':' Matched your previous volume.'):'')+
   (avgEff?' Average intensity landed around '+fmt(avgEff)+'/5.':'' ),
   R.countSets(s)+' séries em '+doneEntries.length+' exercícios ('+duration+')'+(records.length?' com '+records.length+' recorde'+(records.length>1?'s':'')+' 🏆!':'.')+
   (volDelta!=null?(volDelta>0?' Volume +'+volDelta+'% em relação ao último '+sessionLabel(s)+'.':volDelta<0?' Sessão mais leve ('+volDelta+'% vs anterior).':' Mesmo volume da sessão anterior.'):'')+
   (avgEff?' Intensidade média em '+fmt(avgEff)+'/5.':'' )
  ))+'</p></div>';
 return heading(dayLabel(s.date),tr("Reactor Report"),sessionLabel(s))+
 '<div class="card report-art stack">'+(comparison?animalDoodle(comparison.name):'<div>'+icon('bolt')+'</div>')+'<div class="big-number">'+esc(fmt(kg))+" kg</div><small>"+tr("Total logged load")+"</small>"+
 (comparison?"<h3>"+tr("About")+" "+esc(comparisonLabel(comparison))+"</h3><small>"+tr("Approximate comparison ·")+" "+esc(tr('{0} kg each',fmt(comparison.mass)))+'</small>':'')+
 '<div class="row" style="justify-content:center;margin-top:6px">'+button(bilingual('Share card','Compartilhar card'),'share-report',s.id,'share','primary')+
 (window.NativeReactor?.writeHealthWorkout?(s.hcSynced?'<span class="tag good">'+bilingual('Synced to Health Connect ✓','Sincronizado com Health Connect ✓')+'</span>':button(bilingual('Sync to Health Connect','Enviar ao Health Connect'),'write-health-session',s.id,'heart','tonal')):'')+'</div></div>'+
 (records.length?'<div class="card pr-banner row nowrap" style="margin-top:10px"><span class="tile-icon pink">'+icon('trophy')+'</span><div class="grow"><strong>'+bilingual(records.length===1?'New Personal Best!':records.length+' New Personal Bests!',records.length===1?'Novo Recorde Pessoal!':records.length+' Novos Recordes!')+'</strong><br><small>'+esc(records.map(r=>r.name).join(' · '))+'</small></div></div>':'')+
 '<div class="metrics" style="margin-top:10px">'+metric('stack',tr("Working sets"),R.countSets(s))+metric('timer',tr("Duration"),duration)+metric('trophy',tr("New records"),records.length)+'</div>'+
 overviewCard+
 (s.before||s.after||s.note?"<div class=\"card tight\" style=\"margin-top:10px\"><h3>"+tr("Workout check-in")+"</h3><small>"+esc(tr('Energy {0} before · {1} after',s.before??'—',s.after??'—'))+'</small>'+(s.note?'<p class="wrap">'+esc(s.note)+'</p>':'')+'</div>':'')+
 (records.length?section(tr("Personal records"))+'<div class="stack">'+records.map(pr=>'<div class="card row nowrap"><span class="tile-icon pink">'+icon('trophy')+'</span><span><h3>'+esc(pr.name)+'</h3><small>'+esc(pr.detail)+'</small></span></div>').join('')+'</div>':'')+
 calorieReport(s)+liftPulse(s)+mobility(s,true)+watchSummary(s)+section(tr("Muscles worked"))+bodyPanel(R.regions([s],exerciseName),false,true)+section(tr("Effort by region"))+effortPanel(R.regions([s],exerciseName))+
 '<details class="card collapsible-card" style="margin-top:14px"><summary class="between"><span>'+icon('dumbbell')+' '+tr("Workout log")+' · '+doneEntries.length+' '+bilingual('exercises','exercícios')+'</span><small>'+R.countSets(s)+' '+tr("Working sets")+'</small></summary>'+
 '<div class="stack" style="margin-top:12px"><div class="between"><small>'+bilingual('Per-exercise effort trends & projected next target','Tendências de esforço e projeção do próximo treino')+'</small>'+button(tr("Edit"),'edit-session',s.id,'edit','ghost')+'</div>'+logCards+'</div></details>'+
 '<div style="margin-top:12px">'+button(tr("Delete workout"),'delete-session-confirm',s.id,'','warn')+'</div>';
}
function historyPage(){
 const all=[...db.sessions.map(item=>({...item,type:'lift'})),...db.cardio.map(item=>({...item,type:'cardio'}))].sort((a,b)=>b.date.localeCompare(a.date)||(b.ended||0)-(a.ended||0));
 return heading(tr("Training log"),tr("History"),tr("Open a session to review or correct what you logged."))+
 '<div class="stack">'+(all.length?all.map(item=>{
  if(item.type==='lift'){
   const m=linkedSession(item,matchesFor(item));
   const linkedMeta=m?(' · ♥ '+(m.avgBpm?Math.round(m.avgBpm)+' bpm':'')+(m.active?' · '+Math.round(m.active)+' kcal':'')+' ('+(m.label||m.category)+')'):'';
   return tile('dumbbell',sessionLabel(item),dayLabel(item.date)+' · '+fmt(R.volume(item))+' kg · '+R.countSets(item)+tr(" working sets")+linkedMeta,'report',item.id,'pink');
  }
  return tile('run',item.activity,dayLabel(item.date)+' · '+item.minutes+tr(" min · Cardio"),'cardio',item.id,'cyan');
 }).join(''):empty('history',tr("Your log is empty"),tr("Finish a workout or log cardio to start your history."),button(tr("Go to Train"),'nav','train','dumbbell','tonal')))+ '</div>';
}
function cardioDialog(id){
 const item=db.cardio.find(x=>x.id===id);
 const c=item||{date:R.todayKey(),activity:'',minutes:25,distance:'',bpm:'',effort:'',note:''};
 modal(item?tr("Edit cardio session"):tr("Log cardio"),form('cardio',field(tr("Activity"),input('activity',c.activity,tr("e.g. Bike, treadmill, swim"),true))+
 '<div class="form-grid">'+field(tr("Date"),'<input name="date" type="date" max="'+R.todayKey()+'" value="'+esc(c.date)+'" required>')+
 field(tr("Duration (minutes)"),number('minutes',c.minutes,1,720,1,true))+
 field(tr("Distance (km)"),number('distance',c.distance,0,500,.01))+
 field(tr("Average heart rate (bpm)"),number('bpm',c.bpm,25,250))+'</div>'+
 field(tr("Perceived effort"),select('effort',[['',tr("Skip")],[1,tr("1 · Easy")],[2,tr("2 · Light")],[3,tr("3 · Moderate")],[4,tr("4 · Hard")],[5,tr("5 · Very hard")]],c.effort))+
 field(tr("Notes"),notes('note',c.note,tr("How did it feel?"))),tr("Save cardio"),'data-id="'+esc(id||'')+'"')+
 (item?button(tr("Delete cardio"),'delete-cardio-confirm',id,'','warn full'):''));
}
const healthNames={...Object.fromEntries(Object.entries(healthExtra).filter(([key])=>key!=='protein').map(([id,labels])=>[id,labels[0]])),weight:'Weight',height:'Height',sleep:'Sleep',exercise:'Exercise sessions',steps:'Steps',distance:'Distance',heart:'Heart rate',resting:'Resting heart rate'};
function healthSource(value){
 return value==='com.sec.android.app.shealth'?'Samsung Health':value==='com.google.android.apps.fitness'?'Google Fit':value||'Health Connect';
}
function recovery(){
 const last=Array.from({length:7},(_,i)=>R.todayKey(R.shiftDate(new Date(),i-6)));
 const c=db.cardio.filter(item=>item.date>=last[0]&&item.date<=last[6]);
 const l=db.sessions.filter(item=>item.date>=last[0]&&item.date<=last[6]);
 const h=db.health.filter(item=>item.date>=last[0]&&item.date<=last[6]);
 const sleep=h.filter(item=>item.type==='sleep');
 const minutes=c.reduce((sum,item)=>sum+R.num(item.minutes),0);
 const energyPts=last.map(date=>{
  const found=l.filter(s=>s.date===date&&s.before!=null);
  return {label:dayLabel(date,{weekday:'short'}),value:found.length?found.reduce((sum,s)=>sum+s.before,0)/found.length:null};
 });
 const dailyLabel=(date)=>dayLabel(date,{weekday:'short'});
 const stepPts=last.map(date=>{
  const found=preferred(h.filter(s=>s.type==='steps'&&s.date===date));
  return {label:dailyLabel(date),value:found.length?found.reduce((sum,s)=>sum+s.value,0):null};
 });
 const sleepPts=last.map(date=>{
  const found=preferred(sleep.filter(s=>s.date===date));
  return {label:dailyLabel(date),value:found.length?found.reduce((sum,s)=>sum+s.value,0)/60:null};
 });
 const restingPts=last.map(date=>{
  const found=preferred(h.filter(s=>s.type==='resting'&&s.date===date));
  return {label:dailyLabel(date),value:found.length?found.reduce((sum,s)=>sum+s.value,0)/found.length:null};
 });
 const cardioPts=last.map(date=>({label:dailyLabel(date),value:c.filter(item=>item.date===date).reduce((sum,item)=>sum+item.minutes,0)}));
 const timeline=[
  ...db.sessions.map(s=>({date:s.date,sort:s.ended,html:tile('dumbbell',sessionLabel(s),tr("Lifting · ")+fmt(R.volume(s))+tr(" kg · Energy ")+(s.before??'—')+' → '+(s.after??'—'),'report',s.id,'pink')})),
  ...db.cardio.map(s=>({date:s.date,sort:s.ended,html:tile('run',s.activity,s.minutes+' min'+(s.distance?' · '+fmt(s.distance)+' km':'')+(s.bpm?' · '+s.bpm+' bpm':'')+(s.effort?tr(" · Effort ")+s.effort+'/5':''),'cardio',s.id,'cyan')})),
  ...db.health.filter(s=>s.type==='exercise').map(s=>({date:s.date,sort:s.time,html:'<div class="card row nowrap"><span class="tile-icon cyan">'+icon(s.type==='sleep'?'moon':s.type==='exercise'?'run':'heart')+'</span><span class="grow"><h3>'+esc(s.type==='exercise'?(tr(s.label||'Exercise')):tr(healthNames[s.type]||s.type))+'</h3><small>'+esc(healthSource(s.source))+' · '+fmt(s.value)+' '+esc(tr(s.unit))+'</small></span></div>'}))
 ].sort((a,b)=>b.date.localeCompare(a.date)||b.sort-a.sort);
 let previous='';
 const timelineRows=timeline.slice(0,ui.timelineLimit).map(item=>{
  const label=item.date===previous?'':'<span class="date-label">'+esc(dayLabel(item.date,{weekday:'short',day:'numeric',month:'short'}))+'</span>';
  previous=item.date;
  return label+item.html;
 }).join('');
 return heading(tr("Cardio · Sleep · Energy"),tr("Recovery"),tr("See cardio, energy and available health data alongside your lifting."))+
 '<div class="row recovery-tools">'+button(tr("Log cardio"),'cardio',null,'run','primary')+button('Health Connect','health',null,'heart','tonal')+'</div>'+
 aiCue('recovery')+
 section(tr("Last 7 days"),button(bilingual('Daily report','Relatório diário'),'daily',null,'activity','ghost'))+'<div class="metrics">'+metric('run',tr("Manual cardio"),minutes+' min')+metric('dumbbell',tr("Lifting sessions"),l.length)+metric('moon',tr("Days with sleep"),sleepPts.filter(p=>p.value!==null).length)+'</div>'+
 (c.length?section(tr("Manual cardio minutes"))+'<div class="card">'+graph(cardioPts,tr('minutes'),'var(--graph-purple)')+'</div>':'')+
 recoveryOverview(last,l,c,h,stepPts)+section(tr("Energy before lifting"))+'<div class="card">'+graph(energyPts,tr("energy / 5"),'var(--graph-pink)',0,5)+'</div>'+
 section(tr('Daily steps'))+'<div class="card">'+graph(stepPts,tr('steps'),'var(--graph-cyan)')+'</div>'+recoveryCard()+
 section(tr("Imported sleep"))+'<div class="card">'+ (sleep.length?graph(sleepPts,tr("hours"),'var(--graph-cyan)',0,8):"<p class=\"muted\">"+tr("Connect Health Connect to see available sleep sessions.")+"</p>")+'</div>'+
 (restingPts.some(p=>p.value!==null)?section(tr("Resting heart rate"))+'<div class="card">'+graph(restingPts,'bpm','var(--graph-purple)',40,80)+'</div>':'')+
 section(tr("Training & recovery timeline"))+'<div class="stack">'+(timelineRows||empty('heart',tr("No activity yet"),tr("Log cardio or a lift, or import records from Health Connect.")))+
 (timeline.length>ui.timelineLimit?button(tr("Show more"),'show-timeline',null,'plus','tonal full'):'')+'</div>';
}
let healthRequest=null;
function startHealthImport(automatic,history=false){
 if(healthRequest||!window.NativeReactor?.syncHealth)return;
 refreshHealth();
 if(!healthState.permissions.length){
  if(!automatic)toast(tr('Allow at least one record type first.'));
  return;
 }
 const lifts=db.sessions.map(s=>({start:s.started,end:s.ended})).sort((a,b)=>b.end-a.end);
 if(history&&!healthState.history){NativeReactor.requestHealth('["history"]');return;}
 healthRequest={automatic,owner:db};
 NativeReactor.syncHealth((history?"history:":"")+JSON.stringify([...lifts.slice(0,50),...recoveryEvents().map(e=>Math.round(e.end))].slice(0,150)));
 if(!automatic)toast(tr('Reading available records…'));
}
function refreshOnOpen(){
 if(db.settings.autoHealth===true&&!document.hidden&&Date.now()-(db.settings.healthSync||0)>4*3600000)
  startHealthImport(true);
}
function healthDialog(){
 refreshHealth();
 const compatible=healthState.available;
 const fields=Object.entries(healthNames).map(([id,label])=>'<label><input type="checkbox" name="health" value="'+id+'" '+(healthState.permissions.includes(id)||!healthState.permissions.length?'checked':'')+'> '+esc(Object.hasOwn(healthExtra,id)?statName(id):id==="height"?bilingual("Height","Altura"):id==="weight"?bilingual("Weight","Peso"):tr(label))+(healthState.permissions.includes(id)?' ✓':'')+'</label>').join('');
 modal('Health Connect','<p class="muted">'+(compatible?tr("Enable sharing in Samsung Health, then select the records Rep Reactor can read. Import looks back up to 30 days and keeps source labels on device."):tr("Health Connect integration requires Android 14 or later. You can log cardio and energy manually on earlier versions."))+'</p>'+
 (compatible?historyTools()+'<p class="muted">'+bilingual('Heart rate includes daily hourly averages and workout readings. Import reads all granted types. Revoke permissions in Health Connect.','Pulso inclui médias horárias e amostras de treino. A importação lê todas as permissões concedidas. Revogue no Health Connect.')+'</p>'+'<label class="check-line"><input type="checkbox" data-auto-health '+(db.settings.autoHealth?'checked':'')+'> '+bilingual('Refresh on open · every 4 h at most','Atualizar ao abrir · no máximo a cada 4 h')+'</label>'+form('health','<div class="check-grid">'+fields+'</div>',tr("Allow selected types"))+'<div class="row">'+button(tr("Import available data"),'health-sync',null,'refresh','tonal')+(!healthState.writeExercise?button(bilingual('Allow workout sync','Permitir envio de treinos'),'write-health-perm',null,'heart','tonal'):'')+button(tr("Open Health Connect"),'health-settings',null,'gear','ghost')+'</div>':'')+
 (db.health.length?'<small>'+esc(tr('{0} imported items are stored on this device.',db.health.length))+'</small>'+button(tr("Clear imported data"),'clear-health-confirm',null,'','warn full'):''));
}
function refreshHealth(){
 try{
  if(window.NativeReactor)healthState=JSON.parse(NativeReactor.healthStatus());
 }catch{healthState={available:false,permissions:[]};}
}
window.onNativeHealthPermission=()=>{
 if($('dialog').querySelector('[data-form=morning]')){refreshHealth();toast(bilingual('Check background access in Health Connect.','Confira o acesso em segundo plano no Health Connect.'));return;}
 healthDialog();
 if(healthState.permissions.length)toast(tr("Permissions updated. Tap Import available data."));
};
window.onNativeHealthData=(result)=>{
 const request=healthRequest;
 healthRequest=null;
 if(request&&request.owner!==db)return;
 const automatic=request?.automatic;
 if(!result?.ok){toast(tr(result?.error||'Health Connect import failed.'));return;}
 const previous=db.health,priorSync=db.settings.healthSync;
 db.settings.healthSync=Date.now();
 const records=new Map(db.health.map(item=>[item.id,item]));
 for(const item of result.items||[])records.set(item.id,item);
 for(const [id,item] of records)if(['heart-window','pulseHour','hour'].includes(item.type)&&item.time<Date.now()-30*86400000)records.delete(id);
 db.health=[...records.values()].sort((a,b)=>b.time-a.time);
 if(!save()){db.health=previous;db.settings.healthSync=priorSync;return;}
 if(!automatic&&$('dialog').querySelector('[data-form=health]'))close();
 if(!$('dialog').open&&['today','insights','recovery','report'].includes(ui.page))render();
 if(result.errors?.length&&!automatic){
  modal('Health Connect','<p>'+esc(bilingual('Partial import. Retry these unavailable categories later. ','Importação parcial. Tente estas categorias novamente mais tarde. ')+result.errors.join(', '))+'</p>');return;
 }
 if(automatic&&!result.errors?.length)return;
 toast((result.items?.length||0)+tr(" records read")+(result.errors?.length?tr(" · Some record types were unavailable"):''));
};
window.onNativeHealthWrite=(result)=>{
 if(result?.ok&&result.id){
  const s=session(result.id);
  if(s){s.hcSynced=true;save();if(ui.page==='report'&&ui.detail===s.id)render();}
  toast(bilingual('Workout saved to Health Connect.','Treino salvo no Health Connect.'));
 }else toast(result?.error||bilingual('Could not write workout to Health Connect.','Não foi possível enviar o treino ao Health Connect.'));
};
window.onNativeFileResult=(message)=>toast(tr(message));
window.onNativeRestore=(content)=>parseRestore(content);
function settings(){
 const appearance=appearancePanel();
 return heading(tr("App setup"),tr("Settings"),tr("Adjust your training week, timers, data and permissions."))+
 '<div class="stack">'+appearance+tile('spark','Gemini',bilingual('Optional coaching · manage API key and model','Orientação opcional · gerenciar chave e modelo'),'coach',null,'cyan')+profilePanel()+watchSettings()+'<div class="card stack"><h3>'+tr("Training preferences")+"</h3>"+
 form('settings',field(tr("Missed workout behavior"),select('rotation',[['calendar',tr('Follow the calendar')],['cycle',tr('Resume scheduled routine order')]],db.settings.rotation))+
 '<div class="form-grid">'+field(tr("Default rest (seconds)"),number('rest',db.settings.rest,15,600,1,true))+field(bilingual('Time goal (min) · no limit','Meta (min) · sem limite'),number('minutes',db.settings.minutes,1,1440,1,true))+'</div>'+
 "<small>"+tr('Your calendar shows the weekday plan. The sequence preference changes the suggestion on Today.')+"</small>")+'</div>'+
 tile('person',tr("Weekly muscle targets"),tr("Choose your direct-set targets by body region"),'targets',null)+tile('heart','Health Connect',tr("Manage allowed types and import records"),'health',null,'cyan')+
 "<div class=\"card stack\"><h3>"+tr("Backup and export")+"</h3><small>"+tr("Backup includes workouts, settings, custom exercises, cardio and any imported health records.")+"</small>"+
 button(tr("Export backup"),'backup',null,'download','tonal full')+button(tr("Export sets as CSV"),'csv',null,'download','tonal full')+button(tr("Restore backup"),'restore',null,'history','ghost full')+'</div>'+
 (window.NativeReactor?.privacy?tile('spark',bilingual('Privacy and health data','Privacidade e dados de saúde'),bilingual('Permissions, sharing and deletion','Permissões, compartilhamento e exclusão'),'privacy',null):'')+
 tile('photo',tr('Image credits'),tr('Credits for resized demonstration photos and their licenses.'),'image-credits',null)+
 '<div class="card tight"><h3>Rep Reactor</h3><small>'+bilingual('Version 2.1.1 · Health Connect is read-only. Gemini and Drive exports are optional.','Versão 2.1.1 · Health Connect somente leitura. Gemini e Drive são opcionais.')+'</small></div></div>';
}
function targetsDialog(){
 modal(tr("Weekly muscle targets"),form('targets',"<p class=\"muted\">"+tr("Targets use direct working sets. Set a region to zero to skip its weekly target.")+"</p><div class=\"form-grid\">"+R.REGIONS.map((r,i)=>field(tr(r),number('target-'+i,db.settings.targets[r],0,100,1,true))).join('')+'</div>'));
}
function exportFile(name,type,content){
 if(window.NativeReactor){NativeReactor.saveFile(name,type,content);return;}
 const url=URL.createObjectURL(new Blob([content],{type}));
 const link=document.createElement('a');link.href=url;link.download=name;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function csv(){
 const row=(cells)=>cells.map(value=>{
  const raw=String(value??'');
  const safe=/^[=+@\-\t\r]/.test(raw)?"'"+raw:raw;
  return '"'+safe.replaceAll('"','""')+'"';
 }).join(',');
 const rows=[row([tr("Date"),tr("Routine"),tr("Exercise"),tr("Main muscle"),tr("Tracking"),tr("Load kg"),tr("Completed reps or seconds"),tr("Reps in reserve"),tr("Missed rep"),tr("Warm-up"),tr("Energy before"),tr("Energy after"),tr("Exercise note"),tr("Workout note")])];
 for(const s of db.sessions)for(const e of s.entries)for(const t of e.sets.filter(t=>t.done)){
  rows.push(row([s.date,R.isStarterRoutine(s.routine)?s.routine:sessionName(s),e.exercise.name,e.exercise.primary,e.exercise.mode,t.kg,t.reps,t.rir,t.failed,t.warm,s.before,s.after,e.note,s.note]));
 }
 exportFile('rep-reactor-sets-'+R.todayKey()+'.csv','text/csv',rows.join('\r\n')+'\r\n');
}
function validBackup(data){
 const obj=(v)=>v&&typeof v==='object'&&!Array.isArray(v);
 const text=(v)=>typeof v==='string';
 const finite=(v)=>typeof v==='number'&&Number.isFinite(v);
 const arr=(v,check,max=50000)=>Array.isArray(v)&&v.length<=max&&v.every(check);
 const fieldNum=(v)=>v===''||finite(v)||(text(v)&&v!==''&&Number.isFinite(Number(v)));
 const date=(v)=>text(v)&&/^\d{4}-\d\d-\d\d$/.test(v)&&R.todayKey(R.dateOf(v))===v;
 const exercise=(e)=>obj(e)&&text(e.id)&&text(e.name)&&R.REGIONS.includes(e.primary)&&arr(e.secondary,r=>R.REGIONS.includes(r),17)&&Object.hasOwn(R.MODES,e.mode)&&finite(e.min)&&finite(e.max)&&finite(e.step)&&text(e.note)&&(e.demo===undefined||e.demo==='none'||Object.hasOwn(EXERCISE_IMAGES,e.demo));
 const set=(s)=>obj(s)&&text(s.id)&&fieldNum(s.kg)&&fieldNum(s.reps)&&fieldNum(s.rir)&&typeof s.failed==='boolean'&&typeof s.warm==='boolean'&&typeof s.done==='boolean';
 const workout=(s)=>obj(s)&&text(s.id)&&text(s.routine)&&text(s.name)&&date(s.date)&&finite(s.started)&&(s.ended===null||finite(s.ended))&&[s.before,s.after].every(n=>n===null||[1,2,3,4,5].includes(n))&&text(s.note)&&arr(s.entries,e=>obj(e)&&text(e.id)&&exercise(e.exercise)&&arr(e.sets,set,1000)&&text(e.note),1000);
 const slot=(s)=>obj(s)&&text(s.id)&&data.exercises.some(x=>x.id===s.exercise)&&Number.isInteger(s.sets)&&s.sets>=1&&s.sets<=20&&Object.hasOwn(kindLabel,s.kind)&&text(s.replaces);
 const routineEntry=(r)=>obj(r)&&text(r.id)&&/^[a-z0-9-]+$/i.test(r.id)&&!['Free','rest','weekly','all','same'].includes(r.id)&&
  text(r.name)&&text(r.focus)&&arr(r.slots,slot,1000)&&(r.archived===undefined||typeof r.archived==='boolean')&&
  (r.customTitle===undefined||typeof r.customTitle==='boolean');
 const hasSchedule=()=>{
  if(data.schedule===undefined)return true;
  const id=(value)=>value===null||data.routines.some(r=>r.id===value);
  const schedule=data.schedule;
  return obj(schedule)&&arr(schedule.week,id,7)&&schedule.week.length===7&&obj(schedule.dates)&&
   Object.entries(schedule.dates).every(([key,value])=>date(key)&&id(value));
 };
 return obj(data)&&data.version===1&&arr(data.exercises,exercise,10000)&&arr(data.routines,routineEntry,1000)&&new Set(data.routines.map(r=>r.id)).size===data.routines.length&&hasSchedule()&&
 arr(data.sessions,s=>workout(s)&&finite(s.ended))&&(data.draft===null||workout(data.draft)&&data.draft.ended===null)&&
 arr(data.cardio,x=>obj(x)&&text(x.id)&&text(x.activity)&&date(x.date)&&finite(x.ended)&&finite(x.minutes)&&fieldNum(x.distance)&&fieldNum(x.bpm)&&fieldNum(x.effort)&&text(x.note))&&
 arr(data.health,x=>obj(x)&&text(x.id)&&(Object.hasOwn(healthNames,x.type)||['heart-window','hour','pulseHour','pulseDay','protein','meal','fatReading'].includes(x.type))&&date(x.date)&&finite(x.time)&&finite(x.value)&&text(x.source)&&text(x.unit),500000)&&obj(data.settings)&&
 ['calendar','cycle'].includes(data.settings.rotation)&&finite(data.settings.rest)&&finite(data.settings.minutes)&&obj(data.settings.targets)&&R.REGIONS.every(r=>finite(data.settings.targets[r]))&&
 (data.measurements===undefined||obj(data.measurements)&&Object.entries(data.measurements).every(([day,v])=>date(day)&&obj(v)&&Object.entries(v).every(([k,n])=>k==='stress'?Number.isInteger(n)&&n>=1&&n<=5:['waist','hips','chest'].includes(k)&&finite(n)&&n>=10&&n<=300)))&&
 (data.reviews===undefined||obj(data.reviews)&&Object.values(data.reviews).every(v=>obj(v)&&finite(v.time)&&text(v.answer)))&&
 (data.settings.age==null||Number.isInteger(data.settings.age)&&data.settings.age>=18&&data.settings.age<=100)&&
 (data.settings.height==null||finite(data.settings.height)&&data.settings.height>=100&&data.settings.height<=250)&&
 (!data.settings.reminder||/^([01]\d|2[0-3]):[0-5]\d$/.test(data.settings.reminder))&&
 (data.settings.weights===undefined||obj(data.settings.weights)&&Object.entries(data.settings.weights).every(([d,v])=>date(d)&&finite(v)&&v>=25&&v<=400))&&
 (data.settings.bodyMass==null||(finite(data.settings.bodyMass)&&data.settings.bodyMass>=25&&data.settings.bodyMass<=400))&&
 (data.settings.theme===undefined||THEMES.includes(data.settings.theme))&&(data.settings.language===undefined||LANGUAGES.includes(data.settings.language));
}
let restoreCandidate=null;
function parseRestore(content){
 try{
  if(content.length>100000000)throw new Error();
  const parsed=JSON.parse(content);
  if(!validBackup(parsed))throw new Error();
  restoreCandidate=R.withSchedule(R.withCatalog(parsed));
  confirmAction(tr("Replace local records?"),tr('This backup contains {0} workouts and {1} cardio sessions. Restoring will replace your current routines, workouts and settings.',parsed.sessions.length,parsed.cardio.length),'confirm-restore',null,tr('Replace with backup'));
 }catch{toast(tr("This file is not a supported Rep Reactor backup."));}
}
const actions={...reviewActions,...dashboardActions,...trainingActions,
 'review-prev'(){ui.reviewMonth=(ui.reviewMonth||0)-1;render();},
 'review-next'(){ui.reviewMonth=Math.min(0,(ui.reviewMonth||0)+1);render();},
 'begin-set':beginSet,
 'show-on-watch':chooseWatchExercise,
 'calendar-date':calendarDate,
 'previous-month'(){moveCalendarMonth(-1);},
 'next-month'(){moveCalendarMonth(1);},
 'edit-week':editWeek,
 'plan-date':editCalendarDate,
 'edit-routine':editRoutine,
 'archive-routine':archiveRoutine,
 'commit-archive'(id){setArchived(routine(id),true);},
 'demonstration'(token){
  const [scope,id]=token.split('|');
  const x=scope==='entry'?entry(id)?.exercise:ex(id);
  if(!x)return;
  const search=$('dialog').open&&$('picker-filter');
  if(search)previewReturn={scope:search.dataset.scope,id:search.dataset.context,view:{...catalogViews.picker}};
  showDemonstration(x);
 },
 'picker-multiple'(){
  const view=catalogViews.picker;
  view.multiple=!view.multiple;
  view.selected=[];
  refreshCatalog('picker');
 },
 'toggle-exercise'(id){
  const view=catalogViews.picker;
  view.selected=view.selected.includes(id)?view.selected.filter(value=>value!==id):[...view.selected,id];
  refreshCatalog('picker');
 },
 'add-selected'(){
  const r=routine($('picker-filter')?.dataset.context);
  const ids=catalogViews.picker.selected.filter(id=>ex(id));
  if(!r||r.archived||!ids.length)return;
  const previous=r.slots;
  r.slots=[...previous,...ids.map(exercise=>({id:R.uid(),exercise,sets:2,kind:'work',replaces:''}))];
  if(!save()){r.slots=previous;return;}
  close();
  render();
  toast(tr('Exercises added to your routine.'));
 },
 'more-exercises'(panel){
  catalogViews[panel].limit+=PAGE_SIZE;
  refreshCatalog(panel);
 },
 'image-credits'(){showImageCredits();},
 'credit-link'(id){
  if(!Object.hasOwn(CREDIT_LINKS,id))return;
  if(window.NativeReactor?.openCredit)window.NativeReactor.openCredit(id);
  else window.open(CREDIT_LINKS[id],'_blank','noopener');
 },
 nav(id){close();if(id==='calendar'&&!ui.calendarDay)calendarDate();else screen(id);},
 routine(id){ui.routine=id;screen('routine');},
 start:openWorkout,
 resume(){close();screen('work');},
 'discard-confirm'(){confirmAction(tr("Discard this workout?"),tr("Any sets in the active workout will be removed. Completed workouts stay in your history."),'discard',null,tr("Discard workout"));},
 discard(){db.draft=null;save();close();screen('train');},
 'share-report'(id){openShareDialog(id);},
 'share-photo'(){$('share-photo-input')?.click();},
 'share-photo-clear'(){shareState.photo=null;openShareDialog(shareState.sessionId);},
 'share-format'(){shareState.square=!shareState.square;openShareDialog(shareState.sessionId);},
 async 'share-send'(){
  const canvas=$('share-canvas'),s=session(shareState.sessionId);
  if(!canvas||!s)return;
  await drawShareCard(canvas,shareCardOptions(s));
  const dataUrl=canvas.toDataURL('image/png');
  const name='rep-reactor-'+s.date+'.png';
  if(window.NativeReactor?.shareImage){NativeReactor.shareImage(dataUrl,name);return;}
  if(navigator.share&&navigator.canShare){
   const blob=await (await fetch(dataUrl)).blob();
   const file=new File([blob],name,{type:'image/png'});
   if(navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Rep Reactor'});return;}
  }
  actions['share-save']();
 },
 async 'share-save'(){
  const canvas=$('share-canvas'),s=session(shareState.sessionId);
  if(!canvas||!s)return;
  await drawShareCard(canvas,shareCardOptions(s));
  const dataUrl=canvas.toDataURL('image/png');
  const name='rep-reactor-'+s.date+'.png';
  if(window.NativeReactor?.saveFile){
   NativeReactor.saveFile(name,'image/png','base64:'+dataUrl.slice('data:image/png;base64,'.length));
  }else{
   const link=document.createElement('a');link.href=dataUrl;link.download=name;link.click();
  }
 },
 close,
 report(id){close();showReport(id);},
 compare(){ui.comparison++;render();},
 finish:finishDialog,
 rest(){if(db.draft){db.draft.restEnd=Date.now()+db.settings.rest*1000;updateWork();}},
 'rest-reset'(){if(db.draft){delete db.draft.restEnd;updateWork();}},
 'pick-routine'(id){picker('routine',id);},
 'pick-session'(){picker('session','');},
 'pick-ex'(token){
  const [scope,id,exerciseId]=token.split('|'),x=ex(exerciseId);
  if(scope==='routine')slotForm(routine(id),x);
  else addToWorkout(x,scope,id);
 },
 'use-quick'(token){
  const [scope,id,slotId]=token.split('|');
  const slot=routine(active()?.routine)?.slots.find(s=>s.id===slotId);
  if(slot)addToWorkout(ex(slot.exercise),scope,id,slot.kind==='swap'?{...slot,kind:'work'}:slot);
 },
 custom(token){
  const [scope,id]=token.split('|');
  exerciseForm(scope,id);
 },
 'edit-ex'(id){exerciseForm('library','',ex(id));},
 variant(id){
  const x=ex(id);
  if(!x)return;
  exerciseForm('library','');
  const form=$('dialog').querySelector('form');
  const patch={name:(exerciseName(x)+tr(" · variant")).slice(0,95),primary:x.primary,mode:x.mode,min:x.min,max:x.max,step:x.step,note:x.note};
  for(const [key,value] of Object.entries(patch))form.elements.namedItem(key).value=value;
  form.querySelectorAll('[name=secondary]').forEach(box=>{box.checked=x.secondary.includes(box.value);});
  form.querySelector('details').open=!!x.secondary.length;
  form.elements.namedItem('demo').value=demoId(x)||'none';
 },
 'edit-slot'(id){const r=routine(ui.routine),slot=r.slots.find(s=>s.id===id);if(slot)slotForm(r,ex(slot.exercise),slot);},
 'delete-slot'(id){
  const r=routine(ui.routine);
  r.slots=r.slots.filter(s=>s.id!==id);save();close();render();
 },
 'move-up'(id){moveSlot(id,-1);},
 'move-down'(id){moveSlot(id,1);},
 'entry-options'(id){
  const e=entry(id);
  if(!e)return;
  modal(tr("Exercise options"),'<p class="muted">'+esc(exerciseName(e.exercise))+'</p>'+button(tr("Substitute exercise"),'replace-entry',id,'swap','tonal full')+
   button(tr("Remove exercise"),'delete-entry-confirm',id,'','warn full'));
 },
 'replace-entry'(id){picker('replacement',id);},
 'delete-entry-confirm'(id){confirmAction(tr("Remove exercise?"),tr("This will remove the exercise and its sets from this workout."),'delete-entry',id,tr("Remove exercise"));},
 'delete-entry'(id){const s=active();s.entries=s.entries.filter(e=>e.id!==id);close();updateWork();},
 'add-set'(id){addSet(id,false,false);},
 'add-warm'(id){addSet(id,true,false);},
 'copy-set'(id){addSet(id,false,true);},
 'set-options'(id){
  const [entryId,setId]=id.split('|'),set=entry(entryId)?.sets.find(t=>t.id===setId);
  if(!set)return;
  modal(tr("Set options"),(set.done?button(tr('Undo'),'done',id,'','tonal full'):'')+button(set.warm?tr("Mark as working set"):tr("Mark as warm-up"),'toggle-warm',id,'stack','tonal full')+button(tr("Delete set"),'delete-set',id,'','warn full'));
 },
 'toggle-warm'(id){const [a,b]=id.split('|'),t=entry(a)?.sets.find(t=>t.id===b);if(t)t.warm=!t.warm;close();updateWork();},
 'delete-set'(id){const [a,b]=id.split('|'),e=entry(a);if(e)e.sets=e.sets.filter(t=>t.id!==b);close();updateWork();},
 done(id){
  const [a,b]=id.split('|'),e=entry(a),t=e?.sets.find(t=>t.id===b);
  if(!t)return;
  if(!t.done){
   const workout=active();
   if(!ui.editSession&&workout.entries.some(row=>row.sets.some(other=>other!==t&&other.started&&!other.ended&&!other.done))){
    toast(tr('End the current set first.'));return;
   }
   if(!ui.editSession&&t.started&&!t.ended)closeEffort(t,workout);
   const issue=validateSet(t,e.exercise);
   if(issue){if(t.ended)updateWork();toast(issue);return;}
   if(!ui.editSession&&!t.ended)closeEffort(t,workout);
  }
  if(t.done){delete t.started;delete t.ended;delete t.loggedAt;delete t.watchPulse;delete t.custom;close();}
  else carryForward(e,t);
  t.done=!t.done;
  updateWork();
 },
 failure(id){const [a,b]=id.split('|'),t=entry(a)?.sets.find(t=>t.id===b);if(t){t.failed=!t.failed;updateWork();}},
 apply(id){
  const e=entry(id);
  if(!e)return;
  const rec=R.progression(db,e.exercise,Math.max(1,e.sets.filter(t=>!t.warm).length));
  if(rec.increase)e.sets.filter(t=>!t.done&&!t.warm).forEach(t=>{t.kg=rec.weight;t.reps=e.exercise.min;});
  updateWork();
 },
 'edit-session'(id){
  const s=session(id);
  if(!s)return;
  ui.editSession=JSON.parse(JSON.stringify(s));ui.page='work';render();$('main').scrollTop=0;
 },
 'commit-edit'(){
  const copy=ui.editSession;
  if(!copy?.date){toast(tr("Choose a valid workout date."));return;}
  if(!copy.entries.some(e=>e.sets.some(t=>t.done))){toast(tr("Keep at least one completed set, or delete the session."));return;}
  const issue=copy.entries.flatMap(e=>e.sets.filter(t=>t.done).map(t=>validateSet(t,e.exercise))).find(Boolean);
  if(issue){toast(issue);return;}
  const original=session(copy.id);
  if(original.date!==copy.date){
   const start=new Date(copy.started),day=R.dateOf(copy.date);
   day.setHours(start.getHours(),start.getMinutes(),start.getSeconds(),start.getMilliseconds());
   for(const e of copy.entries)for(const t of e.sets)for(const key of ['started','ended','loggedAt'])if(t[key])t[key]+=day.getTime()-original.started;
   for(const e of copy.entries)for(const t of e.sets)if(t.watchPulse){
    t.watchPulse.first+=day.getTime()-original.started;
    t.watchPulse.last+=day.getTime()-original.started;
   }
   delete copy.healthId;
   copy.ended=day.getTime()+(original.ended-original.started);copy.started=day.getTime();
  }
  db.sessions=db.sessions.map(s=>s.id===copy.id?copy:s);save();showReport(copy.id);toast(tr("Workout updated."));
 },
 'delete-session-confirm'(id){confirmAction(tr("Delete workout?"),tr("The workout and its sets will be removed from history and charts."),'delete-session',id,tr("Delete workout"));},
 'delete-session'(id){db.sessions=db.sessions.filter(s=>s.id!==id);save();close();screen('history');},
 region(id){if(R.REGIONS.includes(id)){ui.region=id;render();}},
 'show-timeline'(){ui.timelineLimit+=40;render();},
 'week-prev'(){ui.week--;render();},
 'week-next'(){ui.week=Math.min(0,ui.week+1);render();},
 cardio:cardioDialog,
 'delete-cardio-confirm'(id){confirmAction(tr("Delete cardio?"),tr("This removes the manually logged session."),'delete-cardio',id,tr("Delete cardio"));},
 'delete-cardio'(id){db.cardio=db.cardio.filter(s=>s.id!==id);save();close();render();},
 health:healthDialog,
 'health-sync'(){startHealthImport(false);},
 'write-health-perm'(){window.NativeReactor?.requestHealth?.('["writeExercise"]');},
 'write-health-session'(id){
  const s=session(id);
  if(!s)return;
  refreshHealth();
  if(!healthState.writeExercise){window.NativeReactor?.requestHealth?.('["writeExercise"]');return;}
  const cal=estimateSessionCalories(s);
  window.NativeReactor?.writeHealthWorkout?.(JSON.stringify({id:s.id,title:sessionLabel(s),started:s.started,ended:s.ended,kcal:cal.totalKcal||0}));
 },
 'privacy'(){window.NativeReactor?.privacy?.();},
 'health-settings'(){window.NativeReactor?.openHealthSettings();},
 'clear-health-confirm'(){confirmAction(tr("Clear imported data?"),tr("This removes copies stored in Rep Reactor."),'clear-health',null,tr("Clear data"));},
 'clear-health'(){if(healthRequest)healthRequest.owner=null;db.settings.autoHealth=false;db.health=[];window.NativeReactor?.resetMorning?.();delete db.reviews;delete db.settings.healthSync;coachAnswer='';reviewRequest=null;pendingReview=null;for(const s of db.sessions)delete s.healthId;save();close();render();},
 targets:targetsDialog,
 backup(){exportFile('rep-reactor-backup-'+R.todayKey()+'.json','application/json',JSON.stringify(db,null,2));},
 csv,
 restore(){if(window.NativeReactor)NativeReactor.restoreFile();else $('restore-file').click();},
 'confirm-restore'(){
  if(!restoreCandidate)return;
  const previous=db;db=restoreCandidate;window.NativeReactor?.resetMorning?.();db.settings.autoHealth=false;coachAnswer='';reviewRequest=null;pendingReview=null;
  if(!save()){db=previous;return;}
  restoreCandidate=null;close();screen('today');toast(tr("Backup restored."));
 }
};
function addSet(id,warm,copy){
 const e=entry(id);
 if(!e)return;
 const previous=[...e.sets].reverse().find(t=>t.done&&t.warm===warm)||[...e.sets].reverse().find(t=>t.warm===warm);
 const newSet={id:R.uid(),kg:previous?previous.kg:'',reps:copy&&previous?previous.reps:e.exercise.min,rir:'',failed:false,done:false,warm};
 if(warm)e.sets.splice(e.sets.findIndex(s=>!s.warm)<0?e.sets.length:e.sets.findIndex(s=>!s.warm),0,newSet);
 else e.sets.push(newSet);
 updateWork();
 requestAnimationFrame(()=>$('set-'+newSet.id)?.querySelector('input')?.focus({preventScroll:true}));
}
const submissions={...reviewSubmissions,
 profile:saveProfile,
 alerts(form,data){
  db.settings.reminder=data.get('time');
  window.NativeReactor?.allowAlerts?.();
  if(save())toast(tr('Preferences saved.'));
 },
 routine:saveRoutine,
 'weekly-schedule':saveWeek,
 'calendar-date':saveCalendarDate,
 finish(form,data){
  const s=db.draft;
  if(!s)return;
  const issue=s.entries.flatMap(e=>e.sets.filter(t=>t.done).map(t=>validateSet(t,e.exercise))).find(Boolean);
  if(issue){toast(issue);return;}
  s.after=data.get('after')===''?null:Number(data.get('after'));
  s.entries=s.entries.filter(e=>e.sets.some(t=>t.done));
  s.ended=Date.now();delete s.restEnd;
  db.sessions.push(s);db.draft=null;save();close();haptic('finish');showReport(s.id);
 },
 exercise(form,data){
  const d=form.dataset;
  const enteredName=data.get('name').trim();
  const original=ex(d.exercise);
  const name=original&&enteredName===exerciseName(original)?original.name:enteredName;
  const min=Number(data.get('min')),max=Number(data.get('max'));
  const step=Number(data.get('step'));
  if(!name){toast(tr("Enter an exercise name."));return;}
  if(max<min){toast(tr("The upper target must be at least the lower target."));return;}
  const x={id:d.exercise||R.uid(),name,primary:data.get('primary'),secondary:data.getAll('secondary').filter(r=>r!==data.get('primary')),min,max,step,mode:data.get('mode'),note:data.get('note').trim()};
  const demo=data.get('demo');
  if(demo==='none'||Object.hasOwn(EXERCISE_IMAGES,demo))x.demo=demo;
  if(d.exercise){
   if(original.mode!==x.mode&&(R.history(db,x.id).length||db.draft?.entries.some(e=>e.exercise.id===x.id))){
    toast(tr("Use “Create separate variant” to change tracking when this exercise has logs."));return;
   }
   db.exercises=db.exercises.map(item=>item.id===x.id?x:item);
  }else{
   const slots=data.getAll('routines').map(routine);
   const kind=data.get('kind');
   const replaces=data.get('replaces');
   if(kind==='swap'&&slots.some(r=>!r.slots.some(s=>s.exercise===replaces&&s.kind==='work'))){
    toast(tr("Choose a working exercise that is in each selected routine."));return;
   }
   db.exercises.push(x);
   for(const r of slots)insertSlot(r,{id:R.uid(),exercise:x.id,sets:Number(data.get('sets')),kind,replaces:kind==='swap'?replaces:''},data.get('position'));
   if(data.has('useToday')&&active()){
    addToWorkout(x,d.scope,d.id,{id:R.uid(),exercise:x.id,sets:Number(data.get('sets')),kind:kind==='warmup'?'warmup':'work'});
   }
  }
  save();close();render();toast(d.exercise?tr("Exercise updated."):tr("Exercise added to your library."));
 },
 slot(form,data){
  const r=routine(form.dataset.routine);
  const kind=data.get('kind'),replaces=data.get('replaces');
  if(kind==='swap'&&!replaces){toast(tr("Select a working exercise to substitute."));return;}
  const slot={id:form.dataset.slot||R.uid(),exercise:form.dataset.exercise,sets:Number(data.get('sets')),kind,replaces:kind==='swap'?replaces:''};
  if(form.dataset.slot)r.slots=r.slots.filter(s=>s.id!==form.dataset.slot);
  insertSlot(r,slot,data.get('position'));
  save();close();render();toast(tr("Routine updated."));
 },
 cardio(form,data){
  const activity=data.get('activity').trim();
  if(!activity){toast(tr("Enter an activity name."));return;}
  const prior=db.cardio.find(item=>item.id===form.dataset.id);
  const item={id:prior?.id||R.uid(),date:data.get('date'),ended:prior?.ended||Date.now(),activity,minutes:Number(data.get('minutes')),distance:data.get('distance'),bpm:data.get('bpm'),effort:data.get('effort'),note:data.get('note').trim()};
  db.cardio=prior?db.cardio.map(c=>c.id===item.id?item:c):[...db.cardio,item];
  save();close();screen('recovery');toast(tr("Cardio saved."));
 },
 settings(form,data){
  db.settings.rotation=data.get('rotation');db.settings.rest=Number(data.get('rest'));db.settings.minutes=Number(data.get('minutes'));
  save();render();toast(tr("Preferences saved."));
 },
 targets(form,data){
  R.REGIONS.forEach((region,i)=>{db.settings.targets[region]=Number(data.get('target-'+i));});
  save();close();render();toast(tr("Weekly targets saved."));
 },
 health(form,data){
  const items=data.getAll('health');
  if(!items.length){toast(tr("Choose the record types you want to allow."));return;}
  window.NativeReactor?.requestHealth(JSON.stringify(items));
 }
};
$('dialog').addEventListener('cancel',event=>{if(previewReturn){event.preventDefault();close();}});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-act]');
 if(!button||button.disabled)return;
 const act=button.dataset.act;
 haptic(act==='start'||act==='coach-refresh'||act==='finish'?'heavy':act==='nav'||act==='review-mode'||act==='review-focus'?'tick':'tap');
 actions[act]?.(button.dataset.id||'');
});
document.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&['kg','reps'].includes(event.target.dataset.setField)){
  event.preventDefault();changeSet(event.target,true);event.target.blur();updateWork();return;
 }
 const target=event.target.closest('.body-part[role=button]');
 if(target&&['Enter',' '].includes(event.key)){
  event.preventDefault();
  actions.region(target.dataset.id);
  [...document.querySelectorAll('.body-part[role=button]')].find(part=>part.dataset.id===target.dataset.id)?.focus({preventScroll:true});
 }
});
document.addEventListener('submit',event=>{
 const form=event.target.closest('[data-form]');
 if(!form)return;
 event.preventDefault();
 submissions[form.dataset.form]?.(form,new FormData(form));
});
document.addEventListener('input',event=>{
 const field=event.target, d=field.dataset;
 if(d.setField)changeSet(field);
 if(d.sessionField&&active()){
  const name=d.sessionField;
  active()[name]=['before','after'].includes(name)?field.value===''?null:Number(field.value):field.value;
  if(name==='before'&&$('coach')){
   $('coach').textContent=coaching(active());
   $('main').classList.toggle('steady',!!active().before&&active().before<=3);
  }
  if(!ui.editSession)save();
 }
 if(d.entryNote){
  const e=entry(d.entryNote);
  if(e)e.note=field.value;
  if(!ui.editSession)save();
 }
 if(d.catalog&&field.type==='search'){
  Object.assign(catalogViews[d.catalog],{query:field.value,limit:PAGE_SIZE});
  refreshCatalog(d.catalog);
 }
 if(field.id==='share-dim'){shareState.dim=Number(field.value);renderSharePreview();}
});
document.addEventListener('change',async event=>{
 const field=event.target;
 if(field.hasAttribute('data-auto-health')){
  db.settings.autoHealth=field.checked;
  save();return;
 }
 if(field.hasAttribute('data-link-session')){
  const s=session(ui.detail);
  if(s){s.healthId=field.value;save();render();}
  return;
 }
 if(field.hasAttribute('data-recovery-event')){ui.recoveryIndex=Number(field.value);render();return;}
 const {catalog,facet}=field.dataset;
 if(catalog&&facet){
  Object.assign(catalogViews[catalog],{[facet]:field.value,limit:PAGE_SIZE});
  refreshCatalog(catalog);
 }
 if(field.dataset.appearance){
  changeAppearance(field);
  return;
 }
 if(field.hasAttribute('data-region-select')){
  actions.region(field.value);
  document.querySelector('[data-region-select]')?.focus({preventScroll:true});
 }
 if(field.dataset.chart){
  const key={exercise:'chartExercise',routine:'chartRoutine',metric:'chartMetric',at:'period'}[field.dataset.chart];
  ui[key]=field.value;
  if(key==='chartExercise'){ui.chartRoutine='all';ui.period='all';}
  if(key==='chartRoutine')ui.period='all';
  render();
 }
 if(field.id==='share-animal'){shareState.showAnimal=field.checked;renderSharePreview();return;}
 if(field.id==='share-photo-input'){
  const file=field.files[0];
  if(file){
   const reader=new FileReader();
   reader.onload=()=>{
    const img=new Image();
    img.onload=()=>{shareState.photo=img;openShareDialog(shareState.sessionId);};
    img.onerror=()=>toast(bilingual('Could not load that photo.','Não foi possível abrir essa foto.'));
    img.src=reader.result;
   };
   reader.readAsDataURL(file);
  }
  field.value='';
  return;
 }
 if(field.id==='restore-file'){
  const file=field.files[0];
  if(file?.size>100000000)toast(tr("This backup is too large to restore."));
  else if(file){try{parseRestore(await file.text());}catch{toast(tr("Could not read that backup."));}}
  field.value='';
 }
});
document.addEventListener('pointerdown',event=>{
 const handle=event.target.closest('[data-drag-handle]');
 if(!handle||event.pointerType==='mouse')return;
 const card=handle.closest('[data-slot]');
 dragPointer={id:event.pointerId,from:card.dataset.slot,to:card};
 handle.setPointerCapture(event.pointerId);
 card.classList.add('drag-target');
});
document.addEventListener('pointermove',event=>{
 if(dragPointer?.id!==event.pointerId)return;
 const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-slot]');
 if(target&&target!==dragPointer.to){
  dragPointer.to?.classList.remove('drag-target');
  dragPointer.to=target;target.classList.add('drag-target');
 }
 if(event.clientY<130)$('main').scrollBy(0,-12);
 if(event.clientY>window.innerHeight-105)$('main').scrollBy(0,12);
});
function endPointer(event){
 if(dragPointer?.id!==event.pointerId)return;
 const {from,to}=dragPointer;dragPointer=null;
 to?.classList.remove('drag-target');
 if(event.type==='pointerup'&&to)reorder(from,to.dataset.slot);
}
document.addEventListener('pointerup',endPointer);
document.addEventListener('pointercancel',endPointer);
function reorder(from,to){
 const r=routine(ui.routine);
 if(!r)return;
 const a=r.slots.findIndex(s=>s.id===from),b=r.slots.findIndex(s=>s.id===to);
 if(a<0||b<0||a===b)return;
 const [slot]=r.slots.splice(a,1);r.slots.splice(b,0,slot);save();render();
}
document.addEventListener('dragstart',event=>{
 const card=event.target.closest('[data-slot]');
 if(card){dragSlot=card.dataset.slot;event.dataTransfer.setData('text/plain',dragSlot);event.dataTransfer.effectAllowed='move';}
});
document.addEventListener('dragover',event=>{if(dragSlot&&event.target.closest('[data-slot]'))event.preventDefault();});
document.addEventListener('drop',event=>{
 const card=event.target.closest('[data-slot]');
 if(!dragSlot||!card)return;
 event.preventDefault();
 reorder(dragSlot,card.dataset.slot);
 dragSlot=null;
});
document.addEventListener('dragend',()=>{dragSlot=null;});
window.reactorBack=()=>{
 if($('dialog').open){close();return true;}
 if(navStack.length){
  const prev=navStack.pop();
  screen(prev,false,true);
  return true;
 }
 if(ui.page!=='today'){
  screen('today',false,true);
  return true;
 }
 return false;
};
{
 let sx=0,sy=0,st=0,track=false;
 const mainEl=$('main');
 mainEl.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||$('dialog').open)return;
  if(!tabs.some(t=>t[0]===ui.page))return;
  const t=e.touches[0];
  if(t.clientX<32||t.clientX>window.innerWidth-32)return;
  if(e.target.closest('input,select,textarea,.drag-handle,pre,.weights'))return;
  sx=t.clientX;sy=t.clientY;st=Date.now();track=true;
 },{passive:true});
 mainEl.addEventListener('touchend',e=>{
  if(!track||!e.changedTouches.length)return;
  track=false;
  const t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy,dt=Date.now()-st;
  if(dt>700||Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.6)return;
  const idx=tabs.findIndex(x=>x[0]===ui.page);
  if(idx<0)return;
  const nextIdx=dx<0?idx+1:idx-1;
  if(nextIdx>=0&&nextIdx<tabs.length){
   haptic('tick');
   screen(tabs[nextIdx][0]);
  }
 },{passive:true});
 mainEl.addEventListener('touchcancel',()=>{track=false;},{passive:true});
}
render();
syncAlerts();
updateWidget();
receiveMorning();
setTimeout(refreshOnOpen,800);
document.addEventListener('visibilitychange',refreshOnOpen);
setInterval(updateClock,500);
