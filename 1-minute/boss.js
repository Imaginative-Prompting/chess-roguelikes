(()=>{window.boss=(me,done)=>{
const demo=/demo/.test(location.search),c=document.createElement('canvas'),g=c.getContext('2d');c.width=1920;c.height=1080;
c.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:60;background:#07060a';document.body.append(c);
const S=n=>{try{window.sfx&&sfx(n)}catch(e){}},K={},P={x:0,y:300,vx:0,vy:0,inv:0,cd:0,dash:0,a:-1.57,sw:0},B={x:0,y:-150,hp:420,max:420,t:1.2,n:0,hurt:0,ph:1};
let A=[],F=[],shake=0,stop=0,over=0,last=performance.now(),mx=0,my=-1,T=0,md=0;
const kd=e=>{K[e.code]=1;if(/Space|Arrow/.test(e.code))e.preventDefault()},ku=e=>K[e.code]=0,mm=e=>{mx=e.clientX/innerWidth*1920-960;my=(e.clientY/innerHeight*1080-560)/.62},dn=()=>md=1;
addEventListener('keydown',kd);addEventListener('keyup',ku);addEventListener('mousemove',mm);addEventListener('mousedown',dn);
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hurt=d=>{if(P.inv>0||over)return;me.health-=demo?d*.2:d;if((demo||me.practice)&&me.health<1)me.health=1;P.inv=.8;shake=22;stop=.09;S('hurt');if(me.health<=0)end(false)};
const end=w=>{if(over)return;over=1;S(w?'win':'lose');setTimeout(()=>{removeEventListener('keydown',kd);removeEventListener('keyup',ku);removeEventListener('mousemove',mm);removeEventListener('mousedown',dn);c.remove();dead=1;done(w)},1800)};let dead=0;
function upd(d){T+=d;let p=[...(navigator.getGamepads?.()||[])].find(x=>x),b=i=>p?.buttons[i]?.pressed;
let x=(K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+(p?.axes[0]||0),y=(K.KeyS||K.ArrowDown?1:0)-(K.KeyW||K.ArrowUp?1:0)+(p?.axes[1]||0),hit=md||K.KeyJ||b(2)||b(0),da=K.Space||K.ShiftLeft||b(1);md=0;
if(demo){let q=D(P,B),z=A.find(a=>a.t<.5&&D(a,P)<a.r+40);x=(B.x-P.x)/q;y=(B.y-P.y)/q;if(z){x=(P.x-z.x)||1;y=P.y-z.y;da=1}else if(q<150)x=y=0;hit=q<190}
let l=Math.hypot(x,y);if(l>.2){x/=l;y/=l;P.a=Math.atan2(y,x)}else x=y=0;
P.cd-=d;P.inv-=d;P.dash-=d;P.sw-=d;if(da&&P.dash<-.5){P.dash=.18;P.inv=.3;S('move')}
let s=(P.dash>0?1100:360)*(me.speed||1);P.x+=x*s*d;P.y+=y*s*d;P.x=Math.max(-820,Math.min(820,P.x));P.y=Math.max(-420,Math.min(560,P.y));
if(hit&&P.cd<0){P.cd=.36;P.sw=.18;P.a=Math.atan2(B.y-P.y,B.x-P.x);if(D(P,B)<215){B.hp-=me.damage||12;B.hurt=.12;shake=9;stop=.05;S('hit');for(let i=0;i<14;i++)F.push({x:B.x,y:B.y+40,z:90,vx:(Math.random()-.5)*700,vy:(Math.random()-.5)*500,vz:Math.random()*500,t:.7});if(B.hp<=0){shake=40;end(true)}}}
B.hurt-=d;{let q=D(P,B);if(q<105&&q>0){P.x+=(P.x-B.x)/q*(105-q);P.y+=(P.y-B.y)/q*(105-q)}}if(B.ph<2&&B.hp<B.max/2){B.ph=2;B.t=1.6;shake=45;stop=.25;S('lose');A=[]}if(!over&&(B.t-=d)<0)atk();
for(let a of A){a.t-=d;if(a.t<=0&&!a.done){a.done=1;for(let i=0;i<9;i++)F.push({x:a.x,y:a.y,z:5,vx:(Math.random()-.5)*600,vy:(Math.random()-.5)*600,vz:200+Math.random()*500,t:.6});shake=Math.max(shake,14);S('hit');if(a.jump){B.x=a.x;B.y=a.y}if(D(a,P)<a.r)hurt(a.d)}}A=A.filter(a=>a.t>-.25);
for(let f of F){f.t-=d;f.x+=f.vx*d;f.y+=f.vy*d;f.z+=f.vz*d;f.vz-=1400*d;if(f.z<0){f.z=0;f.vz*=-.4}}F=F.filter(f=>f.t>0)}
function atk(){let k=B.n++%3,q=B.ph>1;B.t=q?1.5:2.1;
if(k==0)A.push({x:P.x,y:P.y,r:190,t:.95,m:.95,d:22,jump:1});
if(k==1)for(let i=0;i<8;i++)for(let j=1;j<(q?6:5);j++){let a=i*Math.PI/4;A.push({x:B.x+Math.cos(a)*j*150,y:B.y+Math.sin(a)*j*150,r:62,t:.7+j*.12,m:.7+j*.12,d:16})}
if(k==2)for(let i=0;i<(q?12:7);i++)A.push({x:P.x+(Math.random()-.5)*700,y:P.y+(Math.random()-.5)*600,r:95,t:.8+i*.09,m:.8+i*.09,d:15})}
const X=o=>960+o.x,Y=o=>560+o.y*.62;
function piece(o,s,col,hi,king){let x=X(o),y=Y(o);g.fillStyle='#0009';g.beginPath();g.ellipse(x,y,s*.62,s*.26,0,0,7);g.fill();let G=g.createLinearGradient(x-s*.5,0,x+s*.5,0);G.addColorStop(0,hi);G.addColorStop(.35,col);G.addColorStop(1,'#050308');g.fillStyle=G;
let h=king?2.5:1.25;g.beginPath();g.moveTo(x-s*.55,y);g.quadraticCurveTo(x-s*.5,y-s*.3,x-s*.24,y-s*.45);g.lineTo(x-s*.18,y-s*h*.7);g.lineTo(x-s*.36,y-s*h);g.lineTo(x+s*.36,y-s*h);g.lineTo(x+s*.18,y-s*h*.7);g.lineTo(x+s*.24,y-s*.45);g.quadraticCurveTo(x+s*.5,y-s*.3,x+s*.55,y);g.ellipse(x,y,s*.55,s*.2,0,0,Math.PI);g.fill();
if(king&&B.ph>1){for(let i=-2;i<3;i++){g.beginPath();g.arc(x+i*s*.17,y-s*2.6,s*.1,0,7);g.fill()}}else if(king){g.fillRect(x-s*.06,y-s*3.05,s*.12,s*.55);g.fillRect(x-s*.2,y-s*2.88,s*.4,s*.12)}else{g.beginPath();g.arc(x,y-s*1.35,s*.33,0,7);g.fill()}}
function draw(){g.setTransform(1,0,0,1,0,0);g.fillStyle='#07060a';g.fillRect(0,0,1920,1080);g.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);
for(let i=-6;i<6;i++)for(let j=-3;j<4;j++){g.fillStyle=(i+j)&1?'#2a2023':'#66543f';g.fillRect(960+i*150,560+j*93,149,92)}
let L=g.createRadialGradient(960,480,100,960,560,1000);L.addColorStop(0,'#ffb45022');L.addColorStop(1,'#050308ee');g.fillStyle=L;g.fillRect(-50,-50,2020,1180);
for(let a of A){if(a.t<=0){g.strokeStyle='#ffd58a';g.lineWidth=8;g.beginPath();g.ellipse(X(a),Y(a),a.r*(1-a.t*3),a.r*.62*(1-a.t*3),0,0,7);g.stroke()}let k=1-Math.max(0,a.t)/a.m;g.fillStyle=a.t>0?`rgba(255,50,30,${.12+k*.3})`:'#ffe9c0';g.strokeStyle='#ff5a3a';g.lineWidth=3;g.beginPath();g.ellipse(X(a),Y(a),a.r,a.r*.62,0,0,7);g.fill();g.stroke();g.beginPath();g.ellipse(X(a),Y(a),a.r*k,a.r*.62*k,0,0,7);g.stroke()}
let j=A.find(a=>a.jump&&a.t>0),o={x:B.x,y:B.y-(j?Math.sin((1-j.t/j.m)*3.1)*420:0)};
const dp=()=>{if(P.inv<=0||T*20&1)piece(P,52,'#d9c8a4','#fff8e4')},db=()=>piece(o,150,B.hurt>0?'#fff':B.ph>1?'#8a1024':'#2b2230',B.hurt>0?'#fff':'#c9954a',1);P.y<B.y?(dp(),db()):(db(),dp());
if(P.sw>0){g.strokeStyle='#fff3cf';g.lineWidth=16*P.sw/.18;g.beginPath();g.ellipse(X(P),Y(P)-40,130,85,0,P.a-1.1,P.a+1.1);g.stroke()}
g.fillStyle='#ffc86a';for(let f of F)g.fillRect(X(f),Y(f)-f.z,6,6);
g.setTransform(1,0,0,1,0,0);const bar=(x,y,w,h,v,c)=>{g.fillStyle='#000a';g.fillRect(x-3,y-3,w+6,h+6);g.fillStyle=c;g.fillRect(x,y,w*Math.max(0,v),h)};
bar(460,60,1000,16,B.hp/B.max,'#c8322b');bar(60,1000,360,18,me.health/me.max,'#e8d6a8');g.fillStyle='#f3e6c8';g.textAlign='center';g.font='30px Georgia';g.fillText(B.ph>1?'THE QUEEN AVENGES HIM':'THE KING',960,44);g.font='20px Georgia';g.fillText('WASD / stick move   ·   Click / X strike   ·   Space / B dodge',960,1050);
let V=g.createRadialGradient(960,540,500,960,540,1150);V.addColorStop(0,'#0000');V.addColorStop(1,P.inv>.4?'#a00c':'#000b');g.fillStyle=V;g.fillRect(0,0,1920,1080);g.fillStyle='#f3e6c8';if(T<1.6){g.globalAlpha=Math.min(1,1.6-T);g.font='120px Georgia';g.fillText('THE KING',960,560);g.globalAlpha=1}if(over){g.font='110px Georgia';g.fillText(B.hp<=0?'CHECKMATE':'YOU FALL',960,540)}}
(function loop(n){if(dead)return;requestAnimationFrame(loop);let d=Math.min(.033,((n||last)-last)/1000);last=n||last;if(stop>0)stop-=d;else upd(d);shake*=.88;draw()})();
}})();
