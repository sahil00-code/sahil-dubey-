const {chromium}=require('playwright'),fs=require('fs');const out=process.argv[2];
const D='#0e1014',GR='#b6ff1a',W='#fff';
// S as one heavy polygon; tr = top-right blade tip, bl = bottom-left blade tip
const Sp=(tr,bl)=>[[22,0],[tr,0],[100,36],[46,36],[36,45],[36,52],[80,52],[100,72],[100,116],[76,140],[bl,140],[0,104],[54,104],[64,95],[64,88],[20,88],[0,68],[0,22]];
const mir=p=>p.map(([x,y])=>[100-x,y]);
const P=(p,dx)=>'M'+p.map(([x,y])=>`${x+dx} ${y}`).join('L')+'Z';
const A=116,s1=P(Sp(108,-84),0)+'M24 2L-46 9L4 20Z M0 28L-78 38L0 47Z M0 54L-58 62L4 70Z',n2=P(mir(Sp(108,-8)),A),s3=P(Sp(142,-8),2*A);
const T=(k,cy)=>`translate(400 ${cy}) skewX(-20) scale(${k} ${k*1.2}) translate(-178 -70)`;
const defs=`<defs><filter id="g" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="15"/></filter>
<linearGradient id="gg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="140"><stop offset=".5" stop-color="#c9ff45"/><stop offset=".5" stop-color="#93e600"/></linearGradient><linearGradient id="ww" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="140"><stop offset=".5" stop-color="#fff"/><stop offset=".5" stop-color="#c8d0db"/></linearGradient>
<mask id="r" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="800"><circle cx="400" cy="400" r="380" fill="#fff"/><circle cx="414" cy="386" r="348" fill="#000"/>CUTS</mask></defs>`;
const mark=(k,cy,x='')=>{const l=(a,b)=>`<path d="${s1}${s3}" fill="${a}"/><path d="${n2}" fill="${b}"/>`;
return `<g transform="${T(k,cy)}" filter="url(#g)" opacity=".6">${l(GR,W)}</g><g transform="${T(k,cy)}"><path d="${s1}${n2}${s3}" fill="${D}" stroke="${D}" stroke-width="15" stroke-linejoin="miter" stroke-miterlimit="3"/>${l('url(#gg)','url(#ww)')}</g>${x}`};
const ring=`<rect width="800" height="800" fill="${GR}" mask="url(#r)"/>`;
const cut=(x,w)=>`<path d="M${x} -20h${w}L${x+w-300} 820h${-w}Z" fill="#000"/>`;
const a=defs.replace('CUTS',cut(590,34)+cut(645,14))+ring+mark(1.5,400);
// extreme: claw slashes through the ring and a cut through the letters
const claw=`<path d="M806 262L-6 520L-6 506L806 254Z" fill="${D}"/>`;
const b_=defs.replace('CUTS',cut(560,26)+cut(606,26)+cut(652,26))+ring+mark(1.5,400,claw);
const svg=h=>`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="${D}"/>${h}</svg>`;
(async()=>{const b=await chromium.launch();const shot=async(n,w,h,html,sc=1)=>{const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:sc});await p.setContent('<body style="margin:0">'+html);await p.screenshot({path:n});await p.close()};
const L=[['logo-2A-aggressive',a],['logo-2B-extreme',b_]];
for(const [n,h] of L){await shot(`${out}/${n}.png`,800,800,svg(h),2);fs.writeFileSync(`${out}/${n}.svg`,svg(h))}
const im=(n,z)=>`<img src="data:image/png;base64,${fs.readFileSync(`${out}/${n}.png`).toString('base64')}" width=${z} height=${z} style="border-radius:50%;margin:0 7px;vertical-align:middle">`;
await shot(`${out}/aggressive-compared.png`,1160,960,`<div style="font:700 30px Inter;display:grid;grid-template-columns:1fr 1fr">${['#fff','#0f0f0f'].map(bg=>L.map(([n])=>`<div style="height:480px;text-align:center;box-sizing:border-box;padding-top:16px;background:${bg};color:${bg=='#fff'?'#000':'#fff'}">${n.slice(5,7)}<br><div style="margin-top:10px">${im(n,370)}${im(n,72)}${im(n,34)}</div></div>`).join('')).join('')}</div>`);
await b.close()})();
