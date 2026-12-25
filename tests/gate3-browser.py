"""Unseeded QR-to-notebook-to-history flow, with independent host, guest, phone and outsider."""
import os,json,urllib.request
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:5173'
def req(url,data=None):
    q=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(q,timeout=10) as res:return json.load(res)
def account(role):
    email='g3-browser-'+role+'@example.test';api='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
    u=req(api+'signUp?key=fake-api-key',{'email':email,'password':'AuditTest123!','returnSecureToken':True})
    req(api+'sendOobCode?key=fake-api-key',{'requestType':'VERIFY_EMAIL','idToken':u['idToken']})
    codes=req('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')['oobCodes']
    req(api+'update?key=fake-api-key',{'oobCode':next(x['oobCode'] for x in codes if x['email']==email)})
    return email
def login(page,email,path='/auth'):
    page.goto(BASE+path);page.get_by_placeholder('Email').fill(email);page.get_by_placeholder('Password').fill('AuditTest123!');page.get_by_role('button',name='Sign In',exact=True).click()
def wait(page,text):page.get_by_text(text,exact=True).wait_for(timeout=12000)
def check(text):print('PASS '+text,flush=True)
def enter(page,code):
    page.goto(BASE+'/join-room');page.get_by_placeholder('ABCDEF').fill(code);page.get_by_role('button',name='Join Room',exact=True).click();wait(page,'Check Your Devices')
def study(page):
    page.get_by_role('button',name='Join Study Room').click();page.get_by_test_id('whiteboard').wait_for(timeout=12000)
def pairing_link(page):
    page.get_by_role('button',name='Pair Phone').click();wait(page,'Pair Your Phone')
    href=page.get_by_test_id('pairing-link').get_attribute('href');page.get_by_role('button',name='✕').click();return href
def capture(phone):
    phone.get_by_role('button',name='Start Camera').click()
    phone.wait_for_function("()=>{const v=document.querySelector('[data-testid=phone-preview]');return v?.srcObject&&v.videoWidth>0&&v.currentTime>0}",timeout=12000)
    phone.get_by_role('button',name='Capture Page').click();phone.get_by_alt_text('Captured page preview').wait_for(timeout=8000)
    phone.get_by_role('button',name='Retake').click();phone.get_by_role('button',name='Capture Page').click();phone.get_by_alt_text('Captured page preview').wait_for(timeout=8000)
    phone.get_by_role('button',name='Share Page').click();wait(phone,'Page shared successfully. Return to your study room.')
def draw(page):
    c=page.get_by_test_id('whiteboard');c.scroll_into_view_if_needed();box=c.bounding_box()
    x=box['x']+box['width']*.3;y=box['y']+box['height']*.3
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+45,y+45,steps=12);page.mouse.up()
emails=[account(x) for x in ['host','guest','phone','outsider']]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=default','--autoplay-policy=no-user-gesture-required']}
    if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**opts);h,g,phone,o=[b.new_page(viewport={'width':1440,'height':1000}) for _ in range(4)]
    for name,page in [('host',h),('guest',g),('phone',phone),('outsider',o)]:
        page.on('console',lambda m,n=name: print('CONSOLE',n,m.type,m.text[:200],flush=True) if m.type in ['warning','error'] else None)
        page.on('pageerror',lambda e,n=name:print('PAGEERROR',n,str(e),flush=True))
    login(h,emails[0]);h.wait_for_url(BASE+'/');login(g,emails[1]);g.wait_for_url(BASE+'/');login(o,emails[3]);o.wait_for_url(BASE+'/')
    h.get_by_role('button',name='Create Room').click();h.get_by_placeholder('e.g., Physics Study Group').fill('Notebook workflow');h.get_by_placeholder('e.g., Thermodynamics').fill('Physics')
    h.get_by_role('button',name='Create Room',exact=True).click();wait(h,'Check Your Devices');code=h.get_by_test_id('invite-code').inner_text();enter(g,code);study(h);study(g);check('normal room admission and no-camera study mode')
    href=pairing_link(h);assert 'phone-capture?code=' in href
    login(phone,emails[2],href[len(BASE):]);phone.wait_for_url(href,timeout=15000);wait(phone,'Pair Device');check('QR link survives sign-in on separate device identity')
    capture(phone);h.get_by_alt_text('Shared page 1',exact=True).wait_for(timeout=12000);g.get_by_alt_text('Shared page 1',exact=True).wait_for(timeout=12000);check('actual fake-camera preview, retake and secure shared page')
    phone.goto(href);phone.get_by_role('alert').wait_for(timeout=12000);assert 'already used' in phone.get_by_role('alert').inner_text();check('single-use link cannot be replayed')
    phone.goto(BASE+'/phone-capture?code=invalid');phone.get_by_role('alert').wait_for(timeout=12000);check('invalid code displays explicit error')
    href2=pairing_link(h);phone.goto(href2);capture(phone);h.get_by_alt_text('Shared page 2',exact=True).wait_for(timeout=12000);g.get_by_alt_text('Shared page 2',exact=True).wait_for(timeout=12000);check('second separately paired page')
    h.get_by_role('button',name='Open notebook page 1').click();g.get_by_text('Notebook page 1 · Viewer · 0 strokes',exact=True).wait_for(timeout=12000)
    before=g.get_by_test_id('whiteboard').evaluate('(c)=>c.toDataURL()');draw(h)
    g.wait_for_function("(old)=>document.querySelector('[data-testid=whiteboard]').toDataURL()!==old",arg=before,timeout=12000);check('presenter annotates notebook, viewer sees ink')
    h.get_by_role('button',name='Open notebook page 2').click();g.get_by_text('Notebook page 2 · Viewer · 0 strokes',exact=True).wait_for(timeout=12000);h.get_by_role('button',name='Open notebook page 1').click();g.get_by_text('Notebook page 1 · Viewer · 1 strokes',exact=True).wait_for(timeout=12000);check('page-specific ink retained after switching')
    g.get_by_role('button',name='Leave',exact=True).click();wait(g,'Save Session Materials');g.get_by_role('button',name='Discard All',exact=True).click();g.wait_for_url(BASE+'/',timeout=12000)
    g.goto(BASE+'/session-history');wait(g,'No saved sessions');check('original guest leaves before host saves')
    h.get_by_role('button',name='Leave',exact=True).click();wait(h,'Save Session Materials')
    boxes=h.get_by_role('checkbox');assert boxes.count()==2;boxes.nth(1).uncheck();h.get_by_role('button',name='Save Selected').click()
    try:h.wait_for_url(BASE+'/',timeout=15000)
    except Exception:
        print('SAVE DIAGNOSTIC',h.locator('body').inner_text()[-1000:],flush=True);raise
    h.goto(BASE+'/session-history');h.get_by_alt_text('Saved notebook page 1').wait_for(timeout=12000);assert h.get_by_alt_text('Saved notebook page 2').count()==0
    check('host saves selected page only and reopens snapshot')
    g.get_by_alt_text('Saved notebook page 1').wait_for(timeout=12000);assert g.get_by_role('button',name='Delete saved session').count()==0
    assert g.get_by_alt_text('Saved notebook page 1').evaluate('(i)=>i.naturalWidth>0');check('original guest can reopen image, cannot delete')
    o.goto(BASE+'/session-history');wait(o,'No saved sessions');check('outsider history empty')
    h.get_by_role('button',name='Delete saved session').click();wait(h,'No saved sessions');wait(g,'No saved sessions');check('authorized saver deletion propagates')
    b.close()
