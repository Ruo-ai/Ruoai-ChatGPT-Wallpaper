from playwright.sync_api import sync_playwright
import os,pathlib
base=pathlib.Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None,args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1500,'height':850})
 page.set_content('''<style>
 body{display:flex;margin:0}main{height:100vh;flex:1;position:relative}
 nav,aside{height:100vh;transition:width 280ms linear;overflow:hidden}
 nav{width:240px}aside{width:550px}body .closed{width:0}
 header,.overlay,main:before,header:after{display:block;content:"";height:68px;position:absolute;top:0;width:100%;background:linear-gradient(black,transparent);box-shadow:0 9px 20px black;filter:drop-shadow(0 3px 4px black);transition:all 250ms}
 .overlay,main:before,header:after{pointer-events:none}
 button,article header{background:red;box-shadow:0 0 3px red}
 </style><nav id="sidebar"></nav><main><div class="wrapper"><header id="page-header"><button>Click</button></header></div><div class="overlay pointer-events-none"></div><article><header>article</header></article></main><aside></aside>''')
 page.add_style_tag(path=base/'content.css')
 page.evaluate("""()=>{window.chrome={runtime:{getURL:()=> 'about:blank'},storage:{local:{get:async()=>({enabled:true})},onChanged:{addListener:f=>window.setter=f}}}}""")
 page.add_script_tag(path=base/'content.js')
 page.wait_for_selector('.ruoai-pane',timeout=2500)
 page.wait_for_timeout(500)
 for side in ('aside','nav','aside','nav','aside'):
  result=page.evaluate("""async side=>{
   const samples=[],start=performance.now(); document.querySelector(side).classList.toggle('closed');
   let swapped=false;
   do{
    await new Promise(requestAnimationFrame);
    if(!swapped&&performance.now()-start>100){const el=document.querySelector('#page-header');const fresh=el.cloneNode(true);fresh.className='';el.replaceWith(fresh);swapped=true}
    let bad=[];
    for(const [q,p] of [['#page-header'],['#page-header','::after'],['main','::before'],['.overlay']]){
     const s=getComputedStyle(document.querySelector(q),p);
     if(s.backgroundImage!=='none'||s.boxShadow!=='none'||s.filter!=='none')bad.push(q+(p||''))
    }
    samples.push(bad)
   }while(performance.now()-start<510)
   return [samples.length,samples.filter(x=>x.length).length,samples.at(-1)]
  }""",side)
  print(side,result,flush=True)
  assert result[1]==0
 assert page.evaluate("""()=>['button','article header'].every(q=>getComputedStyle(document.querySelector(q)).backgroundColor==='rgb(255, 0, 0)')""")
 page.evaluate("setter({enabled:{newValue:false}},'local')")
 page.wait_for_timeout(500)
 assert page.evaluate("getComputedStyle(document.querySelector('#page-header')).boxShadow!=='none'")
 print('PASS restored native header')
 b.close()
