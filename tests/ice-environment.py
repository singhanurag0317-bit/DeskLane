"""Check whether the selected browser can gather *any* ICE candidates without DeskLane."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox','--disable-dev-shm-usage','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=default']}
    if os.environ.get('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
    b=p.chromium.launch(**opts);q=b.new_page();q.goto('about:blank')
    info=q.evaluate("""async()=>{const pc=new RTCPeerConnection({iceServers:[]});const candidates=[];pc.onicecandidate=e=>{if(e.candidate)candidates.push(e.candidate.candidate)};pc.createDataChannel('test');await pc.setLocalDescription(await pc.createOffer());await new Promise(r=>setTimeout(r,5000));const result={gather:pc.iceGatheringState,candidateCount:candidates.length};pc.close();return result}""")
    print(info);b.close()
    if not info['candidateCount']:raise SystemExit('No local ICE candidates. Actual WebRTC connectivity cannot be established in this browser environment.')
