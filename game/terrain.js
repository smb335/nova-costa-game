/* Живий рельєф: суцільний ландшафт із шестикутної карти, вода, рослини, туман війни */
const Terrain=(()=>{
const Q=Math.sqrt(3),TAU=Math.PI*2;const mats=new Set();let ST=.09,lite=2,act={},geo=null,W,H,ter,scene,meshT,plants=[],L={},I={},X0=-4,Z0=-4,LX,LZ,fogC,fogX,tA,tB;
const U={time:{value:0},grid:{value:1},sun:{value:null},hm:{value:null},fg:{value:null},ta:{value:null},tb:{value:null},box:{value:null},dim:{value:null}};
const LET={water:5,plain:0,hill:1,mount:2,swamp:3,jungle:4};
const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const pr=[...Array(256).keys()];{const r=rng(7);for(let i=255;i>0;i--){const j=r()*(i+1)|0;[pr[i],pr[j]]=[pr[j],pr[i]]}}
const GX=pr.map(h=>Math.cos(h/256*TAU)),GY=pr.map(h=>Math.sin(h/256*TAU));
const no=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*f*(f*(f*6-15)+10),v=g*g*g*(g*(g*6-15)+10),A=pr[i&255]+j,B=pr[i+1&255]+j,a=A&255,b=B&255,c=A+1&255,d=B+1&255;
 const n0=GX[a]*f+GY[a]*g,n1=GX[b]*(f-1)+GY[b]*g,n2=GX[c]*f+GY[c]*(g-1),n3=GX[d]*(f-1)+GY[d]*(g-1);return 1.5*(n0+(n1-n0)*u+(n2-n0)*v+(n0-n1-n2+n3)*u*v)};
const fb=(x,y,n)=>{let s=0,a=.5;for(let i=0;i<n;i++){s+=a*no(x,y);const t=x*1.62-y*1.18;y=x*1.18+y*1.62;x=t;a*=.5}return s};
const ridge=(x,y,n)=>{let s=0,a=.55,p=1;for(let i=0;i<n;i++){let v=1-Math.abs(no(x,y)*1.25);v*=v;s+=a*v*p;p=Math.min(1,v*1.4);const t=x*1.62-y*1.18;y=x*1.18+y*1.62;x=t;a*=.5}return s};
const o=new Float32Array(6);
const land=(x0,z0)=>{const x=x0+no(x0*.8+9,z0*.8)*.3+no(x0*2.6,z0*2.6+4)*.1,z=z0+no(x0*.8,z0*.8+31)*.3+no(x0*2.6+17,z0*2.6)*.1,r0=Math.round(z/1.5);o.fill(0);let s=0,mc=0;
 for(let r=r0-1;r<=r0+1;r++){const c0=Math.round(x/Q-.5*(r&1));for(let c=c0-1;c<=c0+1;c++){const u=Q*(c+.5*(r&1)),v=1.5*r,d=(u-x)**2+(v-z)**2,w=Math.exp(-4.3*d);if(w<1e-5)continue;const k=r<0||c<0||r>=H||c>=W?5:LET[ter[r*W+c]];o[k]+=w;s+=w;if(k==2)mc=Math.max(mc,1-Math.sqrt(d)*.9)}}
 if(!s){o[5]=1;s=1}for(let i=0;i<6;i++)o[i]/=s;if(o[5]>.999)return-.62+no(x0*.9,z0*.9)*.06;
 let h=0;const n=fb(x0*.9,z0*.9,4);if(o[0])h+=o[0]*(.17+n*.09);
 if(o[1]){const q=Math.max(0,.5+.62*no(x0*1.25+3,z0*1.25)),q2=Math.max(0,.5+.6*no(x0*2.3+30,z0*2.3));h+=o[1]*(.2+.5*q*q*(3-2*Math.min(1,q))+.13*q2*q2+n*.08)}
 if(o[2])h+=o[2]**1.45*(.12+Math.max(0,mc)*.5+ridge(x0*.72+5,z0*.72+2,6)*1.28)+o[2]*.17;
 if(o[3])h+=o[3]*(.0+fb(x0*1.9,z0*1.9+8,3)*.21);if(o[4])h+=o[4]*(.2+n*.14);if(o[5])h+=o[5]*(-.62+n*.12);return h};
const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
#ifndef OCT
#define OCT 5
#define OCK 1.
#endif
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<OCT;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s*OCK;}
`;
const HEX=`uniform sampler2D fg,ta,tb;uniform vec4 box;uniform vec2 dim;uniform float grid;
vec2 hA,hB;float hexE(vec2 q){float r=floor(q.y/1.5+.5);float best=9.,sec=9.;for(float j=-1.;j<=1.;j++){float y=r+j;float o=.5*mod(y,2.);float c=floor(q.x/1.7320508-o+.5);for(float k=-1.;k<=1.;k++){vec2 m=vec2(1.7320508*(c+k+o),1.5*y);float d=distance(q,m);if(d<best){sec=best;hB=hA;best=d;hA=vec2(c+k,y);}else if(d<sec){sec=d;hB=vec2(c+k,y);}}}return sec-best;}
vec4 tl(sampler2D t,vec2 i){if(i.x<0.||i.y<0.||i.x>=dim.x||i.y>=dim.y)return vec4(0.);return texture2D(t,(i+.5)/dim);}
vec2 fogAt(vec2 p){vec2 w=p+(vec2(vn(p*2.3),vn(p*2.3+9.))-.5)*.5;return texture2D(fg,(w-box.xy)/box.zw).rg;}
vec3 marks(vec3 c,vec2 p,float dampen){float e=hexE(p);vec4 a=tl(ta,hA),b=tl(ta,hB),m=tl(tb,hA);
 c=mix(c,c*.45,grid*(1.-smoothstep(.014,.04,e))*.5*dampen);
 if(a.a>.5&&(abs(a.a-b.a)>.1||distance(a.rgb,b.rgb)>.03)){vec3 k=pow(a.rgb,vec3(2.2));c=mix(c,k,(1.-smoothstep(.09,.13,e))*.9);c=mix(c,k,(1.-smoothstep(.1,.5,e))*.16);}
 if(m.r>.5){c=mix(c,vec3(1.),smoothstep(.13,.16,e)*(1.-smoothstep(.18,.22,e))*.62);c=mix(c,vec3(1.),.035);}
 if(m.g>.5){c=mix(c,vec3(.95,.06,.02),smoothstep(.05,.09,e)*(1.-smoothstep(.22,.28,e))*.95);c=mix(c,vec3(.9,.05,.02),.2);}
 if(m.b>.5)c=mix(c,vec3(1.,.93,.55),smoothstep(.05,.09,e)*(1.-smoothstep(.22,.3,e)));return c;}
vec3 paper(vec2 p){float n=fbm(p*.7),f=fbm(p*9.);vec3 c=mix(vec3(.33,.245,.135),vec3(.47,.37,.225),n+(f-.5)*.45);float e=hexE(p);c*=1.-.16*(1.-smoothstep(.01,.035,e));float w=abs(fract(p.y*.55+.22*sin(p.x*1.1)+fbm(p*.4)*.7)-.5);c*=1.-.07*smoothstep(.03,.0,w)*step(.55,vn(p*.5+4.));return c;}
`;
const share=s=>{for(const k of['fg','ta','tb','box','dim','grid','time'])s.uniforms[k]=U[k]};
/* геометрія рослин */
const merge=l=>{const P=[],N=[],C=[];for(const g0 of l){const g=g0.index?g0.toNonIndexed():g0,a=g.attributes;for(let i=0;i<a.position.array.length;i++){P.push(a.position.array[i]);N.push(a.normal.array[i]);C.push(a.color.array[i])}}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));return g};
const paint=(g,f)=>{const p=g.attributes.position,c=new Float32Array(p.count*3),k=new THREE.Color();for(let i=0;i<p.count;i++){f(k,p.getX(i),p.getY(i),p.getZ(i));k.toArray(c,i*3)}g.setAttribute('color',new THREE.BufferAttribute(c,3));return g};
const weld=g=>{const p=g.attributes.position,m=new Map(),V=[],ix=[];for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e4)).join();if(!m.has(k)){m.set(k,V.length/3);V.push(p.getX(i),p.getY(i),p.getZ(i))}ix.push(m.get(k))}const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(V,3));q.setIndex(ix);return q};
const blob=(r,x,y,z,sy,seed,a,b,det=1)=>{const g=weld(new THREE.IcosahedronGeometry(r,det)),p=g.attributes.position;for(let i=0;i<p.count;i++){const X=p.getX(i),Y=p.getY(i),Z=p.getZ(i),k=1+.42*no(X/r*1.9+seed,Y/r*1.9+Z/r*1.3);p.setXYZ(i,X*k,Y*k*sy,Z*k)}g.computeVertexNormals();const A=new THREE.Color(a),B=new THREE.Color(b);paint(g,(k,X,Y)=>k.copy(A).lerp(B,Math.max(0,Math.min(1,.45+Y/r/sy*.6))));g.translate(x,y,z);return g};
const trunk=(r0,r1,h,bend,c)=>{const g=new THREE.CylinderGeometry(r1,r0,h,5,4,true);g.translate(0,h/2,0);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setX(i,p.getX(i)+bend*(p.getY(i)/h)**2);g.computeVertexNormals();const k=new THREE.Color(c);return paint(g,q=>q.copy(k))};
const flora=()=>{const tree=(s,a,b)=>merge([trunk(.02,.014,.2,0,'#4a3826'),blob(.115,0,.28,0,.75,s,a,b),blob(.085,.1,.22,.04,.75,s+3,a,b),blob(.08,-.085,.235,.07,.75,s+5,a,b),blob(.075,-.02,.215,-.1,.75,s+8,a,b)]),easy=(s,a,b)=>merge([blob(.125,.01,.27,0,.8,s,a,b,0),blob(.1,.075,.22,.04,.75,s+3,a,b,0),blob(.1,-.07,.225,-.02,.75,s+5,a,b,0)]);
 const palm=(()=>{const l=[trunk(.016,.01,.4,.1,'#7b6446')];for(let i=0;i<9;i++){const g=new THREE.PlaneGeometry(.27,.06,5,2);g.translate(.135,0,0);const p=g.attributes.position;for(let j=0;j<p.count;j++){const x=p.getX(j),y=p.getY(j);p.setXYZ(j,x,.05*Math.sin(x*9)-x*x*2.1-Math.abs(y)*.6,y*Math.sin(Math.min(1,(.29-x)*5)*1.5))}g.computeVertexNormals();g.rotateY(i*TAU/9+.2);g.translate(.1,.4,0);paint(g,(k,x,y)=>k.set('#36591d').lerp(new THREE.Color('#7f9638'),Math.max(0,(y-.25)*4)));l.push(g)}return merge(l)})();
 const reed=(()=>{const l=[];for(let i=0;i<7;i++){const g=new THREE.PlaneGeometry(.016,.22,1,3);g.translate(0,.11,0);const p=g.attributes.position;for(let j=0;j<p.count;j++){const y=p.getY(j);p.setXYZ(j,p.getX(j)*(1-y*3.6),y,y*y*1.6)}g.computeVertexNormals();g.rotateY(i*2.4);g.translate(Math.cos(i*2.4)*.03,0,Math.sin(i*2.4)*.03);paint(g,(k,x,y)=>k.set('#3d5222').lerp(new THREE.Color('#a59a50'),y*4));l.push(g)}return merge(l)})();
 return{t1:tree(1,'#0f2410','#33591f'),t2:tree(20,'#142c10','#4a6c26'),t3:tree(33,'#0d2413','#274d23'),palm,reed,rock:blob(.1,0,.02,0,.7,41,'#5d564c','#a49b8a'),e:{t1:easy(1,'#0f2410','#33591f'),t2:easy(20,'#142c10','#4a6c26'),t3:easy(33,'#0d2413','#274d23')}}};
const speckle=(m,amt=1)=>{m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>','#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;');share(s);s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;\n'+NOISE+'uniform sampler2D fg;uniform vec4 box;').replace('#include <color_fragment>',`#include <color_fragment>\nfloat lf=vn(vW.xz*52.+vW.y*37.)*.6+vn(vW.zy*93.)*.4;diffuseColor.rgb*=mix(1.,.42+lf*1.15,${amt.toFixed(2)});float vz=texture2D(fg,(vW.xz-box.xy)/box.zw).g;diffuseColor.rgb*=mix(.42,1.,smoothstep(.3,.8,vz));`).replace('#include <normal_fragment_maps>',`\n#ifndef LITE\n{vec3 q=vW*62.;float a=vn(q.xz+q.y),b=vn(q.xz+q.y+vec2(.6,0.)),c=vn(q.xz+q.y+vec2(0.,.6));normal=normalize(normal-(viewMatrix*vec4(b-a,(a-.5)*.4,c-a,0.)).xyz*${(1.15*amt).toFixed(2)});}\n#endif\n`)};mats.add(m);return m};
const VS='uniform sampler2D fg;uniform vec4 box;';
const init=async(sc,map,w,h,sun,progress,step=.09)=>{ST=step;act={};if(wm)mats.delete(wm);scene=sc;plants=[];ter=map;W=w;H=h;LX=W*Q+8;LZ=H*1.5+7;U.sun.value=sun;U.box.value=new THREE.Vector4(X0,Z0,LX,LZ);U.dim.value=new THREE.Vector2(W,H);
 fogC=document.createElement('canvas');fogC.width=LX*9|0;fogC.height=LZ*9|0;fogX=fogC.getContext('2d');U.fg.value=new THREE.CanvasTexture(fogC);U.fg.value.flipY=false;U.fg.value.generateMipmaps=false;U.fg.value.minFilter=THREE.LinearFilter;
 const dt=()=>{const t=new THREE.DataTexture(new Uint8Array(W*H*4),W,H);t.minFilter=t.magFilter=THREE.NearestFilter;return t};tA=U.ta.value=dt();tB=U.tb.value=dt();
 const NX=Math.round(LX/ST),NZ=Math.round(LZ/ST),n=(NX+1)*(NZ+1),P=new Float32Array(n*3),A=new Float32Array(n*4),B=new Float32Array(n*2),hs=new Float32Array(n);let t0=performance.now();
 for(let j=0,i=0;j<=NZ;j++){for(let k=0;k<=NX;k++,i++){const x=X0+LX*k/NX,z=Z0+LZ*j/NZ,h=land(x,z);hs[i]=h;P[i*3]=x;P[i*3+1]=h;P[i*3+2]=z;A[i*4]=o[0];A[i*4+1]=o[1];A[i*4+2]=o[2];A[i*4+3]=o[3];B[i*2]=o[4];B[i*2+1]=o[5]}if(performance.now()-t0>60){progress(j/NZ*.8);await new Promise(r=>setTimeout(r));t0=performance.now()}}
 const Nn=new Float32Array(n*3),dx=2*LX/NX,dz=2*LZ/NZ;for(let j=0,i=0;j<=NZ;j++)for(let k=0;k<=NX;k++,i++){const a=(hs[k<NX?i+1:i]-hs[k?i-1:i])/dx,b=(hs[j<NZ?i+NX+1:i]-hs[j?i-NX-1:i])/dz,l=1/Math.hypot(a,b,1);Nn[i*3]=-a*l;Nn[i*3+1]=l;Nn[i*3+2]=-b*l}
 /* шматки по ~100 клітинок сітки, щоб відсікати невидиме */
 const m=ground(),dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});dm.onBeforeCompile=s=>{share(s);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+VS).replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y=mix(.02,position.y,smoothstep(.25,.75,texture2D(fg,(position.xz-box.xy)/box.zw).r));')};
 const at={position:[P,3],normal:[Nn,3],aW:[A,4],aV:[B,2]};for(const k in at)at[k]=new THREE.BufferAttribute(...at[k]);const S=104;
 for(let J=0;J<NZ;J+=S)for(let K=0;K<NX;K+=S){const ix=[];let lo=9,hi=-9;for(let j=J;j<Math.min(NZ,J+S);j++)for(let k=K;k<Math.min(NX,K+S);k++){const a=j*(NX+1)+k,b=a+NX+1;ix.push(a,b,a+1,a+1,b,b+1);hi=Math.max(hi,hs[a])}const g=new THREE.BufferGeometry();for(const k in at)g.setAttribute(k,at[k]);g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix),1));const x=X0+(K+S/2)*LX/NX,z=Z0+(J+S/2)*LZ/NZ;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(x,.4,z),S*ST*.75+1);const T=new THREE.Mesh(g,m);T.receiveShadow=T.castShadow=true;T.customDepthMaterial=dm;scene.add(T)}
 const td=new Uint8Array(n*4);for(let i=0;i<n;i++){td[i*4]=Math.max(0,Math.min(255,(hs[i]+.7)*255));td[i*4+1]=Math.min(255,A[i*4+3]*255)}const tx=new THREE.DataTexture(td,NX+1,NZ+1);tx.minFilter=tx.magFilter=THREE.LinearFilter;tx.needsUpdate=true;U.hm.value=tx;
 const wg=new THREE.PlaneGeometry(260,260);wg.rotateX(-Math.PI/2);wg.translate(LX/2,0,LZ/2);const w1=new THREE.Mesh(wg,water());w1.renderOrder=2;scene.add(w1);
 /* рослини: місця рахуємо раз, показуємо лише розвідані */
 const F=geo||(geo=flora()),{e,...M}=F,r=rng(12),hx=(x,z)=>{let b=-1,m=9;const r0=Math.round(z/1.5);for(let r=r0-1;r<=r0+1;r++){const c=Math.round(x/Q-.5*(r&1));if(r<0||c<0||r>=H||c>=W)continue;const d=(Q*(c+.5*(r&1))-x)**2+(1.5*r-z)**2;if(d<m){m=d;b=r*W+c}}return[b,Math.sqrt(m)]};
 const slope=(x,z,h)=>Math.hypot(land(x+.05,z)-h,land(x,z+.05)-h)*20;t0=performance.now();
 for(let z=0;z<H*1.5;z+=.165){for(let x=0;x<W*Q;x+=.165){const X=x+(r()-.5)*.15,Z=z+(r()-.5)*.15,[t,d]=hx(X,Z);if(t<0||ter[t]=='water')continue;const h=land(X,Z),pl=o[0],hi=o[1],mo=o[2],sw=o[3],ju=o[4],wa=o[5];if(h<.05&&sw<.4||h<-.03)continue;const q=no(X*.9+50,Z*.9),add=(k,s)=>plants.push([k,X,h-.012,Z,s,r()*TAU,.8+r()*.4,t,d]);
  if(ju>.45+no(X*2.5,Z*2.5)*.25&&h>.1)add(['t1','t2','t3'][r()*3|0],.72+r()*.62);
  else if(wa>.06&&h>.05&&h<.14&&sw<.1){if(r()<.2)add('palm',.75+r()*.5)}
  else if(sw>.45){if(r()<.5)add('reed',.55+r()*.6);else if(r()<.05)add('t3',.5+r()*.3)}
  else if(pl>.6&&h>.1){if(q>.3&&r()<.45||r()<.011)add(r()<.5?'t2':'t1',.6+r()*.45)}
  else if(hi>.5){if(q<-.02&&r()<.3&&slope(X,Z,h)<.8)add('t1',.55+r()*.4);else if(r()<.03)add('rock',.35+r()*.6)}
  else if(mo>.35){if(h<.72&&r()<.4&&slope(X,Z,h)<1.1)add('t3',.5+r()*.35);else if(r()<.04&&h<1)add('rock',.4+r()*.7)}}
  if(performance.now()-t0>60){progress(.8+z/H/1.5*.2);await new Promise(r=>setTimeout(r));t0=performance.now()}}
 const lm=speckle(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92})),pm=speckle(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,side:THREE.DoubleSide}),.25),cnt={};for(const p of plants)cnt[p[0]]=(cnt[p[0]]||0)+1;
 for(const k in M){const i=I[k]=new THREE.InstancedMesh(M[k],k=='palm'||k=='reed'?pm:lm,Math.max(1,cnt[k]||0));i.castShadow=k!='reed';i.receiveShadow=true;i.frustumCulled=false;i.count=0;i.setColorAt(0,new THREE.Color(1,1,1));scene.add(i)}quality(lite)};
const ground=()=>{const m=new THREE.MeshStandardMaterial({roughness:.96,metalness:0});m.onBeforeCompile=s=>{share(s);
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aW;attribute vec2 aV;varying vec4 wA;varying vec2 wB;varying vec3 vW;varying vec3 vN;'+VS).replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nfloat sk=smoothstep(.25,.75,texture2D(fg,(position.xz-box.xy)/box.zw).r);objectNormal=normalize(mix(vec3(0.,1.,0.),normal,sk));').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.y=mix(.02,position.y,sk);wA=aW;wB=aV;vW=position;vN=normal;');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 wA;varying vec2 wB;varying vec3 vW;varying vec3 vN;\n'+NOISE+HEX).replace('#include <color_fragment>',`
 vec2 p=vW.xz;vec2 fo=fogAt(p);float seen=smoothstep(.42,.58,fo.r);if(seen<.004)diffuseColor.rgb=paper(p);else{float n1=fbm(p*1.3),n2=fbm(p*5.),
#ifdef LITE
 n3=vn(p*31.)
#else
 n3=fbm(p*22.)
#endif
,n4=vn(p*70.);float sl=1.-normalize(vN).y;float hh=vW.y;
 vec3 lush=mix(vec3(.105,.19,.035),vec3(.21,.29,.06),n2),dry=mix(vec3(.36,.31,.11),vec3(.27,.27,.08),n2);
 vec3 grass=mix(lush,dry,smoothstep(.42,.68,n1+(n3-.5)*.25));grass*=.72+n3*.62;grass*=.88+n4*.24;
 vec3 dirt=mix(vec3(.21,.13,.065),vec3(.36,.25,.13),n3);
 vec3 hillc=mix(mix(vec3(.30,.27,.085),vec3(.20,.23,.06),n1),vec3(.42,.35,.14),n2*.7)*(.72+n3*.55);hillc=mix(hillc,dirt,smoothstep(.10,.26,sl+(n3-.5)*.12));
 float st=fbm(vec2(p.x*1.5+p.y*.7,hh*13.+n2*2.));vec3 rock=mix(vec3(.13,.12,.11),vec3(.37,.34,.30),st)*(.65+n3*.75);
 vec3 mnt=mix(mix(vec3(.17,.19,.06),vec3(.25,.23,.09),n2),rock,smoothstep(.07,.24,sl+(n2-.5)*.14+max(0.,hh-.75)*.35));
 float sn=smoothstep(1.02,1.22,hh+(n2-.5)*.34-sl*.42);mnt=mix(mnt,vec3(.86,.90,.96)*(.9+n3*.12),sn);
 vec3 sw=mix(vec3(.05,.075,.022),vec3(.13,.15,.045),n2)*(.65+n3*.7);sw=mix(sw,vec3(.06,.05,.028),smoothstep(.06,.0,hh));
 vec3 jun=mix(vec3(.03,.055,.018),vec3(.085,.13,.035),n2)*(.7+n3*.6);
 float sm=wA.x+wA.y+wA.z+wA.w+wB.x+.0001;vec4 a=max(vec4(0.),wA/sm+(n2-.5)*.18*step(.02,wA));a=pow(a,vec4(1.6));float j=pow(max(0.,wB.x/sm+(n2-.5)*.18*step(.02,wB.x)),1.6);float t=a.x+a.y+a.z+a.w+j+.0001;
 vec3 c=(grass*a.x+hillc*a.y+mnt*a.z+sw*a.w+jun*j)/t;
 vec3 sand=mix(vec3(.60,.47,.28),vec3(.74,.62,.41),n2)*(.86+n4*.2);float sd=smoothstep(.115,.055,hh+(n2-.5)*.05)*(1.-smoothstep(.12,.5,wA.w))*smoothstep(.02,.16,wB.y);c=mix(c,sand,sd);
 c=mix(c,vec3(.36,.36,.26),smoothstep(-.02,-.3,hh)*(1.-smoothstep(.2,.6,wA.w)));c*=mix(1.,.72,smoothstep(.03,-.01,hh));
 float he=hexE(p);vec4 fi=tl(tb,hA);if(fi.a>.2&&sd<.4){float inr=smoothstep(.34,.42,he+(n2-.5)*.08);vec2 ce=vec2(1.7320508*(hA.x+.5*mod(hA.y,2.)),1.5*hA.y);float an=floor(mod(hA.x*3.+hA.y*5.,6.))*.5236;vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*(p-ce);float cut=step(.0,q.x)*2.-1.;float rw=smoothstep(.25,.6,abs(fract((cut>0.?q.y:q.x)*9.)-.5)*2.);vec3 crop=fi.a>.8?vec3(.62,.46,.10):fi.a>.6?vec3(.16,.30,.05):vec3(.62,.62,.52);vec3 fc=mix(vec3(.17,.10,.05),crop*(.7+n3*.6),rw);fc=mix(vec3(.22,.24,.07),fc,smoothstep(.02,.05,abs(q.x)));c=mix(c,fc,inr);}
 c=marks(c,p,1.-.8*smoothstep(.12,.45,sl));float vz=smoothstep(.3,.8,fo.g);c=mix(c*vec3(.40,.43,.50),c,vz);if(seen<.996)c=mix(paper(p),c,seen);diffuseColor.rgb=c;}`).replace('#include <normal_fragment_maps>',`\n#ifndef LITE\nif(seen>.004){float amp=(.05+.13*wA.z+.05*wA.y)*seen;float e0=fbm(p*16.),ex=fbm(p*16.+vec2(.16,0.)),ez=fbm(p*16.+vec2(0.,.16));normal=normalize(normal-(viewMatrix*vec4((ex-e0),0.,(ez-e0),0.)).xyz*amp*13.4);}\n#endif\n`)};mats.add(m);return m};
const water=()=>{const m=new THREE.ShaderMaterial({transparent:true,uniforms:U,vertexShader:'varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:NOISE+HEX+`varying vec3 vW;uniform float time;uniform vec3 sun;uniform sampler2D hm;
 void main(){vec2 p=vW.xz,uv=(p-box.xy)/box.zw;float dep=.62,sw=0.;vec2 fo2=vec2(0.);if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.){vec4 q=texture2D(hm,uv);dep=.7-q.r;sw=smoothstep(.3,.6,q.g);fo2=fogAt(p);}float seen=smoothstep(.42,.58,fo2.r);vec3 c;float al;
 if(seen<.004){c=paper(p)*2.05;al=1.;}else{
 vec2 a=p*3.1+vec2(time*.22,time*.13),b=p*6.3-vec2(time*.17,-time*.21);
 #ifdef LITE
 float n0=1.5*fbm(a),nx=1.5*fbm(a+vec2(.12,0.)),nz=1.5*fbm(a+vec2(0.,.12));
 #else
 float n0=fbm(a)+.5*fbm(b),nx=fbm(a+vec2(.12,0.))+.5*fbm(b+vec2(.12,0.)),nz=fbm(a+vec2(0.,.12))+.5*fbm(b+vec2(0.,.12));
 #endif
 vec3 N=normalize(vec3((n0-nx)*1.5,1.,(n0-nz)*1.5));vec3 V=normalize(cameraPosition-vW);
 float big=fbm(p*.45+3.);vec3 deep=mix(vec3(.006,.075,.125),vec3(.012,.115,.165),big),mid=vec3(.02,.27,.30),sh=vec3(.16,.50,.44);c=mix(sh,mid,smoothstep(.02,.22,dep));c=mix(c,deep,smoothstep(.16,.55,dep));c=mix(c,vec3(.045,.085,.06),sw);
 float fr=pow(1.-max(dot(N,V),0.),4.);c=mix(c,vec3(.42,.60,.68),fr*mix(.5,.95,sw)+sw*.12);c*=.86+.28*(n0-.35);vec3 hv=normalize(V+sun);c+=vec3(1.,.93,.78)*pow(max(dot(N,hv),0.),420.)*.32*smoothstep(.45,.75,big+.1)*(1.-sw);
 float w=vn(p*5.+time*.15);float f=smoothstep(.055,.0,dep+(w-.5)*.05);float ph=fract(time*.085+vn(p*1.1)*1.4);float ln=smoothstep(.022,.0,abs(dep-(.20-ph*.19)+(w-.5)*.03))*sin(ph*3.14);float fo=clamp(f*.75+ln*.6,0.,1.)*smoothstep(.25,.6,vn(p*17.+time*.3)+.25);c=mix(c,vec3(.93,.97,.96),fo*.85*(1.-sw));
 c=marks(c,p,.85);c=mix(c*vec3(.45,.48,.52),c,smoothstep(.3,.8,fo2.g));al=mix(.5,.97,smoothstep(.0,.26,dep))*smoothstep(-.005,.02,dep);al=max(al,sw*.8*smoothstep(-.002,.012,dep));if(seen<.996){c=mix(paper(p)*2.05,c,seen);al=mix(1.,al,seen);}}
 gl_FragColor=vec4(c,al);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
 }`});mats.add(m);wm=m;return m};let wm=null;
/* стан карти */
const d3=new THREE.Object3D(),kc=new THREE.Color();
const update=(seen,vis,owner,field,clear)=>{const k=9,X=fogX;X.globalCompositeOperation='source-over';X.fillStyle='#000';X.fillRect(0,0,fogC.width,fogC.height);X.globalCompositeOperation='lighter';
 const dot=(t,col)=>{const r=t/W|0,c=t%W,x=(Q*(c+.5*(r&1))-X0)*fogC.width/LX,y=(1.5*r-Z0)*fogC.height/LZ,R=1.34*k,g=X.createRadialGradient(x,y,R*.45,x,y,R);g.addColorStop(0,`rgba(${col},1)`);g.addColorStop(1,`rgba(${col},0)`);X.fillStyle=g;X.fillRect(x-R,y-R,2*R,2*R)};
 for(let t=0;t<W*H;t++){if(seen[t])dot(t,'255,0,0');if(vis.has(t))dot(t,'0,255,0')}U.fg.value.needsUpdate=true;
 const a=tA.image.data,b=tB.image.data;for(let t=0;t<W*H;t++){const w=owner[t];if(w){kc.set(w);const h=kc.getHex(THREE.SRGBColorSpace);a.set([h>>16,h>>8&255,h&255,255],t*4)}else a.fill(0,t*4,t*4+4);b[t*4+3]=field[t]||0}tA.needsUpdate=tB.needsUpdate=true;
 act={};const cn={};let odd=0;for(const p of plants){const[k,x,y,z,sc,ry,l,t,d]=p;if(!seen[t]||clear[t]&&d<clear[t]||field[t]&&d<.72)continue;if(!lite&&k!='palm'&&k!='rock'&&odd++%5<2)continue;(act[k]||(act[k]=[])).push(p)}
 for(const k in act){const a=act[k],m=new Float32Array(a.length*16),c=new Float32Array(a.length);a.forEach(([,x,y,z,sc,ry,l],i)=>{d3.position.set(x,y,z);d3.rotation.set(0,ry,0);d3.scale.setScalar(sc*[1.22,1.08,1][lite]);d3.updateMatrix();m.set(d3.matrix.elements,i*16);c[i]=l});act[k]={m,c,n:a.length}}};
/* на відеокарту йдуть лише рослини поблизу екрана */
const fr=new THREE.Frustum(),fm=new THREE.Matrix4();
const cull=(cam,pad)=>{fr.setFromProjectionMatrix(fm.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));const P=fr.planes.slice(0,4);for(const k in I){const i=I[k],a=act[k];let n=0;if(a){const M=i.instanceMatrix.array,C=i.instanceColor.array;for(let j=0;j<a.n;j++){const o=j*16,x=a.m[o+12],y=a.m[o+13],z=a.m[o+14];let ok=true;for(const p of P)if(p.normal.x*x+p.normal.y*y+p.normal.z*z+p.constant<-pad){ok=false;break}if(!ok)continue;for(let q=0;q<16;q++)M[n*16+q]=a.m[o+q];C[n*3]=C[n*3+1]=C[n*3+2]=a.c[j];n++}}
 i.count=n;i.visible=n>0;i.instanceMatrix.updateRange.count=n*16;i.instanceColor.updateRange.count=n*3;i.instanceMatrix.needsUpdate=i.instanceColor.needsUpdate=true}};
/* 2 висока, 1 середня, 0 проста */
const quality=l=>{lite=l;for(const m of mats){const d=m.defines||(m.defines={});delete d.OCT;delete d.OCK;delete d.LITE;if(l<2){d.OCT=3;d.OCK='1.107'}if(!l)d.LITE='';m.needsUpdate=true}if(geo)for(const k in geo.e)if(I[k])I[k].geometry=l>1?geo[k]:geo.e[k]};
const mark=(reach,target,sel)=>{const b=tB.image.data;for(let t=0;t<W*H;t++)b[t*4]=b[t*4+1]=b[t*4+2]=0;for(const t of reach)b[t*4]=255;for(const t of target)b[t*4+1]=255;if(sel!=null)b[sel*4+2]=255;tB.needsUpdate=true};
return{init,update,mark,cull,quality,U,ground:(x,z)=>Math.max(0,land(x,z)),raw:land,merge,paint,blob,speckle,no,rng}})();
