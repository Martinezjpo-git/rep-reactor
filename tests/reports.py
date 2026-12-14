"""Generate a synthetic report and check the mobile dashboard and OOXML contents."""
from playwright.sync_api import sync_playwright
from openpyxl import load_workbook
from io import BytesIO
from base64 import b64decode
import os

with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p = browser.new_page(viewport={'width':360,'height':780}, is_mobile=True)
    p.set_default_timeout(4000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.add_init_script("""window.NativeReactor={
        historyData:()=>localStorage.testArchive||'', storeHistory:s=>{localStorage.testArchive=s;return true},
        googleSheet:(name,file)=>window.output=file,coachModel:()=>'gemini-test',askCoach:s=>window.request=JSON.parse(s),
        healthStatus:()=>JSON.stringify({available:true,history:true,permissions:['weight']}),
        syncHealth:s=>window.importRequest=s
    }""")
    p.goto('http://localhost:3021')
    ev=p.evaluate
    def click(action):
        p.locator('[data-act="'+action+'"]').first.click()
    ev("""() => {
        const items=[];
        for(let i=0;i<400;i++){
           const date=daysAgo(i),time=R.dateOf(date).getTime();
           const add=(type,value,extra={})=>items.push({id:'s'+items.length,type,value,date,time,unit:'kg',source:'renpho',...extra});
           add('weight',Math.round((75+i/50+0.32*Math.sin(i*.31))*100)/100);add('fatReading',19);add('lean',60);add('bone',3.2);add('bodyWater',40);
           add('steps',Math.round(7800+2100*Math.sin(i/3)));add('sleep',Math.round(430+38*Math.cos(i)),{interval:480});add('resting',62);add('hrv',35);
           add('meal',510,{kcal:510,protein:22,carbs:60,fatGrams:20,label:'=meal & <x>'});
           add('meal',1450,{kcal:1450,protein:87,carbs:130,fatGrams:55,label:'Other meals'});
        }
        onNativeHealthData({ok:true,items});
        openWorkout('A1');
        const s=active();s.started-=120000;
        const t=watchPosition(s),now=Date.now();
        onWearData({session:s.id,command:{id:'ultra',entry:t.entry,set:t.set,reps:8,kg:52.5,started:now-30000,ended:now,
           pulse:{first:now-29000,last:now-1000,mean:121,peak:140,n:22}}});
        db.settings.age=35;db.settings.height=175;
        finishDialog();
    }""")
    p.locator('[data-form=finish] button[type=submit]').click()
    assert ev('db.sessions[0].entries[0].sets[0].watchPulse.mean===121')
    assert '121 bpm' in p.inner_text('main')
    assert '≈' in p.inner_text('main .card:has([data-link-session])')
    p.reload()
    assert ev('db.health.length===4400 && validBackup(db)')
    click('measure')
    p.fill('[name=waist]','80')
    p.select_option('[name=stress]','3')
    p.locator('[data-form=measure] button').last.click()
    click('open-reviews')
    for mode in ['week','month','year']:
        p.locator('[data-act=review-mode][data-id='+mode+']').click()
        assert ev('reviewData().summary.nutrition.mean===1960 && reviewData().summary.protein.mean===109')
        assert ev('reviewData().summary.stress.mean===3 && reviewData().summary.weight.last===75')
        assert ev('reviewData().summary.lean.last===60')
        click('review-earlier')
        click('review-later')
        assert ev("$('main').clientWidth===$('main').scrollWidth"),mode
    if os.getenv('PREVIEW'):
        p.wait_for_timeout(3200)
        p.screenshot(path='/tmp/health-report.png')
    click('review-ai')
    click('coach-send')
    assert ev("request.reviewPeriod.startsWith('year') && !JSON.stringify(request).includes('=meal')")
    ev("onCoach(null);onCoach('Synthetic review')")
    p.locator('#dialog [data-act=close]').click()
    click('workbook')
    click('drive-workbook')
    assert ev('!!window.output'),(errors,p.inner_text('#toast'))
    data=b64decode(ev('output'))
    if os.getenv('PREVIEW'):
        open('/workspace/rep-reactor-example.xlsx','wb').write(data)
    book=load_workbook(BytesIO(data))
    assert book['Daily'].max_row==401
    assert book['Health'].max_row==4401
    assert book['Meals']['C2'].data_type=='s'
    assert book['Meals']['C2'].value=='=meal & <x>'
    assert book['Gemini']['C2'].value=='Synthetic review'
    assert len(book['Trends']._charts)>=9
    print(len(book.sheetnames),'sheets,',len(book['Trends']._charts),'charts,',len(data),'bytes')
    ev("close();healthDialog()")
    click('read-history')
    assert ev("window.importRequest.startsWith('history:')")
    assert not errors,errors
