"""One-tap logging, notification and watch commands. Same local server as phone.py."""
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':360,'height':760}, is_mobile=True)
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda error: errors.append(error.stack))
    page.add_init_script("""window.published=[];window.NativeReactor={live:s=>published.push(JSON.parse(s)),
        openWatch:()=>window.watchOpened=(window.watchOpened||0)+1,keepAwake:on=>window.awake=on,watchInstaller:()=>{},
        healthStatus:()=>JSON.stringify({available:false,permissions:[]})}""")
    page.goto('http://localhost:3021'); page.evaluate('ui.tapGap=0')
    ev = page.evaluate
    ev("openWorkout('A1')")
    assert ev('awake===true && watchOpened===1')
    page.locator('[data-set-field=kg]').fill('50')
    taps=0
    while ev('db.draft.entries[0].id===db.draft.focusId'):
        page.locator('.log-btn').click()
        taps+=1
        assert taps<10
    assert taps==3, taps
    assert ev("db.draft.focusId===db.draft.entries[1].id && $('toast').textContent.includes(exerciseName(db.draft.entries[1].exercise))")
    # Undo from the toast returns to the exercise and set that was just logged.
    page.locator('#toast button').click()
    assert ev('db.draft.focusId===db.draft.entries[0].id && R.countSets(db.draft)===2 && !db.draft.restEnd')
    # Steppers use the increment of the exercise and never log.
    ev("""()=>{const x=db.draft.entries[0];x.exercise.step=1.25;render();}""")
    page.locator('.nudge').nth(1).click()
    page.locator('.nudge').nth(3).click()
    assert ev('db.draft.entries[0].sets[2].kg===51.25 && db.draft.entries[0].sets[2].reps===7 && R.countSets(db.draft)===2')
    assert page.inner_text('[data-log-label]')=='Log 51.25 kg × 7'
    page.locator('.nudge').nth(3).hover()
    page.mouse.down(); page.wait_for_timeout(1000); page.mouse.up()
    held=ev('db.draft.entries[0].sets[2].reps')
    assert held>=10, held
    page.wait_for_timeout(350)
    assert ev('db.draft.entries[0].sets[2].reps')==held
    page.wait_for_timeout(100)
    page.reload(); ev('ui.tapGap=0;resumeDraft()')
    assert ev('db.draft.entries[0].sets[2].reps')==held, 'steppers survive a reload'
    # Notification queue: edit, log, rest, undo, duplicate and stale IDs.
    ev("""()=>{
      const w=db.draft,e=w.entries[0],t=e.sets[2];
      const c=(id,x)=>({id,session:w.id,entry:e.id,set:t.id,...x});
      window.acts=[c('n1',{type:'edit',kg:60,reps:5}),c('n2',{type:'log',kg:60,reps:5,rir:1}),c('n2',{type:'log',kg:60,reps:5})];
      onLiveCommands(acts);onLiveCommands(acts);
    }""")
    assert ev("""(()=>{const t=db.draft.entries[0].sets[2];return t.done&&t.kg===60&&t.reps===5&&t.rir==='1'&&
      db.watchAcks.map(a=>a.result).join()==='edited,logged'&&db.draft.focusId===db.draft.entries[1].id})()""")
    last=ev('published.at(-1)')
    assert last['focus']==ev('db.draft.entries[1].id') and last['lastLog']['set']==ev('db.draft.entries[0].sets[2].id')
    assert last['entries'][0]['sets'][2][1:5]==[60,5,9,1], last['entries'][0]['sets'][2]
    ev("""()=>{const w=db.draft,e=w.entries[0],t=e.sets[2];
      onLiveCommands([{id:'n3',session:w.id,type:'rest',until:Date.now()+200000}]);window.r1=w.restEnd;
      onLiveCommands([{id:'n4',session:w.id,type:'rest',until:0}]);window.r2=w.restEnd;
      onLiveCommands([{id:'n5',session:w.id,type:'undo',entry:e.id,set:t.id}]);
      onLiveCommands([{id:'n6',session:'other',type:'undo',entry:e.id,set:e.sets[0].id}]);
      onWearData({session:w.id,app:'2.2.0',sent:Date.now(),bpm:120,commands:[
        {id:'w1',type:'focus',entry:w.entries[3].id},
        {id:'w2',type:'log',entry:w.entries[3].id,set:w.entries[3].sets[0].id,kg:30,reps:12,ended:Date.now()}]});
    }""")
    assert ev('r1>Date.now()+150000 && !r2 && R.countSets(db.draft)===3 && !db.draft.entries[0].sets[2].done')
    assert ev("db.draft.entries[3].sets[0].done && db.draft.focusId===db.draft.entries[3].id && db.draft.watchSummary.bpm===120 && watchSeen.version==='2.2.0'")
    assert ev("db.watchAcks.at(-3).result==='stale'")
    # Typing on the phone is not interrupted by a set arriving from the watch.
    page.locator('[data-set-field=reps]').first.fill('9')
    ev("""()=>{const w=db.draft;onWearData({session:w.id,commands:[{id:'w3',type:'log',entry:w.entries[4].id,set:w.entries[4].sets[0].id,kg:8,reps:12}]})}""")
    assert ev("document.activeElement.dataset.setField==='reps' && db.draft.entries[4].sets[0].done")
    # A forgotten workout ends at its last set.
    ev("""()=>{const w=db.draft,h=3600000;w.started-=9*h;w.entries.forEach(e=>e.sets.forEach(t=>{if(t.loggedAt)t.loggedAt-=8*h}));finishDialog()}""")
    page.locator('#dialog [data-id="after|"]').click()
    assert ev('(db.sessions[0].ended-db.sessions[0].started)<1.2*3600000 && awake===false && !localStorage.getItem("rep-reactor-v1-draft")')
    # "vs last" only compares sessions of the same routine.
    ev("""()=>{const base=db.sessions[0];const copy=JSON.parse(JSON.stringify(base));copy.id='other';copy.routine='C1';copy.ended=base.ended-86400000;copy.entries.forEach(e=>e.sets.forEach(t=>t.kg=1));db.sessions.push(copy);save();showReport(base.id)}""")
    assert 'vs last' not in page.inner_text('main')
    ev("db.sessions[1].routine=db.sessions[0].routine;render()")
    assert 'vs last' in page.inner_text('main')
    ev("startPlanned()")
    assert ev("ui.page==='work'||ui.page==='train'")
    assert not errors, errors
    print('One-tap logging, undo, live commands and reload checks passed.')
