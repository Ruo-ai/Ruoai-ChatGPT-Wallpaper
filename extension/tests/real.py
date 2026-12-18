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
html="""<!doctype html><meta charset=utf-8><div id="stage" style="width:100%;height:100%;position:relative;background:#182533;overflow:hidden"></div><link rel="stylesheet" href="/wallpaper.css"><script src="/scene-player.js"></script><script>
window.runtime={};window.chrome={runtime:{getURL:s=>location.origin+'/'+s}};
window.start=(bytes)=>{window.s={fit:'desktop',sceneFps:30,paused:false,sceneScripts:false,zoom:100,posX:50,posY:50};window.player=ScenePlayer.create({stage:document.getElementById('stage'),blob:new Blob([new Uint8Array(bytes)]),media:{id:'test-fixture'},settings:()=>s,onReady:i=>{runtime={ready:true,...i}},onError:e=>{runtime={error:e}},onStats:i=>{runtime={...runtime,...i}}})}
</script>"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],env=os.environ,timeout=15000)
    page=b.new_page(device_scale_factor=1.5,screen={'width':1365,'height':815},viewport={'width':1365,'height':751})
    errors=[]
    page.on('console',lambda m: print('console',m.type,m.text[:350],flush=True) if m.type in ['error','warning'] else None)
    page.on('pageerror',lambda e: (errors.append(str(e)),print('pageerror',str(e)[:350],flush=True)))
    def route(r):
        name=r.request.url.removeprefix(origin+'/')
        if name=='':r.fulfill(status=200,content_type='text/html',body=html);return
        if name=='scene-render.js':r.fulfill(status=200,content_type='text/javascript',body=sandbox_script);return
        if name=='fixture.pkg':r.fulfill(status=200,body=(path.parent/'refs/3230861298/scene.pkg').read_bytes());return
        f=path/name
        if not f.is_file():r.fulfill(status=404,body='');return
        mime={'js':'text/javascript','html':'text/html','css':'text/css'}[f.suffix[1:]]
        headers={'content-security-policy':csp} if name=='scene-render.html' else {}
        # Opaque sandbox loads script via same URL; allow ordinary static resource.
        r.fulfill(status=200,content_type=mime,body=f.read_bytes(),headers=headers)
    page.route(origin+'/**',route)
    page.goto(origin)
    print('WebGL2:',page.evaluate("!!document.createElement('canvas').getContext('webgl2')"),flush=True)
    page.evaluate('async()=>start(new Uint8Array(await (await fetch("/fixture.pkg")).arrayBuffer()))')
    page.wait_for_function('runtime.ready || runtime.error',timeout=25000)
    print('Scene result:',page.evaluate('runtime'),flush=True)
    assert page.evaluate('runtime.ready'),page.evaluate('runtime')

    page.wait_for_timeout(1000)
    print(page.frames[1].evaluate('''() => Array.from(document.querySelectorAll("canvas"),c=>[innerWidth,innerHeight,c.width,c.height,c.clientWidth,c.clientHeight])'''))
    for h in [751,507]:
        page.set_viewport_size({'width':1365,'height':h})
        page.evaluate("player.resize(runtime.width,runtime.height);player.sync()")
        page.wait_for_timeout(650)
        page.screenshot(path='/tmp/'+path.name+str(h)+'.jpg',quality=93)
        print(h,page.evaluate('runtime'),flush=True)
    b.close()
