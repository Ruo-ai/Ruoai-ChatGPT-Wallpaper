(() => {
  'use strict';
  const ACTIVE = 'ruoai-wallpaper-active', SHELL = 'ruoai-wallpaper-shell', FADE = 'ruoai-wallpaper-fade';
  const root = document.documentElement;
  const marked = new Set(), fades = new Set();
  const FOOT = 'ruoai-composer-layout', BEFORE = 'ruoai-composer-before', AFTER = 'ruoai-composer-after';
  const footerMarks = new Map();
  const observed = new Set();
  const resizeObserver = new ResizeObserver(schedule);
  let enabled = false, frame = null, pending = false, lastReconcile = -Infinity;
  // Layout selectors only. Never access message text, input values or account data.
  const mainSelectors = 'main, [role="main"], #thread, #thread-content, #thread-scroll-container, .thread-scroll-container, [data-testid="conversation-scroll-container"], [data-testid="conversation-turns"]';
  const sideSelectors = '#stage-slideover-sidebar, #stage-sidebar, #sidebar, #sidebar-content, #sidebar-header, #sidebar-footer, [data-testid="sidebar"], [data-testid="sidebar-container"], [data-testid="sidebar-scroll-area"], [data-testid="sidebar-header"], [data-testid="sidebar-footer"], nav[aria-label="Chat history"], nav[aria-label="聊天记录"]';
  const chromeSelectors = '#page-header, #thread-header, #thread-bottom, #thread-bottom-container, #thread-footer, [data-testid="conversation-header"], [data-testid="composer-footer"], [data-testid="composer-container"], [data-testid="thread-bottom"], [data-testid="conversation-footer"], main > header, main > footer';
  const paintSelector = '[class*="bg-token-"], [class*="bg-black"], [class*="bg-white"], [class*="bg-gradient"], [class*="bg-linear"], [class*="bg-["], [class*="from-token-"], [style*="background"]';
  function protectedControl(el) {
    return !!el.closest('form, button, a, input, textarea, select, [role="button"], [role="dialog"], [role="menu"], [data-message-author-role], [data-testid^="conversation-turn-"], article, pre, code, [contenteditable="true"], [data-testid="composer-background"], [data-testid="composer-surface"]');
  }
  function mark(el, next) {
    if (el && el !== root && el !== frame && !protectedControl(el)) next.add(el);
  }
  function ancestors(el, next) {
    for (let p = el; p && p !== root; p = p.parentElement) {
      if (protectedControl(p)) continue;
      mark(p, next);
    }
  }
  function classText(el) { return el.getAttribute('class') || ''; }
  function isFade(el) {
    const c = classText(el), cs = getComputedStyle(el);
    return /gradient|bg-linear|from-token-|to-token-/.test(c + ' ' + (el.getAttribute('style') || '')) || /gradient\(/.test(cs.backgroundImage);
  }
  function scanZone(zone, next, nextFades, kind) {
    const zr = zone.getBoundingClientRect();
    if (zr.width < 1) return;
    for (const el of zone.querySelectorAll(paintSelector)) {
      if (protectedControl(el) || el === frame) continue;
      const r = el.getBoundingClientRect(), c = classText(el), cs = getComputedStyle(el);
      if (r.width < Math.max(90,zr.width*.68) || r.height < 1) continue;
      // Do not flatten the actual composer, bubbles, selected rows or compact cards.
      if (/rounded-(2xl|3xl|full|\[)/.test(c) && r.height < 220 && !isFade(el)) continue;
      if (kind === 'sidebar' && r.height < 80 && !isFade(el) && !/sticky|absolute|fixed/.test(cs.position)) continue;
      if (kind === 'main' && r.height < 80 && !isFade(el) && !/sticky|absolute|fixed/.test(cs.position)) continue;
      // Wide painted shells, sticky strips and decorative gradients, not arbitrary content.
      if (isFade(el) && (/absolute|sticky|fixed/.test(cs.position) || r.height < 180 || kind === 'footer')) {next.add(el);nextFades.add(el);}
      else if (/surface-(primary|secondary|tertiary)|bg-black|bg-white|background/.test(c + ' ' + (el.getAttribute('style') || '')) || cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || marked.has(el)) {
        if (kind !== 'main' || r.height >= 120 || /sticky|absolute|fixed/.test(cs.position)) mark(el,next);
      }
    }
  }
  // Footer paint can be on an unlabelled div, inside a form, or on a pseudo-element.
  // Use structure and viewport geometry rather than Tailwind colour class names.
  const composerSelector = '#prompt-textarea, [data-testid="composer-input"], textarea[name="prompt-textarea"], form [contenteditable="true"][role="textbox"]';
  const layoutSelector = '#thread-bottom, #thread-bottom-container, #thread-footer, [data-testid="composer-footer"], [data-testid="composer-container"], [data-testid="conversation-footer"], [data-testid="thread-bottom"], main > footer';
  const excluded = 'button, a, input, textarea, select, label, [role="button"], [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"], [data-message-author-role], [data-testid^="conversation-turn-"], article, pre, code, [contenteditable="true"], [data-testid="composer-background"], [data-testid="composer-surface"], [data-testid*="attachment"], [data-testid*="file-preview"]';
  const transparent = c => !c || c === 'transparent' || /^rgba\(.*[, ]0(?:\.0+)?\)$/.test(c);
  function painted(cs) {
    return !transparent(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none');
  }
  function composerSurface(input, area) {
    const candidates = [];
    for (let p=input.parentElement; p && p!==area && p!==document.body; p=p.parentElement) {
      const r=p.getBoundingClientRect(), cs=getComputedStyle(p);
      if (p.matches('[data-testid="composer-background"], [data-testid="composer-surface"], [data-composer-surface], [data-type="unified-composer"]')) return p;
      if (r.width >= 150 && r.height >= 32 && parseFloat(cs.borderTopLeftRadius)>=12 && painted(cs)) candidates.push(p);
      if (p.matches(layoutSelector)) break;
    }
    return candidates.at(-1) || input.closest('form') || input.parentElement;
  }
  function footerPass(mains, next, nextFades) {
    const result = new Map(), watch = new Set();
    function add(el, cls) { if (!result.has(el)) result.set(el,new Set()); result.get(el).add(cls); }
    for (const input of document.querySelectorAll(composerSelector)) {
      if (!input.getBoundingClientRect().width || input.closest('[role="dialog"]')) continue;
      const area = input.closest('main, [role="main"], #thread') || mains.find(m=>m.contains(input)) || document.body;
      const surface = composerSurface(input,area), sr=surface.getBoundingClientRect(), ar=area.getBoundingClientRect();
      if (sr.width<1 || ar.width<1) continue;
      watch.add(surface);watch.add(area);
      const path = new Set();
      for(let p=surface.parentElement;p && p!==document.body && p!==root;p=p.parentElement) {path.add(p); if(p===area) break;}
      const form=input.closest('form'); if(form && form!==surface && !surface.contains(form)) path.add(form);
      const scopes = new Set([...path].filter(p=>{const r=p.getBoundingClientRect();return p!==area && (r.height<Math.max(520,sr.height+300) || p.matches(layoutSelector));}));
      for(const e of area.querySelectorAll(layoutSelector)) if(e.contains(input) || e.getBoundingClientRect().bottom>=sr.top-150) scopes.add(e);
      // Include unknown class names and short siblings at the bottom of the main area.
      const candidates = new Set([...path,...scopes]);
      for (const scope of new Set([...scopes,area])) {
        for (const e of scope.querySelectorAll('div, section, footer, form, span')) {
          if(e===surface || surface.contains(e) || e.closest(excluded)) continue;
          const r=e.getBoundingClientRect();
          if(r.width>=Math.min(ar.width*.70, Math.max(160,sr.width+8)) && r.height>0 && r.bottom>=sr.top-180 && r.top<=Math.max(sr.bottom,innerHeight)+10) candidates.add(e);
        }
      }
      for (const el of candidates) {
        if(el===surface || surface.contains(el) || el.closest(excluded) || el===area || el===frame) continue;
        const r=el.getBoundingClientRect(), cs=getComputedStyle(el);
        const isPath=path.has(el), known=el.matches(layoutSelector);
        const broad=r.width>=ar.width*.70 || r.width>sr.width+12;
        const near=r.bottom>=sr.top-180 && r.top<=Math.max(sr.bottom,innerHeight)+10;
        if (!near || (!isPath && !known && !broad)) continue;
        // Actual controls and rounded cards are not layout strips.
        if(!isPath && !known && (el.querySelector('button, input, textarea, [contenteditable="true"], [role="button"]') || parseFloat(cs.borderTopLeftRadius)>=12)) continue;
        if(isPath || known || broad) {
          const short=r.height<=Math.max(440,sr.height+280);
          if ((short || known || isPath) && (painted(cs) || footerMarks.get(el)?.has(FOOT))) add(el,FOOT);
          for (const [pseudo, cls] of [['::before',BEFORE],['::after',AFTER]]) {
            const ps=getComputedStyle(el,pseudo);
            if ((ps.content!=='none' && ps.content!=='normal' && painted(ps)) || footerMarks.get(el)?.has(cls)) add(el,cls);
          }
        }
      }
      // Some layouts draw the footer fade directly on the full conversation shell.
      // Only remove a clearly bottom-anchored, short decorative pseudo-element.
      for (const [pseudo,cls] of [['::before',BEFORE],['::after',AFTER]]) {
        const ps=getComputedStyle(area,pseudo), height=parseFloat(ps.height), bottom=parseFloat(ps.bottom);
        if ((ps.content!=='none' && ps.content!=='normal' && /absolute|fixed/.test(ps.position) && Number.isFinite(bottom) && bottom>=-8 && bottom<=Math.max(180,sr.height) && height>0 && height<=Math.max(420,sr.height+220) && painted(ps)) || footerMarks.get(area)?.has(cls)) add(area,cls);
      }
      // A pseudo-element on the composer itself can extend beyond the rounded input.
      // Strip only oversized / outward gradient paint, not its normal border or fill.
      for(const [pseudo,cls] of [['::before',BEFORE],['::after',AFTER]]) {
        const ps=getComputedStyle(surface,pseudo);
        const outward=[ps.top,ps.bottom,ps.left,ps.right].some(v=>v!=='auto' && parseFloat(v)<-2) || parseFloat(ps.width)>sr.width+8 || parseFloat(ps.height)>sr.height+8;
        if ((ps.content!=='none' && ps.content!=='normal' && /absolute|fixed/.test(ps.position) && outward && painted(ps)) || footerMarks.get(surface)?.has(cls)) add(surface,cls);
      }
    }
    for (const [el,classes] of footerMarks) for(const cls of classes) if(!result.get(el)?.has(cls)) el.classList.remove(cls);
    footerMarks.clear();
    for (const [el,classes] of result) {for(const cls of classes) el.classList.add(cls);footerMarks.set(el,classes);}
    for(const el of observed) if(!watch.has(el)){resizeObserver.unobserve(el);observed.delete(el);}
    for(const el of watch) if(!observed.has(el)){resizeObserver.observe(el);observed.add(el);}
  }
  // Independent of the pane lifecycle, including its zero-width exit state.
  let topStrips=new Set();
  function updateTopStrips(){
    const next=new Set();
    for(const el of document.querySelectorAll('header,[role="banner"],#page-header,#thread-header,[data-testid="conversation-header"],[class*="pointer-events-none"],[class*="bg-gradient"],[class*="bg-linear"],[class*="shadow-"]')){
      if(el.closest(excluded+',form,aside,nav,[role="complementary"],[role="banner"] button')||el===frame)continue;
      const r=el.getBoundingClientRect();
      if(r.height<1||r.height>180||r.top>95||r.bottom<=0||r.width<innerWidth*.25)continue;
      const main=el.closest('main,[role="main"],#thread');
      if(!main&&!el.matches('header,[role="banner"],#page-header,#thread-header,[data-testid="conversation-header"]'))continue;
      if(main&&r.width<main.clientWidth*.55)continue;
      if(!el.matches('header,[role="banner"],#page-header,#thread-header,[data-testid="conversation-header"]')&&
         !/absolute|fixed|sticky/.test(getComputedStyle(el).position))continue;
      next.add(el);
      if(el.matches('header,#page-header,#thread-header,[role="banner"],[data-testid="conversation-header"]')){
        for(let p=el.parentElement;p&&p!==main&&p!==document.body&&p!==root;p=p.parentElement){
          const a=p.getBoundingClientRect();
          if(a.height>180||a.width<r.width*.8)break;
          next.add(p);
        }
      }
    }
    for(const el of topStrips)if(!next.has(el))el.classList.remove('ruoai-top-strip');
    for(const el of next)if(!el.classList.contains('ruoai-top-strip'))el.classList.add('ruoai-top-strip');
    topStrips=next;
  }
  // Identify a split pane from layout geometry, without reading conversation text.
  let paneMarks=new Map();
  function applyPaneMarks(next){
    for(const [el,cls] of paneMarks)if(next.get(el)!==cls)el.classList.remove(cls);
    for(const [el,cls] of next)if(!el.classList.contains(cls))el.classList.add(cls);
    paneMarks=next;
  }
  function splitPass(mains){
    const marks=new Map(),w=innerWidth,h=innerHeight;
    const safe='button,a,form,input,textarea,article,pre,code,[role="menu"],[role="listbox"],[role="tooltip"],[data-message-author-role],[contenteditable="true"]';
    const isPane=r=>r.left>w*.21&&r.right>=w-48&&r.right<=w+16&&r.width>=Math.min(220,w*.26)&&r.width<w*.79&&r.height>h*.58&&r.top<h*.29&&r.bottom>h*.84;
    const candidates=new Set();
    for(const y of [.38,.76]) for(const hit of document.elementsFromPoint(w-55,h*y)){
      for(let p=hit;p&&p!==document.body&&p!==root;p=p.parentElement){
        if(p===frame||p.closest(safe)||p.matches('main,#thread,[role="main"]')||p.querySelector(composerSelector))continue;
        if(isPane(p.getBoundingClientRect()))candidates.add(p);
      }
    }
    const pane=[...candidates].sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
    if(!pane){applyPaneMarks(marks);return;}
    const r=pane.getBoundingClientRect();
    const adjacent=mains.some(m=>{const a=m.getBoundingClientRect();return a.height>h*.4&&a.left<r.left-120&&a.right<=r.left+50;});
    const editor=document.querySelector(composerSelector)?.getBoundingClientRect();
    const besideEditor=editor&&editor.width>80&&editor.right<=r.left+30&&r.left-editor.right<Math.max(350,w*.24);
    if(!adjacent&&!besideEditor&&!pane.matches('aside,[role="complementary"],[data-testid*="sidebar"],[data-testid*="panel"]')&&!pane.closest('[data-panel]')&&!document.querySelector('[role="separator"]')){applyPaneMarks(marks);return;}
    marks.set(pane,'ruoai-pane');
    for(let p=pane.parentElement;p&&p!==document.body;p=p.parentElement){
      const a=p.getBoundingClientRect();
      if(a.width>=r.width-4&&a.height>h*.55&&!p.closest(safe))marks.set(p,'ruoai-clear');
    }
    for(const e of pane.querySelectorAll('div,section,aside,header,main,nav,ul,[role="region"]')){
      if(e.closest(safe+', [role="dialog"] button, [data-testid*="file-preview"]'))continue;
      const a=e.getBoundingClientRect();
      if(a.width>=r.width*.76&&(a.height>=r.height*.32||a.top<=r.top+95&&a.height>=32))marks.set(e,'ruoai-clear');
    }
    // Clear wide header layers and their shadow-generating pseudo elements.
    for(const x of [r.left*.55,r.left-85])for(const y of [22,55,83]){
      if(x<0)continue;
      for(const hit of document.elementsFromPoint(x,y)){
        for(let e=hit;e&&e!==document.body&&e!==root;e=e.parentElement){
          if(e===frame||e.closest(safe+', [role="dialog"]')||pane.contains(e))continue;
          const a=e.getBoundingClientRect();
          if(a.top<95&&a.bottom>0&&a.width>=r.left*.49&&a.right<=r.left+45&&a.height<165)marks.set(e,'ruoai-clear');
        }
      }
    }
    for(const e of document.querySelectorAll('header,#page-header,#thread-header,[data-testid="conversation-header"],main,[role="main"],#thread')){
      if(e.closest(safe)||pane.contains(e))continue;
      const a=e.getBoundingClientRect();
      if(a.top>110||a.left>=r.left||a.width<r.left*.42)continue;
      marks.set(e,'ruoai-clear');
      for(const child of e.querySelectorAll(':scope > div,:scope > section,:scope > header')){
        const b=child.getBoundingClientRect();
        if(b.top<95&&b.height<=165&&b.width>=a.width*.65&&!child.closest(safe))marks.set(child,'ruoai-clear');
      }
    }
    for(const el of document.querySelectorAll('[class*="pointer-events-none"],[class*="gradient"],[class*="shadow-"],[class*="bg-linear"]')){
      if(el.closest(safe+', [role="dialog"]')||pane.contains(el))continue;
      const a=el.getBoundingClientRect();
      if(a.top<90&&a.bottom>0&&a.height<180&&a.width>r.left*.48&&a.right<=r.left+45)marks.set(el,'ruoai-clear');
    }
    applyPaneMarks(marks);
  }
  // Full-page surfaces outside the ordinary conversation landmark (Dots, library, plugins).
  // Walk only broad layout boxes; preserve interactive controls and compact cards.
  let pageMarks = new Set();
  function pagePass(){
    const next = new Set(), w=innerWidth,h=innerHeight;
    const special=/^\/(plugins|apps|library|spaces|dots|dot|ai)(?:\/|$)/i.test(location.pathname);
    const composer=document.querySelector(composerSelector);
    const cr=composer?.getBoundingClientRect();
    const minWidth=Math.max(280,w*.48);
    for(const el of document.querySelectorAll('div,section,main,header,[role="main"],[role="banner"]')){
      if(el===frame||el.closest(excluded+',aside,nav,[role="complementary"],[role="alert"]'))continue;
      const r=el.getBoundingClientRect();
      if(r.width<minWidth||r.height<24||r.bottom<=0||r.top>=h)continue;
      const full=r.height>=h*.48;
      const top=r.top<110&&r.height<=Math.min(260,h*.42);
      const wrapsComposer=cr&&el.contains(composer)&&r.height>=h*.45;
      if(!full&&!top&&!wrapsComposer)continue;
      const c=classText(el),cs=getComputedStyle(el);
      if(/rounded-(2xl|3xl|full|\[)/.test(c)||parseFloat(cs.borderRadius)>8)continue;
      if(!special&&!full&&!wrapsComposer&&r.width<w*.62)continue;
      if(!pageMarks.has(el)&&!painted(cs)&&!painted(getComputedStyle(el,'::before'))&&!painted(getComputedStyle(el,'::after')))continue;
      next.add(el);
    }
    for(const el of pageMarks)if(!next.has(el))el.classList.remove('ruoai-page-surface');
    for(const el of next)el.classList.add('ruoai-page-surface');
    pageMarks=next;
  }
  function clear() {
    for(const el of topStrips)el.classList.remove("ruoai-top-strip");
    topStrips.clear();
    for(const el of pageMarks)el.classList.remove("ruoai-page-surface");
    pageMarks.clear();
    applyPaneMarks(new Map());
    root.classList.remove(ACTIVE); frame?.remove(); frame = null;
    for (const el of marked) el.classList.remove(SHELL);
    for (const el of fades) el.classList.remove(FADE);
    marked.clear(); fades.clear();
    for(const [el,classes] of footerMarks) for(const cls of classes) el.classList.remove(cls);
    footerMarks.clear(); resizeObserver.disconnect(); observed.clear();
  }
  function reconcile() {
    pending = false;lastReconcile=performance.now();
    if (!enabled || !document.body) {clear();return;}
    const mains = [...document.querySelectorAll(mainSelectors)];
    const sides = [...document.querySelectorAll(sideSelectors)];
    // Sidebar variants: identify navigation containers, without accessing their contents.
    for (const nav of document.querySelectorAll('nav')) {
      const r = nav.getBoundingClientRect();
      if (r.height > innerHeight*.45 && r.width < innerWidth*.65 && r.width > 80 && r.left < 100) sides.push(nav);
    }
    const chrome = [...document.querySelectorAll(chromeSelectors)];
    const next = new Set(), nextFades = new Set();
    mark(document.body,next);
    for (const el of [...mains,...sides,...chrome]) ancestors(el,next);
    // Paint and fade wrappers around the composer, not the composer itself.
    for (const input of document.querySelectorAll('#prompt-textarea, [data-testid="composer-input"], textarea[name="prompt-textarea"]')) {
      const form = input.closest('form');
      if (form) {
        for(let p=form.parentElement, i=0;p && p!==document.body && i<5;p=p.parentElement,i++) {mark(p,next); chrome.push(p); if(p.matches('#thread, main, [role="main"]')) break;}
      }
    }
    for (const el of new Set(sides)) {scanZone(el,next,nextFades,'sidebar'); if (el.parentElement && el.parentElement.getBoundingClientRect().width < innerWidth*.65) scanZone(el.parentElement,next,nextFades,'sidebar');}
    for (const el of new Set(mains)) scanZone(el,next,nextFades,'main');
    for (const el of new Set(chrome)) if (!el.matches(mainSelectors)) scanZone(el,next,nextFades,'footer');
    footerPass(mains,next,nextFades);
    updateTopStrips();
    splitPass(mains);
    pagePass();
    for (const el of marked) if (!next.has(el)) el.classList.remove(SHELL);
    for (const el of fades) if (!nextFades.has(el)) el.classList.remove(FADE);
    marked.clear(); fades.clear();
    for (const el of next) {el.classList.add(SHELL);marked.add(el);}
    for (const el of nextFades) {el.classList.add(FADE);fades.add(el);}
    if (!frame || frame.parentElement !== document.body) {
      frame?.remove(); frame=document.createElement('iframe');
      frame.className='ruoai-wallpaper-frame'; frame.src=globalThis.chrome.runtime.getURL('wallpaper.html');
      frame.setAttribute('aria-hidden','true');frame.setAttribute('tabindex','-1');frame.setAttribute('title','Ruoai decorative wallpaper');
      document.body.prepend(frame);
    }
    root.classList.add(ACTIVE);
  }
  function schedule(){if(pending)return;pending=true;const wait=Math.max(0,120-(performance.now()-lastReconcile));if(wait)setTimeout(()=>requestAnimationFrame(reconcile),wait);else requestAnimationFrame(reconcile);}
  const observer=new MutationObserver(records=>{
    if(!enabled)return;
    const ours=/^ruoai-(top-strip|page-surface|pane|clear|wallpaper-(active|shell|fade|frame)|composer-(layout|before|after))$/;
    const strip=v=>(v||'').split(/\s+/).filter(x=>x&&!ours.test(x)).join(' ');
    if(records.some(r=>r.type==='childList' || (r.attributeName==='class' ? strip(r.oldValue)!==strip(r.target.getAttribute('class')) : !r.target.closest(excluded)))) schedule();
  });
  const storage=globalThis.chrome.storage;
  storage.local.get({enabled:true}).then(s=>{
    enabled=s.enabled;observer.observe(root,{childList:true,subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['class','style']});
    window.addEventListener('resize',schedule,{passive:true});
    document.addEventListener('transitionend',schedule,true);schedule();
  }).catch(console.error);
  let warning,warningTimer;
  storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes.media||changes.enabled||changes.preset||changes.sceneRuntime){
      warning?.remove();clearTimeout(warningTimer);
    }
    const r=changes.sceneRuntime?.newValue;
    if(!enabled||document.hidden||!['static','error'].includes(r?.status))return;
    warning=document.createElement('div');warning.setAttribute('role','alert');
    warning.textContent=(r.status==='static'?'动态渲染失败，保留底图。':'壁纸加载失败。')+'请在壁纸库的渲染按钮下查看报错。';
    warning.style.cssText='position:fixed;right:16px;bottom:20px;max-width:min(340px,80vw);background:#40232c;color:#ffdfdb;padding:12px 16px;border:1px solid #ac6061;border-radius:12px;font:14px/1.55 system-ui;pointer-events:none;z-index:2147483600';
    document.body.append(warning);warningTimer=setTimeout(()=>warning?.remove(),8500);
  });
  storage.onChanged.addListener((changes,area)=>{if(area==='local' && changes.enabled){enabled=changes.enabled.newValue??true;schedule();}});
})();
