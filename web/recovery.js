'use strict';

function recoveryEvents(){
 const sets=db.sessions.flatMap(workout=>workout.entries.flatMap(e=>e.sets.filter(s=>s.done&&s.started&&s.ended>s.started)
  .map(s=>({end:s.ended,start:s.started,label:exerciseName(e.exercise)}))));
 const workouts=db.sessions.map(s=>({end:s.ended,start:s.started,label:sessionLabel(s)}));
 const imported=healthOf('exercise').map(s=>({end:s.time+s.value*60000,start:s.time,label:tr(s.label||'Exercise')}));
 return [...sets,...workouts,...imported].sort((a,b)=>b.end-a.end);
}

function postExercise(event, all, samples){
 const next=all.reduce((time,item)=>item!==event&&item.start>=event.end?Math.min(time,item.start):time,Infinity);
 // Samples are sorted by time, so jump to the first one that matters.
 let low=0,high=samples.length;
 while(low<high){const mid=(low+high)>>1;if(samples[mid].time<event.end-15000)low=mid+1;else high=mid;}
 const until=Math.min(event.end+185000,next-1),window=[];
 for(let i=low;i<samples.length&&samples[i].time<=until;i++)window.push(samples[i]);
 const sources=[...new Set(window.map(s=>s.source))];
 for(const source of sources){
  const readings=window.filter(s=>s.source===source).sort((a,b)=>a.time-b.time);
  const nearest=(seconds,tolerance)=>readings
   .filter(s=>Math.abs(s.time-event.end-seconds*1000)<=tolerance*1000)
   .sort((a,b)=>Math.abs(a.time-event.end-seconds*1000)-Math.abs(b.time-event.end-seconds*1000))[0];
  const initial=nearest(0,15);
  if(!initial||!readings.some(s=>s.time>Math.max(event.end,initial.time)))continue;
  const afterOne=nearest(60,12), afterTwo=nearest(120,12);
  const drop=readings.find(s=>s.time>Math.max(event.end,initial.time)&&s.value<=initial.value-20);
  return {event,initial,afterOne,afterTwo,drop,readings};
 }
 return null;
}

function recoveryCard(){
 const events=recoveryEvents();
 const samples=[...healthOf('heart-window')].sort(byTime);
 const results=events.slice(0,150).map(e=>postExercise(e,events,samples)).filter(Boolean);
 const titles=tr('Post-exercise heart rate');
 if(!results.length)return section(titles)+empty('heart',tr('No recovery measurements yet'),tr('Import heart rate and exercise sessions. Recovery needs a reading near the end and another during the rest period.'));
 const index=Math.min(ui.recoveryIndex||0,results.length-1);
 const {event,initial,afterOne,afterTwo,drop,readings}=results[index];
 const chart=Array.from({length:13},(_,i)=>{
  const seconds=i*15;
  const point=readings.filter(s=>Math.abs(s.time-event.end-seconds*1000)<=7500)
   .sort((a,b)=>Math.abs(a.time-event.end-seconds*1000)-Math.abs(b.time-event.end-seconds*1000))[0];
  return {label:seconds+' s',value:i===0?initial.value:point?.value??null};
 });
 const choice=field(tr('Activity to review'),select('recovery-event',results.map(({event:e},i)=>[i,e.label+' · '+dayLabel(R.todayKey(new Date(e.end)))+' '+new Date(e.end).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit'})]),index,'data-recovery-event'));
 return section(titles)+'<div class="card stack">'+choice+
 '<p class="muted">'+esc(tr('Effort duration'))+' · '+secondsText(Math.max(0,Math.round((event.end-event.start)/1000)))+'</p>'+
 '<div class="metrics">'+metric('heart',tr('Fall at 1 minute'),afterOne?fmt(initial.value-afterOne.value)+' bpm':'—')+
 metric('heart',tr('Fall at 2 minutes'),afterTwo?fmt(initial.value-afterTwo.value)+' bpm':'—')+
 metric('timer',tr('First 20 bpm fall'),drop?fmt(Math.round((drop.time-event.end)/1000))+' s':'—')+'</div>'+
 graph(chart,'bpm','var(--graph-pink)',Math.max(0,Math.floor(Math.min(...readings.map(s=>s.value))/10)*10))+
 '<small>'+esc(tr('Observed change during the first three minutes. Gaps indicate missing readings.'))+'</small></div>';
}

function beginSet(token){
 const [a,b]=token.split('|'),workout=db.draft;
 if(!workout)return;
 const e=workout.entries.find(item=>item.id===a);
 const set=e?.sets.find(item=>item.id===b);
 if(!set||set.done)return;
 const others=workout.entries.some(row=>row.sets.some(t=>t!==set&&t.started&&!t.ended&&!t.done));
 if(others){toast(tr('End the current set first.'));return;}
 set.started=Date.now();
 delete set.ended;
 delete workout.restEnd;
 focusEntry(workout,workout.focusId?e.id:'');
 workout.watchEntry=e.id;
 updateWork();
}
