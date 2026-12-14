'use strict';
// Office Open XML. Use typed inline strings even for titles beginning with "=".
const xlsxMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const xText=v=>esc(String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').slice(0,32767));
function column(i){
 let name='';
 for(let n=i+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;
 return name;
}
function tablesForExport(r){
 const daily=reportRows('',R.todayKey());
 const keys=['date','weight','fat','lean','bone','bodyWater','waist','hips','chest','stress','nutrition','protein','carbs','fatGrams','fiber','sugar','sodiumMg','water','sleepHours','sleepEfficiencyPct','restingBpm','meanHourlyBpm','hrv','oxygen','vo2','steps','floors','distanceKm','active','sessions','workingSets','loadKg','energy','cardioMin'];
 const summary=[['REP REACTOR',r.from,r.to,'Previous from',r.prior.from,'Previous to',r.prior.to],
  ['Metric','Unit','Days','Mean','Total','First','Latest','Change','Prior mean','Prior total']];
 for(const [key,stats] of Object.entries(r.summary)){
  const previous=r.previous[key]||{};
  summary.push([reportFields[key]?reportName(key):key,reportFields[key]?.[2]||healthExtra[key]?.[2],stats.days,stats.mean,stats.total,stats.first,stats.last,stats.change,previous.mean,previous.total]);
 }
 const sessions=[['Date','Workout','Start ISO','End ISO','Duration min','Sets','Load kg','Energy before','Energy after','Watch bpm','Watch kcal','Linked exercise','Note']];
 const sets=[['Date','Workout','Exercise','Muscle','Mode','Set','Warm-up','Load kg','Reps or sec','RIR','Miss','Start ISO','End ISO','Logged ISO','Watch mean','Watch peak','Readings','Note']];
 const iso=n=>Number.isFinite(n)?new Date(n).toISOString():'';
 for(const s of [...db.sessions].sort((a,b)=>a.started-b.started)){
  sessions.push([s.date,sessionLabel(s),iso(s.started),iso(s.ended),rounded((s.ended-s.started)/60000),R.countSets(s),R.volume(s),s.before,s.after,s.watchSummary?.bpm,s.watchSummary?.kcal,s.healthId,s.note]);
  for(const e of s.entries)e.sets.forEach((t,i)=>{
   if(t.done)sets.push([s.date,sessionLabel(s),exerciseName(e.exercise),tr(e.exercise.primary),e.exercise.mode,i+1,t.warm,t.kg===''?null:Number(t.kg),Number(t.reps),t.rir===''?null:Number(t.rir),t.failed,iso(t.started),iso(t.ended),iso(t.loggedAt),t.watchPulse?.mean,t.watchPulse?.peak,t.watchPulse?.n,e.note]);
  });
 }
 const healthKeys=['date','type','time','source','value','unit','label','category','distance','steps','avgBpm','maxBpm','pulseCount','active','interval','mealType','kcal','protein','carbs','fatGrams','fiber','sugar','sodiumMg','id'];
 const health=[healthKeys,...db.health.map(row=>healthKeys.map(k=>k==='time'?iso(row.time):k==='value'&&row.type==='meal'?row.kcal:row[k]))];
 const meals=[['Date','Time ISO','Meal','Energy kcal','Protein g','Carbs g','Fat g','Fibre g','Sugar g','Sodium mg','Source'],
  ...db.health.filter(h=>h.type==='meal').map(h=>[h.date,iso(h.time),h.label,h.kcal,h.protein,h.carbs,h.fatGrams,h.fiber,h.sugar,h.sodiumMg,h.source])];
 const activities=[['Date','Activity','Minutes','Distance km','Average bpm','Peak bpm','Steps','Active kcal','Effort','Source','Notes'],
  ...[...db.health.filter(h=>h.type==='exercise'),...db.cardio].map(h=>[h.date,h.label||h.activity,h.value??h.minutes,h.distance,h.avgBpm??h.bpm,h.maxBpm,h.steps,h.active,h.effort,h.source||'Manual',h.note])];
 const reviews=[['Period','Generated ISO','Gemini review'],...Object.entries(db.reviews||{}).map(([id,v])=>[id,iso(v.time),v.answer])];
 const plan=[['Routine','Exercise','Muscle','Sets','Kind','Low','High','Step kg'],...db.routines.flatMap(r=>r.slots.map(s=>{
  const x=ex(s.exercise);return [routineLabel(r),x?exerciseName(x):s.exercise,x?.primary,s.sets,s.kind,x?.min,x?.max,x?.step];
 }))];
 const days=[keys,...daily.map(d=>keys.map(k=>d[k]))];
 const index=[['Rep Reactor','1.7'],['Summary','Selected calendar period. All other data tabs cover all recorded dates.'],
  ['Daily','Recorded days. Blank = unavailable. Weight and body mass in kg. Circumferences in cm. Stress self-rated 1–5.'],
  ['Meals','Food energy in kcal. Macros in grams. Missing meals are not zero intake.'],
  ['Activity','Imported and manual records may overlap. Distance in km.'],
  ['Health','All retained Health Connect records. Selected sensor and movement types are aggregated. Times are UTC.'],
  ['Load','Includes warm-ups. Paired kg shown per side. Assisted kg is assistance.'],
  ['Trends','Charts reference Daily. Google Sheets may change chart styling during conversion.']];
 return {Summary:summary,Trends:[['ALL RECORDS','REP REACTOR']],Daily:days,Sessions:sessions,Sets:sets,Meals:meals,Activity:activities,Health:health,Plan:plan,Gemini:reviews,Guide:index};
}
function workbookBytes(tables){
 const files={},types=[];
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const sheetNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const drawingNS='http://schemas.openxmlformats.org/drawingml/2006/';
 const put=(file,xml,type)=>{
  files[file]=fflate.strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml);
  if(type)types.push('<Override PartName="/'+file+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>');
 };
 const rels=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([kind,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+kind+'" Target="'+path+'"/>').join('')+'</Relationships>';
 const names=Object.keys(tables);
 put('_rels/.rels',rels([['officeDocument','xl/workbook.xml']]));
 put('xl/workbook.xml','<workbook xmlns="'+sheetNS+'" xmlns:r="'+rel+'"><sheets>'+names.map((name,i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>','spreadsheetml.sheet.main');
 put('xl/_rels/workbook.xml.rels',rels([...names.map((_,i)=>['worksheet','worksheets/sheet'+(i+1)+'.xml']),['styles','styles.xml']]));
 put('xl/styles.xml','<styleSheet xmlns="'+sheetNS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF48225F"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>','spreadsheetml.styles');
 const daily=tables.Daily,metrics=['weight','fat','nutrition','protein','sleepHours','stress','steps','loadKg','workingSets','restingBpm','hrv','cardioMin'].filter(k=>daily.some((row,i)=>i&&Number.isFinite(row[daily[0].indexOf(k)])));
 names.forEach((name,i)=>{
  const table=tables[name],width=Math.max(...table.slice(0,3).map(r=>r.length));
  const rows=table.map((row,n)=>{
   const head=!n||name==='Summary'&&n===1;
   const wrap=!head&&['Gemini','Guide'].includes(name);
   return '<row r="'+(n+1)+'" '+(head?'ht="24" customHeight="1"':wrap?'ht="'+(name==='Gemini'?360:42)+'" customHeight="1"':'')+'>'+row.map((v,k)=>{
    if(v==null||v==='')return '';
    const addr=column(k)+(n+1);
    return '<c r="'+addr+'" s="'+(head?1:wrap?2:0)+'" '+(Number.isFinite(v)?'t="n"><v>'+v+'</v>':'t="inlineStr"><is><t xml:space="preserve">'+xText(v)+'</t></is>')+'</c>';
   }).join('')+'</row>';
  }).join('');
  const drawing=name==='Trends'&&metrics.length;
  const filter=table.length>1&&!['Summary','Guide'].includes(name);
  const cols=Array.from({length:width},(_,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+(name==='Gemini'&&k===2||name==='Guide'&&k===1?90:name==='Health'&&k===3?38:k<3?24:17)+'" customWidth="1"/>').join('');
  put('xl/worksheets/sheet'+(i+1)+'.xml','<worksheet xmlns="'+sheetNS+'" xmlns:r="'+rel+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+rows+'</sheetData>'+(filter?'<autoFilter ref="A1:'+column(width-1)+table.length+'"/>':'')+(drawing?'<drawing r:id="rId1"/>':'')+'</worksheet>','spreadsheetml.worksheet');
  if(drawing)put('xl/worksheets/_rels/sheet'+(i+1)+'.xml.rels',rels([['drawing','../drawings/drawing1.xml']]));
 });
 if(metrics.length){
  const anchors=metrics.map((key,n)=>{
   const k=daily[0].indexOf(key),col=column(k),index=n+1;
   const title=xText(reportName(key)+' · '+reportFields[key][2]);
   const ref=(j,letter)=>'<c:f>Daily!$'+letter+'$2:$'+letter+'$'+daily.length+'</c:f><c:'+(j?'num':'str')+'Cache>'+(j?'<c:formatCode>General</c:formatCode>':'')+'<c:ptCount val="'+(daily.length-1)+'"/>'+daily.slice(1).map((r,i)=>r[j]==null?'':'<c:pt idx="'+i+'"><c:v>'+xText(r[j])+'</c:v></c:pt>').join('')+'</c:'+(j?'num':'str')+'Cache>';
   const chart='<c:chartSpace xmlns:c="'+drawingNS+'chart" xmlns:a="'+drawingNS+'main"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>'+title+'</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:layout/><c:lineChart><c:grouping val="standard"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+title+'</c:v></c:tx><c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="'+(n%2?'008689':'963D9A')+'"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="'+(daily.length<45?'circle':'none')+'"/></c:marker><c:cat><c:strRef>'+ref(0,'A')+'</c:strRef></c:cat><c:val><c:numRef>'+ref(k,col)+'</c:numRef></c:val></c:ser><c:axId val="1"/><c:axId val="2"/></c:lineChart><c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:crossAx val="2"/><c:tickLblSkip val="'+Math.ceil(daily.length/5)+'"/></c:catAx><c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="l"/><c:majorGridlines/><c:crossAx val="1"/></c:valAx></c:plotArea><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
   put('xl/charts/chart'+index+'.xml',chart,'drawingml.chart');
   const position=(name,x,y)=>'<xdr:'+name+'><xdr:col>'+x+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+y+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:'+name+'>';
   const row=2+Math.floor(n/2)*18,x=n%2?10:0;
   return '<xdr:twoCellAnchor>'+position('from',x,row)+position('to',x+9,row+17)+'<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+index+'" name="'+title+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+drawingNS+'chart"><c:chart xmlns:c="'+drawingNS+'chart" xmlns:r="'+rel+'" r:id="rId'+index+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
  });
  put('xl/drawings/drawing1.xml','<xdr:wsDr xmlns:xdr="'+drawingNS+'spreadsheetDrawing" xmlns:a="'+drawingNS+'main">'+anchors.join('')+'</xdr:wsDr>','drawing');
  put('xl/drawings/_rels/drawing1.xml.rels',rels(metrics.map((_,i)=>['chart','../charts/chart'+(i+1)+'.xml'])));
 }
 put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+types.join('')+'</Types>');
 return fflate.zipSync(files,{level:5});
}
function exportDialog(){
 modal(bilingual('Export health report','Exportar relatório'),'<div class="stack"><p>'+bilingual('Summary for this period plus all saved dates, measurements, lifts, notes, meals, health records and Gemini reviews. This file contains sensitive data. Google Sheets uploads a new copy to your Drive.','Resumo deste período mais todas as datas, medidas, treinos, notas, refeições, dados e análises Gemini. O arquivo contém dados sensíveis. O Google Planilhas envia uma nova cópia ao Drive.')+'</p>'+
 button(bilingual('Save workbook · XLSX','Salvar planilha · XLSX'),'save-workbook',null,'download','primary')+
 (window.NativeReactor?.googleSheet?button(bilingual('Sign in and create Google Sheet','Entrar e criar no Google Planilhas'),'drive-workbook',null,'chart','tonal'):'')+
 button(tr('Export backup'),'backup',null,'stack','ghost')+'</div>');
}
function createWorkbook(upload){
 const r=reviewData(),title='Rep Reactor '+r.id;
 try{
  const bytes=workbookBytes(tablesForExport(r));
  if(window.NativeReactor){
   let binary='';
   for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
   if(upload)NativeReactor.googleSheet(title,btoa(binary));
   else NativeReactor.saveFile(title+'.xlsx',xlsxMime,btoa(binary));
  }else{
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob([bytes],{type:xlsxMime}));
   link.download=title+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
 }catch{toast(bilingual('Could not create workbook.','Erro ao criar planilha.'));}
}
window.onDriveReport=id=>{
 if(id==='auth'||id==='upload'){
  modal('Google Drive','<div class="stack"><p>'+bilingual('Google authorisation or upload did not complete. Save the XLSX to Drive using the file picker and open it in Sheets.','A autorização ou o envio não foi concluído. Salve o XLSX no Drive pelo seletor e abra no Planilhas.')+'</p>'+button(bilingual('Save workbook','Salvar planilha'),'save-workbook',null,'download','primary')+'</div>');
 }else modal('Google Sheets',button(bilingual('Open spreadsheet','Abrir planilha'),'open-sheet',id,'chart','primary full'));
};
