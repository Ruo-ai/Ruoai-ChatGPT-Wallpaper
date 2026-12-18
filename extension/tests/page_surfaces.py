from playwright.sync_api import sync_playwright
from pathlib import Path
import os
base=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1500,'height':850})
 page.set_content('''<style>body{margin:0;display:flex}nav{width:250px;height:100vh}.outer{width:1250px;height:850px;background:#000}.top{height:190px;background:#000}.card{width:280px;height:200px;background:red;border-radius:20px}.bubble{background:blue}button{background:green}</style><nav></nav><div class="outer"><div class="top"><button>button</button></div><div class="card"></div><div data-message-author-role="assistant" class="bubble">message</div></div>''')
 page.add_style_tag(path=base/'content.css')
 page.evaluate("""()=>{window.chrome={runtime:{getURL:()=> 'about:blank'},storage:{local:{get:async()=>({enabled:true})},onChanged:{addListener:f=>window.setter=f}}}}""")
 page.add_script_tag(path=base/'content.js')
 page.wait_for_timeout(500)
 def check():
  assert page.evaluate("""()=>['.outer','.top'].every(q=>getComputedStyle(document.querySelector(q)).backgroundColor==='rgba(0, 0, 0, 0)')""")
  assert page.evaluate("""()=>['.card','.bubble','button'].every(q=>getComputedStyle(document.querySelector(q)).backgroundColor!=='rgba(0, 0, 0, 0)')""")
 check()
 page.evaluate("document.querySelector('.top').outerHTML='<div class=top><button>new</button></div>'")
 page.wait_for_timeout(400);check()
 page.evaluate("setter({enabled:{newValue:false}},'local')")
 page.wait_for_timeout(400)
 assert page.evaluate("getComputedStyle(document.querySelector('.outer')).backgroundColor==='rgb(0, 0, 0)'")
 print('PASS broad non-main shells, header remount, controls, disable restoration')
 b.close()
