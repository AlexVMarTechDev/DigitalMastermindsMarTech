/* Homepage hero effect (flowing light lines, pulses, binary field) for heroes without a photo */
(function(){
var hero=document.querySelector('section.hero');if(!hero||hero.querySelector('.hero-photo,.hero-net'))return;
if(getComputedStyle(hero).position==='static')hero.style.position='relative';
var st=document.createElement('style');st.textContent=".hero{isolation:isolate}.hero-net{position:absolute;inset:0;z-index:-1;pointer-events:none;-webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,.85) 0%,rgba(0,0,0,.5) 40%,#000 72%);mask-image:linear-gradient(90deg,rgba(0,0,0,.85) 0%,rgba(0,0,0,.5) 40%,#000 72%)}@media (max-width:1000px){.hero-net{-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.35));mask-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.35))}}";document.head.appendChild(st);
var c=document.createElement('canvas');c.className='hero-net';c.setAttribute('aria-hidden','true');hero.insertBefore(c,hero.firstChild);if(!c.getContext)return;
var ctx=c.getContext('2d');
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var W=0,H=0,dpr=1,lines=[],dots=[],sparks=[],cols=[],running=false,visible=true,t0=performance.now(),last=0;
function rnd(i){var x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)}
function build(){
 var r=hero.getBoundingClientRect();W=r.width;H=r.height;dpr=Math.min(window.devicePixelRatio||1,2);
 c.width=W*dpr;c.height=H*dpr;c.style.width=W+'px';c.style.height=H+'px';
 var n=W<700?6:10; lines=[];
 for(var i=0;i<n;i++)lines.push({y0:H*(.12+.78*i/(n-1)),amp:H*(.06+.08*rnd(i)),f:.8+.9*rnd(i+3),sp:.00012+.00012*rnd(i+5),ph:rnd(i+7)*6.28,w:.8+1.4*rnd(i+9),a:.3+.3*rnd(i+11)});
 cols=[];var cw=24,rh=30,zone=W<700?W*.3:W*.34,ci=0;for(var gy=10;gy<H;gy+=rh)for(var gx=8;gx<zone;gx+=cw){ci++;if(rnd(ci+500)<.45)continue;cols.push({x:gx,y:gy,ph:rnd(ci+600)*6.283,sp:.0006+.0012*rnd(ci+700),c:rnd(ci+800)<.5?'0':'1',u:gx/zone,dn:false})}dots=[];var m=W<700?22:46;for(var j=0;j<m;j++)dots.push({x:rnd(j+20)*W,y:rnd(j+40)*H,r:.6+2.2*rnd(j+60),sp:.004+.012*rnd(j+80),ph:rnd(j+90)*6.28});
}
function yAt(L,x,t){var u=x/W;return L.y0+Math.sin(u*Math.PI*L.f*2+t*L.sp*6.28+L.ph)*L.amp+Math.sin(u*Math.PI*3.1+t*L.sp*3+L.ph*2)*L.amp*.35}
function draw(t){
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
 // binary field on the left: digits fade in and out in place, in the logo's lavender-to-orchid tones
 ctx.font='600 19px ui-monospace,SFMono-Regular,Menlo,monospace';ctx.textAlign='center';
 ctx.save();cols.forEach(function(cl){var v=Math.sin(t*cl.sp+cl.ph);if(v<-.95){if(!cl.dn){cl.c=Math.random()<.5?'0':'1';cl.dn=true}}else if(v>0)cl.dn=false;var a=Math.max(0,v);a=a*a*(1-cl.u*.5);if(a<.02)return;if(Math.random()<.03)a*=.35+Math.random()*.4;var r=Math.round(139+(217-139)*cl.u),g=Math.round(92+(70-92)*cl.u),b=Math.round(246+(239-246)*cl.u);ctx.shadowColor='rgba('+r+','+g+','+b+','+Math.min(1,a*1.4).toFixed(2)+')';ctx.shadowBlur=16;ctx.fillStyle='rgba('+r+','+g+','+b+','+a.toFixed(3)+')';ctx.fillText(cl.c,cl.x,cl.y);if(v>.8){ctx.shadowBlur=6;ctx.fillStyle='rgba(255,245,255,'+((v-.8)*3.5*a).toFixed(3)+')';ctx.fillText(cl.c,cl.x,cl.y)}});ctx.restore();
 // flowing fiber lines
 lines.forEach(function(L){
  var g=ctx.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(201,182,245,0)');g.addColorStop(.35,'rgba(167,139,250,'+L.a+')');g.addColorStop(.8,'rgba(109,40,217,'+(L.a*1.2).toFixed(2)+')');g.addColorStop(1,'rgba(109,40,217,0)');
  ctx.strokeStyle=g;ctx.lineWidth=L.w;ctx.beginPath();
  for(var x=0;x<=W;x+=12){var y=yAt(L,x,t);x?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();
 });
 // light pulses riding the lines
 if(!reduce&&t-last>520){last=t;sparks.push({L:lines[Math.floor(Math.random()*lines.length)],t:t,d:2600+Math.random()*1800})}
 sparks=sparks.filter(function(s){var k=(t-s.t)/s.d;if(k>1)return false;var x=k*W,y=yAt(s.L,x,t),fade=Math.sin(k*Math.PI);
  for(var q=0;q<10;q++){var tx=x-q*9,ty=yAt(s.L,tx,t);ctx.fillStyle='rgba(196,181,253,'+(fade*.5*(1-q/10)).toFixed(3)+')';ctx.beginPath();ctx.arc(tx,ty,2.4*(1-q/12),0,6.283);ctx.fill()}
  var g=ctx.createRadialGradient(x,y,0,x,y,16);g.addColorStop(0,'rgba(255,255,255,'+fade.toFixed(2)+')');g.addColorStop(.3,'rgba(167,139,250,'+(fade*.7).toFixed(2)+')');g.addColorStop(1,'rgba(167,139,250,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,16,0,6.283);ctx.fill();return true});
 // soft floating particles
 dots.forEach(function(d){var y=(d.y-t*d.sp*.6)%H;if(y<0)y+=H;var a=.25+.35*Math.sin(t*.001+d.ph);ctx.fillStyle='rgba(124,58,237,'+Math.max(0,a*.6).toFixed(3)+')';ctx.beginPath();ctx.arc(d.x+Math.sin(t*.0006+d.ph)*8,y,d.r,0,6.283);ctx.fill()});
}
function loop(t){if(!running)return;draw(t-t0);requestAnimationFrame(loop)}
function start(){if(reduce){draw(4000);return}if(!running&&visible&&!document.hidden){running=true;requestAnimationFrame(loop)}}
function stop(){running=false}
build();start();
var rt;addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){build();if(reduce)draw(4000)},150)});
if('IntersectionObserver' in window)new IntersectionObserver(function(es){visible=es[0].isIntersecting;visible?start():stop()}).observe(hero);
document.addEventListener('visibilitychange',function(){document.hidden?stop():start()});
})();
