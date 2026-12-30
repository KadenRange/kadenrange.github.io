// Assemble each part once, when it reaches the viewport. All content is ordinary
// HTML underneath, so skipping motion never changes layout or demo behavior.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !Element.prototype.animate || !window.IntersectionObserver) return;

  const purple = '#7048cf', green = '#167660', orange = '#d95629';
  const pending = new Map();
  const active = new Set();
  const key = 'range-assembly-v2:' + location.pathname;
  const seen = new Set();
  try {
    for (const name of JSON.parse(sessionStorage.getItem(key) || '[]')) seen.add(name);
  } catch { /* Offline previews may disable storage. */ }

  const slide = (x,y) => 'translate3d(' + x + 'px,' + y + 'px,0)';
  const ease = 'cubic-bezier(.24,.72,.26,1)';
  function assemble(target, build, delay) {
    // Each overlay is positioned in the document, so it moves with its subject
    // throughout a scroll, even while the cursor itself is moving.
    const layer = document.createElement('div');
    layer.className = 'assembly';
    layer.setAttribute('aria-hidden', 'true');
    const top = target.getBoundingClientRect().top + scrollY - 56;
    layer.style.top = top + 'px';
    layer.style.height = Math.min(target.getBoundingClientRect().height+120, document.documentElement.scrollHeight-top)+'px';
    document.body.append(layer);
    const effects = [];
    function finish() {
      for (const effect of effects) effect.cancel();
      layer.remove();
      active.delete(finish);
    }
    active.add(finish);
    const origin = layer.getBoundingClientRect();
    function box(el) {
      const r = el.getBoundingClientRect();
      return {left:r.left-origin.left, right:r.right-origin.left, top:r.top-origin.top,
        bottom:r.bottom-origin.top, width:r.width, height:r.height};
    }
    function play(el, frames, start, duration, easing = ease) {
      effects.push(el.animate(frames, {delay:delay+start, duration, easing, fill:'both'}));
    }
    function pointer(color, frames, start, duration) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 26 30');
      svg.innerHTML = '<path d="M2 2 L23.5 18.3 L13.2 19.2 L7.4 28 Z" fill="currentColor" stroke="white" stroke-width="2.4" stroke-linejoin="round"/>';
      svg.style.color = color;
      layer.append(svg);
      play(svg,frames.map(([t,x,y,opacity=1]) => ({
        offset:t,transform:slide(x-2,y-2),opacity
      })),start,duration,'linear');
    }
    function outline(bounds,color,start,duration) {
      const mark = document.createElement('div');
      mark.className = 'selection';
      const {left,top,width,height} = bounds;
      Object.assign(mark.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px',color});
      layer.prepend(mark);
      play(mark,[{transform:'scale(.02)',opacity:0},{opacity:1,offset:.09},
        {transform:'scale(1)',opacity:1,offset:.8},{transform:'scale(1)',opacity:0}],start,duration,'linear');
    }
    function type(heading, color, duration) {
      const h = box(heading);
      const text = heading.textContent;
      const line = parseFloat(getComputedStyle(heading).lineHeight);
      const range = document.createRange();
      const typed = [], pen = [[0,h.left-22,h.top-8,0],[.10,h.left,h.top+12]];
      const reveal = (t,x,y,bottom) => typed.push({offset:t,
        clipPath:'polygon(0 0,100% 0,100% '+y+'px,'+x+'px '+y+'px,'+x+'px '+bottom+'px,0 '+bottom+'px)',
        easing:'steps(1,end)'});
      reveal(0,0,0,0);
      for (const word of text.matchAll(/\S+/g)) {
        const end = word.index + word[0].length;
        range.setStart(heading.firstChild,word.index);
        range.setEnd(heading.firstChild,end);
        const r = box(range);
        const t = .1 + .74 * end/text.length;
        const y = Math.round(((r.top+r.bottom)/2-h.top)/line-.5)*line;
        reveal(t,r.right-h.left+3,y,y+line+2);
        pen.push([t,r.right+2,r.bottom-9]);
      }
      const last = pen.at(-1);
      pen.push([.92,last[1]+12,last[2]+6],[1,last[1]+28,last[2]+13,0]);
      reveal(1,h.width,0,h.height);
      play(heading,typed,0,duration,'linear');
      pointer(color,pen,0,duration);
    }
    function draw(el, color, duration) {
      const b = box(el);
      const rect = {left:b.left-5,top:b.top-5,width:b.width+10,height:b.height+10};
      outline(rect,color,0,duration);
      play(el,[{clipPath:'inset(0 100% 100% 0)',opacity:.38},{clipPath:'inset(0)',opacity:1}],0,duration*.8,'linear');
      pointer(color,[[0,b.left-5,b.top-5,0],[.1,b.left+b.width*.125,b.top+b.height*.125],
        [.8,b.right+5,b.bottom+5],[.91,b.right+10,b.bottom+8],[1,b.right+21,b.bottom+14,0]],0,duration);
    }
    function place(links) {
      const first = box(links[0]), tail = box(links.at(-1));
      const path = [[0,first.left-6,first.bottom+20,0]];
      links.forEach((link,i) => {
        const r=box(link), t=.16+i*.23;
        path.push([t,(r.left+r.right)/2,r.bottom-8],[t+.09,(r.left+r.right)/2+2,r.bottom-4]);
        play(link,[{opacity:0,transform:slide(0,12)},{opacity:1,transform:'none'}],t*850,230);
      });
      path.push([.88,tail.right+10,tail.bottom],[1,tail.right+26,tail.bottom+6,0]);
      pointer(orange,path,0,850);
    }
    function lift(el, start) {
      if (el) play(el,[{opacity:0,transform:slide(0,12)},{opacity:1,transform:'none'}],start,340);
    }
    try {
      build(target,{type,draw,place,lift});
      Promise.allSettled(effects.map(effect => effect.finished)).then(finish);
    } catch { finish(); }
  }

  function enter(entries) {
    for (const entry of entries) {
      const el = entry.target, job = pending.get(el);
      if (!job || !entry.isIntersecting) continue;
      observer.unobserve(el);
      pending.delete(el);
      seen.add(job.name);
      try { sessionStorage.setItem(key, JSON.stringify([...seen])); } catch {}
      // Skip sections passed during a quick fling or a deep link.
      if (el.getBoundingClientRect().top < -10 || el.contains(document.activeElement)) continue;
      let delay = job.delay;
      if (el.id === 'crm-title' && active.size >= 3) delay = 1050;
      assemble(el,job.build,delay);
    }
  }
  const observer = new IntersectionObserver(enter,{rootMargin:'0px 0px -40px 0px'});
  function watch(selector, build, delay=0) {
    document.querySelectorAll(selector).forEach((el,i) => {
      const name = selector+'-'+i;
      if (seen.has(name)) return;
      pending.set(el,{name,build,delay});
      observer.observe(el);
    });
  }

  watch('.profile',(el,{type,lift}) => {
    type(el.querySelector('h1'),purple,1220);
    lift(el.querySelector('.byline p'),530);
  });
  watch('.origin',(el,{draw}) => draw(el,green,830),170);
  watch('.profile .links',(el,{place}) => place([...el.querySelectorAll('a')]),520);
  const fromTop = !location.hash && scrollY === 0;
  watch('#projects .intro',(el,{type,lift}) => {
    type(el.querySelector('h2'),purple,630);
    lift(el.querySelector('p'),180);
  },fromTop && document.querySelector("#projects .intro").getBoundingClientRect().top < innerHeight-40 ? 790 : 0);
  watch('#crm-title, #school-title',(el,{type}) => type(el,green,560),140);
  watch('#projects .copy',(el,{type,lift}) => {
    const heading = el.querySelector('h3,h4');
    type(heading,el.matches('.even .copy + .copy') ? green : purple,720);
    el.querySelectorAll('p').forEach((paragraph,i) => lift(paragraph,140+110*i));
  });
  // Work on individual parts of the tall demos, including when stacked on a phone.
  watch('#leadDemo .card, #triesDemo .segment, #venueDemo .segment',
    (el,{draw}) => draw(el,green,780),90);
  watch('#leadDemo .fields, #triesDemo .lanes, #map',
    (el,{draw}) => draw(el,orange,840),140);
  watch('footer .links',(el,{place}) => place([...el.querySelectorAll('a')]));

  // Set up the first frame before paint. Deep links should use the settled scroll position.
  if (fromTop) {
    enter([...pending.keys()].map(target => ({
      target, isIntersecting: target.getBoundingClientRect().top < innerHeight-40
    })));
  }

  // Moving through the page is part of the effect. Actual interaction takes priority.
  function settle() { for (const finish of active) finish(); }
  function stop() { observer.disconnect(); pending.clear(); settle(); }
  for (const event of ['pointerdown','keydown','focusin','pagehide']) {
    window.addEventListener(event,settle,{passive:true});
  }
  let width = innerWidth;
  window.addEventListener('resize',() => {
    if (innerWidth !== width) settle();
    width = innerWidth;
  });
  reduced.addEventListener('change',stop);
})();
