from playwright.sync_api import sync_playwright
import os,pathlib
base=pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':2048,'height':1320})
 page.set_content('''<style>body{margin:0;display:flex;background:black}main{height:100vh;flex:1}header{height:75px;background:black;box-shadow:0 15px 30px black}header::after{content:"";background:black;position:absolute;top:65px;height:50px;width:100%}aside{width:890px;background:black;height:100vh}section{background:black;height:calc(100vh - 75px)}button{background:red}</style><main><header>Chat</header><article>text</article></main><aside><header>summary</header><section><button>file</button></section></aside>''')
 page.add_style_tag(path=base/'content.css')
 page.evaluate("""()=>{window.chrome={runtime:{getURL:()=> 'about:blank'},storage:{local:{get:async()=>({enabled:true})},onChanged:{addListener:f=>window.setter=f}}}}""")
 page.add_script_tag(path=base/'content.js')
 page.wait_for_selector('.ruoai-pane',timeout=2500)
 page.wait_for_timeout(300)
 print(page.evaluate("Array.from(document.querySelectorAll('main,header,aside,section,button'),e=>[e.tagName,e.className,getComputedStyle(e).backgroundColor,getComputedStyle(e).backdropFilter])"))
 assert page.evaluate("""()=>{let css=q=>getComputedStyle(document.querySelector(q));return css('aside').backdropFilter==='blur(4px)'&&css('section').backgroundColor==='rgba(0, 0, 0, 0)'&&css('main header').boxShadow==='none'&&css('main').backdropFilter==='none'&&css('button').backgroundColor==='rgb(255, 0, 0)'&&getComputedStyle(document.querySelector('header'),'::after').backgroundColor==='rgba(0, 0, 0, 0)'}""")
 page.evaluate("document.querySelector('aside').remove()")
 page.wait_for_timeout(350)
 assert page.locator('.ruoai-pane,.ruoai-clear').count()==0
 print('PASS pane open/close, blur scope, controls and header')
 b.close()
