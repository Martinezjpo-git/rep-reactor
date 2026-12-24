"""A hostile backup, hostile imports and hostile AI replies must never put markup on a page."""
import json, re
from pathlib import Path
from playwright.sync_api import sync_playwright

EVIL = '"><img src=x onerror=window.pwned=1><b class=evil>\'x'
root = Path(__file__).resolve().parent.parent
with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':390,'height':800})
    page.set_default_timeout(3000)
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('request', lambda r: requests.append(r.url))
    page.add_init_script("window.pics=[];window.NativeReactor={live(){},photoList:()=>JSON.stringify(pics),volumeKeys(){},gymTag(){},backupStatus:()=>JSON.stringify({on:true,last:1,error:false}),backupWrite(){},healthStatus:()=>JSON.stringify({available:false,permissions:[]})}")
    page.goto('http://localhost:3021')
    ev = page.evaluate
    ev("""()=>{
      for(let k=3;k>0;k--){const s=R.createSession(db,routine('A1'));s.started=Date.now()-k*7*DAY;s.ended=s.started+3000000;s.date=R.todayKey(new Date(s.started));s.before=3;s.after=4;s.note='n';s.watchSummary={sent:1,bpm:120,kcal:200};
        s.entries.forEach(e=>e.sets.forEach(t=>{t.kg=50;t.reps=8;t.rir='2';t.done=true;t.loggedAt=s.started+60000;t.started=t.loggedAt-30000;t.ended=t.loggedAt;t.watchPulse={mean:120,peak:140,n:9,first:1,last:2}}));db.sessions.push(s);}
      const t=db.sessions[2].started;let n=0;const add=(type,value,x={})=>db.health.push({id:'h'+n++,type,value,time:t,date:db.sessions[2].date,unit:'u',source:samsung,label:'L',category:'Strength training',...x});
      add('exercise',50,{avgBpm:120,maxBpm:150,active:200,distance:2,steps:10});add('sleep',420,{interval:480,deepMin:60,remMin:60,lightMin:200,awakeMin:10,start:t-1});add('meal',500,{kcal:500,protein:30,carbs:40,fatGrams:20});add('weight',80);add('steps',900);
      db.cardio.push({id:'c',date:R.todayKey(),ended:Date.now(),activity:'Bike',minutes:20,distance:'5',bpm:'120',effort:'3',note:''});
      db.goals=[{id:'g',kind:'lift',key:'press',start:40,target:80,created:R.todayKey(),by:null,best:0},{id:'w',kind:'weight',key:'',start:85,target:78,created:R.todayKey(),by:addDays(R.todayKey(),90),best:0}];
      db.measurements={[R.todayKey()]:{waist:80}};db.reviews={'week-2026-01-05':{answer:'a',time:1}};
      Object.assign(db.settings,{rirMode:'last',plates:[20,10],lightUntil:'2026-01-01',lightAsk:'2026-01-01',volumeKey:true,autoIncrease:true});ex('ezcurl').rest=120;ex('ezcurl').bar=8;
      const pair=routine('B1').slots;pair[0].superset=pair[1].superset='p1';pics=[R.todayKey()+'-front-abc123.jpg'];
      openWorkout('B1');db.draft.entries[0].sets[0].started=Date.now();save();}""")
    good = ev("JSON.parse(JSON.stringify(db))")
    assert ev("d=>validBackup(d)", good)

    # Replace every value in the backup, one path at a time, with markup.
    seen, paths = set(), []
    def walk(node, path):
        items = node.items() if isinstance(node, dict) else enumerate(node) if isinstance(node, list) else []
        for key, value in items:
            shape = tuple('#' if isinstance(k, int) or re.match(r'\d{4}-', str(k)) else k for k in path+(key,))
            if isinstance(value, (dict, list)): walk(value, path+(key,))
            elif shape not in seen and not (path[:1] in (('exercises',),('routines',)) and len(seen) > 4000): seen.add(shape); paths.append(path+(key,))
    walk(good, ())
    extra = [('sessions',2,'watchSummary','bpm'),('coach',),('draft','restEnd'),('health',0,'junk'),('sessions',2,'constructor'),('settings','junk')]
    pages = ['today','train','goals','body','calendar','insights','recovery','history','settings','library','reviews']
    accepted = refused = 0
    for path in paths+extra:
        data = json.loads(json.dumps(good)); node = data
        for key in path[:-1]: node = node[key]
        node[path[-1]] = EVIL
        ok = ev("d=>validBackup(d)", data)
        if not ok: refused += 1; continue
        accepted += 1
        ev("d=>{parseRestore(JSON.stringify(d));actions['confirm-restore']()}", data)
        bad = ev("""pages=>{const hit=[];const look=n=>{if(document.querySelector('.evil,img[src=x]'))hit.push(n)};
          for(const p of pages){screen(p);look(p);}
          const last=db.sessions.at(-1);if(last){showReport(last.id);look('report');openShareDialog(last.id);look('share');close();actions['edit-session'](last.id);look('edit');ui.editSession=null;}
          if(db.draft){actions.resume();look('work');for(const e of db.draft.entries){focusEntry(db.draft,e.id);render();look('entry');}actions['entry-options'](db.draft.entries[0].id);look('options');actions.plates(db.draft.entries.at(-2).id+'|'+db.draft.entries.at(-2).sets[0].id);look('plates');close();actions['focus-entry']('');look('overview');}
          for(let i=0;i<8;i++){dailyReport(i);look('daily')}close();coachDialog();look('coach');close();goalForm('lift');look('goal form');close();partDialog('waist');look('part');close();
          for(const e of db.exercises.slice(0,1)){exerciseForm('library','',e);look('exercise')}close();return hit}""", pages)
        assert not bad and not ev('window.pwned'), (path, bad)

    # Text that arrives while running.
    ev("d=>{db=R.withSchedule(R.withCatalog(cleanBackup(d)));save()}", good)
    ev("""evil=>{onCoach(JSON.stringify({battery:50,headline:evil,today:[evil],train:evil,recovery:evil,sleep:evil,nutrition:evil,habit:evil,status:evil}));
      onNativeFileResult(evil);onImportText('Date,Waist\\n'+evil+',80\\n2026-11-01,80');close();
      onNativeHealthData({ok:true,items:[{id:evil,type:'exercise',value:30,time:Date.now(),date:R.todayKey(),unit:evil,source:evil,label:evil,category:evil}]});
      onWearData({session:evil,app:evil,sent:evil,bpm:evil,commands:[{id:evil,type:evil}]});onTape({state:evil,mm:evil});onGymTag(evil);onBackup(evil);pics.push('2026-01-01-front-'+evil+'.jpg',evil);}""", EVIL)
    for name in pages:
        ev(f"screen('{name}')")
        assert not ev("!!document.querySelector('.evil,img[src=x]')||!!window.pwned"), name
    # Nothing leaves the page, and the page cannot reach out if something did slip through.
    assert all(url.startswith(('http://localhost:3021/', 'data:', 'blob:')) for url in requests), [u for u in requests if 'localhost' not in u][:3]
    assert ev("fetch('https://example.com').then(()=>false,()=>true)")
    # Every local script and image is on the native allow list.
    main = (root/'android/com/repreactor/app/MainActivity.java').read_text()
    for name in re.findall(r'(?:src|href)="([^"]+)"', (root/'web/index.html').read_text()): assert f'"{name}"' in main, name
    assert not errors, errors[:2]
    print(f'{refused} altered backups refused, {accepted} cleaned, no markup reached any page.')
