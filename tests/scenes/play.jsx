S.start();const log=[];const f=(n)=>{for(let i=0;i<n;i++)S.frame(1/30)};f(20);
for(let r=0;r<6;r++){const t=S.ride.target;const a=[S.ride.phase,t.name,t.num,Math.round(t.tx),Math.round(t.tz),S.City.surf(t.tx,t.tz)];S.car.reset(t.tx,t.tz,0);f(60);log.push([...a,'->',S.ride.phase,S.ride.done,+S.ride.cash.toFixed(2),document.getElementById('tA').textContent,document.getElementById('street').textContent])}
let bad=0;for(const s of S.spots){if(S.City.surf(s.tx,s.tz)!==0)bad++}
const near=[];for(let i=0;i<S.spots.length;i++){const s=S.spots[i];let m=99;S.City.near(s.tx,s.tz,([a,b,c,d])=>{const ex=c-a,ez=d-b,t=Math.max(0,Math.min(1,((s.tx-a)*ex+(s.tz-b)*ez)/(ex*ex+ez*ez||1)));m=Math.min(m,Math.hypot(s.tx-a-ex*t,s.tz-b-ez*t))});if(m<1.3)near.push([s.name,Math.round(s.tx),Math.round(s.tz),+m.toFixed(1)])}
for(let c=0;c<4;c++){S.mode=c;f(20)}S.mode=0;
S.car.reset(276,-20,0);S.input.tg=1;let hit=0;for(let i=0;i<900;i++){S.input.touch=Math.sin(i/40)*.5;S.frame(1/30);if(S.car.hit>1)hit++;if(!isFinite(S.car.p[0]))throw new Error('nan')}S.input.tg=0;
return {log,spots:S.spots.length,bad,near:near.slice(0,12),hit,pos:S.car.p.map(v=>Math.round(v)),peds:S.Sim.peds.filter(q=>q.on).length}
