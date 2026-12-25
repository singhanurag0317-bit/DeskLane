"""Six independent browser accounts, three active camera/mic senders,
full-room rejection, reconnect and actual abrupt-tab expiry. Demo only."""
import os,json,urllib.request
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:5173'
def req(url,data=None):
    q=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(q,timeout=10) as res:return json.load(res)
def account(role):
    email='st-browser-'+str(role)+'@example.test';api='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
    u=req(api+'signUp?key=fake-api-key',{'email':email,'password':'AuditTest123!','returnSecureToken':True})
    req(api+'sendOobCode?key=fake-api-key',{'requestType':'VERIFY_EMAIL','idToken':u['idToken']})
    codes=req('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')['oobCodes']
    req(api+'update?key=fake-api-key',{'oobCode':next(x['oobCode'] for x in codes if x['email']==email)})
    return email
def login(page,email):
    page.goto(BASE+'/auth');page.get_by_placeholder('Email').fill(email);page.get_by_placeholder('Password').fill('AuditTest123!');page.get_by_role('button',name='Sign In',exact=True).click();page.wait_for_url(BASE+'/',timeout=15000)
def wait(page,text,ms=15000):page.get_by_text(text,exact=True).wait_for(timeout=ms)
def join(page,code):
    page.goto(BASE+'/join-room');page.get_by_placeholder('ABCDEF').fill(code);page.get_by_role('button',name='Join Room',exact=True).click();wait(page,'Check Your Devices')
def live(page,camera):
    if camera:
        page.get_by_role('button',name='Start Camera').click()
        page.wait_for_function("()=>{const v=document.querySelector('video');return v?.videoWidth>0&&v.currentTime>0}",timeout=20000)
    page.get_by_role('button',name='Join Study Room').click();page.get_by_test_id('whiteboard').wait_for(timeout=20000)
def check(text):print('PASS '+text,flush=True)
def peers(page,expected,streams):
    page.wait_for_function("""([n,streams])=>{const pcs=(window.__pcs||[]).filter(p=>p.connectionState==='connected');const live=[...document.querySelectorAll('video[id^="remote-video"]')].filter(v=>v.videoWidth>0&&v.currentTime>0);return pcs.length===n&&live.length>=streams}""",arg=[expected,streams],timeout=50000)
def snap(page):return page.evaluate("""()=>({pcs:(window.__pcs||[]).map(p=>({state:p.connectionState,signaling:p.signalingState})),video:[...document.querySelectorAll('video[id^="remote-video"]')].map(v=>({width:v.videoWidth,time:v.currentTime}))})""")
emails=[account(i) for i in range(7)]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=default','--autoplay-policy=no-user-gesture-required']}
    if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**opts);pages=[b.new_page(viewport={'width':1000,'height':800}) for _ in range(7)];h=pages[0]
    for i,page in enumerate(pages):
        page.add_init_script("window.__pcs=[];const Native=window.RTCPeerConnection;window.RTCPeerConnection=class extends Native{constructor(...args){super(...args);window.__pcs.push(this)}}")
        page.on('pageerror',lambda e,i=i:print('PAGEERROR',i,str(e),flush=True))
        login(page,emails[i])
    h.get_by_role('button',name='Create Room').click();h.get_by_placeholder('e.g., Physics Study Group').fill('Six member stability');h.get_by_placeholder('e.g., Thermodynamics').fill('QA')
    h.get_by_role('button',name='Create Room',exact=True).click();wait(h,'Check Your Devices');code=h.get_by_test_id('invite-code').inner_text()
    for page in pages[1:3]:join(page,code)
    for page in pages[:3]:live(page,True)
    for page in pages[:3]:peers(page,2,2)
    check('three simultaneous camera/mic participants, two incoming videos each')
    for page in pages[3:6]:join(page,code);live(page,False)
    wait(h,'6/6 participants')
    for i,page in enumerate(pages[:6]):
        try:peers(page,5,2 if i<3 else 3)
        except Exception:print('MESH DIAGNOSTIC',i,snap(page),flush=True);raise
    check('six-client mesh connects all 15 peer pairs; three cameras visible to all other peers')
    pages[6].goto(BASE+'/join-room');pages[6].get_by_placeholder('ABCDEF').fill(code);pages[6].get_by_role('button',name='Join Room',exact=True).click();pages[6].get_by_role('alert').wait_for(timeout=20000);check('seventh real browser rejected')
    # One previously no-camera member activates camera dynamically.
    pages[3].get_by_role('button',name='Turn camera on').click()
    for i,page in enumerate(pages[:6]):
        if i!=3:
            page.wait_for_function("""(n)=>[...document.querySelectorAll('video[id^="remote-video"]')].filter(v=>v.videoWidth>0&&v.currentTime>0).length>=n""",arg=3 if i<3 else 4,timeout=40000)
    check('late camera activation establishes additional video without reconnect')
    pages[4].context.set_offline(True);pages[4].wait_for_timeout(2500);pages[4].context.set_offline(False)
    wait(h,'6/6 participants')
    pages[4].get_by_placeholder('Type a message...').fill('back online');pages[4].get_by_role('button',name='Send',exact=True).click();wait(h,'back online',20000);check('brief offline/reconnect preserves membership and chat')
    pages[5].close()
    print('Waiting for server-validated 60-second stale-seat grace',flush=True)
    wait(h,'5/6 participants',85000);check('abruptly closed tab releases stale seat automatically while host online')
    join(pages[6],code);live(pages[6],False);wait(h,'6/6 participants');peers(pages[6],5,4);check('new guest takes reclaimed seat and receives live streams')
    b.close()
