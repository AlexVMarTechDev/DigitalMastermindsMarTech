// DMM blog article template: contents list, reading progress, read time, share, gentle entrances.
(function(){
var text=document.querySelector('.bp-text');if(!text)return;
var bar=document.querySelector('.bp-bar i'),heads=[].slice.call(text.querySelectorAll('h2[id]'));
function links(ol){heads.forEach(function(h){var li=document.createElement('li'),a=document.createElement('a');a.href='#'+h.id;a.textContent=h.getAttribute('data-toc')||h.textContent;li.appendChild(a);ol.appendChild(li)})}
[].forEach.call(document.querySelectorAll('[data-toc-list]'),links);
var side=[].slice.call(document.querySelectorAll('.bp-toc a')),busy=false;
var m=document.querySelector('.bp-mtoc');if(m)m.addEventListener('click',function(e){if(e.target.tagName==='A')m.open=false});
var rt=document.querySelector('[data-read-time]');if(rt)rt.textContent=Math.max(1,Math.round(text.textContent.trim().split(/\s+/).length/220))+' min read';
function tick(){busy=false;var r=text.getBoundingClientRect(),v=innerHeight,p=Math.min(1,Math.max(0,(v*.4-r.top)/(r.height-v*.4)));
 if(bar)bar.style.transform='scaleX('+p+')';
 var cur=-1;heads.forEach(function(h,i){if(h.getBoundingClientRect().top<v*.35)cur=i});
 side.forEach(function(a,i){if(i===cur)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')})}
function ask(){if(!busy){busy=true;requestAnimationFrame(tick)}}
addEventListener('scroll',ask,{passive:true});addEventListener('resize',ask);tick();
var cp=document.querySelector('[data-copy-link]');if(cp)cp.addEventListener('click',function(){
 var u=document.querySelector('link[rel=canonical]').href,done=function(t){cp.textContent=t;setTimeout(function(){cp.textContent='Copy link'},2000)};
 if(navigator.clipboard)navigator.clipboard.writeText(u).then(function(){done('Link copied')},function(){done('Copy failed')});else done('Copy failed')});
if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
 var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('on');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});
 [].forEach.call(text.querySelectorAll('.bp-stat,.bp-vs,.bp-steps li,.bp-ind details,.bp-cta'),function(n){if(n.getBoundingClientRect().top>innerHeight){n.classList.add('bp-rise');io.observe(n)}})}
})();
