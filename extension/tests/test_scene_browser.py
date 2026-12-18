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
html="""<!doctype html><meta charset=utf-8><div id="stage" style="width:1280px;height:800px;position:relative;background:#182533;overflow:hidden"></div><link rel="stylesheet" href="/wallpaper.css"><script src="/scene-player.js"></script><script>
window.runtime={};window.chrome={runtime:{getURL:s=>location.origin+'/'+s}};
window.start=(bytes)=>{window.s={fit:'contain',sceneFps:30,paused:false,sceneScripts:false,zoom:100,posX:50,posY:50};window.player=ScenePlayer.create({stage:document.getElementById('stage'),blob:new Blob([new Uint8Array(bytes)]),media:{id:'test-fixture'},settings:()=>s,onReady:i=>{runtime={ready:true,...i}},onError:e=>{runtime={error:e}},onStats:i=>{runtime={...runtime,...i}}})}
</script>"""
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
        f=path/name
        if not f.is_file():r.fulfill(status=404,body='');return
        mime={'js':'text/javascript','html':'text/html','css':'text/css'}[f.suffix[1:]]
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
    page.evaluate('bytes=>start(bytes)',list(fixture))
    page.wait_for_function('runtime.ready || runtime.error',timeout=25000)
    print('Scene result:',page.evaluate('runtime'),flush=True)
    assert page.evaluate('runtime.ready'),page.evaluate('runtime')
    assert page.evaluate('runtime.width===1920&&runtime.height===1080')
    print('scene iframe size:',page.locator('iframe').bounding_box(),flush=True)
    page.wait_for_timeout(2400)
    print('Frame stats:',page.evaluate('runtime'),flush=True)
    box=page.locator('iframe').bounding_box();assert abs(box['width']-1280)<1 and abs(box['height']-720)<1,box
    page.evaluate("s.paused=true;player.sync();s.zoom=100;player.resize(1920,1080)")
    page.wait_for_timeout(2100)
    print('Paused stats:',page.evaluate('runtime'),flush=True)
    assert page.evaluate('runtime.running===false && runtime.fps===0')
    page.evaluate('''() => {const stage=document.getElementById('stage');stage.style.width='2048px';stage.style.height='1127px';s.posY=18;s.fit='cover';player.resize(1080,1080)}''')
    box=page.locator('iframe').bounding_box()
    assert box['width']==box['height']==2048 and abs(box['y']+165.78)<1, box
    assert page.locator('iframe').evaluate("e=>getComputedStyle(e).filter")=='none'
    print('PASS square scene in 2048x1127 viewport:',box)
    page.evaluate('''() => {const stage=document.getElementById('stage');stage.style.width='1365px';stage.style.height='751px';s.posY=50;s.fit='desktop';player.resize(1920,1080);player.sync()}''')
    box=page.locator('iframe').bounding_box()
    assert abs(box['width']-1365)<1 and abs(box['height']-815)<1 and abs(box['y']+32)<1,box
    print('Desktop 150%:',box)
    page.evaluate('player.dispose()')
    assert page.locator('iframe').count()==0
    assert not errors,errors
    print('PASS actual vendor WebGL2 scene mount and adapter (synthetic PKG; browser web harness, not installed extension)',flush=True)
    b.close()
