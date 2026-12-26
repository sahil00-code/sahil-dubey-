// node banner.js <out.png>   Phones show only the central 1546x423 of the banner.
const {chromium}=require('playwright'),fs=require('fs');
eval(fs.readFileSync(__dirname+'/cars.js','utf8').replace(/const /g,'var '));
const G='#b6ff1a',W='#ffffff',BG='#0e1014';let t='';
for(let x=20;x<2560;x+=50)t+=`<path d="M${x} 960v${(x-20)%250?24:52}" stroke="#7d8696" stroke-width="5"/>`;
const blade=(y,h,x,c)=>`<path d="M0 ${y}L${x} ${y-h/2}V${y+h/2}Z" fill="url(#${c})"/>`;
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1440" font-family="Inter"><defs>${[['g',G],['w',W]].map(([i,c])=>`<linearGradient id="${i}"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset="1" stop-color="${c}" stop-opacity=".6"/></linearGradient>`).join('')}<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#c9ff45"/><stop offset=".55" stop-color="#93e600"/></linearGradient></defs>
<rect width="2560" height="1440" fill="${BG}"/><rect y="470" width="2560" height="490" fill="#1b1e25"/><path d="M0 470H2560M0 960H2560" stroke="${G}" stroke-width="10"/>${t}
${blade(785,72,1700,'g')}${blade(874,64,850,'w')}
<g transform="translate(1900 785) rotate(90) scale(38)">${f1Top(G)}</g><g transform="translate(980 874) rotate(90) scale(38)">${swTop('#eef1f5')}</g>
<g transform="translate(1280 642) skewX(-14)"><text font-size="150" font-weight="900" text-anchor="middle" letter-spacing="-3"><tspan fill="url(#t)">SPEED</tspan><tspan fill="${W}"> TO </tspan><tspan fill="url(#t)">SCALE</tspan></text></g>
<text x="1280" y="712" font-size="46" font-weight="700" fill="${W}" text-anchor="middle">Racing. Asli distance. Asli time.</text></svg>`;
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:2560,height:1440}});await p.setContent('<body style="margin:0">'+svg);await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:process.argv[2]});await b.close()})();
