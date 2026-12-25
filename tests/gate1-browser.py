"""Two-user unseeded Gate 1 browser regression; demo emulator only."""
import json, os, urllib.request
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:5173'
def req(url,data=None,headers={},method=None):
    q=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json',**headers},method=method)
    with urllib.request.urlopen(q,timeout=10) as res:return json.load(res)
def acc(role):
    email='browser-'+role+'@example.test'; api='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
    u=req(api+'signUp?key=fake-api-key',{'email':email,'password':'AuditTest123!','returnSecureToken':True})
    req(api+'sendOobCode?key=fake-api-key',{'requestType':'VERIFY_EMAIL','idToken':u['idToken']})
    codes=req('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')['oobCodes']
    req(api+'update?key=fake-api-key',{'oobCode':next(x['oobCode'] for x in codes if x['email']==email)})
    return email
def login(p,email):
    p.goto(BASE+'/auth');p.get_by_placeholder('Email').fill(email);p.get_by_placeholder('Password').fill('AuditTest123!');p.get_by_role('button',name='Sign In',exact=True).click();p.wait_for_url(BASE+'/',timeout=15000)
    print('PASS verified email auth',flush=True)
def enter(p,code):
    p.goto(BASE+'/join-room');p.get_by_placeholder('ABCDEF').fill(code);p.get_by_role('button',name='Join Room',exact=True).click();p.get_by_text('Check Your Devices',exact=True).wait_for(timeout=10000)
    print('PASS guest join via real invite',flush=True)
def wait_text(p,txt):p.get_by_text(txt,exact=True).wait_for(timeout=10000)
he=acc('host');ge=acc('guest');oe=acc('outsider')
with sync_playwright() as p:
    kwargs={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']}
    if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**kwargs)
    h=b.new_page();g=b.new_page();o=b.new_page()
    for name,page in [('host',h),('guest',g),('outsider',o)]:
        page.on('console',lambda m,n=name: print('CONSOLE',n,m.type,m.text[:140],flush=True) if m.type in ('warning','error') else None)
        page.on('pageerror',lambda e,n=name:print('PAGEERROR',n,str(e),flush=True))
    login(h,he);login(g,ge);login(o,oe)
    h.get_by_role('button',name='Create Room').click();h.get_by_placeholder('e.g., Physics Study Group').fill('Guest Entry E2E');h.get_by_placeholder('e.g., Thermodynamics').fill('Security')
    h.get_by_role('button',name='Create Room',exact=True).click();h.get_by_text('Check Your Devices',exact=True).wait_for(timeout=10000)
    code=h.get_by_test_id('invite-code').inner_text();assert len(code)==6
    room_url=h.url
    print('PASS normal create + host visible code',flush=True)
    wait_text(h,'1/6 participants');enter(g,code);wait_text(h,'2/6 participants');wait_text(g,'2/6 participants')
    print('PASS both clients see actual membership',flush=True)
    o.goto(room_url);o.get_by_role('alert').wait_for(timeout=8000);assert not o.get_by_text('Check Your Devices',exact=True).count()
    print('PASS outsider direct URL denied with error',flush=True)
    h.get_by_role('button',name='Make presenter').click()
    g.get_by_text('(Presenter)',exact=False).wait_for(timeout=8000)
    print('PASS presenter handover reflected in guest UI',flush=True)
    g.reload();g.get_by_text('Check Your Devices',exact=True).wait_for(timeout=10000);wait_text(h,'2/6 participants')
    print('PASS guest reload idempotent',flush=True)
    g.get_by_role('button',name='Leave',exact=True).click();g.wait_for_url(BASE+'/',timeout=10000);wait_text(h,'1/6 participants')
    print('PASS guest leaves and slot released',flush=True)
    enter(g,code);wait_text(h,'2/6 participants')
    print('PASS guest rejoin',flush=True)
    h.get_by_role('button',name='Lock room').click();wait_text(h,'Locked')
    o.goto(BASE+'/join-room');o.get_by_placeholder('ABCDEF').fill(code);o.get_by_role('button',name='Join Room',exact=True).click();o.get_by_text('Invalid or expired room code',exact=True).wait_for(timeout=8000)
    print('PASS locked room rejects new guest',flush=True)
    h.get_by_role('button',name='Unlock room').click();enter(o,code);wait_text(h,'3/6 participants')
    print('PASS unlock permits guest',flush=True)
    h.get_by_role('button',name='Leave',exact=True).click();h.wait_for_url(BASE+'/',timeout=10000);g.get_by_text('This room has ended. You can leave.',exact=True).wait_for(timeout=8000)
    print('PASS host ends room and guest sees status',flush=True)
    b.close()
