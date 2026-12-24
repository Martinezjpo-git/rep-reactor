'use strict';

/* Plates, lighter weeks, progress photos, the gym tag and the automatic backup. */

/* Plates */
const PLATES=[25,20,15,10,5,2.5,1.25,.5];
const PLATE_COLOURS={25:'#d9435f',20:'#3f7fd6',15:'#d6a532',10:'#3fa56b',5:'#e8e4ee',2.5:'#a05ad0',1.25:'#7f8a99',.5:'#5f6673'};
const ownPlates=()=>db.settings.plates?.length?db.settings.plates:PLATES.filter(n=>n!==.5);
/* The bar for this exercise. Null hides the plates. Zero means the logged load is already per side. */
function barFor(x){
 if(x.bar!=null)return x.bar<0?null:x.bar;
 if(!usesLoad(x)||x.mode==='assisted')return null;
 const equipment=equipmentFor(x);
 if(equipment==='barbell')return x.mode==='paired'?0:/ez-bar/i.test(x.name)?10:20;
 return equipment==='machine'&&x.mode==='paired'?0:null;
}
/* Fewest plates that come closest from below, in steps of 0.25 kg. */
const plateCache=new Map();
function platesFor(side,sizes=ownPlates()){
 const target=Math.round(side*4),key=target+'|'+sizes.join();
 if(!(target>0)||target>2400)return {list:[],short:Math.max(0,side||0)};
 if(!plateCache.has(key)){
  const count=new Int32Array(target+1).fill(1e6),used=new Float64Array(target+1);
  count[0]=0;
  for(let i=1;i<=target;i++)for(const p of sizes){const w=p*4;if(w<=i&&count[i-w]+1<count[i]){count[i]=count[i-w]+1;used[i]=p;}}
  let at=target;
  while(count[at]>=1e6)at--;
  const list=[],short=(target-at)/4;
  while(at>0){list.push(used[at]);at-=used[at]*4;}
  if(plateCache.size>200)plateCache.clear();
  plateCache.set(key,{list:list.sort((a,b)=>b-a),short});
 }
 return plateCache.get(key);
}
function plateText(x,kg){
 const bar=barFor(x);
 if(bar===null||kg===''||!(R.num(kg)>0))return '';
 const side=x.mode==='paired'?R.num(kg):(R.num(kg)-bar)/2;
 if(side<0)return bilingual('Lighter than the '+fmt(bar)+' kg bar','Mais leve que a barra de '+fmt(bar)+' kg');
 const {list,short}=platesFor(side);
 return (list.length?bilingual('Per side ','Por lado ')+list.map(fmt).join(' + '):bilingual('Empty bar','Barra vazia'))+(short?bilingual(' · '+fmt(short)+' kg short per side',' · faltam '+fmt(short)+' kg por lado'):'')+(bar?' · '+bilingual('bar ','barra ')+fmt(bar)+' kg':'');
}
function plateLine(e,t){
 if(ui.editSession||barFor(e.exercise)===null)return '';
 return '<button type="button" class="plate-line" data-plates'+keyOfButton('plates',e.id+'|'+t.id)+'>'+icon('dumbbell')+'<span>'+esc(plateText(e.exercise,t.kg)||bilingual('Plates','Anilhas'))+'</span></button>';
}
function plateDialog(token){
 const [a,b]=token.split('|'),e=entry(a),t=e?.sets.find(x=>x.id===b);
 if(!e)return;
 const x=e.exercise,bar=barFor(x)??20,side=x.mode==='paired'?R.num(t?.kg):(R.num(t?.kg)-bar)/2,{list}=platesFor(side);
 let at=64;
 const drawn=list.slice(0,12).map(p=>{const h=26+Math.sqrt(p/25)*84,w=p>=10?15:p>=2.5?11:8,out='<rect x="'+at+'" y="'+(70-h/2)+'" width="'+w+'" height="'+h+'" rx="3" fill="'+PLATE_COLOURS[p]+'"/>';at+=w+3;return out;}).join('');
 modal(bilingual('Plates per side','Anilhas por lado'),'<div class="stack"><svg class="plate-art" viewBox="0 0 280 140" role="img" aria-label="'+esc(plateText(x,t?.kg))+'"><rect x="0" y="64" width="58" height="12" fill="var(--muted)"/><rect x="54" y="54" width="8" height="32" rx="2" fill="var(--muted)"/><rect x="62" y="61" width="210" height="18" rx="4" fill="var(--line)"/>'+drawn+'</svg>'+
  '<strong>'+esc(plateText(x,t?.kg)||bilingual('Enter a weight first.','Digite uma carga primeiro.'))+'</strong>'+
  form('plates',(x.mode==='paired'?'':field(bilingual('Bar (kg)','Barra (kg)'),number('bar',bar,0,100,.25,true)))+
   '<strong>'+bilingual('Plates at your gym','Anilhas da sua academia')+'</strong><div class="check-grid">'+PLATES.map(p=>'<label><input type="checkbox" name="plate" value="'+p+'" '+(ownPlates().includes(p)?'checked':'')+'> '+fmt(p)+' kg</label>').join('')+'</div>',tr('Save changes'),'data-exercise="'+esc(x.id)+'"')+'</div>');
}
function setBar(id,bar){
 for(const item of [ex(id),...(active()?.entries||[]).filter(e=>e.exercise.id===id).map(e=>e.exercise)])if(item){if(bar===undefined)delete item.bar;else item.bar=bar;}
}
function savePlates(formElement,data){
 const list=PLATES.filter(p=>data.getAll('plate').includes(String(p)));
 if(!list.length){toast(bilingual('Keep at least one plate.','Deixe pelo menos uma anilha.'));return;}
 db.settings.plates=list;
 if(data.has('bar'))setBar(formElement.dataset.exercise,clamp(R.num(data.get('bar')),0,100));
 save();close();updateWork();
}
function plateToggle(e){
 if(!e||!R.isWeighted(e.exercise.mode)||['cable','bodyweight','band'].includes(equipmentFor(e.exercise))||barFor(e.exercise)!==null)return '';
 return button(bilingual('Show plates for this exercise','Mostrar anilhas neste exercício'),'plates-on',e.id,'dumbbell','tonal full');
}

/* Supersets, from the exercise menu */
function pairButton(s,e){
 if(ui.editSession||!s)return '';
 const other=s.entries[s.entries.indexOf(e)+1],group=groupOf(s,e);
 return (group.length>1?button(bilingual('End superset','Desfazer supersérie'),'unpair',e.id,'x','tonal full'):'')+
  (other&&!group.includes(other)?button(bilingual('Superset with ','Supersérie com ')+exerciseName(other.exercise),'pair',e.id,'stack','tonal full'):'');
}

/*
 * Lighter weeks. The prompt needs at least half of four or more regular lifts to have gone three sessions
 * without a better set, over at least four weeks of training. Planned light weeks have thin evidence, so the text asks how you feel.
 */
const setScore=s=>s?s.score*1e4+s.reps:-Infinity;
function stalledLifts(){
 const since=daysAgo(56),byLift=new Map();
 for(const s of [...db.sessions].filter(s=>s.date>=since&&!s.light).sort((a,b)=>a.ended-b.ended))for(const e of s.entries){
  const best=R.best(e);
  if(best){if(!byLift.has(e.exercise.id))byLift.set(e.exercise.id,[]);byLift.get(e.exercise.id).push(setScore(best));}
 }
 const lifts=[...byLift.values()].filter(list=>list.length>=5);
 return {total:lifts.length,stalled:lifts.filter(list=>Math.max(...list.slice(-3))<=Math.max(...list.slice(0,-3))).length};
}
function lightWeekDue(){
 const p=db.settings,today=R.todayKey();
 if(p.lightUntil&&p.lightUntil>=daysAgo(28)||p.lightAsk&&p.lightAsk>today)return null;
 const recent=db.sessions.filter(s=>s.date>=daysAgo(35));
 if(recent.length<8||!recent.some(s=>s.date<=daysAgo(28)))return null;
 const lifts=stalledLifts();
 return lifts.total>=4&&lifts.stalled*2>=lifts.total?lifts:null;
}
function lightWeekCard(){
 const p=db.settings;
 if(p.lightUntil>=R.todayKey())return '<section class="card tight light-week"><div class="between"><strong>'+icon('moon')+' '+bilingual('Lighter week until ','Semana leve até ')+shortDate(p.lightUntil)+'</strong>'+button(bilingual('End','Encerrar'),'light-end',null,'','ghost')+'</div><small>'+bilingual('Same weights, half the sets. Stop with four or more reps left.','Mesmas cargas, metade das séries. Pare com quatro ou mais repetições sobrando.')+'</small></section>';
 const due=lightWeekDue();
 return due?'<section class="card violet stack light-week"><h3>'+icon('moon')+' '+bilingual('Feeling worn out?','Está cansado?')+'</h3><p>'+bilingual(due.stalled+' of your '+due.total+' regular lifts have not improved in three sessions. If you also feel tired, take a lighter week: same weights, half the sets. If you feel fresh, carry on.',due.stalled+' dos seus '+due.total+' exercícios regulares não melhoram há três sessões. Se também sente cansaço, faça uma semana leve: mesmas cargas, metade das séries. Se está bem, siga normalmente.')+'</p><div class="row">'+button(bilingual('Start a lighter week','Começar semana leve'),'light-start',null,'moon','tonal')+button(bilingual('Not now','Agora não'),'light-later',null,'','ghost')+'</div></section>':'';
}

/* Progress photos. The files stay in the app's private storage and are not part of any backup. */
const PHOTO=/^(\d{4}-\d\d-\d\d)-(front|side|back)-[a-z0-9]{6,12}\.jpg$/;
const POSES={front:['Front','Frente'],side:['Side','Lado'],back:['Back','Costas']};
let photoView={pose:'front',first:'',last:''};
function photos(){
 try{return JSON.parse(window.NativeReactor?.photoList?.()||'[]').filter(n=>typeof n==='string'&&PHOTO.test(n)).map(name=>{const [,date,pose]=name.match(PHOTO);return {name,date,pose};}).sort((a,b)=>a.name.localeCompare(b.name));}
 catch{return [];}
}
const photoTag=(p,extra='')=>'<img src="photos/'+p.name+'" alt="'+esc(bilingual(...POSES[p.pose])+' · '+dayLabel(p.date))+'" loading="lazy" decoding="async"'+extra+'>';
/* What the tape and the scale said near that day. */
function nearDate(series,date){
 const day=dayNumber(date),near=series.map(([d,v])=>[Math.abs(dayNumber(d)-day),v]).sort((a,b)=>a[0]-b[0])[0];
 return near&&near[0]<=10?near[1]:null;
}
function photoSection(){
 if(!window.NativeReactor?.photoList)return '';
 const all=photos(),pose=photoView.pose,list=all.filter(p=>p.pose===pose);
 const first=list.find(p=>p.name===photoView.first)||list[0],last=list.find(p=>p.name===photoView.last)||list.at(-1);
 const facts=first&&last&&first!==last?[['weight','kg',weightsBetween('',R.todayKey())],...['waist','chest','leftArm','leftThigh'].map(k=>[k,'cm',measureSeries(k)])].map(([key,unit,series])=>{const a=nearDate(series,first.date),b=nearDate(series,last.date);return a===null||b===null?'':'<span class="tag">'+esc(reportName(key))+' '+signed(b-a,unit)+'</span>';}).filter(Boolean).join(''):'';
 return section(bilingual('Progress photos','Fotos de progresso'))+'<div class="card stack"><div class="row">'+Object.keys(POSES).map(k=>chip(bilingual(...POSES[k]),'photo-pose',k,k===pose)).join('')+'</div>'+
  (first?'<div class="photo-pair'+(first===last?' one':'')+'">'+[first,...(first===last?[]:[last])].map(p=>'<figure>'+photoTag(p)+'<figcaption>'+dayLabel(p.date,{day:'numeric',month:'short',year:'numeric'})+'</figcaption></figure>').join('')+'</div>'+(facts?'<div class="row">'+facts+'</div>':'')+
   (list.length>1?'<small>'+bilingual('Tap one to compare it with the latest.','Toque em uma para comparar com a mais recente.')+'</small>':'')+'<div class="photo-strip">'+list.map(p=>'<button type="button" class="'+(p===first||p===last?'on':'')+'"'+keyOfButton('photo-open',p.name)+'>'+photoTag(p)+'</button>').join('')+'</div>'
   :'<p class="muted">'+bilingual('Same spot, same light, every few weeks.','Mesmo lugar, mesma luz, a cada poucas semanas.')+'</p>')+
  '<div class="row">'+button(bilingual('Take photo','Tirar foto'),'photo-add','camera','photo','tonal')+button(bilingual('Choose photo','Escolher foto'),'photo-add','gallery','plus','ghost')+'</div>'+
  '<small>'+bilingual('Kept only inside this app on this phone. Backups leave them out, and removing the app deletes them. Save a copy of any you want to keep.','Ficam só dentro do app, neste celular. Não entram em backups, e remover o app as apaga. Salve uma cópia das que quiser guardar.')+'</small></div>';
}
window.onPhotos=()=>{if(ui.page==='body')render();};

/* Gym tag and automatic backup */
function gymTagTile(){
 return window.NativeReactor?.gymTag?tile('radio',bilingual('Gym tag','Etiqueta da academia'),bilingual('Write a blank NFC tag. Touching it starts today’s workout.','Grave uma etiqueta NFC vazia. Encostar nela inicia o treino do dia.'),'gym-tag',null,'cyan'):'';
}
window.onGymTag=state=>{
 const text={hold:bilingual('Hold the tag against the back of the phone…','Encoste a etiqueta atrás do celular…'),done:bilingual('Tag ready. Touch it to start a workout.','Etiqueta pronta. Encoste para iniciar um treino.'),off:bilingual('Turn NFC on in Android settings first.','Ative o NFC nas configurações do Android.'),missing:bilingual('This phone has no NFC.','Este celular não tem NFC.'),failed:bilingual('That tag could not be written. Try another one.','Não foi possível gravar. Tente outra etiqueta.')}[state];
 if(text)toast(text);
};
const BACKUP_DAYS=7;
function backupState(){
 try{const s=JSON.parse(window.NativeReactor?.backupStatus?.()||'null');return s&&typeof s==='object'?{on:s.on===true,last:Number(s.last)||0,error:s.error===true}:null;}catch{return null;}
}
function autoBackupCard(){
 const s=backupState();
 if(!s)return '';
 const when=s.last?dayLabel(R.todayKey(new Date(s.last)))+' '+timeLabel(s.last):bilingual('none yet','nenhum ainda');
 return '<div class="card stack"><h3>'+icon('download')+' '+bilingual('Automatic backup','Backup automático')+'</h3><small>'+bilingual('Once a week the app saves an encrypted copy to a folder you choose. The four latest are kept. Photos are not included.','Uma vez por semana o app salva uma cópia criptografada na pasta escolhida. As quatro últimas são mantidas. Fotos não entram.')+'</small>'+
  (s.on?'<div class="between"><span>'+bilingual('Last backup','Último backup')+'</span><strong>'+esc(when)+'</strong></div>'+(s.error?'<p class="tag pink">'+bilingual('The folder could not be written. Choose it again.','Não foi possível gravar na pasta. Escolha de novo.')+'</p>':'')+'<div class="row">'+button(bilingual('Back up now','Fazer backup agora'),'backup-now',null,'download','tonal')+button(bilingual('Change folder or passphrase','Mudar pasta ou senha'),'backup-setup',null,'','ghost')+button(bilingual('Turn off','Desativar'),'backup-off',null,'','ghost')+'</div>'
   :button(bilingual('Set up','Configurar'),'backup-setup',null,'','tonal full'))+'</div>';
}
function backupIfDue(force=false){
 const s=backupState();
 if(!s?.on||!force&&(!db.sessions.length||Date.now()-s.last<BACKUP_DAYS*DAY))return;
 NativeReactor.backupWrite(JSON.stringify(db));
}
window.onBackup=state=>{
 if(state==='ready')backupIfDue(true);
 const text={done:bilingual('Encrypted backup saved.','Backup criptografado salvo.'),failed:bilingual('The backup could not be saved.','Não foi possível salvar o backup.'),off:bilingual('Automatic backup is off.','Backup automático desativado.')}[state];
 if(text)toast(text);
 if(ui.page==='settings')render();
};

const extraActions={
 plates:plateDialog,
 'plates-on'(id){const e=entry(id);if(!e)return;setBar(e.exercise.id,e.exercise.mode==='paired'?0:20);close();save();updateWork();},
 'light-start'(){db.settings.lightUntil=addDays(R.todayKey(),6);save();render();toast(bilingual('Lighter week started.','Semana leve iniciada.'));},
 'light-end'(){db.settings.lightUntil=daysAgo(1);save();render();},
 'light-later'(){db.settings.lightAsk=addDays(R.todayKey(),14);save();render();},
 'photo-pose'(pose){if(Object.hasOwn(POSES,pose)){photoView={pose,first:'',last:''};render();}},
 'photo-add'(from){window.NativeReactor?.photoAdd?.(photoView.pose,from==='camera');},
 'photo-open'(name){
  const p=photos().find(x=>x.name===name);
  if(!p)return;
  modal(dayLabel(p.date,{day:'numeric',month:'long',year:'numeric'}),'<div class="stack">'+photoTag(p,' class="photo-full"')+button(bilingual('Compare with the latest','Comparar com a mais recente'),'photo-compare',name,'swap','primary full')+'<div class="row">'+button(bilingual('Save a copy','Salvar cópia'),'photo-save',name,'download','tonal')+button(bilingual('Delete photo','Apagar foto'),'photo-delete',name,'','warn')+'</div></div>');
 },
 'photo-compare'(name){photoView.first=name;close();render();},
 'photo-save'(name){if(PHOTO.test(name))NativeReactor.photoSave?.(name);},
 'photo-delete'(name){confirmAction(bilingual('Delete this photo?','Apagar esta foto?'),bilingual('It cannot be recovered.','Não será possível recuperar.'),'photo-remove',name,bilingual('Delete photo','Apagar foto'));},
 'photo-remove'(name){if(PHOTO.test(name))NativeReactor.photoDelete?.(name);close();render();},
 'gym-tag'(){window.NativeReactor?.gymTag?.();},
 'backup-setup'(){window.NativeReactor?.backupSetup?.();},
 'backup-now'(){backupIfDue(true);},
 'backup-off'(){window.NativeReactor?.backupOff?.();}
};
