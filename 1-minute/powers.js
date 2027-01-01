(()=>{
const demo=/[?&]demo/.test(location.search);
const G={pawn:'♟',knight:'♞',bishop:'♝',rook:'♜',queen:'♛',king:'♚'};
const HOW={knight:'Leaps in an L. Lands like a hammer.',bishop:'Slides on diagonals. Shoots from afar.',rook:'Slides in lines. Slow, massive blows.',queen:'Every direction. Every weapon.',pawn:'One step at a time.'};
const ST={knight:[110,16,1.25],bishop:[90,15,1.1],rook:[160,22,.85],queen:[170,24,1.2]};
const P=[
['Zwischenzug','⚡','Strike faster between their blows','+20% speed',m=>m.speed*=1.2],
['Yogurt, Move 24','🥛','Blueberry. Delivered mid-game.','Heal fully, +15 max health',m=>{m.max+=15;m.health=m.max}],
['Pocket Buzzer','📳','It buzzes when the move is strong','+6 damage',m=>m.damage+=6],
['Berlin Wall','🧱','Nobody gets through','+40 max health',m=>{m.max+=40;m.health+=40}],
['Greek Gift','🎁','Take it. Please.','+10 damage, -10 health',m=>{m.damage+=10;m.health=Math.max(1,m.health-10)}],
['Touch-Move','☝','What you touch, you finish','+4 damage, +10% speed',m=>{m.damage+=4;m.speed*=1.1}]];
const s=document.createElement('style');s.textContent=`#pw{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;background:radial-gradient(#1b1510e0,#050403f5);color:#eadfc8;font-family:Georgia,serif}#pw h1{font-weight:400;letter-spacing:.2em;margin:0}#pw div{display:flex;gap:26px}#pw button{all:unset;cursor:pointer;width:250px;height:330px;padding:24px;box-sizing:border-box;text-align:center;border:1px solid #8a6d3b;background:linear-gradient(#2c231a,#14100c);transition:.18s}#pw button.on{transform:translateY(-14px) scale(1.04);border-color:#ffd27a;box-shadow:0 20px 60px #000,0 0 40px #ffb84055}#pw i{font-style:normal;font-size:84px;display:block;color:#ffd99a}#pw b{font-size:22px;display:block;margin:10px}#pw em{color:#ffc65c;display:block;margin-top:14px;font-style:normal}`;
document.head.append(s);
P.push(['Fianchetto','🏹','Long diagonal, long reach','+8 damage, bishops +8 more',m=>m.damage+=m.piece==='bishop'?16:8],['Opposition','⚔','Stand your ground','+3 damage per power you hold',m=>m.damage+=3*(1+(m.powers||[]).length)],['Passed Pawn','🏁','Nothing in front of you now','+15% speed, +20 max health',m=>{m.speed*=1.15;m.max+=20;m.health+=20}]);
const bar=document.createElement('div');bar.id='pbar';document.body?document.body.append(bar):addEventListener('DOMContentLoaded',()=>document.body.append(bar));
window.powerBar=m=>{bar.innerHTML=(m.powers||[]).map(n=>{const p=P.find(x=>x[0]===n);return p?`<u tabindex=0>${p[1]}<q><b>${n}</b><br>${p[3]}</q></u>`:''}).join('')};
s.textContent+=`#pbar{position:fixed;left:24px;bottom:24px;z-index:70;display:flex;gap:8px}#pbar u{position:relative;text-decoration:none;font-size:24px;width:44px;height:44px;display:grid;place-items:center;background:#1c1610dd;border:1px solid #8a6d3b}#pbar q{quotes:none;display:none;position:absolute;left:0;bottom:52px;width:210px;padding:12px;font:15px Georgia;color:#eadfc8;background:#14100cf5;border:1px solid #ffd27a}#pbar u:hover q,#pbar u:focus q{display:block}#pw button{animation:pd .45s cubic-bezier(.2,1.5,.4,1) backwards}#pw button:nth-child(2){animation-delay:.09s}#pw button:nth-child(3){animation-delay:.18s}@keyframes pd{from{transform:translateY(90vh) rotate(9deg)}}`;
window.choose=(me,enemy,done)=>{
const c=[];
if(ST[enemy]&&enemy!==me.piece)c.push(['Become the '+enemy,G[enemy],HOW[enemy],'New body, new moves',m=>{const[h,d,v]=ST[enemy],b=m.damage;m.piece=enemy;m.max=Math.max(m.max,h);m.health=m.max;m.damage=Math.max(b,d);m.speed=Math.max(m.speed,v)}]);
const l=P.slice().sort(()=>Math.random()-.5);while(c.length<3)c.push(l.pop());
const pv=x=>{const t={...me,powers:[...(me.powers||[])]};x[4](t);return [['Health','health'],['Damage','damage'],['Speed','speed']].map(([n,k])=>{const f=v=>k==='speed'?Math.round(v*100)+'%':Math.round(v),a=f(me[k]),z=f(t[k]);return `<small class="${a===z?'':t[k]>me[k]?'up':'dn'}">${n}<span>${a===z?a:a+' → '+z}</span></small>`}).join('')};
s.textContent+='#pw button{height:400px}#pw small{display:flex;justify-content:space-between;font-size:15px;opacity:.55;margin-top:7px}#pw small.up{opacity:1;color:#9fe39a}#pw small.dn{opacity:1;color:#ff8a70}#pw em{margin-bottom:12px}';
const o=document.createElement('div');o.id='pw';o.innerHTML='<h1>THE SQUARE IS YOURS</h1><div>'+c.map(x=>`<button><i>${x[1]}</i><b>${x[0]}</b>${x[2]}<em>${x[3]}</em>${pv(x)}</button>`).join('')+'</div><span>← → choose · Enter / Ⓐ take</span>';
document.body.append(o);const b=[...o.querySelectorAll('button')];let n=0,end=0,pad=1;
const on=i=>{n=(i+3)%3;b.forEach((e,j)=>e.classList.toggle('on',j===n))};on(0);
const take=()=>{if(end)return;end=1;const x=c[n];x[4](me);if(!x[0].startsWith('Become'))(me.powers=me.powers||[]).push(x[0]);window.sfx&&sfx('win');removeEventListener('keydown',k,true);o.remove();powerBar(me);done(me)};
const k=e=>{e.stopPropagation();if(/Left|KeyA/.test(e.code))on(n-1);if(/Right|KeyD/.test(e.code))on(n+1);if(/Enter|Space/.test(e.code)&&!e.repeat){e.preventDefault();take()}};
addEventListener('keydown',k,true);b.forEach((e,i)=>{e.onmouseenter=()=>on(i);e.onclick=()=>{on(i);take()}});
(function g(){if(end)return;const p=[...navigator.getGamepads()].find(Boolean);if(p){const a=p.buttons[0].pressed,l=p.buttons[14]?.pressed||p.axes[0]<-.5,r=p.buttons[15]?.pressed||p.axes[0]>.5;if(!pad){if(a)take();else if(l)on(n-1);else if(r)on(n+1)}pad=a||l||r}else pad=0;requestAnimationFrame(g)})();
if(demo)setTimeout(take,1400)};
})();
