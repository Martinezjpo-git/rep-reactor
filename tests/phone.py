"""Run with Python Playwright and Chromium against a local web/ server on port 3021."""
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':360,'height':760}, is_mobile=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(error.stack))
    page.set_default_timeout(3500)
    page.add_init_script("""window.NativeReactor={alerts:s=>window.alertState=JSON.parse(s),
        syncHealth:()=>window.reads=(window.reads||0)+1,widget:s=>window.widgetState=JSON.parse(s),coachModel:()=>'gemini-test',
        askCoach:data=>window.reviewed=data,allowAlerts:()=>{},publishWear:()=>{},healthStatus:()=>JSON.stringify({available:true,permissions:['heart']})}""")
    page.goto('http://localhost:3021')
    ev = page.evaluate
    def click(action):
        page.locator('[data-act="'+action+'"]').first.click()
    def weights():
        return page.locator('[data-set-field=kg]')
    ev("editRoutine()")
    page.fill('[name=name]', 'Custom day')
    page.locator('[data-form=routine] button[type=submit]').click()
    ev("editCalendarDate(R.todayKey())")
    page.select_option('[name=plan]',ev('db.routines.at(-1).id'))
    page.locator('[data-form=calendar-date] button[type=submit]').click()
    ev("db.settings.reminder='09:00';save()")
    assert ev("alertState.plan[R.todayKey()]==='Custom day'")
    ev("openWorkout('A1')")
    assert ev("alertState.plan[R.todayKey()]===''")
    page.select_option('[data-session-field=before]','2')
    assert 'Short session' in page.inner_text('#coach')
    ev("db.draft.started=Date.now()-4500000;updateClock()")
    assert 'Goal met' in page.inner_text('#goal-label')
    assert ev("validateSet({reps:7200},{mode:'timed'})===''")
    click('focus-entry')
    assert page.locator('article').count()==1
    weights().first.fill('52.75')
    assert weights().nth(1).input_value()=='52.75'
    assert ev('R.countSets(active())')==1
    page.locator('[data-act=choose-load]').nth(1).click()
    click('use-load')
    assert ev('R.countSets(active())')==2
    weights().first.fill('50')
    assert weights().nth(1).input_value()=='52.75'
    click('begin-set')
    page.reload()
    ev('resumeDraft()')
    assert page.locator('article').count()==1
    click('done')
    assert ev('!!db.draft.restEnd && R.countSets(active())===3')
    click('add-set')
    assert weights().last.input_value()=='52.75'
    ev("""() => {
        const d=db.draft, c=watchPosition(d);
        const msg={session:d.id,command:{id:'test-1',entry:c.entry,set:c.set,reps:7}};
        onWearData({...msg,session:'wrong'});
        msg.command.id='test-2';onWearData(msg);onWearData(msg);
    }""")
    assert ev('R.countSets(active())===4 && db.watchAcks[0].result==="stale"')
    page.locator('[data-act=focus-entry]').last.click()
    click('choose-load')
    page.locator('.weights button').nth(9).click()
    assert weights().first.input_value()=='22.5'
    click('finish')
    page.locator('[data-form=finish] button[type=submit]').click()
    assert ev('alertState.title===""')
    click('edit-session')
    weights().first.fill('25')
    click('commit-edit')
    assert ev('db.sessions[0].entries[1].sets[0].kg==="25"')
    ev("""() => {
        const s=db.sessions[0], now=Date.now(), start=now-600000;
        s.started=start;s.ended=now;
        s.entries[0].sets.forEach((t,i)=>{t.started=start+i*90000;t.ended=t.started+60000});
        Object.assign(db.settings,{height:180,age:32,weights:{[s.date]:80}});
        const items=[];
        function add(type,time,value,extra={}){
          items.push({id:'r'+items.length,source:samsung,time,date:s.date,type,value,unit:'min',...extra});
        }
        add('exercise',start,10,{label:'Strength training'});
        add('exercise',start,9,{label:'Other'});
        for(let i=0;i<100;i++)add('exercise',start-900000-i*60000,5,{label:'Bike'});
        for(let i=0;i<90;i++)add('heart-window',start+i*5000,135-i/3);
        add('steps',start,7500);add('steps',start,6500,{source:'other'});
        add('hour',start,1400);add('sleep',start,420,{interval:480});
        add('pulseHour',start,85);add('hrv',start,45);add('protein',start,70);
        add('exercise',start-36000000,40,{category:'Bike',distance:12,avgBpm:120,maxBpm:142});
        s.note='never send this';s.entries[0].note='do not send';
        onNativeHealthData({ok:true,items});
    }""")
    assert '≈' not in page.inner_text('main .card:has([data-link-session])')
    assert ev("""() => {
        const s=db.sessions[0], h=db.health.find(x=>x.id==='r0');
        return linkedSession(s,[h])===h && !linkedSession(s,[{...h,category:'Walk'}]);
    }""")
    page.select_option('[data-link-session]','r0')
    assert '≈' in page.inner_text('main .card:has([data-link-session])')
    assert ev("""() => {
        const all=db.health;
        db.health=all.filter(x=>x.type!=='heart-window');
        const sparse=calorieReport(db.sessions[0]);
        db.health=all;
        return !sparse.includes('≈');
    }""")
    assert ev('validBackup(JSON.parse(JSON.stringify(db)))')
    ev("parseRestore(JSON.stringify(db)); actions['confirm-restore']()")
    assert ev('db.sessions[0].healthId==="r0"')
    page.wait_for_timeout(350)
    assert ev('window.widgetState.vitals.includes(fmt(7500))')
    click('daily')
    assert '18 km/h' in page.inner_text('#dialog')
    assert '85 bpm' in page.inner_text('#dialog')
    click('daily-older')
    click('daily-newer')
    page.locator('#dialog [data-act=coach]').click()
    assert not ev("!!window.reviewed")
    assert 'never send' not in page.text_content('#coach-data')
    assert 'do not send' not in page.text_content('#coach-data')
    assert ev("JSON.parse($('coach-data').textContent).strength[0].lifts[0].intervalBpm>0")
    click('coach-send')
    assert ev("window.reviewed===$('coach-data').textContent")
    ev("onCoach(null);onCoach('<em>example</em>')")
    assert '<em>example</em>' in page.inner_text('#dialog')
    assert page.locator('#dialog em').count()==0
    page.locator('#dialog [data-act=close]').click()
    for width,theme,lang in [(320,'light','pt-BR'),(360,'dark','en'),(412,'system','en')]:
        page.set_viewport_size({'width':width,'height':740})
        ev(f"Object.assign(db.settings,{{theme:'{theme}',language:'{lang}'}})")
        for tab in ['settings','insights','recovery','history','calendar','train','today']:
            page.locator(f'#nav [data-id="{tab}"]').click() if tab!='settings' else ev("screen('settings')")
            if tab=='insights':
                assert page.locator('[data-chart=exercise] option').count()==2
                click('review-prev')
                click('review-next')
            if tab=='recovery':
                assert ev("document.querySelector('main').innerText.includes(fmt(7500))")
                assert page.locator('[data-recovery-event]').count()==1
                if page.locator('[data-act=show-timeline]').count():
                    click('show-timeline')
            assert ev("""() => {
              const m=$('main');m.scrollTop=m.scrollHeight;
              const nav=$('nav').getBoundingClientRect();
              return nav.bottom<=innerHeight+1 && nav.top>=m.getBoundingClientRect().bottom-1 &&
                m.scrollWidth<=m.clientWidth+1 && document.body.scrollWidth<=innerWidth+1;
            }"""), (width,tab,errors)
    ev("openWorkout('A1')")
    assert ev('R.countSets(active())===0')
    assert weights().first.input_value()=='50'
    weights().first.press('Enter')
    assert ev('R.countSets(active())===1')
    click('set-options')
    page.locator('#dialog [data-act=done]').click()
    assert ev('R.countSets(active())===0')
    ev("db.settings.healthSync=0; refreshOnOpen()")
    assert not ev('window.reads')
    ev("db.settings.autoHealth=true;refreshOnOpen();refreshOnOpen()")
    assert ev("window.reads===1")
    ev("onNativeHealthData({ok:true,items:[]});refreshOnOpen()")
    assert ev("window.reads===1 && ui.page==='work'")
    assert not errors,errors
    print('Mobile workout, watch replay, restore, Health Connect and navigation checks passed.')
