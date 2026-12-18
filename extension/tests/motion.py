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
window.chrome={runtime:{getURL:s=>location.origin+'/'+s},storage:{local:{get:async q=>typeof q==='string'?{[q]:storage[q]}:Array.isArray(q)?Object.fromEntries(q.filter(k=>k in storage).map(k=>[k,storage[k]])):{...q,...storage},set:async p=>{Object.assign(storage,p);(window.top.listeners||[]).forEach(fn=>fn(Object.fromEntries(Object.entries(p).map(([k,v])=>[k,{newValue:v}])),'local'))},remove:async ks=>ks.forEach(k=>delete storage[k])},onChanged:{addListener:fn=>(window.top.listeners??=[]).push(fn)}}};"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],env=os.environ,timeout=15000)
    page=b.new_page(device_scale_factor=1,screen={'width':1365,'height':815},viewport={'width':960,'height':540})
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
        if name in ('wallpaper.html','library.html'):r.fulfill(status=200,content_type='text/html',body=(path/name).read_text().replace('<head>','<head><script src="/mock.js"></script>'));return
        f=path/name
        if not f.is_file():r.fulfill(status=404,body='');return
        mime={'png':'image/png','svg':'image/svg+xml','js':'text/javascript','html':'text/html','css':'text/css'}[f.suffix[1:]]
        headers={'content-security-policy':csp} if name=='scene-render.html' else {}
        # Opaque sandbox loads script via same URL; allow ordinary static resource.
        body=f.read_bytes()
        if name=='scene-render.html':
            body=body.replace(base64.b64encode(source.read_bytes()),base64.b64encode(sandbox_script.encode()))
            if fail_engine:
                body=body.replace(base64.b64encode((path/'vendor/webwallgl/webwallgl.global.min.js').read_bytes()),base64.b64encode(b'window.WebWallGL=null;'))
        r.fulfill(status=200,content_type=mime,body=body,headers=headers)
    page.route(origin+'/**',route)
    page.goto(origin+'/library.html')
    print('WebGL2:',page.evaluate("!!document.createElement('canvas').getContext('webgl2')"),flush=True)

    import sys
    page.locator('#zip').set_input_files(sys.argv[1])

    page.locator('.tile button').first.click()
    page.wait_for_function('storage.media?.kind==="scene"')
    page.evaluate('''()=>{const el=document.createElement('iframe');el.src='/wallpaper.html';el.style='position:fixed;inset:0;width:100%;height:100%;border:0';document.body.append(el)}''')
    page.wait_for_function("storage.sceneRuntime && storage.sceneRuntime.status!=='loading'",timeout=90000)
    print(page.evaluate('storage.sceneRuntime'),flush=True)
    for i in range(4):
        page.wait_for_timeout(800)
        page.screenshot(path='/tmp/'+sys.argv[2]+str(i)+'.png',timeout=40000)
        print(i,page.evaluate('storage.sceneRuntime'),flush=True)
    assert page.evaluate("storage.sceneRuntime.mode==='layers' && storage.sceneRuntime.fps>0")
    print(page.locator('button + .render-note').inner_text(),flush=True)
    from PIL import Image,ImageChops
    shots=[Image.open('/tmp/'+sys.argv[2]+str(i)+'.png').convert('RGB') for i in range(4)]
    assert all(ImageChops.difference(a,b).getbbox() for a,b in zip(shots,shots[1:]))
    fail_engine=True
    page.evaluate("chrome.storage.local.set({layerMotion:false})")
    page.wait_for_function("storage.sceneRuntime.status==='static'",timeout=20000)
    print(page.locator("button + .render-note.failed").inner_text(),flush=True)
    assert page.frames[1].evaluate("document.querySelector('img.visible').naturalWidth===960")
    page.evaluate("chrome.storage.local.set({layerMotion:true})")
    page.wait_for_function("storage.sceneRuntime.mode==='layers'",timeout=12000)
    assert not page.locator('.render-note.failed').count()
    assert not errors,errors
    print('PASS')
    b.close()
