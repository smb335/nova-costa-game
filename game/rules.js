/* Правила гри. Нічого не знають про графіку та мережу: працюють у браузері, на сервері й у тестах. */
const Rules=(()=>{
const W=40,H=26,N=W*H;
/* ---------- Набір «сюжет» ---------- */
const NAT={en:{n:'Англія',g:'Англії',c:'#d8432f',b:'Колоністи в Європі на чверть дешевші'},fr:{n:'Франція',g:'Франції',c:'#3565c9',b:'Племена від початку ставляться краще'},es:{n:'Іспанія',g:'Іспанії',c:'#e9b824',b:'+25% сили проти колоній і поселень'},nl:{n:'Нідерланди',g:'Нідерландів',c:'#ee7d22',b:'Ціни в Європі падають повільніше'},
 iro:{n:'Ірокези',g:'ірокезів',c:'#7c4fa3',t:1,p:'tob',war:-60,w:3},tup:{n:'Тупі',g:'тупі',c:'#2f8f58',t:1,p:'fur',war:-60,w:3},inc:{n:'Інки',g:'інків',c:'#b5527c',t:1,p:'silver',war:-60,w:4},apa:{n:'Апачі',g:'апачів',c:'#8a5a2b',t:1,p:'fur',war:-40,w:4},che:{n:'Черокі',g:'черокі',c:'#3c8f96',t:1,p:'cot',war:-60,w:3},azt:{n:'Ацтеки',g:'ацтеків',c:'#a8324a',t:1,p:'cane',war:-40,w:4}};
const EU=['en','fr','es','nl'],TR=['iro','tup','inc','apa','che','azt'];
const K={colonist:{n:'Колоніст',s:1,m:1,civ:1},scout:{n:'Розвідник',s:1,m:3,v:2},wagon:{n:'Обоз',s:0,m:2,civ:1},soldier:{n:'Солдат',s:3,m:1},dragoon:{n:'Драгун',s:4,m:2},cannon:{n:'Гармата',s:6,m:1},trader:{n:'Торговий корабель',s:1,m:4,sea:1},warship:{n:'Військовий корабель',s:6,m:5,sea:1},warrior:{n:'Воїн',s:2,m:1}};
const T={water:{n:'Вода',c:'#2fa3a6',cost:1,d:0,y:{food:3}},plain:{n:'Рівнина',c:'#a9c95a',cost:1,d:0,y:{food:5,tob:2,cot:2,wood:1}},hill:{n:'Холми',c:'#c2a45c',cost:2,d:.25,y:{ore:2,food:2,wood:2}},mount:{n:'Гори',c:'#9a948c',cost:3,d:.5,y:{ore:3,silver:1}},swamp:{n:'Болото',c:'#6f8f63',cost:2,d:0,y:{cane:3}},jungle:{n:'Джунглі',c:'#4f9a4d',cost:2,d:.25,y:{wood:4,fur:2}}};
const G={food:['Їжа','#ecc94b',0],tob:['Тютюн','#93b04a',3],cot:['Бавовна','#f4f4ee',3],cane:['Тростина','#b5d36a',3],fur:['Хутро','#b07a4a',4],wood:['Деревина','#a4703c',0],ore:['Руда','#9fa8b3',0],silver:['Срібло','#dfe7ee',12],cig:['Сигари','#9c5b34',9],cloth:['Тканина','#7fb2e5',9],rum:['Ром','#d98a3a',9],coat:['Одяг','#c98fb0',11],tools:['Інструменти','#c4ccd4',5],arms:['Зброя','#e37463',8],build:['Будматеріали','#d8b27a',0]};
const B={saw:{n:'Лісопилка',i:'wood',o:'build',w:0},smith:{n:'Кузня',i:'ore',o:'tools',w:20},arm:{n:'Збройня',i:'tools',o:'arms',w:30,t:10},cig:{n:'Майстерня тютюнника',i:'tob',o:'cig',w:20},wea:{n:'Ткацька майстерня',i:'cot',o:'cloth',w:20},dis:{n:'Винокурня',i:'cane',o:'rum',w:20},fur:{n:'Кушнірня',i:'fur',o:'coat',w:20},store:{n:'Склад',w:20},dock:{n:'Порт',w:30},fort:{n:'Укріплення',w:40,t:10}};
const HIRE=[['colonist',100],['scout',120],['soldier',200],['cannon',400],['trader',500],['warship',1000]];
const NAMES={en:['Джеймстаун','Плімут','Бостон','Провіденс','Чарлстон','Саванна','Балтимор','Норфолк'],fr:['Квебек','Монреаль','Порт-Руаяль','Луїсбург','Мобіл','Білоксі','Детройт','Труа-Рив’єр'],es:['Ісабела','Санто-Домінго','Веракрус','Картахена','Сан-Хуан','Гавана','Пуебла','Кальяо'],nl:['Новий Амстердам','Форт-Оранж','Бревкелен','Віллемстад','Ресіфі','Форт-Нассау','Гарлем','Флашинг']};
/* ---------- Геометрія ---------- */
const rnd=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const cr=t=>[t%W,t/W|0],NB=[];
for(let t=0;t<N;t++){const[c,r]=cr(t),o=r&1;NB[t]=[[1,0],[o,-1],[o-1,-1],[-1,0],[o-1,1],[o,1]].map(([a,b])=>c+a>=0&&c+a<W&&r+b>=0&&r+b<H?(r+b)*W+c+a:-1).filter(x=>x>=0)}
const nb=t=>NB[t],cube=t=>{const[c,r]=cr(t),q=c-(r-(r&1))/2;return[q,r]},dist=(a,b)=>{const[q,r]=cube(a),[u,v]=cube(b);return(Math.abs(q-u)+Math.abs(r-v)+Math.abs(q+r-u-v))/2};
const near=(t,d)=>{const o=[],[c,r]=cr(t);for(let y=Math.max(0,r-d);y<=Math.min(H-1,r+d);y++)for(let x=Math.max(0,c-d-1);x<=Math.min(W-1,c+d+1);x++){const i=y*W+x;if(dist(i,t)<=d)o.push(i)}return o};
/* ---------- Карта з початкового числа ---------- */
const gen=seed=>{const s0=seed%997,h2=(x,y,s)=>{const n=Math.sin(x*127.1+y*311.7+(s+s0)*74.7)*43758.5453;return n-Math.floor(n)},vn=(x,y,s)=>{const a=Math.floor(x),b=Math.floor(y),f=x-a,g=y-b,u=f*f*(3-2*f),v=g*g*(3-2*g);return(h2(a,b,s)*(1-u)+h2(a+1,b,s)*u)*(1-v)+(h2(a,b+1,s)*(1-u)+h2(a+1,b+1,s)*u)*v},fbm=(x,y,s)=>vn(x,y,s)*.6+vn(x*2.1,y*2.1,s+1)*.28+vn(x*4.3,y*4.3,s+2)*.12;
 const ter=Array(N).fill('water');let land=[];for(let t=0;t<N;t++){const[c,r]=cr(t),f=1-((c-20)/16)**2-((r-12.5)/11.5)**2;if(c>1&&c<W-2&&r>0&&r<H-1&&f*.55+fbm(c/6,r/6,3)-.5>.06)land.push(t)}
 /* лишаємо найбільший суцільний материк, щоб до кожного можна було дійти */
 const L=new Set(land);let best=[];while(L.size){const q=[L.values().next().value];L.delete(q[0]);for(let i=0;i<q.length;i++)for(const x of nb(q[i]))if(L.delete(x))q.push(x);if(q.length>best.length)best=q}land=best;
 const val=(t,s)=>fbm(cr(t)[0]/5,cr(t)[1]/5,s),e=land.map(t=>[val(t,11),t]).sort((a,b)=>b[0]-a[0]),m=e.length*.09|0,h=e.length*.26|0;e.forEach(([,t],i)=>ter[t]=i<m?'mount':i<h?'hill':'plain');
 const w=e.slice(h).map(([,t])=>[val(t,29),t]).sort((a,b)=>b[0]-a[0]);w.forEach(([,t],i)=>{if(i<w.length*.36)ter[t]='jungle';else if(i>w.length*.89)ter[t]='swamp'});return ter};
/* ---------- Стан ---------- */
let S,ter,R=Math.random;
const load=s=>{S=s;ter=gen(s.seed);return S};
const unit=(k,n,t,x)=>{const u={id:S.id++,k,n,t,hp:100,mv:K[k].m,xp:0,fort:0,...x};S.units.push(u);return u};
const at=t=>S.units.filter(u=>u.t==t&&!u.eu),colAt=t=>S.col.find(c=>c.t==t),vilAt=t=>S.vil.find(v=>v.t==t),cols=n=>S.col.filter(c=>c.n==n),army=n=>S.units.filter(u=>u.n==n&&!K[u.k].civ&&!K[u.k].sea);
const kw=(a,b)=>a<b?a+b:b+a,war=(a,b)=>a!=b&&!!S.wars[kw(a,b)],met=(a,b)=>!!S.met[kw(a,b)];
const rel=(n,m)=>S.att[n]?.[m]??0;
const alive=n=>!S.out[n],coast=t=>nb(t).some(x=>ter[x]=='water');
const siteScore=t=>{if(['water','mount'].includes(ter[t]))return-99;const y=nb(t).map(x=>ter[x]);let s=y.filter(x=>x=='plain').length*1.6+new Set(y).size*1.3;if(y.includes('water'))s+=4;if(y.filter(x=>x=='water').length>3)s-=5;if(!y.includes('jungle'))s-=1;return s};
const canFound=(t,n)=>!['water','mount'].includes(ter[t])&&!S.col.some(c=>dist(c.t,t)<2)&&!S.vil.some(v=>dist(v.t,t)<2)&&!at(t).some(u=>u.n!=n);
const newGame=({me='en',seed=1}={})=>{S={v:2,seed,me,turn:1,id:1,gold:{},units:[],col:[],vil:[],know:{},sold:{},att:{},why:{},wars:{},met:{},since:{},out:{},weak:{},ref:{},emb:{},hired:{},claim:{},home:{},log:[],over:null};ter=gen(seed);const r=rnd(seed*31+5);
 /* чотири рівноцінні місця на узбережжі та кораблі навпроти них */
 const deep=Array(N).fill(-1),dq=[];for(let t=0;t<N;t++)if(ter[t]!='water'){deep[t]=0;dq.push(t)}for(let i=0;i<dq.length;i++)for(const x of nb(dq[i]))if(deep[x]<0){deep[x]=deep[dq[i]]+1;dq.push(x)}
 /* way – скільки пливти від берега до відкритого моря; місця на озерах і надто далекі не підходять */
 const way=Array(N).fill(99),wq=[];for(let t=0;t<N;t++)if(deep[t]>=5){way[t]=0;wq.push(t)}for(let i=0;i<wq.length;i++)for(const x of nb(wq[i]))if(deep[x]&&way[x]==99){way[x]=way[wq[i]]+1;wq.push(x)}
 const c0=[];for(const lim of[8,98]){c0.length=0;for(let t=0;t<N;t++)if(siteScore(t)>-50&&nb(t).some(x=>way[x]<=lim))c0.push([siteScore(t),t]);const p=[];for(const[,t]of c0)if(p.every(x=>dist(x,t)>=8))p.push(t);if(p.length>=4)break}c0.sort((a,b)=>b[0]-a[0]);let sp=null;for(let d=16;!sp&&d>3;d--){const p=[];for(const[,t]of c0)if(p.every(x=>dist(x,t)>=d)){p.push(t);if(p.length==4){sp=p;break}}}
 /* корабель починає у відкритому морі: до найближчої суші 5 клітинок, тож її ще треба знайти */
 const start=h=>{for(let far=5;far>0;far--){const seen=new Set([h]),q=[h];for(let i=0;i<q.length;i++){if(deep[q[i]]>=far&&S.units.every(u=>dist(u.t,q[i])>=4))return q[i];for(const x of nb(q[i]))if(deep[x]&&!seen.has(x)){seen.add(x);q.push(x)}}}return null};
 const ord=EU.slice().sort(()=>r()-.5);ord.forEach((n,i)=>{S.gold[n]=300;S.know[n]=Array(N).fill(0);S.ref[n]=0;S.emb[n]=[];S.weak[n]=0;S.hired[n]={};S.home[n]=sp[i];const sea=start(sp[i]);unit('trader',n,sea??nb(sp[i]).find(x=>ter[x]=='water'),{cargo:[['colonist',1],['colonist',1],['soldier',1]]})});
 const tr=TR.slice().sort(()=>r()-.5),vs=[];for(let i=0;i<13;i++){let b=-1,bs=-1e9;for(let t=0;t<N;t++){if(['water','mount'].includes(ter[t])||sp.some(x=>dist(x,t)<4)||vs.some(v=>dist(v,t)<4))continue;const own=vs.filter((_,j)=>j%6==i%6),s=-(own.length?dist(own[0],t)*.9:0)+r()*6-(coast(t)?1:0);if(s>bs){bs=s;b=t}}if(b<0)break;vs.push(b);S.vil.push({n:tr[i%6],t:b,w:0,purse:150,taught:{}})}
 for(const v of S.vil)for(let i=0;i<NAT[v.n].w;i++)unit('warrior',v.n,v.t);for(const x of TR){S.att[x]={};S.why[x]={};for(const n of EU){S.att[x][n]=n=='fr'?15:0;S.why[x][n]=n=='fr'?['Повага до Франції +15']:[]}}
 for(const x of EU){S.att[x]={};S.why[x]={};for(const n of EU)if(n!=x){S.att[x][n]=0;S.why[x][n]=[]}}for(const n of EU){look(n);for(const x of near(S.units.find(u=>u.n==n).t,3))S.know[n][x]=1}return S};
/* де найближча суша, якщо країна ще жодної не бачила: 0 – схід, далі проти годинникової стрілки, крок 45° */
const birds=n=>{const k=S.know[n],u=S.units.find(u=>u.n==n&&K[u.k].sea&&!u.eu);if(!u||cols(n).length)return null;let b=null,m=1e9;for(let t=0;t<N;t++)if(ter[t]!='water'){if(k[t])return null;const d=dist(t,u.t);if(d<m){m=d;b=t}}const p=t=>{const[c,r]=cr(t);return[c+.5*(r&1),r*.866]},[x,y]=p(u.t),[a,c]=p(b);return(Math.round(Math.atan2(y-c,a-x)/Math.PI*4)+8)%8};
const look=(n,solo)=>{const k=S.know[n],see=new Set();for(const u of S.units)if(u.n==n&&!u.eu)for(const x of near(u.t,K[u.k].v||1))see.add(x);for(const c of S.col)if(c.n==n)for(const x of near(c.t,2))see.add(x);for(const x of see)k[x]=1;
 for(const u of S.units)if(!u.eu&&u.n!=n&&see.has(u.t))meet(n,u.n);for(const c of[...S.col,...S.vil])if(c.n!=n&&see.has(c.t))meet(n,c.n);if(S.team&&hum(n)&&!solo)for(const m of S.hum)if(m!=n&&alive(m)){for(const x of look(m,1))see.add(x);const o=S.know[m];for(let i=0;i<N;i++)if(o[i])k[i]=1}return see};
const mood=(x,n,d,why)=>{if(!S.att[x]||x==n)return;if(d>0&&n=='fr'&&NAT[x].t)d=Math.round(d*1.5);S.att[x][n]=Math.max(-100,Math.min(100,(S.att[x][n]||0)+d));if(why){const w=S.why[x][n]=S.why[x][n]||[];w.push(`${why} ${d>0?'+':'−'}${Math.abs(d)}`);if(w.length>4)w.shift()}
 if(NAT[x].t&&S.att[x][n]<=NAT[x].war&&!war(x,n)){S.wars[kw(x,n)]=S.turn;note(n,`${NAT[x].n}: війна! Терпець урвався`)}};
const meet=(a,b)=>{if(met(a,b)||a==b)return;S.met[kw(a,b)]=1;for(const[x,y]of[[a,b],[b,a]])if(S.att[x])mood(x,y,10,'Перша зустріч');note(a,`Зустріч: ${NAT[b].n}`);note(b,`Зустріч: ${NAT[a].n}`)};
/* Люди в партії. Без S.hum людина одна: S.me. Скринька S.box[n] чекає на інших гравців: новини, податок, пропозиції миру */
const hum=n=>S.hum?S.hum.includes(n):n==S.me,box=n=>{const b=(S.box||(S.box={}))[n]||(S.box[n]={});b.log=b.log||[];return b};
const note=(n,t)=>{if(n==S.me)S.log.push(t);else if(S.hum&&hum(n)){const l=box(n).log;l.push(t);if(l.length>40)l.shift()}};
const tell=(t,ok=()=>true)=>{for(const n of S.hum||[S.me])if(ok(n))note(n,t);if(S.hum&&!hum(S.me)&&S.me&&ok(S.me))note(S.me,t)};
const offer=(n,from)=>{if(n==S.me)S.offer=from;else if(hum(n))box(n).offer=from};
const ally=(a,b)=>!!S.team&&a!=b&&hum(a)&&hum(b);
/* pack: стан для інших гравців, без особистого; open: дивитися на партію очима країни n */
const pack=()=>{const{me,log,offer:o,taxUp,over,seenEnd,...r}=S;r.box={...S.box};r.box[me]={log:log.slice(-40),offer:o||null,tax:!!taxUp};return JSON.stringify(r)};
const open=(s,n)=>{load(s);S.me=n;const b=S.box?.[n]||{};S.log=b.log||[];S.offer=b.offer||null;S.taxUp=!!b.tax;S.over=null;fin();return S};
const declare=(a,b)=>{if(ally(a,b)||war(a,b)||!alive(a)||!alive(b))return;S.wars[kw(a,b)]=S.turn;mood(b,a,-40,'Оголошення війни');mood(a,b,-20,'Війна');tell(`${NAT[a].n} оголошує війну: ${NAT[b].n}`,n=>n==a||n==b);tell(`Чутки: ${NAT[a].n} воює з країною ${NAT[b].n}`,n=>n!=a&&n!=b&&(met(n,a)||met(n,b)))};
const peace=(a,b)=>{delete S.wars[kw(a,b)];for(const[x,y]of[[a,b],[b,a]])if(S.att[x]){S.att[x][y]=NAT[x].t?-30:-10;S.why[x][y]=['Мир після війни']}note(a,`Укладено мир: ${NAT[b].n}`);note(b,`Укладено мир: ${NAT[a].n}`)};
/* ---------- Сила, бій ---------- */
const power=n=>S.units.filter(u=>u.n==n&&!K[u.k].civ&&u.k!='trader').reduce((a,u)=>a+K[u.k].s*u.hp/100,0)+cols(n).length*5+(S.gold[n]||0)/100;
const str=(u,t)=>K[u.k].s*u.hp/100*(1+.1*(u.xp>=17?4:u.xp>=10?3:u.xp>=5?2:u.xp>=2?1:0))*(t!=null&&u.n=='es'&&(colAt(t)||vilAt(t))?1.25:1);
const dstr=u=>{const c=colAt(u.t),v=vilAt(u.t),b=T[ter[u.t]].d+Math.min(.25,u.fort*.05)+(c?.bld.includes('fort')?.5:0)+(v?(v.n=='inc'?.5:.25):0);return str(u)*(u.k=='cannon'?.5:1)*(1+b)};
const duel=(a,d)=>{const A=str(a,d.t),D=Math.max(.05,dstr(d)),r=A/D;return{p:r/(1+r),x:Math.max(1,Math.floor(20*(3*r+1)/(3+r))),y:Math.max(1,Math.floor(20*(3+r)/(3*r+1)))}};
const odds=(a,d)=>{const{p,x,y}=duel(a,d),n=Math.ceil(d.hp/x),m=Math.ceil(a.hp/y);let w=0,c=1;for(let k=0;k<m;k++){w+=c*p**n*(1-p)**k;c=c*(n+k)/(k+1)}return Math.min(1,w)};
const best=(a,t)=>at(t).filter(u=>u.n!=a.n&&!K[u.k].civ&&!(u.k=='trader'&&ter[t]!='water')).sort((x,y)=>odds(a,x)-odds(a,y))[0];
/* ---------- Рух ---------- */
const can=(u,t)=>{const c=colAt(t);if(K[u.k].sea?ter[t]!='water'&&!(c&&c.n==u.n&&coast(t)):ter[t]=='water')return false;if(vilAt(t)&&vilAt(t).n!=u.n||c&&c.n!=u.n)return false;return!at(t).some(x=>x.n!=u.n)};
const reach=u=>{const d=new Map([[u.t,{m:u.mv,p:null}]]),q=[u.t],kn=S.know[u.n];while(q.length){const t=q.shift(),m=d.get(t).m;if(m<=0)continue;for(const x of nb(t)){if(!can(u,x)||kn&&!kn[x]&&t!=u.t&&hum(u.n))continue;const k=Math.max(0,m-T[ter[x]].cost);if(!d.has(x)||d.get(x).m<k){d.set(x,{m:k,p:t});q.push(x)}}}return d};
const targets=u=>K[u.k].s&&u.mv>0&&!K[u.k].civ&&u.k!='scout'&&u.k!='trader'?nb(u.t).filter(t=>{const f=at(t).find(x=>war(u.n,x.n)),c=colAt(t),v=vilAt(t);return(f||c&&war(u.n,c.n)||v&&war(u.n,v.n))&&(K[u.k].sea?ter[t]=='water':ter[t]!='water')}):[];
/* найкоротший шлях у раундах; goal(t) – мета, over(t) – чи можна зупинитися поруч */
const route=(u,goal,max=60)=>{const d=new Map([[u.t,0]]),p=new Map(),q=[[0,u.t]];while(q.length){let i=0;for(let j=1;j<q.length;j++)if(q[j][0]<q[i][0])i=j;const[c,t]=q.splice(i,1)[0];if(c>d.get(t))continue;if(goal(t)&&t!=u.t){const r=[t];while(p.has(r[0]))r.unshift(p.get(r[0]));return r}if(c>max)return null;for(const x of nb(t)){const g=goal(x);if(!g&&!can(u,x)||K[u.k].sea!=(1)&&ter[x]=='water'||K[u.k].sea&&ter[x]!='water'&&!g)continue;const w=c+T[ter[x]].cost;if(w<(d.get(x)??1e9)){d.set(x,w);p.set(x,t);q.push([w,x])}}}return null};
const move=(u,t,m)=>{u.t=t;u.mv=m;u.fort=0;u.skip=0};
const kill=u=>{S.units=S.units.filter(z=>z!=u)};
/* бій: повертає {win,odds,text} і змінює стан */
const attack=(u,t)=>{const c=colAt(t),v=vilAt(t),d=best(u,t),foe=d?.n||c?.n||v?.n||at(t).find(x=>x.n!=u.n)?.n,res={win:true,odds:1,foe,from:u.t,t};u.mv=0;u.fort=0;u.skip=0;
 if(d){res.odds=odds(u,d);res.d=d.k;const{p,x,y}=duel(u,d);while(u.hp>0&&d.hp>0)R()<p?d.hp-=x:u.hp-=y;if(u.hp<=0){kill(u);d.hp=Math.max(1,d.hp);d.xp+=2;res.win=false;note(foe,`${NAT[u.n].n}: атаку відбито (${K[d.k].n.toLowerCase()} вистояв)`);return res}kill(d);u.xp+=2;note(foe,`${NAT[u.n].n}: знищено юніта ${K[d.k].n.toLowerCase()}${c?' у колонії '+c.name:''}`);if(NAT[foe].t)mood(foe,u.n,-10,'Загиблий воїн');if(d.cargo&&K[u.k].sea&&u.k=='warship'){res.loot=d.cargo.filter(([g])=>G[g]);S.gold[u.n]+=res.gold=res.loot.reduce((a,[g,q])=>a+q*Math.max(1,G[g][2]>>1),0)}}
 if(!at(t).some(z=>z.n!=u.n&&!K[z.k].civ&&!(z.k=='trader'&&ter[t]!='water'))){res.taken=[];for(const z of at(t))if(z.n!=u.n){z.n=u.n;z.mv=0;res.taken.push(z.k)}if(res.taken.length)note(foe,`${NAT[u.n].n}: захоплено ${res.taken.map(k=>K[k].n.toLowerCase()).join(', ')}`);
  if(c&&c.n!=u.n){const g=Math.min(S.gold[c.n]||0,50+c.pop*25);S.gold[c.n]-=g;S.gold[u.n]+=g;res.gold=g;res.col=c.name;note(c.n,`${NAT[u.n].n} захопила колонію ${c.name}!`);c.n=u.n;c.work={};c.shop={};c.q=null;c.pop=Math.max(1,c.pop-1);auto(c);outCheck(foe)}
  if(v){S.vil=S.vil.filter(z=>z!=v);res.vil=v.n;res.gold=(100+R()*200|0)*(v.n=='inc'?2:1);S.gold[u.n]=(S.gold[u.n]||0)+res.gold;mood(v.n,u.n,-60,'Знищене поселення');for(const x of TR)if(x!=v.n&&met(x,u.n))mood(x,u.n,-10,'Знищене поселення сусідів')}if(can(u,t))u.t=t}return res};
/* ---------- Економіка ---------- */
const tax=(n=S.me)=>Math.max(5,Math.min(90,5+5*((S.turn-1)/8|0)-5*(S.ref[n]||0)));
const price=(g,k=0)=>Math.max(1,G[g][2]-(((S.sold[g]||0)+k)/20|0));
const saleSum=(g,q)=>{let s=0;for(let k=0;k<q;k++)s+=price(g,k);return s};
const sell=(n,g,q)=>{if(S.emb[n].includes(g))return 0;const v=Math.round(saleSum(g,q)*(1-tax(n)/100));S.gold[n]+=v;S.sold[g]=(S.sold[g]||0)+q*(n=='nl'?2/3:1);return v};
const cost=(k,n)=>Math.round(HIRE.find(h=>h[0]==k)[1]*(k=='colonist'&&n=='en'?.75:1)*1.1**(S.hired[n][k]||0));
const calc=c=>{const d={},sp={...(c.sp||{})},add=(g,n)=>d[g]=(d[g]||0)+n;for(const t in c.work){const g=c.work[t];let y=T[ter[t]].y[g];if(sp[g]>0){sp[g]--;y*=2}add(g,y)}const food=(d.food||0)+3-2*c.pop;delete d.food;for(const b of['saw','cig','wea','dis','fur','smith','arm']){const n=2*(c.shop[b]||0);if(!n)continue;const h=Math.max(0,Math.min(n,(c.st[B[b].i]||0)+(d[B[b].i]||0)));add(B[b].i,-h);add(B[b].o,h)}return{d,food}};
const idle=c=>c.pop-Object.keys(c.work).length-Object.values(c.shop).reduce((a,b)=>a+b,0);
const free=(c,t)=>!(t in c.work)&&!colAt(t)&&!vilAt(t)&&!S.col.some(o=>o!=c&&t in o.work)&&!at(t).some(u=>u.n!=c.n);
/* одне найкраще місце роботи для вільного мешканця */
const place=(c,mode)=>{const{d,food}=calc(c),need=food<(c.pop<8?2:0);let b=null,bs=0;const tryIt=(s,f)=>{if(s>bs){bs=s;b=f}};const war_=mode=='war',poor=tax(c.n)>=55;
 for(const t of nb(c.t))if(free(c,t))for(const g in T[ter[t]].y){const y=T[ter[t]].y[g]*(c.sp?.[g]?2:1);let v;if(g=='food')v=need?y*20:y*.6;else if(need)v=y*.1;else if(g=='wood')v=(c.q&&(c.st.build||0)<B[c.q].w||(c.st.build||0)<20)&&(c.st.wood||0)+(d.wood||0)<10?6.5:.2;else if(g=='ore')v=c.bld.includes('smith')?(war_||poor?7:3):.6;else{const w=Object.keys(B).find(k=>B[k].i==g&&c.bld.includes(k));v=(w?G[g][2]*1.7:G[g][2])*(poor?.4:1)*((c.st[g]||0)>40?.2:1)}if(g!='food')v*=y;tryIt(v,()=>c.work[t]=g)}
 for(const k of c.bld)if(B[k].i){const h=(c.st[B[k].i]||0)+(d[B[k].i]||0);if(h<2)continue;const o=B[k].o;let v=o=='build'?((c.st.build||0)<(c.q?B[c.q].w:20)?26:1):o=='arms'?(war_||poor?26:8):o=='tools'?(war_||poor?22:9):G[o][2]*2*(poor?.4:1);if((c.st[o]||0)>42)v*=.1;if(need)v*=.2;tryIt(v,()=>c.shop[k]=(c.shop[k]||0)+1)}
 if(b)b();return!!b};
const auto=(c,mode)=>{c.work={};c.shop={};while(idle(c)>0&&place(c,mode));};
const found=(u,pay)=>{const t=u.t,n=u.n,v=S.vil.find(v=>dist(v.t,t)<=2);if(v){if(pay&&S.gold[n]>=50)S.gold[n]-=50;else mood(v.n,n,-15,'Зайнята земля')}const nm=NAMES[n].find(x=>!S.col.some(c=>c.name==x))||'Нова колонія';kill(u);const c={name:nm,n,t,pop:1,work:{},shop:{},bld:['saw'],st:{build:20,tools:5},food:0,q:null,sp:u.sp?{[u.sp]:1}:{}};S.col.push(c);S.had=S.had||{};S.had[n]=1;auto(c);return c};
const join=u=>{const c=colAt(u.t);if(!c||c.n!=u.n||c.pop>=10)return false;kill(u);c.pop++;if(u.sp)(c.sp=c.sp||{})[u.sp]=(c.sp[u.sp]||0)+1;place(c);return c};
const drop1=c=>{if(idle(c)<=0){const k=Object.keys(c.shop).find(k=>c.shop[k]>0);if(k)c.shop[k]--;else{const t=Object.keys(c.work).sort((a,b)=>(c.work[a]=='food')-(c.work[b]=='food'))[0];if(t!=null)delete c.work[t]}}};
const arm=(c,k='soldier')=>{const q={soldier:10,dragoon:20,cannon:30}[k];if((c.st.arms||0)<q||k!='cannon'&&c.pop<2)return null;c.st.arms-=q;if(k!='cannon'){drop1(c);c.pop--}return unit(k,c.n,c.t,{mv:0})};
const leave=c=>{if(c.pop<2)return null;drop1(c);c.pop--;return unit('colonist',c.n,c.t,{mv:0})};
const cargoN=u=>(u.cargo||[]).reduce((a,[g,q])=>a+(G[g]?Math.ceil(q/10):1),0);
const stow=(u,c,min=1)=>{u.cargo=u.cargo||[];for(const g of['silver','coat','cig','cloth','rum','fur','tob','cot','cane','arms','tools']){if((g=='arms'||g=='tools')&&min<2)continue;while((c.st[g]||0)>=min&&cargoN(u)<4){const q=Math.min(10,c.st[g]),e=u.cargo.find(x=>x[0]==g);if(e&&e[1]%10+q<=10&&e[1]%10)e[1]+=q;else if(e)e[1]+=q;else u.cargo.push([g,q]);c.st[g]-=q}}};
const produce=c=>{const{d,food}=calc(c),cap=c.bld.includes('store')?100:50;for(const g in d)c.st[g]=Math.max(0,Math.min(cap,(c.st[g]||0)+d[g]));c.food+=food;if(c.food>=20&&c.pop<10){c.food-=20;c.pop++;place(c);note(c.n,`${c.name}: новий колоніст, тепер мешканців ${c.pop}`)}if(c.food<0){c.food=0;if(c.pop>1){drop1(c);c.pop--;note(c.n,`${c.name}: голод, один мешканець пішов`)}}
 if(c.q){const b=B[c.q];if((c.st.build||0)>=b.w&&(c.st.tools||0)>=(b.t||0)){c.st.build-=b.w;if(b.t)c.st.tools-=b.t;c.bld.push(c.q);note(c.n,`${c.name}: збудовано «${b.n}»`);c.q=null}}};
/* ---------- Кінець раунду ---------- */
const canLive=n=>cols(n).length||S.units.some(u=>u.n==n&&(u.k=='colonist'||(u.cargo||[]).some(([g])=>g=='colonist')||u.k=='trader'&&S.gold[n]>=cost('colonist',n)&&!S.had?.[n]));
const outCheck=n=>{if(!EU.includes(n)||S.out[n]||canLive(n))return;S.out[n]='dead';S.units=S.units.filter(u=>u.n!=n);tell(`${NAT[n].n} вибула з боротьби за континент`);fin()};
const surrender=n=>{if(S.out[n])return;S.out[n]='gave';for(const k in S.wars)if(k.includes(n))delete S.wars[k];tell(`${NAT[n].n} капітулювала`);fin()};
const fin=()=>{if(S.over||!S.me)return;if(S.team&&EU.every(n=>hum(n)||S.out[n])&&EU.some(n=>hum(n)&&!S.out[n]))S.over='win';else if(S.out[S.me])S.over='lose';else if(EU.every(n=>n==S.me||S.out[n]))S.over='win'};
const newRound=()=>{const old={};for(const n of S.hum||[S.me])old[n]=tax(n);S.turn++;for(const c of S.col)produce(c);for(const g in S.sold)S.sold[g]=Math.max(0,S.sold[g]-10);
 for(const u of S.units){const m=K[u.k].m;if(u.mv==m&&!u.eu){u.hp=Math.min(100,u.hp+(colAt(u.t)?.n==u.n||vilAt(u.t)?20:10));if(!K[u.k].sea)u.fort=Math.min(5,u.fort+(u.fort?1:0))}else if(u.fort)u.fort=Math.min(5,u.fort+1);u.mv=m;u.skip=0;
  if(u.learn){u.mv=0;if(--u.learn.d<=0){u.sp=u.learn.g;delete u.learn;u.mv=m;note(u.n,`Колоніст навчився ремесла: ${G[u.sp][0].toLowerCase()}`)}}
  if(u.eu&&u.eu!='in'){u.eu.d--;if(!u.eu.d){if(u.eu.to=='eu'){u.eu='in';note(u.n,'Корабель прибув до Європи')}else{if(at(u.t).some(x=>x.n!=u.n)&&ter[u.t]=='water'){const x=near(u.t,4).find(x=>ter[x]=='water'&&!at(x).length);if(x!=null)u.t=x}delete u.eu;note(u.n,'Корабель повернувся з Європи')}}}}
 for(const v of S.vil){v.purse=Math.min(150,v.purse+5);if(S.turn%5==0&&S.units.filter(u=>u.n==v.n&&dist(u.t,v.t)<=4).length<NAT[v.n].w&&!at(v.t).some(u=>u.n!=v.n))unit('warrior',v.n,v.t)}
 if(S.turn%4==0)for(const x in S.att)for(const n in S.att[x])S.att[x][n]-=Math.sign(S.att[x][n]);
 if(S.turn>60){const p=EU.filter(alive).map(n=>[n,power(n)]),mx=Math.max(...p.map(x=>x[1]));for(const[n,v]of p){S.weak[n]=v<mx*.1?S.weak[n]+1:0;if(S.weak[n]>=10&&!hum(n))surrender(n)}}
 for(const n of EU)if(alive(n)){outCheck(n);look(n)}S.taxUp=false;for(const n in old){const up=tax(n)>old[n];if(n==S.me)S.taxUp=up;else box(n).tax=up;if(up)note(n,`Король підвищив податок до ${tax(n)}%`)}fin()};
const refuse=n=>{const l=Object.keys(G).filter(g=>G[g][2]&&!S.emb[n].includes(g)),have=l.filter(g=>S.col.some(c=>c.n==n&&c.st[g]>0)),g=(have.length?have:l)[R()*(have.length||l.length)|0];S.ref[n]++;S.emb[n].push(g);return g};
return{W,H,N,NAT,EU,TR,K,T,G,B,HIRE,cr,nb,dist,near,gen,load,newGame,get S(){return S},get ter(){return ter},setRandom:f=>R=f,rand:()=>R(),unit,at,colAt,vilAt,cols,army,war,met,rel,alive,coast,siteScore,canFound,look,mood,declare,peace,power,str,dstr,odds,best,can,reach,targets,route,move,kill,attack,tax,price,saleSum,sell,cost,calc,idle,free,place,auto,found,join,arm,leave,cargoN,stow,newRound,refuse,surrender,outCheck,note,hum,ally,offer,birds,pack,open,rnd}})();
if(typeof module!='undefined')module.exports=Rules;
