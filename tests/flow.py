"""Fewer taps: rating logs the set, earned increases, substitutes, supersets, rests, volume key, light weeks, plates, photos, backup."""
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':360,'height':760}, is_mobile=True)
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda error: errors.append(error.stack))
    page.add_init_script("""window.calls=[];window.pics=[];window.vault={on:false,last:0,error:false};window.NativeReactor={live:s=>window.last=JSON.parse(s),volumeKeys:on=>window.volume=on,
        photoList:()=>JSON.stringify(pics),photoAdd:(...a)=>calls.push(['add',...a]),photoDelete:n=>{pics=pics.filter(x=>x!==n)},photoSave:n=>calls.push(['save',n]),gymTag:()=>calls.push(['tag']),
        backupStatus:()=>JSON.stringify(vault),backupWrite:s=>calls.push(['write',JSON.parse(s).sessions.length]),backupSetup:()=>{},backupOff:()=>{},healthStatus:()=>JSON.stringify({available:false,permissions:[]})}""")
    page.goto('http://localhost:3021')
    ev = page.evaluate
    ev("""()=>{window.past=(id,days,{kg=50,reps='max',rir=()=>'2',light=false}={})=>{const s=R.createSession(db,routine(id));s.started=Date.now()-days*DAY;s.ended=s.started+3e6;s.date=R.todayKey(new Date(s.started));if(light)s.light=true;
        s.entries.forEach(e=>e.sets.forEach((t,i)=>{t.kg=kg;t.reps=reps==='max'?e.exercise.max:reps;t.rir=rir(i,e.sets.length);t.done=true;t.loggedAt=s.started+60000}));db.sessions.push(s);return s;}}""")

    # A whole routine in as many taps as there are sets, plus start and finish.
    ev("ui.tapGap=0;past('A1',7);db.settings.autoIncrease=false;save();screen('today')")
    ev("openWorkout('A1')")
    taps = 0
    while ev("db.draft.entries.some(hasOpenSets)"):
        page.locator('.rir.logs button').nth(2).click(); taps += 1
        assert taps < 40
    assert taps == 15 and ev("db.draft.entries.every(e=>e.sets.every(t=>t.done&&t.rir==='2'))")
    page.locator('.all-done .scale button').nth(3).click()
    assert ev("!db.draft && db.sessions.at(-1).after===4 && ui.page==='report'")
    # A double tap logs one set.
    ev("db.sessions.pop();ui.tapGap=450;openWorkout('A1')")
    page.locator('.rir.logs button').nth(1).dblclick()
    assert ev("R.countSets(db.draft)") == 1
    ev("ui.tapGap=0")
    page.locator('.rir.logs button.fail').click()
    assert ev("(()=>{const t=db.draft.entries[0].sets[1];return t.done&&t.failed&&t.rir===''})()")
    # A set that cannot be logged keeps its rating untouched.
    ev("db.draft.entries[0].sets[2].kg='';render()")
    page.locator('.rir.logs button').nth(1).click()
    assert ev("(()=>{const t=db.draft.entries[0].sets[2];return !t.done&&t.rir===''&&!t.failed})()")
    # Rating on the last set only, or never.
    ev("db.draft=null;db.settings.rirMode='last';openWorkout('A1')")
    assert page.locator('.rir.logs').count() == 0
    page.locator('.log-btn').click(); page.locator('.log-btn').click()
    assert page.locator('.rir.logs').count() == 1
    ev("db.settings.rirMode='off';render()"); assert page.locator('.rir').count() == 0
    ev("db.draft=null;db.settings.rirMode='all'")

    # Increases: earned by the rating of the last set, filled in, one tap to go back.
    ev("db.sessions=[];past('A1',7,{rir:(i,n)=>i===n-1?'1':''});db.settings.autoIncrease=true;openWorkout('A1')")
    assert ev("db.draft.entries[0].sets.every(t=>t.kg===52.5&&t.reps===6) && db.draft.entries[0].raisedFrom===50")
    page.locator('[data-act=keep-load]').click()
    assert ev("db.draft.entries[0].sets.every(t=>t.kg===50&&t.reps===10) && db.draft.entries[0].raisedFrom===undefined")
    page.locator('[data-act=apply]').click(); assert ev("db.draft.entries[0].sets[0].kg") == 52.5
    for rir, raised in [("i=>'0'", False), ("()=>''", False), ("(i,n)=>i===0?'0':'2'", False), ("(i,n)=>i===n-1?'':'2'", False), ("()=>'3'", True)]:
        ev(f"db.draft=null;db.sessions=[];past('A1',7,{{rir:{rir}}});openWorkout('A1')")
        assert ev("db.draft.entries[0].raisedFrom===50") == raised, rir
    # Watch or notification: a rating can follow the set.
    ev("""()=>{db.draft=null;openWorkout('A1');const w=db.draft,e=w.entries[0],t=e.sets[0],c=(id,x)=>({id,session:w.id,entry:e.id,set:t.id,...x});
      onLiveCommands([c('r0',{type:'rate',rir:1}),c('r1',{type:'log',kg:50,reps:8}),c('r2',{type:'rate',rir:3})])}""")
    assert ev("db.draft.entries[0].sets[0].rir==='3' && db.watchAcks.slice(-3).map(a=>a.result).join()==='stale,logged,rated'")

    # Rest per exercise.
    ev("db.draft=null;openWorkout('A1');actions['entry-rest'](db.draft.entries[0].id+'|150')")
    page.locator('.log-btn').click()
    ev('publishLive()')
    assert ev("db.draft.restTotal===150 && ex('press').rest===150 && last.entries[0].rest===150 && last.entries[1].rest===90")
    ev("actions['rest-reset']();ui.openSet=null;focusEntry(db.draft,db.draft.entries[1].id);updateWork()")
    page.locator('.log-btn').click(); ev("actions['rest-add'](30)")
    assert '2:00' in page.inner_text('#toast'); page.locator('#toast button').click()
    assert ev("ex('incline').rest===120")

    # Substitutes: what was used in this place before comes first, one tap swaps, one tap undoes.
    ev("""()=>{db.draft=null;db.sessions=[];const s=past('A1',3);const slot=s.entries[2].slotId;s.entries[2]={...R.entryFor(db,ex('lateral'),{id:slot,sets:2,kind:'work'}),sets:s.entries[2].sets};openWorkout('A1');focusEntry(db.draft,db.draft.entries[3].id);render()}""")
    ev("()=>{const s=db.sessions[0];const e=s.entries[3];s.entries[3]={...e,exercise:{...ex('gym-machine-rear-delt-fly')||ex('press')}};db.draft.entries=db.draft.entries.filter(e=>e.exercise.id!=='press');swapCache.key='';render()}")
    first = ev("alternatives(db.draft.entries.find(e=>e.exercise.id==='fly')).map(x=>x.id)")
    assert len(first) == 3 and first[0] == ev("db.sessions[0].entries[3].exercise.id"), first
    ev("focusEntry(db.draft,db.draft.entries.find(e=>e.exercise.id==='fly').id);render()")
    old = ev("db.draft.focusId")
    page.locator('.swap-row .chip').first.click()
    assert ev(f"db.draft.entries.length===8 && !db.draft.entries.some(e=>e.id==='{old}') && db.draft.entries.find(e=>e.id===db.draft.focusId).exercise.id==='{first[0]}'")
    page.locator('#toast button').click()
    assert ev("db.draft.focusId") == old
    assert ev("db.exercises.filter(x=>R.preset(x.id)).slice(0,60).every(x=>{const e={id:'q',slotId:'z',exercise:x,sets:[]};swapCache.key='';return alternatives(e).every(y=>y.primary===x.primary&&y.id!==x.id)})")

    # Supersets: take turns, rest after the round, remembered in the routine.
    ev("db.draft=null;db.sessions=[];delete ex('press').rest;delete ex('incline').rest;openWorkout('B1');db.draft.entries.forEach(e=>e.sets.forEach(t=>{t.kg=40}));actions.pair(db.draft.entries[0].id)")
    order = []
    for _ in range(6):
        order.append(ev("[db.draft.entries.findIndex(e=>e.id===db.draft.focusId),0]"))
        page.locator('.log-btn').click(); order[-1][1] = ev("db.draft.restEnd>Date.now()?1:0")
    assert order == [[0,0],[1,1],[0,0],[1,1],[0,0],[1,1]], order
    assert ev("db.draft.focusId===db.draft.entries[2].id && routine('B1').slots.slice(0,2).every(s=>s.superset) && validBackup(JSON.parse(JSON.stringify(db)))")
    ev("db.draft=null;openWorkout('B1')"); assert ev("groupOf(db.draft,db.draft.entries[0]).length===2") and 'Superset with' in page.inner_text('main')
    ev("actions.unpair(db.draft.entries[1].id)"); assert ev("!routine('B1').slots.some(s=>s.superset) && !db.draft.entries.some(e=>e.superset)")

    # Volume key: only on the workout screen, only with the setting.
    assert ev("window.volume===false"); ev("db.settings.volumeKey=true;db.draft.entries[0].sets[0].kg=40;render()"); assert ev("window.volume===true")
    assert ev("onVolumeKey()===true && db.draft.entries[0].sets[0].done"); ev("modal('x','y')"); assert ev("onVolumeKey()===false"); ev("close();screen('today')"); assert ev("window.volume===false && onVolumeKey()===false")

    # Lighter weeks halve the sets, keep the weight and say nothing about progress.
    ev("db.draft=null;db.sessions=[];past('A1',9,{rir:()=>'2'});actions['light-start']();openWorkout('A1')")
    assert ev("db.draft.light && db.draft.entries[0].sets.length===2 && db.draft.entries[0].sets[0].kg===50 && db.draft.entries.at(-1).sets.length===1")
    ev("db.draft=null;past('A1',1,{kg:20,reps:5,light:true});db.settings.lightUntil=daysAgo(1);openWorkout('A1')")
    assert ev("db.draft.entries[0].sets[0].kg===52.5 && lastTime(ex('press'))[0].kg===50")
    ev("db.draft=null;db.settings.lightUntil='';db.sessions=[];for(let k=11;k>0;k--)past(k%2?'A1':'C1',k*3.2,{reps:8});screen('today')")
    assert ev("lightWeekDue()?.stalled>=4") and 'worn out' in page.inner_text('main')
    page.locator('[data-act=light-later]').click(); assert 'worn out' not in page.inner_text('main')
    ev("db.settings.lightAsk='';db.sessions.forEach((s,i)=>s.entries.forEach(e=>e.sets.forEach(t=>t.kg=50+i)))"); assert ev("lightWeekDue()") is None

    # Plates.
    assert ev("[platesFor(40),platesFor(18.75),platesFor(30,[20,15]),platesFor(1),platesFor(0)].map(r=>[r.list.join('+'),r.short])") == [['25+15',0],['15+2.5+1.25',0],['15+15',0],['',1],['',0]]
    ev("db.draft=null;openWorkout('Free');addToWorkout(ex('eztri'),'session','')")
    page.locator('[data-set-field=kg]').fill('40'); assert 'Per side 15 · bar 10 kg' in page.inner_text('[data-plates]'), page.inner_text('[data-plates]')
    page.locator('[data-plates]').click(); page.fill('[name=bar]', '7.5'); page.uncheck('[name=plate][value="15"]'); page.locator('[data-form=plates] button[type=submit]').click()
    assert 'Per side 10 + 5 + 1.25 · bar 7.5 kg' in page.inner_text('[data-plates]'), page.inner_text('[data-plates]')
    assert ev("barFor(ex('press'))===null && barFor(ex('shrug'))===null")

    # Photos: strict names, compare first and last, delete asks first.
    ev("""()=>{db.draft=null;pics=[daysAgo(40)+'-front-abc123.jpg',R.todayKey()+'-front-abc124.jpg',R.todayKey()+'-side-abc125.jpg','../x.jpg','2026-01-01-front-a"><b>.jpg'];db.measurements={[daysAgo(38)]:{waist:88},[R.todayKey()]:{waist:85.5}};screen('body')}""")
    assert ev("photos().length===3 && document.querySelectorAll('.photo-pair img').length===2") and 'Waist −2.5 cm' in page.inner_text('.photo-pair + .row')
    page.locator('.photo-strip button').first.click(); page.locator('[data-act=photo-delete]').click(); page.locator('#dialog [data-act=photo-remove]').click()
    assert ev("photos().length===2")

    # Backup once a week, and only when it is on.
    ev("calls=[];backupIfDue()"); assert ev("calls.length===0")
    ev("vault={on:true,last:Date.now()-3*DAY};backupIfDue()"); assert ev("calls.length===0")
    ev("vault.last=Date.now()-8*DAY;backupIfDue();backupIfDue(true)"); assert ev("calls.length===2 && calls[0][0]==='write'")
    ev("screen('settings')"); assert 'Automatic backup' in page.inner_text('main') and 'Gym tag' in page.inner_text('main')
    page.select_option('[name=rirMode]', 'last'); page.uncheck('[name=autoIncrease]'); page.locator('[data-form=settings] button[type=submit]').click()
    assert ev("db.settings.rirMode==='last' && db.settings.autoIncrease===false && cleanBackup(JSON.parse(JSON.stringify(db))).settings.rirMode==='last'")
    assert not errors, errors[:2]
    print('Tap-saving, superset, rest, light week, plate, photo and backup checks passed.')
