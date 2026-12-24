"""Checks the numbers: energy, heart rate, 1RM, loads, forecasts, goals, measurements and the tape."""
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':360,'height':760}, is_mobile=True)
    page.set_default_timeout(3000)
    errors = []
    page.on('pageerror', lambda error: errors.append(error.stack))
    page.add_init_script("""window.published=[];window.NativeReactor={live:s=>published.push(JSON.parse(s)),tapeStart:()=>window.tapeOn=true,tapeStop:()=>window.tapeOn=false,
        healthStatus:()=>JSON.stringify({available:false,permissions:[]})}""")
    page.goto('http://localhost:3021'); page.evaluate('ui.tapGap=0')
    ev = page.evaluate
    near = lambda a, b, tolerance: abs(a-b) <= tolerance
    ev("""()=>{window.build=(minutes,{kg=50,reps=8,routineId='A1',pulse=null,pause=0}={})=>{
        const s=R.createSession(db,routine(routineId)),now=Date.now();
        s.ended=now;s.started=now-minutes*60000;s.date=R.todayKey();
        const all=s.entries.flatMap(e=>e.sets.map(t=>({e,t})));
        all.forEach(({t},i)=>{t.kg=kg;t.reps=reps;t.done=true;t.loggedAt=s.started+(i+1)/all.length*(minutes-pause)*60000+(i>=all.length/2?pause*60000:0);
            if(pulse){t.started=t.loggedAt-40000;t.watchPulse={mean:pulse,peak:pulse+10,n:20,first:t.started,last:t.loggedAt};}});
        return s;}}""")

    # Energy. Rustaden 2020 (doi 10.3389/fphys.2020.00570), heavy-load group: 8 women, 87.1 kg, 57.7 min, mean pulse 146,
    # 289 +/- 69 kcal in total by indirect calorimetry. Its 4.0 kcal a minute would give 231, and the paper does not say why.
    # The app reports the part above resting.
    ev("Object.assign(db.settings,{bodyMass:87.1,weights:{},height:168,age:40,sex:'female'})")
    total = ev("(()=>{const s=build(57.7),c=estimateSessionCalories(s);return c.totalKcal+c.body.resting*c.minutes})()")
    assert near(total, 289, 15), total
    assert ev("estimateSessionCalories(build(57.7)).totalKcal===estimateSessionCalories(build(57.7,{pulse:146})).totalKcal"), 'pulse does not inflate energy'
    assert ev("estimateSessionCalories(build(80,{pause:22.3})).minutes") < 57.7+5.1, 'a long pause counts as five minutes'
    late = ev("(()=>{const s=build(60);s.entries.forEach(e=>e.sets.forEach(t=>t.loggedAt=s.ended));const c=estimateSessionCalories(s);return [c.minutes,c.timed]})()")
    assert near(late[0], 60, 1) and late[1] is False, late
    assert ev("(()=>{const p=db.settings;p.bodyMass=null;const c=estimateSessionCalories(build(50)),r=calorieReport(build(50));p.bodyMass=80;return c.totalKcal===null&&r.includes('Add your weight')})()"), 'no weight, no invented number'
    # Resting energy, Mifflin-St Jeor 1990: 80 kg, 180 cm, 32 y.
    assert near(ev("restingRate(80,180,32,'male')*1440"), 1770, .01) and near(ev("restingRate(80,180,32,'female')*1440"), 1604, .01)
    # The phone gives the watch the same figure it shows.
    ev("openWorkout('A1');db.draft.started-=600000;db.draft.entries[0].sets[0].kg=50;completeSet(db.draft,db.draft.entries[0],db.draft.entries[0].sets[0]);publishLive()")
    assert ev("published.at(-1).activeKcal===estimateSessionCalories(db.draft).totalKcal && published.at(-1).activeKcal>0")

    # Heart rate: Tanaka 2001, or a measured maximum, or nothing.
    assert ev("(()=>{const p=db.settings;p.age=40;const a=maxHeartRate();p.hrMax=191;const b=maxHeartRate();p.hrMax=null;p.age=null;const c=maxHeartRate();p.age=40;return [a,b,c]})()") == [180, 191, None]
    # 1RM: Epley up to 10 reps to failure, counting reps in reserve.
    assert ev("[R.e1rm(100,1),R.e1rm(100,5),R.e1rm(100,5,'2'),R.e1rm(100,10),R.e1rm(100,12),R.e1rm(100,9,'2')]") == [100, 116.7, 123.3, 133.3, None, None]
    # Loads: dumbbells and single-side work count both sides, assistance and bodyweight none.
    assert ev("""['weighted','side','paired','assisted','body','timed'].map(mode=>R.entryVolume({exercise:{mode},sets:[{kg:20,reps:10,done:true},{kg:20,reps:10,done:false}]}))""") == [200, 400, 400, 0, 0, 0]

    # The chosen exercise is what the notification and watch show, whatever else is going on.
    for index in [4, 2, 7]:
        page.locator('.strip-item').nth(index+1).click()
        ev("publishLive()")
        assert ev(f"published.at(-1).focus===db.draft.entries[{index}].id && published.at(-1).current.entry===db.draft.entries[{index}].id"), index
    page.locator('[data-act=begin-set]').click()
    page.locator('.strip-item').nth(4).click(); ev("publishLive()")
    assert ev("published.at(-1).focus===db.draft.entries[3].id"), 'a timer left running elsewhere does not hold the notification'
    page.locator('.strip-item.all').click(); page.locator('.row-btn').nth(5).click(); ev("publishLive()")
    assert ev("published.at(-1).focus===db.draft.entries[5].id")
    ev("db.draft=null;save()")

    # Forecasts on data with a known answer: exactly -0.5 kg a week from 85 kg.
    ev("""()=>{const w=db.settings.weights={};for(let i=0;i<=42;i+=3)w[daysAgo(42-i)]=85-i*.5/7;db.goals=[{id:'g1',kind:'weight',key:'',start:85,target:80,created:daysAgo(42),by:addDays(R.todayKey(),40),best:0}];save();}""")
    s = ev("(()=>{const s=goalState(db.goals[0]);return {...s,trend:null,series:null}})()")
    assert near(s['perWeek'], -.5, .001) and s['eta'] in (28, 29) and s['status']=='on' and near(s['progress'], .6, .001), s
    ev("db.goals[0].by=addDays(R.todayKey(),14)")
    s = ev("(()=>{const s=goalState(db.goals[0]);return {status:s.status,needed:s.needed,text:goalMessage(db.goals[0])}})()")
    assert s['status']=='behind' and near(s['needed'], -1, .01) and 'Moving it is fine' in s['text'], s
    # Noise widens the range, and the range holds the truth about 8 times in 10.
    hits = ev("""()=>{let seed=7,hits=0;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647},gauss=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(6.283185*rnd());
        for(let k=0;k<2000;k++){const line=fitLine(Array.from({length:12},(_,i)=>[i*3-33,80-.07*(i*3-33)+.6*gauss()]));if(Math.abs(line.slope+.07)<=line.slopeError)hits++;}return hits/2000}""")
    assert .77 < hits < .83, hits
    ev("()=>{const w=db.settings.weights={};for(let i=0;i<4;i++)w[daysAgo(3-i)]=85-i*.5;}")
    assert ev("goalState(db.goals[0]).trend===null && goalMessage(db.goals[0]).includes('10 days')"), 'four days are not a trend'
    ev("()=>{const w=db.settings.weights={};for(let i=0;i<=42;i+=3)w[daysAgo(42-i)]=80+i*.3/7;}")
    assert ev("goalState({...db.goals[0],start:85,target:78}).status")=='away'

    # Safe goals.
    ev("Object.assign(db.settings,{height:180});db.goals=[];goalForm('weight')")
    page.fill('[name=target]', '55'); page.locator('[data-form=goal] button[type=submit]').click()
    assert ev("db.goals.length===0 && $('toast').textContent.includes('healthy weight range')")
    page.fill('[name=target]', '74'); ev("document.querySelector('[name=by]').value=addDays(R.todayKey(),21)"); page.locator('[data-form=goal] button[type=submit]').click()
    assert 'gentler' in page.inner_text('#dialog')
    page.locator('#dialog [data-act=goal-commit]').first.click()
    weeks = ev("(dayNumber(db.goals[0].by)-dayNumber(R.todayKey()))/7")
    assert ev("ui.page==='goals'") and near(80*((1-.007)**weeks)*(82/80), 74, 2.5), weeks

    # Lift goal, milestone and record.
    ev("""()=>{db.sessions=[];for(let k=5;k>0;k--){const s=build(50,{kg:60+(5-k)*2.5,reps:8});s.started-=k*7*DAY;s.ended-=k*7*DAY;s.date=R.todayKey(new Date(s.started));db.sessions.push(s);}
        db.goals=[{id:'g2',kind:'lift',key:'press',start:60,target:80,created:db.sessions[0].date,by:null,best:0}];save();screen('goals')}""")
    s = ev("(()=>{const s=goalState(db.goals[0]);return [s.current,s.progress,s.status,s.perWeek,s.eta]})()")
    assert s[0]==70 and near(s[1], .5, .001) and s[2]=='moving' and near(s[3], 2.5, .01) and s[4] in range(20, 23), s
    ev("checkGoals()")
    assert ev("db.goals[0].best===50 && document.querySelector('.confetti')")
    ev("openWorkout('A1')")
    assert 'Record at this weight' in page.inner_text('[data-record]')
    page.locator('.nudge').nth(1).click(); page.locator('.log-btn').click()
    assert 'Heaviest yet' in page.inner_text('#toast')
    ev("db.draft=null;openWorkout('A1',true)")
    assert ev("db.draft.entries.length===4 && db.draft.entries.every(e=>e.sets.length<=2) && db.draft.short")
    ev("db.draft=null;save()")

    # Tape: one press fills one part. Zero and nonsense are ignored, length mode warns.
    ev("screen('body')")
    page.locator('[data-act=tape]').click(); page.locator('[data-act=tape-start]').click()
    assert ev("tapeOn===true")
    ev("onTape({state:'connected'});onTape({mm:1012.4,mode:'circumference',saved:false})")
    assert page.inner_text('#tape-live').startswith('101.2')
    ev("onTape({mm:1012.4,mode:'circumference',saved:true});onTape({mm:0,mode:'circumference',saved:true});onTape({mm:840,mode:'length',saved:false})")
    assert 'length mode' in page.inner_text('#dialog') and ev("tape.at===1 && tape.values.chest===101.2")
    ev("onTape({mm:862,mode:'circumference',saved:true})")
    page.locator('[data-act=tape-save]').click()
    assert ev("db.measurements[R.todayKey()].chest===101.2 && db.measurements[R.todayKey()].waist===86.2"); page.wait_for_timeout(50)
    assert ev("tapeOn===false && tape===null")

    # CSV in the shapes people export.
    parse = lambda text: ev("t=>{const r=parseMeasurements(t);return r&&{days:r.days,readings:r.readings,skipped:r.skipped,monthFirst:r.monthFirst}}", text)
    a = parse('Date,Neck(cm),Waist(cm),Hips(cm),Left Arm(cm),Right Thigh(cm)\r\n2026/11/02 07:31,38.1,86.4,99,34.2,58\r\n2026/11/20 07:40,38,85.1,98.6,34.5,\r\n')
    assert a['days']['2026-11-20']=={'neck':38,'waist':85.1,'hips':98.6,'leftArm':34.5} and a['readings']==9, a
    a = parse('Time;Waist (in);Bicep Left (in);Weight (lb)\n13/11/2026;34;13,5;176,4\nnonsense;1;2;3')
    assert a['days']['2026-11-13']=={'waist':86.36,'leftArm':34.29,'weight':80.01} and a['skipped']==1 and a['monthFirst'] is False, a
    a = parse('Date,Body Part,Value\n11/28/2026,Chest,101 cm\n11/28/2026,"Right Calf",15 in')
    assert a['days']['2026-11-28']=={'chest':101,'rightCalf':38.1} and a['monthFirst'] is True, a
    assert parse('Date,Waist\n2027-12-01,80\n2026-02-30,80\n2026-11-01,9000') is None and parse('hello') is None and parse('') is None
    ev("onImportText('Date,Waist,Neck\\n'+R.todayKey()+',99,38')")
    page.locator('[data-act=body-import-save]').click()
    assert ev("db.measurements[R.todayKey()].waist===86.2 && db.measurements[R.todayKey()].neck===38"), 'an import never replaces a reading'
    assert ev("validBackup(JSON.parse(JSON.stringify(db))) && JSON.stringify(cleanBackup(JSON.parse(JSON.stringify(db))).measurements)===JSON.stringify(db.measurements) && cleanBackup(db).goals.length===db.goals.length")
    assert not errors, errors
    print('Energy, pulse, 1RM, forecasts, goals, tape and import checks passed.')
