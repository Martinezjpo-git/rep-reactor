"""LiveSession.java (notification and watch) must reach the same state as web/wear-bridge.js.
Needs a JDK, a JSON-java jar in ORG_JSON (default: Ubuntu's libandroid-json-java) and the local server on port 3021."""
import json, os, subprocess, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
jar = os.getenv('ORG_JSON', '/usr/share/java/com.android.json.jar')
out = tempfile.mkdtemp()
subprocess.run(['javac', '--release', '17', '-Xlint:-options', '-cp', jar, '-d', out,
    str(root/'wear/shared/com/repreactor/app/LiveSession.java'), str(root/'tests/java/LiveSessionTest.java')], check=True, stderr=subprocess.DEVNULL)

FIELDS = "(p)=>({at:p.current?.set||'',sets:p.entries.map(e=>e.sets.map(s=>[s[0],s[1],s[2],s[3]&7,(s[3]&1)?s[4]:0])),done:p.completedSets,focus:p.current?p.focus:'',resting:p.rest>0?p.restTotal:0,reps:p.reps,volume:Math.round(p.volume*1000)})"
with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    page = browser.new_page()
    page.goto('http://localhost:3021')
    runs = 0
    for seed in range(40):
        routine = ['A1', 'B1', 'C1', 'B2'][seed % 4]
        page.evaluate("id=>{db.draft=null;db.watchAcks=[];openWorkout(id);saveDraft()}", routine)
        # Every other workout has a superset of two or three and its own rest times.
        page.evaluate("n=>{const w=db.draft.entries;if(n%2){for(let i=1;i<3+n%4%3;i++)w[i].superset='pair';w[2].exercise.rest=150;}}", seed)
        start = page.evaluate("livePayload()")
        file = Path(out)/'plan.json'
        file.write_text(json.dumps(start))
        result = json.loads(subprocess.run(['java', '-cp', f'{out}:{jar}', 'com.repreactor.app.LiveSessionTest', str(file), str(seed)],
            check=True, capture_output=True, text=True).stdout)
        state = result['state']
        native = {'at': result['at'], 'sets': [[[s[0], s[1], s[2], s[3] & 7, s[4] if s[3] & 1 else 0] for s in e['sets']] for e in state['entries']],
            'done': state['completedSets'], 'focus': state.get('focus', '') if result['at'] else '', 'resting': state['restTotal'] if state['rest'] > 0 else 0, 'reps': state['reps'], 'volume': round(state['volume']*1000)}
        for name in ['commands', 'queue']:
            page.evaluate("p=>{const w=db.draft;w.entries=JSON.parse(p.base);w.focusId=w.entries[0].id;w.watchEntry='';delete w.restEnd;db.watchAcks=[];}",
                {'base': page.evaluate("p=>JSON.stringify(db.draft.entries.map((e,i)=>({...e,sets:p[i].sets.map(s=>({id:s[0],kg:s[1]??'',reps:s[2],rir:'',failed:false,done:false,warm:!!(s[3]&2)}))})))", start['entries'])})
            # In batches, so acknowledgements older than the stored 64 never matter.
            page.evaluate("list=>{for(let i=0;i<list.length;i+=7)onLiveCommands(list.slice(i,i+7))}", result[name])
            web = page.evaluate("(" + FIELDS + ")(livePayload())")
            assert web == native, (seed, name, web['focus']==native['focus'], web['resting'], native['resting'], [(a, b) for a, b in zip(web['sets'], native['sets']) if a != b], web['at'], native['at'], web['done'], native['done'], web['volume'], native['volume'])
            runs += 1
    print(runs, 'random workouts match between the phone screen and the notification/watch engine.')
