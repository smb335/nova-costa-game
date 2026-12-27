/* Зв'язок між гравцями: одна партія – один документ Firestore games/КОД. Гра знає лише start/get/create/tx/watch, тож базу можна замінити. */
const Net=(()=>{
let api=null;
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('lib'));document.head.append(s)});
const fire=async()=>{let cfg;try{const r=await fetch('firebase-config.json',{cache:'no-cache'});if(!r.ok)throw 0;cfg=await r.json()}catch{throw Error('config')}
 for(const n of['app','auth','firestore'])await script(`lib/firebase-${n}-compat.js`);
 const f=self.firebase;f.initializeApp(cfg);const au=f.auth();const user=await new Promise(ok=>{const u=au.onAuthStateChanged(x=>{u();ok(x)})})||(await au.signInAnonymously()).user;
 const db=f.firestore(),ref=c=>db.collection('games').doc(c),at=()=>f.firestore.FieldValue.serverTimestamp(),out=d=>d&&{...d,at:d.at?.toMillis?.()||Date.now()};
 return{uid:user.uid,get:async c=>{const d=await ref(c).get({source:'server'});return d.exists?out(d.data()):null},create:(c,d)=>db.runTransaction(async t=>{if((await t.get(ref(c))).exists)throw Error('code');t.set(ref(c),{...d,at:at()})}),
  /* edit(d) повертає зміни або null, якщо міняти вже не можна */
  tx:(c,edit)=>db.runTransaction(async t=>{const d=await t.get(ref(c)),n=d.exists?edit(out(d.data())):null;if(n)t.update(ref(c),{...n,at:at()});return!!n}),
  watch:(c,see,bad)=>ref(c).onSnapshot(d=>{if(!d.metadata.hasPendingWrites)see(d.exists?out(d.data()):null)},bad)}};
return{use(a){api=a},async start(){return api=api||await(self.NetFake?self.NetFake():fire())},get uid(){return api?.uid},get:c=>api.get(c),create:(c,d)=>api.create(c,d),tx:(c,f)=>api.tx(c,f),watch:(c,f,e)=>api.watch(c,f,e)}})();
