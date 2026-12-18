from playwright.sync_api import sync_playwright
import os, json, struct, pathlib
path=pathlib.Path(__file__).resolve().parent.parent
origin='https://test.ruoai.invalid'
source=path/'scene-render.js'
# Only change the allowed parent origin for this local web harness; package is unchanged.
sandbox_script=source.read_text().replace(r'/^chrome-extension:\/\/[a-p]{32}$/',r'/^https:\/\/test\.ruoai\.invalid$/')
assert sandbox_script!=source.read_text()
csp=json.loads((path/'manifest.json').read_text())['content_security_policy']['sandbox']
scene=json.dumps({'general':{'orthogonalprojection':{'width':1920,'height':1080},'clearenabled':True,'clearcolor':'0.1 0.4 0.7'},'objects':[]}).encode()
name=b'scene.json'
fixture=struct.pack('<I',8)+b'PKGV0012'+struct.pack('<II',1,len(name))+name+struct.pack('<II',0,len(scene))+scene
html="""<html><head><script src="/mock.js"></script><script src="/media-store.js"></script><script src="/library-core.js"></script></head><body><input type=file id=zip></body></html>"""
mock="""const storage=window.top.storage??={};
window.chrome={runtime:{getURL:s=>location.origin+'/'+s},storage:{local:{get:async q=>typeof q==='string'?{[q]:storage[q]}:Array.isArray(q)?Object.fromEntries(q.filter(k=>k in storage).map(k=>[k,storage[k]])):{...q,...storage},set:async p=>{Object.assign(storage,p);window.top.listener?.(Object.fromEntries(Object.entries(p).map(([k,v])=>[k,{newValue:v}])),'local')},remove:async ks=>ks.forEach(k=>delete storage[k])},onChanged:{addListener:fn=>window.top.listener=fn}}};"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],env=os.environ,timeout=15000)
    page=b.new_page(device_scale_factor=1.5,screen={'width':1365,'height':815},viewport={'width':1280,'height':800})
    errors=[]
    page.on('console',lambda m: print('console',m.type,m.text[:350],flush=True) if m.type in ['error','warning'] else None)
    page.on('pageerror',lambda e: (errors.append(str(e)),print('pageerror',str(e)[:350],flush=True)))
    import base64
    fail_engine=False
    def route(r):
        name=r.request.url.removeprefix(origin+'/')
        if name=='':r.fulfill(status=200,content_type='text/html',body=html);return
        if name=='scene-render.js':r.fulfill(status=200,content_type='text/javascript',body=sandbox_script);return
        if name=='mock.js':r.fulfill(status=200,content_type='text/javascript',body=mock);return
        if name=='wallpaper.html':r.fulfill(status=200,content_type='text/html',body=(path/name).read_text().replace('<head>','<head><script src="/mock.js"></script>'));return
        f=path/name
        if not f.is_file():r.fulfill(status=404,body='');return
        mime={'svg':'image/svg+xml','js':'text/javascript','html':'text/html','css':'text/css'}[f.suffix[1:]]
        headers={'content-security-policy':csp} if name=='scene-render.html' else {}
        # Opaque sandbox loads script via same URL; allow ordinary static resource.
        body=f.read_bytes()
        if name=='scene-render.html':
            body=body.replace(base64.b64encode(source.read_bytes()),base64.b64encode(sandbox_script.encode()))
            if fail_engine:
                body=body.replace(base64.b64encode((path/'vendor/webwallgl/webwallgl.global.min.js').read_bytes()),base64.b64encode(b'window.WebWallGL=null;'))
        r.fulfill(status=200,content_type=mime,body=body,headers=headers)
    page.route(origin+'/**',route)
    page.goto(origin)
    print('WebGL2:',page.evaluate("!!document.createElement('canvas').getContext('webgl2')"),flush=True)
    import tempfile,zipfile,sys
    with tempfile.TemporaryDirectory() as tmp:
        z=pathlib.Path(tmp)/'mix.zip'
        with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as out:
            for folder,kind,entry,body in [('W','web','index.html','<link rel="stylesheet" href="a.css"><div id="test">x</div><script src="a.js"></script>'),('L','scene','scene.json',scene),('V','video','v.mp4','v'),('A','application','a.exe','placeholder'),('P','scene','scene.json','')]:
                out.writestr(folder+'/project.json',json.dumps({'type':kind,'file':entry}))
                if body:out.writestr(folder+'/'+entry,body)
                out.writestr(folder+'/preview.jpg','thumb')
            out.writestr('W/a.js','document.querySelector("#test").textContent="loaded"')
            out.writestr('W/a.css','body{background:rgb(1, 2, 3)}')
            out.writestr('P/scene.pkg',fixture)
        page.locator('#zip').set_input_files(str(z))
        print(page.evaluate('''async()=>{window.items=await LibraryCore.scan(await LibraryCore.unzip(zip.files[0]));return items.map(e=>[e.title,e.type,e.entry,e.pkg?.name,e.media?.name])}'''),flush=True)
        page.evaluate('''async()=>{await MediaStore.saveProject(items.find(e=>e.type==='web'),{},()=>{});const el=document.createElement('iframe');el.src='/wallpaper.html';el.style='width:860px;height:520px';document.body.append(el)}''')
        page.wait_for_function("storage.sceneRuntime?.status==='ready'||storage.sceneRuntime?.status==='error'",timeout=12000)
        page.wait_for_timeout(400)
        print('Web',page.evaluate('storage.sceneRuntime'),[f.url for f in page.frames],flush=True)
        assert page.frames[-1].locator('#test').inner_text(timeout=2000)=='loaded'
        assert page.frames[-1].evaluate('getComputedStyle(document.body).backgroundColor')=='rgb(1, 2, 3)'
        page.evaluate('''async()=>{await MediaStore.saveProject(items.find(e=>e.title==='L'),{},()=>{})}''')
        page.wait_for_function("storage.sceneRuntime?.mediaId===storage.media.id&&storage.sceneRuntime.status!=='loading'",timeout=18000)
        print('Loose',page.evaluate('storage.sceneRuntime'),flush=True)
        assert page.evaluate("storage.sceneRuntime.width===1920")
        page.evaluate("""()=>{document.body.insertAdjacentHTML('beforeend','<button id="mirror">Start</button><button id="stop">Stop</button><span id="mirrorStatus"></span>');
          const c=document.createElement('canvas');c.width=320;c.height=180;const ctx=c.getContext('2d');
          let t=0;setInterval(()=>{ctx.fillStyle=++t%2?'red':'blue';ctx.fillRect(0,0,320,180)},60);
          navigator.mediaDevices.getDisplayMedia=async()=>{const stream=c.captureStream(15);const tr=stream.getVideoTracks()[0];tr.getSettings=()=>({displaySurface:'window'});return stream;};}""")
        page.add_script_tag(url=origin+'/mirror.js')
        page.locator('#mirror').click()
        panel=page.frames[1]
        panel.wait_for_function("document.querySelector('canvas.visible')?.width===320",timeout=8000)
        page.locator('#stop').click()
        panel.wait_for_function("!document.querySelector('canvas.visible')",timeout=5000)
        print('PASS synthetic window stream, transfer and stop',flush=True)
        page.evaluate("""async()=>{
          const c=document.createElement('canvas');c.width=320;c.height=180;const ctx=c.getContext('2d');
          ctx.fillStyle='green';ctx.fillRect(0,0,320,180);
          const png=await new Promise(r=>c.toBlob(r));await MediaStore.save(new File([png],'test.png'));
          window.webm=await new Promise(resolve=>{
            const stream=c.captureStream(20),rec=new MediaRecorder(stream,{mimeType:'video/webm'}),data=[];
            rec.ondataavailable=e=>data.push(e.data);rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());resolve(new File(data,'test.webm',{type:'video/webm'}))};
            rec.start();let i=0;const timer=setInterval(()=>{ctx.fillStyle=i%2?'red':'blue';ctx.fillRect(0,0,320,180);if(++i===14){clearInterval(timer);rec.stop()}},60);
          });
        }""")
        panel.wait_for_function("document.querySelector('img.visible')?.naturalWidth===320",timeout=5000)
        page.evaluate("async()=>{await MediaStore.save(window.webm)}")
        panel.wait_for_function("document.querySelector('video.visible')?.videoWidth===320",timeout=5000)
        print('PASS real PNG and WebM decoding',flush=True)
        if len(sys.argv)>1:
            page.locator('#zip').set_input_files(sys.argv[1])
            page.evaluate('''async()=>{const [e]=await LibraryCore.scan(await LibraryCore.unzip(zip.files[0]));await MediaStore.saveScene(e.pkg,e.project,e.preview)}''')
            page.wait_for_function("storage.sceneRuntime?.mediaId===storage.media.id&&storage.sceneRuntime.status!=='loading'",timeout=30000)
            print('ZIP',page.evaluate('storage.sceneRuntime'),flush=True)
            assert page.evaluate("storage.sceneRuntime.width===2560")
            panel=page.frames[1]
            print('base',panel.evaluate("document.querySelector('#image').naturalWidth"))
            assert panel.evaluate("document.querySelector('#image').naturalWidth===2560")
            page.screenshot(path='/tmp/scene-live.jpg')
            fail_engine=True
            page.evaluate("chrome.storage.local.set({retryScene:'fail'})")
            page.wait_for_function("storage.sceneRuntime?.status==='static'",timeout=15000)
            print('Forced failure:',page.evaluate('storage.sceneRuntime'),flush=True)
            assert panel.evaluate("document.querySelector('img.visible').naturalWidth===2560 && !document.querySelector('iframe')")
            page.screenshot(path='/tmp/scene-backup.jpg')
            fail_engine=False
            page.evaluate("chrome.storage.local.set({retryScene:'recover'})")
            page.wait_for_function("storage.sceneRuntime?.status==='ready'",timeout=30000)
            print('Recovery:',page.evaluate('storage.sceneRuntime'),flush=True)
        print('PASS',flush=True)
    b.close()
