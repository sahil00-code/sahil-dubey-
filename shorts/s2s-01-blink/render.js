// node render.js <segs.json> <out.mp4 | stills dir> <width> [t1,t2,... | part/parts]   Example of a third of the video: 1/3
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const [segs,out,w,ts]=process.argv.slice(2),root=path.join(__dirname,'../..'),me='/'+path.relative(root,__dirname);
const sv=http.createServer((q,r)=>{const u=q.url.split('?')[0],f=u=='/segs.json'?segs:path.join(root,path.normalize(u));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':f.endsWith('.json')?'application/json':'text/html'});r.end(fs.readFileSync(f))}).listen(0,'127.0.0.1',async()=>{
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>m.type()=='error'&&!/favicon|404/.test(m.text())&&console.log(m.text()));
await p.goto(`http://127.0.0.1:${sv.address().port}${me}/scene.html?w=${w}`);await p.waitForFunction('window.ready',null,{timeout:60000});
const get=async(t,s)=>Buffer.from((await p.evaluate(([t,s])=>{frame(t,s);return jpg()},[t,s])).split(',')[1],'base64');
if(ts&&!ts.includes('/')){for(const t of ts.split(','))fs.writeFileSync(`${out}/${String(t).padStart(5,'0')}.jpg`,await get(+t,4))}
else{const D=await p.evaluate('DUR'),n=Math.round(D*30),ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-c:v','libx264','-crf','18','-preset','medium','-pix_fmt','yuv420p',out],{stdio:['pipe','inherit','inherit']}),t0=Date.now(),[k,m]=(ts||'1/1').split('/').map(Number),A=Math.round(n*(k-1)/m),Z=Math.round(n*k/m);
for(let i=A;i<Z;i++){if(!ff.stdin.write(await get(i/30,4)))await new Promise(r=>ff.stdin.once('drain',r));if((i-A)%50==0)console.log(i,Z,((Date.now()-t0)/1000).toFixed(0)+'s')}ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log('done',((Date.now()-t0)/1000).toFixed(0)+'s')}
await b.close();sv.close()});
