"""Unseeded media and collaboration regression. Local demo project only."""
import os, json, urllib.request
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:5173'
def req(url,data=None):
    q=urllib.request.Request(url,data=json.dumps(data).encode() if data is not None else None,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(q,timeout=10) as res:return json.load(res)
def account(role):
    email='g2-'+role+'@example.test';api='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
    u=req(api+'signUp?key=fake-api-key',{'email':email,'password':'AuditTest123!','returnSecureToken':True})
    req(api+'sendOobCode?key=fake-api-key',{'requestType':'VERIFY_EMAIL','idToken':u['idToken']})
    codes=req('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')['oobCodes']
    req(api+'update?key=fake-api-key',{'oobCode':next(x['oobCode'] for x in codes if x['email']==email)})
    return email
def login(page,email):
    page.goto(BASE+'/auth');page.get_by_placeholder('Email').fill(email);page.get_by_placeholder('Password').fill('AuditTest123!');page.get_by_role('button',name='Sign In',exact=True).click();page.wait_for_url(BASE+'/',timeout=15000)
def wait_text(page,text):page.get_by_text(text,exact=True).wait_for(timeout=12000)
def live(page):
    page.get_by_role('button',name='Start Camera').click()
    page.wait_for_function("() => {const v=document.querySelector('video');return v?.srcObject && v.videoWidth>0 && v.currentTime>0}",timeout=12000)
    page.get_by_role('button',name='Join Study Room').click()
    page.get_by_placeholder('Type a message...').wait_for(timeout=12000)
    print('PASS camera preview and explicit join',flush=True)
def remote(page):
    if os.environ.get('GATE2_SIGNALING_ONLY')=='1':
        page.wait_for_function("""()=>{const v=document.querySelector('video[id^="remote-video"]');return v?.srcObject?.getAudioTracks().length && v?.srcObject?.getVideoTracks().length && window.__pcs?.some(pc=>pc.signalingState==='stable'&&pc.localDescription&&pc.remoteDescription)}""",timeout=20000)
        return
    try:
        page.wait_for_function("""()=>{const v=document.querySelector('video[id^="remote-video"]');return v?.srcObject?.getAudioTracks().some(t=>t.readyState==='live') && v?.srcObject?.getVideoTracks().some(t=>t.readyState==='live') && v.videoWidth>0 && v.currentTime>0}""",timeout=20000)
    except Exception:
        print('MEDIA DIAGNOSTIC',page.evaluate("""async()=>({videos:[...document.querySelectorAll('video')].map(v=>({id:v.id,src:!!v.srcObject,width:v.videoWidth,time:v.currentTime,paused:v.paused,tracks:v.srcObject?.getTracks().map(t=>({kind:t.kind,muted:t.muted,enabled:t.enabled}))})),pc:await Promise.all((window.__pcs||[]).map(async pc=>({state:pc.connectionState,signaling:pc.signalingState,ice:pc.iceConnectionState,gather:pc.iceGatheringState,local:!!pc.localDescription,remote:!!pc.remoteDescription,stats:[...(await pc.getStats()).values()].filter(s=>['candidate-pair','inbound-rtp','outbound-rtp'].includes(s.type)).map(s=>({type:s.type,state:s.state,bytesReceived:s.bytesReceived,bytesSent:s.bytesSent,kind:s.kind,framesDecoded:s.framesDecoded}))})))})"""),flush=True)
        raise
def canvas_data(page):return page.get_by_test_id('whiteboard').evaluate('(c)=>c.toDataURL()')
def draw(page):
    page.get_by_test_id('whiteboard').scroll_into_view_if_needed()
    box=page.get_by_test_id('whiteboard').bounding_box()
    x=box['x']+min(50,box['width']/3);y=box['y']+min(50,box['height']/3)
    page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+35,y+35,steps=8);page.mouse.up()
def check(text):print('PASS '+text,flush=True)
emails=[account('host'),account('guest')]
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns','--allow-loopback-in-peer-connection','--force-webrtc-ip-handling-policy=default']}
    if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**opts);h=b.new_page(viewport={'width':1440,'height':1000});g=b.new_page(viewport={'width':1440,'height':1000})
    for name,page in [('host',h),('guest',g)]:
        page.add_init_script("window.__pcs=[];const Native=window.RTCPeerConnection;window.RTCPeerConnection=class extends Native{constructor(...args){super(...args);window.__pcs.push(this)}}")

        page.on('console',lambda m,n=name: print('CONSOLE',n,m.type,m.text[:220],flush=True) if m.type in ['error','warning'] else None)
        page.on('pageerror',lambda e,n=name: print('PAGEERROR',n,str(e),flush=True))
    login(h,emails[0]);login(g,emails[1])
    h.get_by_role('button',name='Create Room').click();h.get_by_placeholder('e.g., Physics Study Group').fill('Gate 2 browser');h.get_by_placeholder('e.g., Thermodynamics').fill('Media');h.get_by_role('button',name='Create Room',exact=True).click();wait_text(h,'Check Your Devices');code=h.get_by_test_id('invite-code').inner_text()
    g.goto(BASE+'/join-room');g.get_by_placeholder('ABCDEF').fill(code);g.get_by_role('button',name='Join Room',exact=True).click();wait_text(g,'Check Your Devices');check('real room and invite join')
    live(h);live(g);remote(h);remote(g);check('two-way offer/answer and remote track objects (media transport NOT verified)' if os.environ.get('GATE2_SIGNALING_ONLY')=='1' else 'two-way remote audio and video tracks + playing frames')
    if os.environ.get('GATE2_SIGNALING_ONLY')!='1':
        for page in (h,g):
            page.wait_for_function("""async()=>{for(const pc of window.__pcs||[]){const reports=[...(await pc.getStats()).values()];if(reports.some(s=>s.type==='inbound-rtp'&&s.kind==='audio'&&s.bytesReceived>0)&&reports.some(s=>s.type==='inbound-rtp'&&s.kind==='video'&&s.framesDecoded>0))return true}return false}""",timeout=12000)
        check('both peers receive audio bytes and decode video frames')
    h.get_by_role('button',name='Mute microphone').click()
    h.wait_for_function("()=>document.querySelector('[data-testid=local-video]')?.srcObject?.getAudioTracks()[0]?.enabled===false")
    h.get_by_role('button',name='Unmute microphone').click()
    h.wait_for_function("()=>document.querySelector('[data-testid=local-video]')?.srcObject?.getAudioTracks()[0]?.enabled===true");check('microphone mute / unmute')
    g.get_by_role('button',name='Turn camera off').click()
    g.wait_for_function("()=>document.querySelector('[data-testid=local-video]')?.srcObject?.getVideoTracks()[0]?.enabled===false")
    g.get_by_role('button',name='Turn camera on').click()
    g.wait_for_function("()=>document.querySelector('[data-testid=local-video]')?.srcObject?.getVideoTracks()[0]?.enabled===true");check('camera off / on')
    h.get_by_placeholder('Type a message...').fill('hello from host');h.get_by_role('button',name='Send',exact=True).click();wait_text(g,'hello from host')
    g.get_by_placeholder('Type a message...').fill('hello from guest');g.get_by_role('button',name='Send',exact=True).click();wait_text(h,'hello from guest');check('two-way chat')
    before=canvas_data(g);draw(h);g.wait_for_function("(old)=>document.querySelector('[data-testid=whiteboard]').toDataURL()!==old",arg=before,timeout=10000);check('host drawing syncs to guest')
    before=canvas_data(h);draw(g);g.wait_for_timeout(400);assert canvas_data(h)==before;check('viewer cannot draw')
    h.get_by_role('button',name='Make presenter').click();g.get_by_role('button',name='pen',exact=True).wait_for();g.wait_for_function("()=>!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='pen')?.disabled");before=canvas_data(h);draw(g);h.wait_for_function("(old)=>document.querySelector('[data-testid=whiteboard]').toDataURL()!==old",arg=before,timeout=10000);check('handover drawing syncs back to host')
    g.get_by_role('button',name='Undo',exact=True).click();h.get_by_text('Viewer · 1 strokes',exact=True).wait_for(timeout=10000);check('undo sync')
    h.get_by_role('button',name='25 min').click();g.wait_for_function("()=>/^2[45]:/.test(document.querySelector('[data-testid=shared-timer]')?.textContent)");g.wait_for_timeout(1200);h.get_by_role('button',name='Pause',exact=True).click();g.wait_for_timeout(500);paused=g.get_by_test_id('shared-timer').inner_text();g.wait_for_timeout(1300);assert g.get_by_test_id('shared-timer').inner_text()==paused
    h.get_by_role('button',name='Resume',exact=True).click();g.wait_for_timeout(1500);assert g.get_by_test_id('shared-timer').inner_text()!=paused;check('shared deadline timer pause and resume')
    h.get_by_role('button',name='Start Round (10 min)').click();g.get_by_placeholder('Type your answer or describe your solution...').fill('secret guest solution');g.get_by_role('button',name='Submit Answer').click();wait_text(g,'Answer submitted. Waiting for reveal.');assert not h.get_by_text('secret guest solution',exact=True).count()
    h.get_by_placeholder('Type your answer or describe your solution...').fill('host solution');h.get_by_role('button',name='Submit Answer').click();wait_text(h,'Answer submitted. Waiting for reveal.');h.get_by_role('button',name='Reveal All Answers').click();wait_text(h,'secret guest solution');wait_text(g,'host solution');check('round submission and simultaneous reveal')
    g.reload();wait_text(g,'Check Your Devices');live(g);remote(g);remote(h);wait_text(g,'hello from host');g.get_by_text('Presenter · 1 strokes',exact=True).wait_for(timeout=10000);wait_text(g,'host solution');check('reload signaling renegotiation, chat/board/round replay' if os.environ.get('GATE2_SIGNALING_ONLY')=='1' else 'reload reconnect, chat/board/round replay')
    g.get_by_role('button',name='Leave',exact=True).click();g.wait_for_url(BASE+'/',timeout=10000);h.wait_for_function("()=>!document.querySelector('video[id^=remote-video]')",timeout=10000);check('leave removes remote peer')
    g.goto(BASE+'/join-room');g.get_by_placeholder('ABCDEF').fill(code);g.get_by_role('button',name='Join Room',exact=True).click();wait_text(g,'Check Your Devices');live(g);remote(h);remote(g)
    h.get_by_role('button',name='Remove',exact=True).click()
    h.wait_for_function("()=>!document.querySelector('video[id^=remote-video]')",timeout=12000)
    g.get_by_text('You are no longer a member of this room.',exact=True).wait_for(timeout=12000)
    check('host removal revokes live peer connection')
    b.close()
