/* Ігровий ШІ за правилами: країни та племена. step(u,path) – показ руху, у тестах порожній. */
const AI=(()=>{const X=typeof Rules!='undefined'?Rules:require('./rules.js');const{K,T,G,B,NAT,EU,TR,nb,dist,near,N}=X;
const WILL={en:.05,fr:.035,es:.09,nl:.025},GROW={en:6,fr:5,es:5,nl:5};let step=async()=>{},hit=async()=>{};
/* пройти маршрутом скільки вистачить очок */
const walk=async(u,r,stop=0)=>{const p=[u.t];let m=u.mv;for(let i=1;i<r.length-stop&&m>0;i++){if(!X.can(u,r[i]))break;m=Math.max(0,m-T[X.ter[r[i]]].cost);p.push(r[i])}if(p.length<2)return false;const mm=m,to=p[p.length-1];await step(u,p);X.move(u,to,mm);return true};
const strike=async(u,min)=>{const l=X.targets(u).map(t=>{const d=X.best(u,t);return[d?X.odds(u,d):1,t]}).sort((a,b)=>b[0]-a[0]+(X.colAt(b[1])?.05:0)-(X.colAt(a[1])?.05:0));if(!l.length||l[0][0]<min)return false;const r=X.attack(u,l[0][1]);await hit(u,r);return true};
/* calm – хід замість людини: без війн, угод і перестановок у колоніях */
const nation=async(n,calm)=>{const S=X.S;if(!X.alive(n))return;const mine=()=>S.units.filter(u=>u.n==n&&!u.eu),cs=X.cols(n),foes=[...EU].filter(m=>X.war(n,m)&&X.alive(m)),tfoes=TR.filter(m=>X.war(n,m)),tax=X.tax(n),hot=foes.length||tax>=55,kn=S.know[n];
 X.look(n);
 /* колонії */
 for(const c of cs){if(!calm||X.idle(c)>0)X.auto(c,hot?'war':'');if(!c.q){const has=b=>c.bld.includes(b),y=nb(c.t).flatMap(t=>Object.keys(T[X.ter[t]].y)),crop={tob:'cig',cot:'wea',cane:'dis',fur:'fur'},made=Object.values(c.work).find(g=>crop[g]&&!has(crop[g]));const l=[];if(tax<55&&made)l.push(crop[made]);if(y.includes('ore')||cs.some(o=>o.st.ore))l.push('smith');if(has('smith'))l.push('arm');l.push('fort','store');c.q=l.find(b=>!has(b))||null}
  if(calm)continue;const g=X.at(c.t).filter(u=>u.n==n&&!K[u.k].civ&&!K[u.k].sea).length,near_=S.units.some(u=>X.war(n,u.n)&&!u.eu&&dist(u.t,c.t)<=3);if((c.st.arms||0)>=30&&hot&&g>1&&X.rand()<.35)X.arm(c,'cannon');else if((c.st.arms||0)>=20&&c.pop>4&&hot)X.arm(c,X.rand()<.5?'dragoon':'soldier');else if((c.st.arms||0)>=10&&c.pop>(near_?1:3)&&(g<1||hot||near_))X.arm(c)}
 /* зайві мешканці йдуть засновувати нові колонії або в солдати */
 if(!calm)for(const c of cs)if(X.idle(c)>1&&c.pop>4&&X.cols(n).length+S.units.filter(u=>u.n==n&&u.k=='colonist').length<GROW[n])X.leave(c);
 /* допомога інструментами між колоніями */
 for(const c of cs)if(c.q&&B[c.q].t&&(c.st.tools||0)<B[c.q].t){const d=cs.find(o=>o!=c&&(o.st.tools||0)>=20&&dist(o.t,c.t)<12);if(d){d.st.tools-=10;c.st.tools=(c.st.tools||0)+10}}
 /* кораблі */
 for(const u of S.units.filter(u=>u.n==n&&K[u.k].sea)){if(u.eu=='in'){for(const[g,q]of u.cargo||[])if(G[g])X.sell(n,g,q);u.cargo=[];const pop=S.units.filter(x=>x.n==n&&x.k=='colonist').length;let guard=0;const fleet=S.units.filter(x=>x.n==n&&x.k=='trader').length,save=fleet<2&&cs.length>=3&&tax<60;if(save&&S.gold[n]>=X.cost('trader',n)){S.gold[n]-=X.cost('trader',n);X.unit('trader',n,u.t,{eu:{to:'home',d:2},cargo:[]})}while((!save||X.army(n).length<cs.length)&&X.cargoN(u)<4&&guard++<6){const arms=X.army(n).length,want=(cs.length<GROW[n]&&pop+u.cargo.length<3&&(tax<70||cs.length<2))?'colonist':arms<cs.length*(hot?3:1.2)?(hot&&X.rand()<.25&&S.gold[n]>500?'cannon':'soldier'):cs.some(c=>c.pop<7)&&S.gold[n]>250?'colonist':null;if(!want||S.gold[n]<X.cost(want,n))break;S.gold[n]-=X.cost(want,n);S.hired[n][want]=(S.hired[n][want]||0)+1;u.cargo.push([want,1])}u.eu={to:'home',d:2};continue}
  if(u.eu)continue;if(u.k=='warship'){await strike(u,.6);continue}
  const ppl=()=>(u.cargo||[]).some(([g])=>K[g]);
  if(ppl()){const home=cs.length?null:S.home[n],goal=t=>cs.length?X.colAt(t)?.n==n:X.ter[t]=='water'&&nb(t).includes(home)&&X.can(u,t);if(!goal(u.t)){const r=X.route(u,goal,200);if(r)await walk(u,r)}if(goal(u.t)){const t=cs.length?u.t:nb(u.t).find(x=>x==home&&X.ter[x]!='water'&&!X.at(x).some(y=>y.n!=n)&&!X.vilAt(x)&&!X.colAt(x))??nb(u.t).find(x=>X.ter[x]!='water'&&X.can({k:'soldier',n},x));if(t!=null){for(const[g]of u.cargo)if(K[g])X.unit(g,n,t,{mv:0});u.cargo=u.cargo.filter(([g])=>G[g])}}continue}
  if(!cs.length)continue;const load=c=>Object.keys(c.st).filter(g=>G[g][2]&&(tax<70||g!='arms'&&g!='tools')&&g!='arms'&&g!='tools').reduce((a,g)=>a+c.st[g]*G[g][2],0),ports=cs.filter(c=>X.coast(c.t)).sort((a,b)=>load(b)-load(a)),c0=X.colAt(u.t);if(c0?.n==n)X.stow(u,c0,8);const full=X.cargoN(u)>=4||X.cargoN(u)>=2&&(!ports[0]||load(ports[0])<120);if(full||S.gold[n]>=X.cost('colonist',n)*2&&cs.length<GROW[n]&&S.turn%3==0){u.eu={to:'eu',d:2};continue}
  if(ports[0]&&ports[0].t!=u.t&&load(ports[0])>90){const r=X.route(u,t=>t==ports[0].t,200);if(r)await walk(u,r)}}
 /* колоністи */
 for(const u of mine().filter(u=>u.k=='colonist')){if(!S.units.includes(u)||u.mv<=0)continue;const c=X.colAt(u.t),few=X.cols(n).length<GROW[n];if(few){const mineC=X.cols(n),val=t=>X.siteScore(t)-dist(t,u.t)*.7-(mineC.some(c=>dist(c.t,t)<3)?6:0)-(S.vil.some(v=>dist(v.t,t)<=2)?3:0)-(S.col.some(c=>c.n!=n&&dist(c.t,t)<3)?5:0);if(!mineC.length&&X.canFound(u.t,n)&&(u.t==S.home[n]||X.siteScore(u.t)>5)){X.found(u,true);continue}let b=-1,bs=mineC.length?1:-50;for(const t of near(u.t,8))if(kn[t]&&X.canFound(t,n)){const s=val(t);if(s>bs){bs=s;b=t}}if(b==u.t){X.found(u,S.gold[n]>150);continue}if(b>=0){const r=X.route(u,t=>t==b,40);if(r){await walk(u,r);continue}}}
  if(c){if(c.pop<10)X.join(u);continue}const r=X.route(u,t=>X.colAt(t)?.n==n,60);if(r)await walk(u,r)}
 /* військо: гарнізони, оборона, наступ */
 const troops=mine().filter(u=>!K[u.k].civ&&!K[u.k].sea),keep=new Set();for(const c of X.cols(n)){const g=troops.filter(u=>u.t==c.t&&u.k!='cannon').sort((a,b)=>a.hp-b.hp);const need=S.units.some(e=>X.war(n,e.n)&&!e.eu&&dist(e.t,c.t)<=3)?2:1;g.slice(0,need).forEach(u=>keep.add(u.id))}
 const field=troops.filter(u=>!keep.has(u.id)),mid=field[0]?.t??X.cols(n)[0]?.t;
 /* ціль: найближча ворожа колонія, до якої є дорога; спершу відомі, потім решта, потім поселення */
 let tgt=null;const pickT=l=>{if(tgt!=null||mid==null||!field.length)return;for(const t of l.sort((a,b)=>dist(a,mid)-dist(b,mid)).slice(0,8)){const u=field.find(u=>dist(u.t,t)<=1)||field[0];if(dist(u.t,t)<=1||X.route(u,x=>x==t,90)){tgt=t;return}}};
 const foeC=S.col.filter(c=>foes.includes(c.n));pickT(foeC.filter(c=>kn[c.t]).map(c=>c.t));pickT(foeC.filter(c=>!kn[c.t]).map(c=>c.t));if(!foeC.length)pickT(S.vil.filter(v=>tfoes.includes(v.n)&&kn[v.t]).map(v=>v.t));
 const force=field.reduce((a,u)=>a+X.str(u),0),def=tgt!=null?X.at(tgt).filter(u=>!K[u.k].civ&&!K[u.k].sea).reduce((a,u)=>a+X.dstr(u),0):0,go=tgt!=null&&(force>=Math.max(4,def*1.3));
 let siege=0;for(const u of troops.sort((a,b)=>K[b.k].s-K[a.k].s)){if(!S.units.includes(u))continue;if(keep.has(u.id)){if(u.hp>60)await strike(u,.72);if(S.units.includes(u)&&u.mv==K[u.k].m&&!u.fort)u.fort=1;continue}
  if(u.hp<45){const c=X.colAt(u.t);if(c?.n==n){continue}const r=X.route(u,t=>X.colAt(t)?.n==n,40);if(r)await walk(u,r);continue}
  /* проти окопаного захисника поодинці шансів немає: чекаємо під стінами, доки збереться загін, і штурмуємо разом */
  const by=go&&dist(u.t,tgt)==1,mass=go&&force>def*2.2&&field.filter(x=>S.units.includes(x)&&dist(x.t,tgt)==1&&x.mv>0).length>=4||by&&siege>0,mn=mass?0:go?(force>def*1.6?.2:.4):.65;if(await strike(u,mn)){if(by&&mass)siege=1;continue}if(by)continue;
  const bare=X.cols(n).find(c=>!X.at(c.t).some(e=>e.n==n&&!K[e.k].civ&&!K[e.k].sea));if(bare&&u.k!='cannon'){const r=X.route(u,t=>t==bare.t,60);if(r){await walk(u,r);continue}}
  if(go){const r=X.route(u,t=>t==tgt,90);if(r&&r.length>2){await walk(u,r,1);if(S.units.includes(u)&&u.mv>0)await strike(u,mn);continue}}
  /* розвідка поблизу */
  if(!go&&u.k!='cannon'){const r=X.route(u,t=>!kn[t]&&X.ter[t]!='water',14);if(r&&!hot){await walk(u,r);X.look(n);continue}}
  if(!X.colAt(u.t)){const r=X.route(u,t=>X.colAt(t)?.n==n,60);if(r)await walk(u,r)}}
 X.look(n);
 if(calm)return;
 /* дипломатія */
 if(S.turn>24&&!foes.length&&cs.length>1){const p=X.power(n);for(const m of EU){if(m==n||!X.alive(m)||X.hum(m)&&!X.met(n,m)&&S.turn<60||X.war(n,m))continue;const q=X.power(m),r=X.rel(n,m),ch=WILL[n]*(1+tax/25)*(r>30?.25:r<-15?2:1);if(p>q*(tax>=70?.6:tax>=45?.9:1.1)&&X.rand()<ch){X.declare(n,m);break}}}
 for(const m of foes)if(S.turn-S.wars[n<m?n+m:m+n]>14&&tax<75&&X.power(n)<X.power(m)*.75&&X.rand()<.2){if(X.hum(m))X.offer(m,n);else X.peace(n,m)}
 for(const m of tfoes)if(S.turn-S.wars[n<m?n+m:m+n]>10&&S.gold[n]>100&&X.rand()<.3){S.gold[n]-=100;X.peace(n,m)}};
const tribe=async n=>{const S=X.S,foes=EU.filter(m=>X.war(n,m)&&X.alive(m));for(const u of S.units.filter(u=>u.n==n)){if(!S.units.includes(u))continue;const v=S.vil.filter(v=>v.n==n).sort((a,b)=>dist(a.t,u.t)-dist(b.t,u.t))[0];if(foes.length){if(await strike(u,.45))continue;const guard=v&&u.t==v.t&&X.at(v.t).length<3;if(guard)continue;const r=X.route(u,t=>t!=u.t&&(foes.includes(X.colAt(t)?.n)||X.at(t).some(e=>foes.includes(e.n)&&!K[e.k].sea)),12);if(r&&r.length>2){await walk(u,r,1);continue}}
  if(v&&u.t==v.t){if(X.at(v.t).length>2&&X.rand()<.3){const l=nb(u.t).filter(t=>X.can(u,t));if(l.length)await walk(u,[u.t,l[X.rand()*l.length|0]])}}else if(v&&X.rand()<.6){const r=dist(u.t,v.t)>1?X.route(u,t=>t==v.t,20):[u.t,v.t];if(r)await walk(u,r)}}};
return{nation,tribe,hooks(a,b){step=a||step;hit=b||hit},async all(each=async()=>{}){const S=X.S;for(const n of EU)if(!X.hum(n)&&X.alive(n)){await each(n);await nation(n)}await each('*');for(const n of TR)await tribe(n)}}})();
if(typeof module!='undefined')module.exports=AI;
