'use strict';
const glyphs = {
// Adapted from github.com/lucide-icons/lucide v0.468.0 (see lucide-LICENSE.txt).
 'focus':'<circle cx="12" cy="12" r="3" /><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" />',
 'footprints':'<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z" /><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z" /><path d="M16 17h4" /><path d="M4 13h4" />',
 'activity':'<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />',
 'bed-double':'<path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" /><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" /><path d="M12 4v6" /><path d="M2 18h20" />',
 'bike':'<circle cx="18.5" cy="17.5" r="3.5" /><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="15" cy="5" r="1" /><path d="M12 17.5V14l-3-3 4-3 2 3h2" />',

 photo:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-4 3 2 4-5 5 5"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4m0-11-6.8 4"/>',
 grip:'<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
 bolt:'<path d="M13 2 4 14h7l-1 8 10-12h-7z"/>',
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 dumbbell:'<path d="M6 6v12m12-12v12M3 9v6m18-6v6M6 12h12"/>',
 chart:'<path d="M3 3v18h18M7 15l4-4 4 2 5-6"/><path d="M17 7h3v3"/>',
 heart:'<path d="M20.8 8.7c0 4.8-8.8 10-8.8 10S3.2 13.5 3.2 8.7a4.7 4.7 0 0 1 8.8-2.5 4.7 4.7 0 0 1 8.8 2.5Z"/><path d="M6 11h3l1.3-2 2.2 4L14 11h4"/>',
 history:'<path d="M3 12a9 9 0 1 1 2.7 6.4M3 6v6h6m3-4v4l3 2"/>',
 gear:'<path d="m10 3-.5 2.3-2 .9-2-.9L3 8l1.4 1.7v2.6L3 14l2.5 2.7 2-.9 2 .9.5 2.3h4l.5-2.3 2-.9 2 .9L21 14l-1.4-1.7V9.7L21 8l-2.5-2.7-2 .9-2-.9L14 3z"/><circle cx="12" cy="11" r="2.5"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',back:'<path d="m13 5-7 7 7 7m-7-7h14"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', check:'<path d="m4 12 5 5L20 6"/>', x:'<path d="m6 6 12 12M18 6 6 18"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',
 timer:'<circle cx="12" cy="13" r="8"/><path d="M9 2h6m-3 7v4l2 2m4-8 2-2"/>',
 stack:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
 person:'<circle cx="12" cy="5" r="2"/><path d="M3 9l9 2 9-2m-9 2v5m0 0-4 5m4-5 4 5"/>',
 trophy:'<path d="M8 4h8v7a4 4 0 0 1-8 0zM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 3v5m-4 0h8"/>',
 run:'<circle cx="15.5" cy="4.5" r="2"/><path d="m4 12 5-4h4l3 5h4m-7-5-3 7 4 2 2 4m-6-6-3 4H3"/>',
 edit:'<path d="m13 6 5 5M4 20l4-1 12-12-4-4L4 15z"/>',
 swap:'<path d="M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4H4v12h1"/>',
 arrowup:'<path d="m6 10 6-6 6 6m-6-6v16"/>',arrowdown:'<path d="m6 14 6 6 6-6m-6 6V4"/>',
 moon:'<path d="M20.8 15.5A8.5 8.5 0 0 1 8.5 3.2a9 9 0 1 0 12.3 12.3Z"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5"/>',
 spark:'<path d="m12 2 2 7 7 3-7 3-2 7-3-7-7-3 7-3zM20 2v5m-2-3h5"/>',
 refresh:'<path d="M20 7a9 9 0 0 0-15-2L3 8m0-5v5h5m-4 9a9 9 0 0 0 15 2l2-3m0 5v-5h-5"/>',
 notes:'<path d="M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h4"/>',
 watch:'<circle cx="12" cy="12" r="6"/><path d="M12 10v2l1 1M9 6.6 9.7 3h4.6l.7 3.6M9 17.4l.7 3.6h4.6l.7-3.6"/>',
 more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>',
 play:'<path d="M7 4.5v15l12-7.5z"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 ruler:'<path d="M3 8h18v8H3zM7 8v4m4-4v3m4-3v4m4-4v3"/>',
 radio:'<circle cx="12" cy="12" r="2"/><path d="M6.4 6.4a8 8 0 0 0 0 11.2m11.2 0a8 8 0 0 0 0-11.2M3 3a13 13 0 0 0 0 18m18 0a13 13 0 0 0 0-18"/>'
};
const icon = (name) => '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(glyphs[name]||glyphs.bolt)+'</svg>';
const heroArt = `<svg class="hero-art" viewBox="0 0 350 245" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
 <defs>
  <radialGradient id="halo"><stop stop-color="#e833bb" stop-opacity=".65"/><stop offset=".62" stop-color="#7e32e5" stop-opacity=".25"/><stop offset="1" stop-color="#542593" stop-opacity="0"/></radialGradient>
  <linearGradient id="plate" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#fec1fa"/><stop offset=".2" stop-color="#b145c8"/><stop offset=".52" stop-color="#4b1d77"/><stop offset=".78" stop-color="#241439"/><stop offset="1" stop-color="#ea55d4"/></linearGradient>
  <linearGradient id="shaft" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fae0f6"/><stop offset=".3" stop-color="#cb79dc"/><stop offset=".63" stop-color="#57256c"/><stop offset="1" stop-color="#f286e5"/></linearGradient>
  <pattern id="knurl" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-2 2 2-2m-4 11L9-2M5 9l4-4M-2 5l4 4m-4-11L9 9M5-2l4 4" stroke="#edc6f2" stroke-opacity=".32" stroke-width=".55"/></pattern>
  <filter id="blur"><feGaussianBlur stdDeviation="7"/></filter>
 </defs>
 <path fill="url(#halo)" d="M30 0h320v245H30z"/>
 <g fill="none" stroke="#ba56db" opacity=".38">
  <path d="M-30 243 156 174h194M30 245l143-71m-92 71 108-71m-56 71 72-71m-16 71 34-71m24 71-7-71m63 71-49-71m99 71-82-71m113 48-98-48M28 221h322M71 207h279M105 194h245M130 184h220"/>
  <circle cx="233" cy="97" r="79"/><circle cx="233" cy="97" r="68" stroke-dasharray="2 7"/><circle cx="233" cy="97" r="89" stroke-dasharray="45 17 6 26 102 100"/>
 </g>
 <ellipse cx="237" cy="198" rx="111" ry="13" fill="#f142cc" opacity=".32" filter="url(#blur)"/>
 <g transform="translate(228 107) rotate(-28)">
  <rect x="-107" y="-10" width="224" height="20" rx="10" fill="url(#shaft)" stroke="#f3a3f5" stroke-width="1.4"/>
  <rect x="-46" y="-9" width="88" height="18" rx="6" fill="url(#knurl)"/>
  <path d="M-96-39-76-48-48-42-36-26v52l-12 16-28 6-20-9Z" fill="url(#plate)" stroke="#f184ed" stroke-width="1.4"/>
  <path d="M-94-38-80-31-69-15v31l-10 15-15 8-13-12v-54Z" fill="#5c287c" stroke="#f184ed" stroke-width="1.6"/>
  <path d="M-96-30-86-25-77-13v27l-9 11-10 5-5-7v-46Z" fill="#2c163e" stroke="#aa57b6" stroke-width="1.2"/>
  <path d="M-76-48l12 11 12 16v42l-12 16-12 11m-9-83 15-3 23 10m-38 64 15 3 23-10" fill="none" stroke="#ffb0ed" stroke-opacity=".65"/>
  <path d="M49-43 72-54 103-49 119-31v62l-16 18-31 5-23-11Z" fill="url(#plate)" stroke="#f4a4f3" stroke-width="1.7"/>
  <path d="M50-42 68-35 81-17v34L68 35l-18 8-14-15v-56Z" fill="#703695" stroke="#f8a1f0" stroke-width="1.7"/>
  <path d="m50-34 13 5 10 14v30L63 29l-13 5-8-9v-50Z" fill="#2e1947" stroke="#bb64d5" stroke-width="1.3"/>
  <path d="M72-54l13 11 14 19v48L85 43 72 54m-8-94 16-4 24 12m-40 72 16 4 24-12" fill="none" stroke="#ffb0ed" stroke-opacity=".72"/>
  <path d="M46-3h22m-11-11V8m48-28v25" stroke="#ffa4f1" stroke-width="1.1" opacity=".8"/>
 </g>
 <g fill="#f9a1ef"><circle cx="168" cy="42" r="2.2"/><circle cx="295" cy="34" r="1.8"/><circle cx="331" cy="135" r="2"/><circle cx="176" cy="166" r="1.8"/><path d="M310 53h12m-6-6v12m-173 56h8m-4-4v8" stroke="#f9a1ef"/></g>
 <g fill="#9beffa"><circle cx="274" cy="165" r="1.8"/><circle cx="209" cy="24" r="1.7"/><path d="M299 180h8m-4-4v8" stroke="#9beffa"/></g>
</svg>`;

const anatomy = {
 front:[
  ['Shoulders','M43 31 30 33 23 42 20 51 29 54 35 46 44 41Z'],
  ['Chest','M44 41 36 47 33 57 38 63 49 65 53 61V43Z'],
  ['Biceps','M20 52 30 55 27 68 23 75 15 71Z'],
  ['Forearms','M15 72 23 76 19 88 12 101 7 98 9 85Z'],
  ['Abs','M51 65 39 64 39 80 43 91 53 99V66Z'],
  ['Obliques','M37 64 33 60 32 69 36 78 33 91 41 91 37 80Z'],
  ['Abductors','M32 92 42 92 48 106 39 119 30 117 28 110Z'],
  ['Quads','M30 118 39 120 45 113 46 128 42 151 34 158 29 146Z'],
  ['Adductors','M49 103 53 108 51 122 47 138 45 144 48 125 45 113Z'],
  ['Calves','M30 158 37 161 43 154 42 171 36 188 30 191 29 177Z']
 ],
 back:[
  ['Shoulders','M43 32 31 33 23 42 20 52 29 54 34 46Z'],
  ['Traps','M46 27 43 35 39 43 46 52 53 56V32Z'],
  ['Upper back','M37 44 32 49 36 58 44 60 53 57 46 54 41 48Z'],
  ['Lats','M31 52 36 60 45 63 53 59 50 69 45 75 38 77 34 71Z'],
  ['Triceps','M20 53 30 55 28 64 23 75 15 71Z'],
  ['Forearms','M15 72 23 76 19 88 12 101 7 98 9 85Z'],
  ['Lower back','M51 72 46 77 38 79 35 89 44 92 53 88V73Z'],
  ['Glutes','M33 91 43 94 53 90 53 106 48 114 37 115 29 109Z'],
  ['Abductors','M29 108 36 116 42 117 32 130 29 125Z'],
  ['Hamstrings','M44 116 51 113 50 123 46 147 41 155 32 151 31 133Z'],
  ['Calves','M31 155 41 158 42 166 39 181 34 190 29 190 28 175Z']
 ]
};
const silhouette = 'M53 5c-6 0-10 6-10 12 0 5 2 9 4 12l-4 3-12 1-9 8-4 14-4 16-5 11-3 16-4 6v9l5 2 7-12 4-12 7-14 5-12 5 12-3 12-5 16v14l-1 12 2 16 1 10-2 19 1 15-7 8 2 5h13l3-5v-12l6-20 1-17 4-24 4-11 4 11 4 24 1 17 6 20v12l3 5h13l2-5-7-8 1-15-2-19 1-10 2-16-1-12v-14l-5-16-3-12 5-12 5 12 7 14 4 12 7 12 5-2v-9l-4-6-3-16-5-11-4-16-4-14-9-8-12-1-4-3c3-3 5-7 5-12 0-6-5-12-11-12z';
function bodyMap(data, targets, active, complete){
 const states=(r)=>{
  const d=data[r];
  if(!targets)return d.direct?'#f471d4':d.secondary?'#8353ac':'#382942';
  if(targets[r]>0&&d.direct>=targets[r])return '#74dfce';
  if(d.direct)return '#f471d4';
  if(d.secondary)return '#8353ac';
  return complete&&targets[r]>0?'#84566b':'#382942';
 };
 return '<div class="body-grid">'+['front','back'].map(side=>{
  const sideLabel=tr(side==='front'?'Front':'Rear');
  const cells=anatomy[side].map(([r,p])=>'<path tabindex="0" role="button" aria-label="'+esc(tr(r))+'" aria-pressed="'+(active===r)+'" data-act="region" data-id="'+r+'" class="body-part" style="fill:'+states(r)+(active===r?';stroke:#fff':'')+'" d="'+p+'"><title>'+esc(tr(r))+'</title></path>').join('');
  return '<div><svg viewBox="0 0 106 209" aria-label="'+esc(sideLabel)+'"><path d="'+silhouette+'" fill="#30243c" stroke="#61456c" stroke-width="1.1"/>'+cells+'<g transform="translate(106 0) scale(-1 1)" aria-hidden="true">'+cells.replaceAll('tabindex="0"','tabindex="-1"').replaceAll('role="button"','')+'</g></svg><span class="body-label">'+esc(sideLabel)+'</span></div>';
 }).join('')+'</div>';
}
function graph(points, unit, color='var(--graph-pink)', floor=0, ceiling=0){
 const valid=points.filter(p=>p.value!==null);
 if(!valid.length)return "<p class=\"muted\">"+tr("Log a session to see this trend.")+"</p>";
 const W=400,H=140, pos={left:42,right:380,top:13,bottom:111};
 const max = Math.max(ceiling, ...valid.map(p=>p.value),floor+1);
 const min = Math.min(floor,...valid.map(p=>p.value));
 const pX=(i)=>points.length===1?211:pos.left+i*(pos.right-pos.left)/(points.length-1);
 const pY=(n)=>pos.bottom-(n-min)/(max-min)*(pos.bottom-pos.top);
 const ticks=[max,(min+max)/2,min].map(n=>'<path d="M '+pos.left+' '+pY(n)+'H '+pos.right+'" stroke="var(--graph-grid)"/><text x="0" y="'+(pY(n)+4)+'">'+fmt(n)+'</text>').join('');
 const groups=[];
 for(const [i,p] of points.entries()){
  if(p.value===null){if(groups.at(-1)?.length)groups.push([]);continue;}
  if(!groups.length)groups.push([]);
  groups.at(-1).push([pX(i),pY(p.value)]);
 }
 const lines=groups.filter(g=>g.length>1).map(g=>'<polyline points="'+g.map(x=>x.join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>').join('');
 const dots=points.map((p,i)=>p.value===null?'':'<circle cx="'+pX(i)+'" cy="'+pY(p.value)+'" r="4" fill="'+color+'" stroke="var(--graph-dot)" stroke-width="1.5"><title>'+esc(p.label)+' · '+fmt(p.value)+' '+esc(unit)+'</title></circle>').join('');
 const labels=points.map((p,i)=>i===0||i===points.length-1||points.length>3&&i===Math.floor(points.length/2)?'<text x="'+pX(i)+'" y="132" text-anchor="middle">'+esc(p.label)+'</text>':'').join('');
 return '<svg class="graph" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(tr('{0} trend, {1} data points',unit,valid.length))+'">'+ticks+lines+dots+labels+'</svg>';
}

function animalSvgInner(name){
 const n=(name||'').toLowerCase();
 if(n.includes('capybara'))return '<ellipse cx="46" cy="46" rx="26" ry="15"/><path d="M68 38c6-2 12 0 13 6s-2 11-10 11H66"/><circle cx="71" cy="42" r="1.6" fill="currentColor"/><path d="M62 32c2-4 5-4 6 0M26 58v9M36 59v8M54 59v8M62 58v9M20 45c-4 0-5 3-3 5"/><path d="M68 48c3 1 6 1 8-1"/>';
 if(n.includes('wombat'))return '<ellipse cx="48" cy="48" rx="25" ry="16"/><circle cx="67" cy="44" r="9"/><circle cx="70" cy="42" r="1.6" fill="currentColor"/><circle cx="74" cy="46" r="2" fill="currentColor"/><path d="M62 36c-2-5 3-6 5-2M70 35c2-4 5-3 4 1M30 61v7M40 62v6M56 62v6M64 60v7"/>';
 if(n.includes('penguin'))return '<ellipse cx="48" cy="45" rx="16" ry="22"/><ellipse cx="48" cy="48" rx="10" ry="15" opacity=".35"/><circle cx="43" cy="34" r="1.6" fill="currentColor"/><circle cx="53" cy="34" r="1.6" fill="currentColor"/><path d="M46 38l2 4 2-4zM32 42c-6 4-7 10-2 13M64 42c6 4 7 10 2 13M41 66l-5 3M55 66l5 3"/>';
 if(n.includes('panda')||n.includes('bear'))return '<circle cx="48" cy="46" r="19"/><circle cx="34" cy="30" r="6"/><circle cx="62" cy="30" r="6"/><ellipse cx="41" cy="44" rx="4" ry="5" opacity=".35"/><ellipse cx="55" cy="44" rx="4" ry="5" opacity=".35"/><circle cx="41" cy="44" r="1.6" fill="currentColor"/><circle cx="55" cy="44" r="1.6" fill="currentColor"/><ellipse cx="48" cy="51" rx="3.5" ry="2.2" fill="currentColor"/><path d="M44 55c2 2 6 2 8 0"/>';
 if(n.includes('gorilla'))return '<path d="M30 64c0-16 6-26 18-26s18 10 18 26"/><circle cx="48" cy="32" r="12"/><path d="M41 31h14M43 37c3 2 7 2 10 0"/><circle cx="44" cy="33" r="1.5" fill="currentColor"/><circle cx="52" cy="33" r="1.5" fill="currentColor"/><path d="M30 48c-8 4-9 12-4 17M66 48c8 4 9 12 4 17"/>';
 if(n.includes('giraffe'))return '<path d="M44 66V38l8-18 4-8 6 2-2 6-5 19v27M36 46h18v12H36zM38 58v9M50 58v9M54 12l-2-5M58 13l1-5"/><circle cx="57" cy="17" r="1.4" fill="currentColor"/><circle cx="42" cy="51" r="2"/><circle cx="49" cy="48" r="1.8"/>';
 if(n.includes('hippo'))return '<ellipse cx="46" cy="48" rx="23" ry="15"/><rect x="58" y="38" width="18" height="15" rx="7"/><circle cx="64" cy="43" r="1.5" fill="currentColor"/><circle cx="71" cy="46" r="1.2" fill="currentColor"/><circle cx="67" cy="46" r="1.2" fill="currentColor"/><path d="M60 38c-1-4 3-5 4-1M66 53v3M72 53v3M30 60v7M40 61v6M54 61v6"/>';
 if(n.includes('rhino'))return '<ellipse cx="45" cy="48" rx="23" ry="15"/><path d="M64 42l12 4-2 10-12-1M74 44l6-9-2 10M70 43l3-5"/><circle cx="67" cy="46" r="1.5" fill="currentColor"/><path d="M28 59v8M38 61v6M54 61v6M62 58v9"/>';
 if(n.includes('elephant'))return '<ellipse cx="44" cy="47" rx="22" ry="16"/><path d="M60 40c10 0 15 6 14 15 0 6 4 8 7 6"/><ellipse cx="55" cy="45" rx="8" ry="11" opacity=".35"/><circle cx="64" cy="44" r="1.6" fill="currentColor"/><path d="M66 52l6 2M28 60v8M38 62v6M52 62v6M60 60v8"/>';
 if(n.includes('koala'))return '<circle cx="48" cy="46" r="16"/><circle cx="30" cy="40" r="8"/><circle cx="66" cy="40" r="8"/><ellipse cx="48" cy="49" rx="4.5" ry="6.5" fill="currentColor"/><circle cx="41" cy="43" r="1.6" fill="currentColor"/><circle cx="55" cy="43" r="1.6" fill="currentColor"/>';
 if(n.includes('echidna'))return '<path d="M24 56c2-16 14-24 28-22 10 1 16 8 18 14l9 3-9 4H24z"/><path d="M30 39l-5-7M39 34l-3-8M49 33l1-8M58 36l4-7"/><circle cx="65" cy="48" r="1.5" fill="currentColor"/>';
 if(n.includes('kangaroo'))return '<path d="M22 61c8-2 14-4 18-10 4-8 10-18 18-24l5-8 3 4 4-3-2 7c3 2 3 6-1 8l-6 1c-2 8 2 14 6 19l-10 6h12M43 58l-4 7h10"/><circle cx="63" cy="25" r="1.4" fill="currentColor"/>';
 if(n.includes('emu')||n.includes('cassowary'))return '<ellipse cx="42" cy="48" rx="15" ry="10"/><path d="M53 43l5-19 5-4 6 2-5 3M38 57v11M46 57v11M35 68h7M43 68h7"/><circle cx="61" cy="21" r="1.4" fill="currentColor"/>';
 if(n.includes('crocodile'))return '<path d="M16 52c10-6 22-8 36-6l24-3v7l-20 4H20z"/><path d="M58 46l2 4 3-4 3 4 3-4"/><circle cx="54" cy="43" r="1.6" fill="currentColor"/><path d="M32 54v6M48 54v6"/>';
 if(n.includes('devil'))return '<ellipse cx="46" cy="48" rx="20" ry="13"/><circle cx="64" cy="44" r="8"/><path d="M58 37l-2-6 5 3M68 37l4-5-1 6M62 49c3 2 7 2 9-1M28 57l-6 5M34 59v7M54 59v7"/><circle cx="63" cy="43" r="1.5" fill="currentColor"/><circle cx="68" cy="43" r="1.5" fill="currentColor"/>';
 if(n.includes('dinosaur'))return '<path d="M20 62c8-2 14-8 18-16 4-8 8-22 16-24 6-1 10 2 10 7s-5 7-10 6l-2 13c5 4 7 10 6 18H44v-7h-8v7H20z"/><circle cx="58" cy="26" r="1.5" fill="currentColor"/>';
 return '<rect x="24" y="34" width="48" height="28" rx="10"/><circle cx="38" cy="46" r="2.2" fill="currentColor"/><circle cx="58" cy="46" r="2.2" fill="currentColor"/><path d="M41 54c4 3 10 3 14 0M34 34l-4-8M62 34l4-8"/>';
}
function animalDoodle(name){
 return '<svg class="animal-doodle" viewBox="0 0 96 76" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+animalSvgInner(name)+'</svg>';
}

function trendGraph(points, unit, projected){
 if(!points.length)return '';
 const all=projected!=null?[...points,{label:bilingual('Next','Próx'),value:projected,proj:true}]:points;
 const vals=all.map(p=>p.value).filter(Number.isFinite);
 if(!vals.length)return '';
 const W=340,H=108,pos={left:38,right:322,top:14,bottom:82};
 const rawMax=Math.max(...vals),rawMin=Math.min(...vals);
 const pad=Math.max(1,(rawMax-rawMin)*0.18);
 const max=rawMax+pad,min=Math.max(0,rawMin-pad);
 const span=max-min||1;
 const pX=i=>all.length===1?180:pos.left+i*(pos.right-pos.left)/(all.length-1);
 const pY=n=>pos.bottom-(n-min)/span*(pos.bottom-pos.top);
 const ticks=[rawMax,rawMin].map(n=>'<path d="M '+pos.left+' '+pY(n)+'H '+pos.right+'" stroke="var(--graph-grid)" stroke-dasharray="2 3"/><text x="0" y="'+(pY(n)+3)+'">'+fmt(Math.round(n))+'</text>').join('');
 const realPts=points.map((p,i)=>[pX(i),pY(p.value)]);
 const solid=realPts.length>1?'<polyline points="'+realPts.map(x=>x.join(',')).join(' ')+'" fill="none" stroke="var(--graph-cyan)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>':'';
 const projLine=projected!=null&&realPts.length?'<line x1="'+realPts.at(-1)[0]+'" y1="'+realPts.at(-1)[1]+'" x2="'+pX(all.length-1)+'" y2="'+pY(projected)+'" stroke="var(--graph-pink)" stroke-width="2" stroke-dasharray="4 4"/>':'';
 const dots=all.map((p,i)=>{
  const isCur=!p.proj&&i===points.length-1;
  if(p.proj)return '<circle cx="'+pX(i)+'" cy="'+pY(p.value)+'" r="4.5" fill="var(--graph-dot)" stroke="var(--graph-pink)" stroke-width="2" stroke-dasharray="2 1"><title>'+esc(p.label)+' · '+fmt(Math.round(p.value))+' '+esc(unit)+'</title></circle>';
  return '<circle cx="'+pX(i)+'" cy="'+pY(p.value)+'" r="'+(isCur?5:3.5)+'" fill="'+(isCur?'var(--graph-pink)':'var(--graph-cyan)')+'" stroke="var(--graph-dot)" stroke-width="1.5"><title>'+esc(p.label)+' · '+fmt(Math.round(p.value))+' '+esc(unit)+'</title></circle>';
 }).join('');
 const labels=all.map((p,i)=>(i===0||i===points.length-1||p.proj)?'<text x="'+pX(i)+'" y="99" text-anchor="middle">'+esc(p.label)+'</text>':'').join('');
 return '<svg class="graph trend-mini" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(unit)+' trend">'+ticks+solid+projLine+dots+labels+'</svg>';
}

function roundRectPath(ctx,x,y,w,h,r){
 ctx.beginPath();
 ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
 ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
function loadImageSrc(src){
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
}
async function drawShareCard(canvas,opts){
 const W=1080,H=opts.square?1080:1350;
 canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,W,H);

 if(opts.photo){
  const iw=opts.photo.naturalWidth||opts.photo.width,ih=opts.photo.naturalHeight||opts.photo.height;
  const scale=Math.max(W/iw,H/ih);
  const dw=iw*scale,dh=ih*scale;
  ctx.drawImage(opts.photo,(W-dw)/2,(H-dh)/2,dw,dh);
  const dim=opts.dim??0.58;
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,'rgba(16,12,22,'+(dim*0.85).toFixed(2)+')');
  grad.addColorStop(0.45,'rgba(16,12,22,'+(dim*0.55).toFixed(2)+')');
  grad.addColorStop(1,'rgba(16,12,22,'+Math.min(0.95,dim+0.25).toFixed(2)+')');
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 }else{
  const bg=ctx.createLinearGradient(0,0,W,H);
  bg.addColorStop(0,'#170d24');bg.addColorStop(0.55,'#1e112d');bg.addColorStop(1,'#101826');
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  const halo=ctx.createRadialGradient(W*0.5,H*0.36,30,W*0.5,H*0.36,460);
  halo.addColorStop(0,'rgba(255,119,214,0.28)');halo.addColorStop(0.55,'rgba(187,144,255,0.10)');halo.addColorStop(1,'rgba(16,12,22,0)');
  ctx.fillStyle=halo;ctx.fillRect(0,0,W,H);
 }

 // Top bar: brand & date
 ctx.fillStyle='rgba(255,255,255,0.08)';
 roundRectPath(ctx,64,56,280,58,29);ctx.fill();
 ctx.strokeStyle='rgba(255,119,214,0.45)';ctx.lineWidth=2;ctx.stroke();
 ctx.font='800 26px Space,Inter,sans-serif';ctx.fillStyle='#fbf3ff';ctx.textAlign='left';ctx.textBaseline='middle';
 ctx.fillText('⚡ REP REACTOR',92,86);

 ctx.font='700 26px Inter,sans-serif';ctx.fillStyle='#72e7ec';ctx.textAlign='right';
 ctx.fillText(opts.dateText,W-64,86);

 // Routine title
 ctx.textAlign='left';ctx.fillStyle='#e8c8f3';ctx.font='700 34px Space,Inter,sans-serif';
 ctx.fillText(opts.title,64,174,W-128);

 // Centerpiece: Animal doodle + Total Load
 const centerY=opts.square?290:360;
 if(opts.showAnimal&&opts.animalName){
  try{
   const svg='<svg xmlns="http://www.w3.org/2000/svg" width="384" height="304" viewBox="0 0 96 76" fill="none" stroke="#ff77d6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" color="#ff77d6">'+animalSvgInner(opts.animalName)+'</svg>';
   const img=await loadImageSrc('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
   const aw=opts.square?260:320,ah=Math.round(aw*76/96);
   ctx.drawImage(img,(W-aw)/2,centerY-ah/2,aw,ah);
  }catch{}
 }

 const loadY=opts.showAnimal&&opts.animalName?(opts.square?475:585):(opts.square?390:470);
 ctx.textAlign='center';
 ctx.fillStyle='#fbf3ff';ctx.font='800 116px Space,Inter,sans-serif';
 ctx.fillText(opts.loadText,W/2,loadY);
 ctx.fillStyle='#b7a9c4';ctx.font='700 26px Inter,sans-serif';
 ctx.fillText(opts.loadSub.toUpperCase(),W/2,loadY+74);

 if(opts.comparisonText){
  ctx.fillStyle='rgba(255,119,214,0.16)';
  roundRectPath(ctx,W/2-340,loadY+110,680,64,32);ctx.fill();
  ctx.strokeStyle='rgba(255,119,214,0.45)';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle='#ffc4ea';ctx.font='700 28px Space,Inter,sans-serif';
  ctx.fillText(opts.comparisonText,W/2,loadY+143,640);
 }

 // Bottom 4-stat grid
 const boxY=H-296,boxH=164,gap=18,cardW=(W-128-gap*3)/4;
 opts.stats.slice(0,4).forEach((st,i)=>{
  const x=64+i*(cardW+gap);
  ctx.fillStyle='rgba(26,19,35,0.78)';
  roundRectPath(ctx,x,boxY,cardW,boxH,22);ctx.fill();
  ctx.strokeStyle='rgba(187,144,255,0.32)';ctx.lineWidth=2;ctx.stroke();
  ctx.textAlign='center';
  ctx.fillStyle=st.color||'#72e7ec';ctx.font='800 40px Space,Inter,sans-serif';
  ctx.fillText(st.value,x+cardW/2,boxY+68,cardW-24);
  ctx.fillStyle='#b7a9c4';ctx.font='700 22px Inter,sans-serif';
  ctx.fillText(st.label,x+cardW/2,boxY+122,cardW-24);
 });

 // Footer muscles / PR tag
 ctx.textAlign='left';ctx.fillStyle='#b7a9c4';ctx.font='600 24px Inter,sans-serif';
 ctx.fillText(opts.footerLeft||'',64,H-64,W-340);
 ctx.textAlign='right';ctx.fillStyle='#ff77d6';ctx.font='700 24px Space,Inter,sans-serif';
 ctx.fillText(opts.footerRight||'repreactor',W-64,H-64);
}
