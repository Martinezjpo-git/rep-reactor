'use strict';

/* Body measurements: by hand, from the Renpho tape over Bluetooth, or from a CSV file. */

const BODY_PARTS=['neck','shoulders','chest','leftArm','rightArm','waist','abdomen','hips','leftThigh','rightThigh','leftCalf','rightCalf'];
const PART_TIPS={
 neck:['Below the larynx, tape level.','Abaixo da laringe, fita nivelada.'],
 shoulders:['Around the widest point, arms relaxed.','No ponto mais largo, braços soltos.'],
 chest:['At nipple height, after breathing out.','Na altura dos mamilos, após expirar.'],
 leftArm:['Midway between shoulder and elbow, relaxed.','No meio entre ombro e cotovelo, relaxado.'],
 rightArm:['Midway between shoulder and elbow, relaxed.','No meio entre ombro e cotovelo, relaxado.'],
 waist:['At the narrowest point, after breathing out.','No ponto mais estreito, após expirar.'],
 abdomen:['At the navel, belly relaxed.','No umbigo, barriga relaxada.'],
 hips:['Around the widest point, feet together.','No ponto mais largo, pés juntos.'],
 leftThigh:['Midway between hip and knee, weight on both feet.','No meio entre quadril e joelho, peso nos dois pés.'],
 rightThigh:['Midway between hip and knee, weight on both feet.','No meio entre quadril e joelho, peso nos dois pés.'],
 leftCalf:['Around the widest point, standing.','No ponto mais largo, em pé.'],
 rightCalf:['Around the widest point, standing.','No ponto mais largo, em pé.']
};
const validGirth=n=>Number.isFinite(n)&&n>=10&&n<=300;
const measureSeries=key=>Object.entries(db.measurements||{}).filter(([,v])=>validGirth(v[key])).map(([date,v])=>[date,v[key]]).sort(([a],[b])=>a.localeCompare(b));

function bodyPage(){
 const native=window.NativeReactor,weight=weightsBetween('',R.todayKey()),fat=[...healthOf('fatReading')].sort(byTime).at(-1);
 const rows=BODY_PARTS.map(key=>{
  const series=measureSeries(key),last=series.at(-1),previous=series.at(-2),first=series[0];
  const change=previous?rounded(last[1]-previous[1]):null,whole=series.length>2?rounded(last[1]-first[1]):null;
  return '<button type="button" class="row-btn"'+keyOfButton('body-part',key)+'><span class="grow"><strong>'+reportName(key)+'</strong><br><small>'+(last?dayLabel(last[0])+(change===null?'':' · '+signed(change,'cm')+(whole===null?'':' · '+signed(whole,'cm')+bilingual(' since ',' desde ')+dayLabel(first[0]))):bilingual('Not measured yet','Ainda sem medida'))+'</small></span><strong class="body-value">'+(last?fmt(last[1])+' <small>cm</small>':'—')+'</strong></button>';
 }).join('');
 return heading(bilingual('Tracked over time','Acompanhe com o tempo'),bilingual('Body','Corpo'))+
  '<div class="metrics">'+metric('person',reportName('weight'),displayStat(weight.at(-1)?.[1],'kg'))+metric('activity',reportName('fat'),displayStat(fat&&rounded(fat.value),'%'))+metric('ruler',reportName('waist'),displayStat(measureSeries('waist').at(-1)?.[1],'cm'))+'</div>'+
  '<div class="card stack body-tools">'+(native?.tapeStart?button(bilingual('Measure with the Renpho tape','Medir com a fita Renpho'),'tape',null,'ruler','primary full'):'')+
  '<div class="row">'+button(bilingual('Type them in','Digitar'),'measure',null,'edit','tonal')+button(bilingual('Import a CSV','Importar CSV'),'body-import',null,'download','ghost')+'</div></div>'+
  photoSection()+
  section(bilingual('Measurements','Medidas'),button(bilingual('Set a goal','Definir meta'),'goal-new','measure','target','ghost'))+'<div class="tight">'+rows+'</div>';
}
function partDialog(key){
 const series=measureSeries(key);
 modal(reportName(key),'<div class="stack"><p class="muted">'+esc(bilingual(...PART_TIPS[key]))+'</p>'+
  (series.length?graph(series.slice(-16).map(([date,value])=>({label:dayLabel(date),value})),'cm','var(--graph-cyan)',Math.floor(Math.min(...series.map(p=>p[1])))-1)+
   '<div class="tight">'+[...series].reverse().slice(0,8).map(([date,value])=>'<button type="button" class="row-btn"'+keyOfButton('measure-date',date)+'><span class="grow">'+dayLabel(date,{day:'numeric',month:'short',year:'numeric'})+'</span><strong>'+fmt(value)+' cm</strong>'+icon('edit')+'</button>').join('')+'</div>'
   :'<p>'+bilingual('No readings yet.','Ainda sem medidas.')+'</p>')+button(bilingual('Set a goal','Definir meta'),'goal-part',key,'target','tonal full')+'</div>');
}

/* Renpho RF-BMF01 tape. Reading its ✓ button fills the current part and moves on. */
let tape=null;
const usualParts=()=>{const used=BODY_PARTS.filter(p=>measureSeries(p).length);return used.length?used:['chest','waist','hips','leftArm','rightArm','leftThigh','rightThigh'];};
function tapeChoose(){
 tape={parts:usualParts(),at:-1,values:{},live:null,state:'idle',length:false};
 tapeDialog();
}
function tapeDialog(){
 if(!tape)return;
 if(tape.at<0){
  modal(bilingual('What are you measuring?','O que vai medir?'),'<div class="stack"><div class="part-chips">'+BODY_PARTS.map(p=>chip(reportName(p),'tape-part',p,tape.parts.includes(p))).join('')+'</div>'+
   '<small>'+bilingual('Close the Renpho app first. The tape talks to one app at a time.','Feche o app Renpho antes. A fita fala com um app por vez.')+'</small>'+
   button(bilingual('Start','Começar'),'tape-start',null,'ruler','primary full')+'</div>');
  return;
 }
 const key=tape.parts[tape.at],done=tape.at>=tape.parts.length;
 const states={searching:bilingual('Turn the tape on. Looking for it…','Ligue a fita. Procurando…'),connecting:bilingual('Found it. Connecting…','Encontrada. Conectando…'),connected:bilingual('Press ✓ on the tape to save.','Aperte ✓ na fita para salvar.'),lost:bilingual('The tape switched off. Turn it on to continue.','A fita desligou. Ligue para continuar.'),
  denied:bilingual('Allow Nearby devices for Rep Reactor to use the tape.','Permita Dispositivos próximos para usar a fita.'),off:bilingual('Turn Bluetooth on, then try again.','Ligue o Bluetooth e tente de novo.'),missing:bilingual('No tape found. Close the Renpho app, wake the tape and try again.','Fita não encontrada. Feche o app Renpho, acorde a fita e tente de novo.')};
 const list=tape.parts.map((p,i)=>'<div class="between'+(i===tape.at?' now':'')+'"><span>'+reportName(p)+'</span><strong>'+(tape.values[p]?fmt(tape.values[p])+' cm':'—')+'</strong></div>').join('');
 modal(done?bilingual('All measured','Tudo medido'):reportName(key),'<div class="stack tape">'+
  (done?'':'<p class="muted">'+esc(bilingual(...PART_TIPS[key]))+'</p><div class="tape-live" id="tape-live">'+(tape.live===null?'—':fmt(tape.live)+' <small>cm</small>')+'</div>')+
  '<small id="tape-state" role="status">'+esc(done?'':states[tape.state]||'')+'</small>'+
  (tape.length&&!done?'<p class="warning">'+bilingual('The tape is in length mode. Hold its M button to switch to circumference, which adds the 2.2 cm locking pin.','A fita está no modo comprimento. Segure M para mudar para circunferência, que soma o pino de 2,2 cm.')+'</p>':'')+
  (['denied','off','missing'].includes(tape.state)&&!done?button(bilingual('Try again','Tentar de novo'),'tape-retry',null,'refresh','tonal full'):'')+
  '<div class="tape-list">'+list+'</div><div class="row nowrap">'+(tape.at?button(tr('Back'),'tape-back',null,'back','tonal'):'')+(done?'':button(bilingual('Skip','Pular'),'tape-skip',null,'','ghost'))+
  (Object.keys(tape.values).length?button(tr('Save'),'tape-save',null,'check','primary grow'):'')+'</div></div>');
}
window.onTape=event=>{
 if(!tape||tape.at<0||!event)return;
 if(!$('dialog').open){tapeStop();return;}
 if(typeof event.state==='string'){tape.state=event.state;if(event.state!=='connected')tape.live=null;tapeDialog();return;}
 const cm=Number(event.mm)/10;
 if(!Number.isFinite(cm)||tape.at>=tape.parts.length)return;
 const length=event.mode==='length';
 if(event.saved){
  if(!validGirth(cm)){toast(bilingual('That reading is out of range. Try again.','Leitura fora da faixa. Tente de novo.'));return;}
  tape.values[tape.parts[tape.at]]=rounded(cm);
  tape.at++;tape.live=null;
  haptic('heavy');tapeDialog();
  return;
 }
 tape.live=rounded(cm);
 if(length!==tape.length){tape.length=length;tapeDialog();return;}
 const live=$('tape-live');
 if(live)live.innerHTML=fmt(tape.live)+' <small>cm</small>';
};
function tapeStop(){tape=null;window.NativeReactor?.tapeStop?.();}

/* CSV. Headers can be English or Portuguese, in cm or inches, one column per part or one row per reading. */
const HEADER_WORDS=[
 ['leftArm',/(left|esq).*(arm|bicep|bra[cç]o)|(arm|bicep|bra[cç]o).*(left|esq)/],['rightArm',/(right|dir).*(arm|bicep|bra[cç]o)|(arm|bicep|bra[cç]o).*(right|dir)/],
 ['leftThigh',/(left|esq).*(thigh|coxa)|(thigh|coxa).*(left|esq)/],['rightThigh',/(right|dir).*(thigh|coxa)|(thigh|coxa).*(right|dir)/],
 ['leftCalf',/(left|esq).*(calf|panturr)|(calf|panturr).*(left|esq)/],['rightCalf',/(right|dir).*(calf|panturr)|(calf|panturr).*(right|dir)/],
 ['neck',/neck|pesco/],['shoulders',/shoulder|ombro/],['abdomen',/abdom|belly|barriga/],['waist',/waist|cintura/],['hips',/\bhips?\b|quadril/],['chest',/chest|bust|peito|t[oó]rax/],['weight',/^(body )?weight|^peso/]
];
function csvRows(text){
 const first=text.slice(0,text.search(/\r?\n|$/)),split=[',',';','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
 const rows=[[]];
 let cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
  else if(c==='"')quoted=true;
  else if(c===split){rows.at(-1).push(cell);cell='';}
  else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([]);}
  else if(c!=='\r')cell+=c;
 }
 rows.at(-1).push(cell);
 return rows.map(r=>r.map(v=>v.trim())).filter(r=>r.some(Boolean));
}
function parseMeasurements(raw){
 const rows=csvRows(String(raw).replace(/^\uFEFF/,''));
 const headAt=rows.findIndex(r=>r.some(c=>/date|time|data/i.test(c))&&r.length>1);
 if(headAt<0)return null;
 const head=rows[headAt].map(h=>searchKey(h)),body=rows.slice(headAt+1,headAt+5001);
 const dateAt=head.findIndex(h=>/date|time|data/.test(h));
 const inches=h=>/\bin\b|inch|polegad|"/.test(h),pounds=h=>/\blbs?\b|pound/.test(h);
 const columns=head.map((h,i)=>({i,key:i===dateAt?null:HEADER_WORDS.find(([,rx])=>rx.test(h))?.[0],inches:inches(h),pounds:pounds(h)})).filter(c=>c.key);
 const partAt=head.findIndex(h=>/part|type|item|parte|tipo/.test(h)),valueAt=head.findIndex(h=>/value|valor|measure|result|girth/.test(h));
 const long=!columns.length&&partAt>=0&&valueAt>=0;
 if(!columns.length&&!long)return null;
 // 13/02 can only be day first, 02/13 only month first. Otherwise day first, as in Australia and Brazil.
 const slashed=body.map(r=>/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(r[dateAt]||'')).filter(Boolean);
 const monthFirst=!slashed.some(m=>Number(m[1])>12)&&slashed.some(m=>Number(m[2])>12);
 const dateOfCell=text=>{
  let m=/^(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/.exec(text||''),y,mo,d;
  if(m)[,y,mo,d]=m;
  else if((m=/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(text||'')))[mo,d,y]=monthFirst?[m[1],m[2],m[3]]:[m[2],m[1],m[3]];
  else return null;
  const key=y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  return R.todayKey(R.dateOf(key))===key&&key<=R.todayKey()&&key>='1990-01-01'?key:null;
 };
 const value=text=>{const m=/-?\d+(?:[.,]\d+)?/.exec(text||'');return m?Number(m[0].replace(',','.')):NaN;};
 const days={};
 let readings=0,skipped=0;
 const put=(date,key,n,isInches,isPounds)=>{
  if(key==='weight')n=isPounds?n*.45359237:n;else if(isInches)n*=2.54;
  n=Math.round(n*100)/100;
  if(key==='weight'?!(n>=25&&n<=400):!validGirth(n))return;
  if((days[date]??={})[key]===undefined){days[date][key]=n;readings++;}
 };
 for(const r of body){
  const date=dateOfCell(r[dateAt]);
  if(!date){skipped++;continue;}
  if(long){
   const key=HEADER_WORDS.find(([,rx])=>rx.test(searchKey(r[partAt]||'')))?.[0];
   if(key)put(date,key,value(r[valueAt]),inches(searchKey(r.join(' '))),pounds(searchKey(r.join(' '))));
  }else for(const c of columns)if(r[c.i])put(date,c.key,value(r[c.i]),c.inches||inches(r[c.i].toLowerCase()),c.pounds||pounds(r[c.i].toLowerCase()));
 }
 return readings?{days,readings,skipped,monthFirst:slashed.length?monthFirst:null}:null;
}
let importReady=null;
window.onImportText=text=>{
 if(typeof text!=='string'||text.length>4000000){toast(bilingual('That file is too large.','Arquivo grande demais.'));return;}
 const found=parseMeasurements(text);
 if(!found){modal(bilingual('Import measurements','Importar medidas'),'<p>'+bilingual('No measurements found. The file needs a date column and columns such as Waist, Chest or Left arm.','Nenhuma medida encontrada. O arquivo precisa de uma coluna de data e colunas como Cintura, Peito ou Braço esquerdo.')+'</p>');return;}
 importReady=found;
 const dates=Object.keys(found.days).sort(),keys=[...new Set(dates.flatMap(d=>Object.keys(found.days[d])))];
 modal(bilingual('Import measurements','Importar medidas'),'<div class="stack"><p><strong>'+found.readings+'</strong> '+bilingual('readings from ','medidas de ')+dayLabel(dates[0],{day:'numeric',month:'short',year:'numeric'})+bilingual(' to ',' a ')+dayLabel(dates.at(-1),{day:'numeric',month:'short',year:'numeric'})+'</p>'+
  '<div class="card flat tight">'+keys.map(k=>{const d=[...dates].reverse().find(x=>found.days[x][k]!==undefined);return '<div class="between"><span>'+reportName(k)+'</span><strong>'+fmt(found.days[d][k])+' '+(k==='weight'?'kg':'cm')+' <small>'+dayLabel(d)+'</small></strong></div>';}).join('')+'</div>'+
  '<small>'+(found.monthFirst===null?'':bilingual('Dates read as '+(found.monthFirst?'month/day':'day/month')+'. ','Datas lidas como '+(found.monthFirst?'mês/dia':'dia/mês')+'. '))+bilingual('Values you already have are kept.','Valores já existentes são mantidos.')+(found.skipped?' '+found.skipped+bilingual(' rows without a readable date were skipped.',' linhas sem data legível foram ignoradas.'):'')+'</small>'+
  button(bilingual('Import','Importar'),'body-import-save',null,'check','primary full')+'</div>');
};
function saveBody(days){
 const measurements=JSON.parse(JSON.stringify(db.measurements||{})),weights={...db.settings.weights},before=[db.measurements,db.settings.weights,db.settings.bodyMass];
 for(const [date,values] of Object.entries(days))for(const [key,n] of Object.entries(values)){
  if(key==='weight')weights[date]??=n;else(measurements[date]??={})[key]??=n;
 }
 db.measurements=measurements;db.settings.weights=weights;
 db.settings.bodyMass=weights[Object.keys(weights).sort().at(-1)]??db.settings.bodyMass??null;
 if(save())return true;
 [db.measurements,db.settings.weights,db.settings.bodyMass]=before;
 return false;
}

const bodyActions={
 body(){close();screen('body');},
 'body-part':partDialog,
 'measure-date'(date){measureDialog(date);},
 'goal-part'(key){goalForm('measure',null,{key});},
 'body-import'(){if(window.NativeReactor?.importCsv)NativeReactor.importCsv();else $('body-file').click();},
 'body-import-save'(){
  if(!importReady||!saveBody(importReady.days))return;
  const n=importReady.readings;
  importReady=null;close();screen('body',true);
  toast(n+bilingual(' readings imported.',' medidas importadas.'));checkGoals();
 },
 tape:tapeChoose,
 'tape-part'(p){tape.parts=tape.parts.includes(p)?tape.parts.filter(x=>x!==p):BODY_PARTS.filter(x=>x===p||tape.parts.includes(x));tapeDialog();},
 'tape-start'(){if(!tape.parts.length)return;tape.at=0;tape.state='searching';tapeDialog();window.NativeReactor?.tapeStart?.();},
 'tape-retry'(){tape.state='searching';tapeDialog();window.NativeReactor?.tapeStart?.();},
 'tape-back'(){tape.at=Math.max(0,tape.at-1);tapeDialog();},
 'tape-skip'(){tape.at++;tapeDialog();},
 'tape-save'(){
  const values=tape.values,today=R.todayKey(),before=db.measurements;
  db.measurements={...before,[today]:{...before?.[today],...values}};
  if(!save()){db.measurements=before;return;}
  close();screen('body',true);
  toast(Object.keys(values).length+bilingual(' measurements saved.',' medidas salvas.'));checkGoals();
 }
};
document.addEventListener('change',async event=>{
 if(event.target.id!=='body-file')return;
 const file=event.target.files[0];
 event.target.value='';
 if(file)window.onImportText(file.size>4000000?null:await file.text());
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&tape&&tape.at>=0&&tape.at<tape.parts.length&&$('dialog').open)bodyActions['tape-retry']();});
