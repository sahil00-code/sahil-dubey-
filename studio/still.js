const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const sv=http.createServer((q,r)=>{const f=path.join(__dirname,q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(8123,'127.0.0.1',async()=>{
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1080,height:1920}});p.on('console',m=>/error/i.test(m.type())&&console.log(m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:8123/style-test.html?w=1080');await p.waitForFunction('window.ready',null,{timeout:60000});await p.evaluate('draw()');
console.log('sec/frame',await p.evaluate('(()=>{const t=performance.now();for(let i=0;i<4;i++)draw();return (performance.now()-t)/4000})()'));
await p.screenshot({path:process.argv[2]});await b.close();sv.close()});
