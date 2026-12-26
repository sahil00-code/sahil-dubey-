// Reusable 3D kit. Units are metres. Every vehicle has its nose at z=0 and its rear at +z.
import * as T from 'three';
const paint=c=>new T.MeshPhysicalMaterial({color:c,roughness:.38,metalness:.25,clearcoat:1,clearcoatRoughness:.08,side:2});
const blk=new T.MeshStandardMaterial({color:'#101216',roughness:.55,metalness:.3,side:2}),rub=new T.MeshStandardMaterial({color:'#0b0c0e',roughness:.85}),rim=new T.MeshStandardMaterial({color:'#aeb6c2',roughness:.25,metalness:.9}),glass=new T.MeshPhysicalMaterial({color:'#05070a',roughness:.05,metalness:.2,clearcoat:1,side:2});
// smooth body through cross-sections [z, halfWidth, yBottom, yTop, squareness]; front of car at z=0, rear at +z
function loft(sec,mat,n=40,x0=0){const c=k=>new T.CatmullRomCurve3(sec.map(v=>new T.Vector3(v[k],0,0)),false,'catmullrom',.35),cs=[0,1,2,3,4].map(c),M=70,p=[],ix=[];
for(let i=0;i<=M;i++){const[z,w,b,t,e]=cs.map(q=>q.getPoint(i/M).x);for(let j=0;j<=n;j++){const a=j/n*Math.PI*2,C=Math.cos(a),S=Math.sin(a),g=2/e;p.push(x0+w*Math.sign(C)*Math.abs(C)**g,(t+b)/2+(t-b)/2*Math.sign(S)*Math.abs(S)**g,z)}}
for(let i=0;i<M;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;ix.push(a,b,a+1,b,b+1,a+1)}
for(const[i0,f]of[[0,1],[M,0]]){const o=p.length/3;const[z,,b,t]=cs.map(q=>q.getPoint(i0/M).x);p.push(x0,(b+t)/2,z);for(let j=0;j<n;j++){const a=i0*(n+1)+j;f?ix.push(o,a,a+1):ix.push(o,a+1,a)}}
const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();const m=new T.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m}
const box=(w,h,d,x,y,z,m,rx=0)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);b.rotation.x=rx;b.castShadow=true;return b};
const rod=(a,b,R,m)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),c=new T.Mesh(new T.TubeGeometry(new T.LineCurve3(A,B),1,R,8),m);c.castShadow=true;return c};
function wheel(x,z,R,w,band){const g=new T.Group(),b=.05,pr=[[R*.62,-w/2],[R-b,-w/2],[R-.012,-w/2+b*.5],[R,-w/2+b],[R,w/2-b],[R-.012,w/2-b*.5],[R-b,w/2],[R*.62,w/2]].map(v=>new T.Vector2(...v));
const t=new T.Mesh(new T.LatheGeometry(pr,48),rub);g.add(t);const d=new T.Mesh(new T.CylinderGeometry(R*.62,R*.62,w*.8,40),blk);g.add(d);
for(const sd of[-1,1]){const o=new T.Mesh(new T.TorusGeometry(R*.6,.016,10,48),rim);o.rotation.x=Math.PI/2;o.position.y=sd*w*.48;g.add(o);for(let i=0;i<10;i++){const a=i*Math.PI/5,k=new T.Mesh(new T.BoxGeometry(R*.52,.02,.035),rim);k.position.set(Math.cos(a)*R*.32,sd*w*.44,Math.sin(a)*R*.32);k.rotation.y=-a;g.add(k)}
if(band){const n=new T.Mesh(new T.TorusGeometry(R*.8,.012,8,60),new T.MeshBasicMaterial({color:band}));n.rotation.x=Math.PI/2;n.position.y=sd*(w/2+.001);g.add(n)}}
g.traverse(o=>o.castShadow=true);const o=new T.Group();o.add(g);o.rotation.z=Math.PI/2;o.position.set(x,R,z);o.userData={spin:g,R};return o}
export function f1(col){const g=new T.Group(),P=paint(col),L=new T.MeshBasicMaterial({color:'#fff'});
g.add(loft([[0,.07,.2,.27,2.4],[.5,.12,.2,.36,2.6],[1.1,.19,.18,.5,2.8],[1.75,.3,.12,.62,3],[2.3,.36,.1,.64,3],[2.75,.36,.1,.62,3]],P));
g.add(loft([[2.62,.17,.5,.94,2.4],[2.85,.2,.4,.98,2.4],[3.4,.17,.3,.86,2.3],[4.1,.11,.25,.62,2.2],[4.85,.06,.25,.42,2.2]],P));
for(const d of[-1,1]){g.add(loft([[2.05,.17,.24,.6,4],[2.3,.25,.14,.62,4],[3,.25,.1,.54,3.4],[3.7,.17,.1,.38,3],[4.25,.06,.1,.24,2.5]],P,40,d*.5));g.add(box(.3,.2,.02,d*.5,.44,2.03,blk));
g.add(box(.03,.24,.55,d*.93,.2,.32,P));g.add(box(.025,.62,.62,d*.5,.62,5.17,P));for(const[a,b,z0]of[[.24,.75,1.05],[.16,.75,4.45]]){for(const[y,dz]of[[.44,-.16],[.44,.16],[.24,-.16],[.24,.18]])g.add(rod([d*a,y,z0+dz*1.7],[d*b,y-.04,z0+dz*.3],.017,blk))}
g.add(rod([d*.3,.62,1.95],[d*.45,.74,1.9],.012,blk));g.add(box(.17,.075,.04,d*.5,.76,1.9,P))}
g.add(loft([[1.75,.5,.05,.08,5],[2.1,.74,.05,.09,6],[3.8,.7,.05,.09,6],[4.9,.45,.05,.12,6]],blk));
g.add(box(1.84,.025,.3,0,.1,.3,P,-.08));g.add(box(1.84,.022,.17,0,.17,.46,P,-.3));g.add(box(1.84,.02,.13,0,.24,.57,blk,-.45));
g.add(box(1,.03,.3,0,.86,5.1,P,-.18));g.add(box(1,.025,.18,0,.93,5.32,blk,-.6));g.add(box(.9,.02,.16,0,.42,5.2,blk,-.25));g.add(box(.03,.45,.18,0,.62,5.05,blk));
const ck=new T.Mesh(new T.SphereGeometry(1,32,20),blk);ck.scale.set(.25,.06,.42);ck.position.set(0,.62,2.38);g.add(ck);const hm=new T.Mesh(new T.SphereGeometry(.145,32,24),paint('#fff'));hm.position.set(0,.73,2.42);g.add(hm);const vs=new T.Mesh(new T.SphereGeometry(.148,32,12,0,Math.PI,1.25,.5),glass);vs.rotation.y=Math.PI;vs.position.copy(hm.position);g.add(vs);
const hl=new T.CatmullRomCurve3([[-.3,.72,2.75],[-.3,.84,2.4],[-.2,.88,2.1],[0,.88,1.98],[.2,.88,2.1],[.3,.84,2.4],[.3,.72,2.75]].map(v=>new T.Vector3(...v)));const ha=new T.Mesh(new T.TubeGeometry(hl,50,.028,12),blk);ha.castShadow=true;g.add(ha,rod([0,.88,1.99],[0,.6,1.75],.022,blk));
g.add(box(.05,.008,1.1,0,.47,.95,L,-.24));
for(const d of[-1,1]){g.add(wheel(d*.8,1.05,.355,.3,'#ff2d2d'),wheel(d*.76,4.45,.355,.38,'#ff2d2d'))}return g}
export function swift(col){const g=new T.Group(),P=paint(col);
g.add(loft([[0,.55,.3,.62,5],[.06,.74,.22,.74,5],[.4,.84,.2,.86,4.5],[1.1,.867,.2,.96,4.5],[2.4,.867,.2,.99,4.5],[3.4,.86,.22,1,4.5],[3.78,.8,.26,.96,5],[3.86,.66,.32,.86,5]],P));
g.add(loft([[.98,.62,.88,.95,3.5],[1.3,.7,.88,1.2,3.6],[1.75,.69,.88,1.47,3.8],[2.6,.68,.88,1.5,3.8],[3.3,.65,.88,1.4,3.8],[3.7,.6,.88,1.02,3.6]],glass));
g.add(loft([[1.62,.5,1.4,1.45,4],[1.85,.6,1.42,1.5,4],[2.6,.6,1.44,1.525,4],[3.3,.55,1.36,1.44,4]],P));
const hl=new T.MeshBasicMaterial({color:'#eaf6ff'});for(const d of[-1,1]){const l=box(.34,.1,.12,d*.62,.65,.05,hl);l.rotation.y=d*-.35;g.add(l);g.add(box(.14,.1,.16,d*.9,1.0,1.35,P));g.add(wheel(d*.76,.8,.31,.2),wheel(d*.76,3.25,.31,.2))}
g.add(box(.9,.2,.06,0,.42,.0,blk));return g}

export function bus(col){const g=new T.Group(),P=paint(col),L=new T.MeshStandardMaterial({color:'#d8dde6',roughness:.6});
g.add(loft([[0,1.15,.35,2.9,9],[.15,1.3,.32,3.05,10],[11.85,1.3,.32,3.05,10],[12,1.2,.35,2.95,9]],P));
for(const d of[-1,1])g.add(box(.03,1,10.8,d*1.3,2.05,6,glass));g.add(box(2.2,1.3,.04,0,2,-.01,glass));g.add(box(1.7,.22,3,0,3.12,3.2,L),box(1.7,.22,2.4,0,3.12,8.6,L));
for(const d of[-1,1])for(const z of[2.6,8.9])g.add(wheel(d*1.1,z,.5,.3));return g}
export const roll=(car,dist)=>car.traverse(o=>{if(o.userData.spin)o.userData.spin.rotation.y=-dist/o.userData.R});
export {paint,blk,glass,box,loft,wheel};
