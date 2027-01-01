(()=>{let C,M,R,mus,on=0,step=0,next=0;
const init=()=>{if(C)return C;try{C=new (window.AudioContext||webkitAudioContext)();M=C.createDynamicsCompressor();M.threshold.value=-14;M.ratio.value=5;const g=C.createGain();g.gain.value=.8;M.connect(g);g.connect(C.destination);
const n=C.sampleRate*2.4|0,b=C.createBuffer(2,n,C.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3)}
R=C.createConvolver();R.buffer=b;const w=C.createGain();w.gain.value=.35;R.connect(w);w.connect(M);mus=C.createGain();mus.gain.value=.42;mus.connect(M);mus.connect(R)}catch(e){C=null}return C};
const osc=(t,f,f2,d,v,type='sine',out=M,a=.004)=>{const o=C.createOscillator(),g=C.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(out);if(out===M)g.connect(R);o.start(t);o.stop(t+d+.05)};
let nb;const noise=(t,d,v,f,q=1,type='bandpass',f2=f,out=M)=>{if(!nb){nb=C.createBuffer(1,C.sampleRate,C.sampleRate);const x=nb.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1}const s=C.createBufferSource(),b=C.createBiquadFilter(),g=C.createGain();s.buffer=nb;s.loop=true;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(b);b.connect(g);g.connect(out);if(out===M)g.connect(R);s.start(t,Math.random()*.5);s.stop(t+d+.05)};
const S={move:t=>{noise(t,.05,.5,1800,2);osc(t,210,120,.12,.5,'triangle')},swing:t=>noise(t,.18,.35,700,1.5,'bandpass',2600),
hit:t=>{osc(t,150,38,.32,1);noise(t,.09,.9,2600,.7);noise(t,.3,.4,420,.8,'lowpass',90)},
hurt:t=>{osc(t,95,30,.45,1);osc(t,240,90,.25,.3,'sawtooth');noise(t,.2,.6,700,.8,'lowpass',120)},
win:t=>[293.7,370,440,587.3,740].forEach((f,i)=>osc(t+i*.09,f,f,1.4,.22,'triangle')),
lose:t=>[220,207.7,174.6,110].forEach((f,i)=>osc(t+i*.22,f,f*.97,1.6,.28,'sawtooth'))};
window.sfx=n=>{if(!init())return;if(C.state==='suspended')C.resume();try{(S[n]||S.move)(C.currentTime+.005)}catch(e){}};
const roots=[73.4,73.4,58.3,65.4],mel=[0,3,7,12,10,7,3,7];
const tick=()=>{if(!C||!on)return;while(next<C.currentTime+.3){const s=step%16,r=roots[(step>>4)%4];if(s%8==0){osc(next,95,36,.3,.7,'sine',mus);osc(next,r,r,2.2,.3,'sawtooth',mus,.4)}if(s%8==5)osc(next,80,40,.2,.4,'sine',mus);if(s%2==0)osc(next,r*4*2**(mel[(s>>1)]/12),r*4*2**(mel[(s>>1)]/12),.5,.09,'triangle',mus);if(s%4==2)noise(next,.04,.12,6500,1,'highpass',6500,mus);next+=.15;step++}};
const start=()=>{if(!init())return;C.resume();if(!on){on=1;next=C.currentTime+.05;setInterval(tick,80)}};
addEventListener('keydown',start);addEventListener('pointerdown',start);window.music=start})();
