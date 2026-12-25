"""Demo-emulator regression for clients with fast and slow local clocks."""
import json,urllib.request,os,uuid
from playwright.sync_api import sync_playwright, expect
base='http://127.0.0.1:5173'
api='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
def req(url,data=None):
    r=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(r,timeout=10) as f:return json.load(f)
def account():
    email='clock-'+uuid.uuid4().hex+'@example.test'
    u=req(api+'signUp?key=fake-api-key',{'email':email,'password':'AuditTest123!','returnSecureToken':True})
    req(api+'sendOobCode?key=fake-api-key',{'requestType':'VERIFY_EMAIL','idToken':u['idToken']})
    codes=req('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')['oobCodes']
    req(api+'update?key=fake-api-key',{'oobCode':next(x['oobCode'] for x in codes if x['email']==email)})
    return email
def login(p,email):
    p.goto(base+'/auth');p.get_by_placeholder('Email').fill(email);p.get_by_placeholder('Password').fill('AuditTest123!');p.get_by_role('button',name='Sign In',exact=True).click();p.wait_for_url(base+'/',timeout=15000)
def skewed(b,skew):
    p=b.new_page()
    p.add_init_script(f"""(() => {{const Native=Date; const skew={skew}; window.Date=class extends Native {{ constructor(...args) {{super(...(args.length?args:[Native.now()+skew]));}} static now() {{return Native.now()+skew;}}}}; }})();""")
    p.on('console',lambda m:print(m.type,m.text[:150],flush=True) if m.type in ('warning','error') else None)
    return p
def create(p):
    p.get_by_role('button',name='Create Room').click()
    p.get_by_placeholder('e.g., Physics Study Group').fill('Clock skew test');p.get_by_placeholder('e.g., Thermodynamics').fill('QA')
    p.get_by_placeholder('What are you studying today?').fill('clock')
    p.get_by_role('button',name='Create Room',exact=True).click()
with sync_playwright() as pw:
    opts={'headless': True, 'args':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}
    if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    b=pw.chromium.launch(**opts)
    h=skewed(b,120000);login(h,account());create(h)
    h.get_by_text('Check Your Devices',exact=True).wait_for(timeout=20000)
    code=h.get_by_test_id('invite-code').inner_text();print('PASS +120s host room created',flush=True)
    g=skewed(b,-120000);login(g,account());g.goto(base+'/join-room');g.get_by_placeholder('ABCDEF').fill(code);g.get_by_role('button',name='Join Room',exact=True).click()
    g.get_by_text('Check Your Devices',exact=True).wait_for(timeout=20000);print('PASS -120s guest joined',flush=True)
    h.get_by_role('button',name='Join Study Room').click();h.get_by_test_id('whiteboard').wait_for(timeout=20000)
    h.get_by_role('button',name='25 min').click();expect(h.get_by_test_id('shared-timer')).to_contain_text('24:',timeout=15000);print('PASS shared Pomodoro starts with fast clock',flush=True)
    h.get_by_role('button',name='Start Round (10 min)').click();h.get_by_test_id('round-timer').wait_for(timeout=15000); print('PASS shared 10 min round',flush=True)
    h.get_by_role('button',name='Pair Phone').click();h.get_by_test_id('pairing-link').wait_for(timeout=15000); print('PASS phone pairing issued',flush=True)
    b.close()
