/* 分帳小幫手 算錢核心 split-core-v1.js（window.SplitCore）
   分帳小幫手和旅遊小幫手共用。純函式：不碰畫面、不碰 localStorage。
   v1 之後只能加功能、不能改既有的輸入輸出；要不相容的改動請另開 split-core-v2.js。
   欄位說明：shared/split-core-v1.md */
(function(root){ 'use strict';
const num=v=>{const x=parseFloat(v);return isFinite(x)?x:0};
const fmt_=n=>(Math.round(n)||0).toLocaleString('zh-TW');
const byO=(a,b)=>(num(a.o)-num(b.o))||String(a.id).localeCompare(String(b.id));
function evalFee(s){
  s=String(s??'').trim().replace(/[，,＄$元\s]/g,'').replace(/[×xX＊]/g,'*').replace(/[÷]/g,'/').replace(/＋/g,'+').replace(/[－—]/g,'-');
  if(s===''||s==='-') return {v:0,ok:true,empty:true};
  if(!/^[0-9+\-*/().]+$/.test(s)) return {v:0,ok:false};
  try{const v=Function('"use strict";return ('+s+')')(); return isFinite(v)?{v,ok:true,expr:/[+\-*/]/.test(s.replace(/^-/,''))}:{v:0,ok:false}}catch(e){return {v:0,ok:false}}
}
// 輸入可以是分帳的 S（陣列）或 {members:{id:doc}} 這種以 id 為 key 的物件；meta 可以放在 st.meta 或直接在最上層
const arr=v=>Array.isArray(v)?v:v&&typeof v==='object'?Object.keys(v).map(id=>Object.assign({id},v[id])):[];
const NK=['members','cats','items','nights','rooms','pays'];
function norm(st){ st=st||{}; if(st.__sc) return st; const o=Object.assign({},st.meta||{},st); delete o.meta; NK.forEach(k=>o[k]=arr(st[k]).filter(x=>x&&!x.del));
  if(o.kidF===undefined) o.kidF=o.kid!==undefined?o.kid:0.5; if(o.babyF===undefined) o.babyF=0; o.done=o.done||{}; o.kc=o.kc||{};
  Object.defineProperty(o,'__sc',{value:1}); return o }
const sortedMembers=S=>S.members.slice().sort(byO);
const isAuto=v=>v===null||v===undefined||v==='';
const foodW_=(S,m)=>isAuto(m.w)?num(m.a)+num(m.k)*num(S.kidF)+num(m.b)*num(S.babyF):num(m.w);
const lodgeW_=(S,m)=>isAuto(m.lw)?num(m.a)+num(m.k)+num(m.b):num(m.lw);
const kon_=S=>!!(S.kh&&S.members.some(m=>m.id===S.kh));
const EVC=S=>S.ccy||'TWD';
const cyOf=(S,o)=>{ const c=o&&o.cy; if(c==='TWD') return 'TWD'; if(c&&S.ccy2&&c===S.ccy2) return S.ccy2; return EVC(S) };
const toTW=(S,c)=>c==='TWD'?1:c===S.ccy2?num(S.rate2):(S.ccy?num(S.rate):1);
const isTW_=(S,o)=>!!o&&cyOf(S,o)!==EVC(S);
const fv_=(S,o)=>{ const r=evalFee(o.f); if(r.ok&&isTW_(S,o)){ const L=Array.isArray(o.xr)&&o.xr.length===2&&num(o.xr[0])&&num(o.xr[1])?o.xr:null; const a=L?num(L[0]):toTW(S,cyOf(S,o)), b=L?num(L[1]):(S.ccy?num(S.rate):1); return {...r,v:a&&b?r.v*a/b:0,tw:r.v,norate:!(a&&b)} } return r };
function itemW_(S,i,c){ c=c||S.cats.find(x=>x.id===i.c)||{}; if((c.s||'all')==='own'||!Array.isArray(i.w)) return null; const ids=new Set(sortedMembers(S).map(m=>m.id)); const w=i.w.filter(id=>ids.has(id)); return w.length?w:null }
function calc(st){ st=norm(st); const S=st, members=()=>sortedMembers(S), foodW=m=>foodW_(S,m), lodgeW=m=>lodgeW_(S,m), itemW=(i,c)=>itemW_(S,i,c), fv=o=>fv_(S,o), isTW=o=>isTW_(S,o), KON=()=>kon_(S);
  const ms=members(); const ids=new Set(ms.map(m=>m.id));
  const FW={},LW={},paid={},food={},lodge={},rooms={}; const paidF={},paidL={}; ms.forEach(m=>{FW[m.id]=foodW(m);LW[m.id]=lodgeW(m);paid[m.id]=0;paidF[m.id]=0;paidL[m.id]=0;food[m.id]=0;lodge[m.id]=0;rooms[m.id]=[]});
  const totFW=ms.reduce((a,m)=>a+FW[m.id],0);
  const kon=KON(), kh=kon?S.kh:''; let poolIn=0, poolUsed=0; const paidK={}; ms.forEach(m=>paidK[m.id]=0);
  if(kon) Object.entries(S.kc||{}).forEach(([id,f])=>{ if(!ids.has(id)) return; const v=evalFee(f); if(!v.ok||!v.v) return; paid[id]+=v.v; paidK[id]+=v.v; poolIn+=v.v });
  // food
  const catById={}; S.cats.forEach(c=>catById[c.id]=c);
  let planned=0, plannedN=0, foodPool=0, excluded=0, bad=0, orphan=0, allPool=0, foodUn=0, ownUnN=0; const catTot={}, catAll={}, catOwnW={}, catInfo={}, foodDet={}; ms.forEach(m=>foodDet[m.id]=[]);
  const addF=(id,amt,label)=>{ if(!(id in food)) return; food[id]+=amt; const d=foodDet[id].find(x=>x.n===label); if(d) d.amt+=amt; else foodDet[id].push({n:label,amt}) };
  S.items.forEach(i=>{ const c=catById[i.c]; if(!c) return; const r=fv(i); if(!r.ok){bad++;return}
    if(i.p&&(ids.has(i.p)||(i.p==='__pool'&&kon))){ if(i.p==='__pool') poolUsed+=r.v; else { paid[i.p]+=r.v; paidF[i.p]+=r.v } foodPool+=r.v; catAll[i.c]=(catAll[i.c]||0)+r.v;
      const iw=itemW(i,c); if(iw){ const tw=iw.reduce((a,id)=>a+FW[id],0)||iw.length; iw.forEach(id=>addF(id,r.v*(tw===iw.length&&!iw.some(x=>FW[x])?1:FW[id])/tw,i.n||c.name||'餐費')); catOwnW[i.c]=(catOwnW[i.c]||0)+r.v; return }
      catTot[i.c]=(catTot[i.c]||0)+r.v;
      if((c.s||'all')==='own'){ if(i.who&&ids.has(i.who)) addF(i.who,r.v,c.name||'餐費'); else if(r.v){ foodUn+=r.v; ownUnN++ } } }
    else { if(i.p==='__free') excluded+=r.v; else if(!i.p){ planned+=r.v; plannedN++ } else orphan++; } });
  S.cats.forEach(c=>{ const tot=catTot[c.id]||0, s=c.s||'all', label=c.name||'餐費';
    if(s==='own'){ catInfo[c.id]={s,tot:catAll[c.id]||0}; return }
    const occ=s==='all'?ms.map(m=>m.id):(c.m||[]).filter(id=>ids.has(id));
    const sm=s==='all'?'head':(c.sm||'head');
    const share={}; let assigned=0, sw=0;
    if(!occ.length){}
    else if(occ.length===1){ share[occ[0]]=tot; assigned=tot }
    else if(sm==='custom'){ const XA=c.xa||{}; occ.forEach(id=>{const v=evalFee(XA[id]); share[id]=v.ok?v.v:0; assigned+=share[id]}) }
    else { sw=occ.reduce((a,id)=>a+(sm==='head'?FW[id]:1),0); const useEq=!sw; if(useEq) sw=occ.length; occ.forEach(id=>{share[id]=tot*((sm==='head'&&!useEq)?FW[id]:1)/sw; assigned+=share[id]}) }
    const diff=tot-assigned; if(Math.abs(diff)>=0.5) foodUn+=diff;
    if(s==='all') allPool+=tot;
    occ.forEach(id=>{ if(share[id]) addF(id,share[id],label) });
    catInfo[c.id]={s,sm,occ:occ.length,sw,per:sw?tot/sw:0,tot:catAll[c.id]||0,splitTot:tot,iw:catOwnW[c.id]||0,share,assigned,diff};
  });
  // lodging
  const gIds=new Set(S.nights.map(g=>g.id)); const gName={}; S.nights.forEach(g=>gName[g.id]=g.name);
  let lodgeTotal=0, unassigned=0, unpaid=0, unpaidAmt=0; const nightTot={}, roomInfo={}; const inRoom=new Set();
  S.rooms.forEach(r=>{ if(!gIds.has(r.g)) return; const fr=evalFee(r.f); if(!fr.ok){bad++;return} const cost=fr.v;
    const occ=(r.m||[]).filter(id=>ids.has(id)); occ.forEach(id=>inRoom.add(id));
    const mode=r.s||'head', X=r.x||{};
    const hw=id=>(X[id]===undefined||X[id]===null||X[id]==='')?LW[id]:num(X[id]);
    const sw=occ.reduce((a,id)=>a+(mode==='head'?hw(id):1),0);
    nightTot[r.g]=(nightTot[r.g]||0)+cost; lodgeTotal+=cost;
    const share={}; let assigned=0;
    if(occ.length===1){ share[occ[0]]=cost; assigned=cost }
    else if(mode==='custom'){ const XA=r.xa||{}; occ.forEach(id=>{const v=evalFee(XA[id]); share[id]=v.ok?v.v:0; assigned+=share[id]}) }
    else if(sw) occ.forEach(id=>{share[id]=cost*(mode==='head'?hw(id):1)/sw; assigned+=share[id]});
    const diff=cost-assigned;
    roomInfo[r.id]={occ:occ.length,sw,per:sw?cost/sw:0,cost,mode,share,assigned,diff,hasFee:String(r.f??'').trim()!==''};
    if(cost>0&&!occ.length) unassigned+=cost;
    else if(Math.abs(diff)>=0.5) unassigned+=diff;
    occ.forEach(id=>{const amt=share[id]||0; lodge[id]+=amt; rooms[id].push({n:(gName[r.g]?gName[r.g]+'・':'')+(r.n||'房間'),amt})});
  });
  const payBy={押金:0,尾款:0,全額:0,其他:0}; let lodgePaid=0, payNoPayer=0;
  S.pays.forEach(x=>{const v=fv(x); if(!v.ok){bad++;return} if(x.p&&(ids.has(x.p)||(x.p==='__pool'&&kon))){ if(x.p==='__pool') poolUsed+=v.v; else {paid[x.p]+=v.v; paidL[x.p]+=v.v} lodgePaid+=v.v; payBy[x.t in payBy?x.t:'其他']+=v.v} else if(v.v) payNoPayer+=v.v});
  const rows=ms.map(m=>({m,foodDet:foodDet[m.id],fw:FW[m.id],lw:LW[m.id],food:food[m.id],lodge:lodge[m.id],rooms:rooms[m.id],pd:paid[m.id],pdF:paidF[m.id],pdL:paidL[m.id],pdK:paidK[m.id],kh:m.id===kh,bal:food[m.id]+lodge[m.id]-paid[m.id]+(m.id===kh?poolIn-poolUsed:0)}));
  const notInRoom=S.rooms.length?ms.filter(m=>LW[m.id]>0&&!inRoom.has(m.id)).map(m=>m.n||'(未命名)'):[];
  const cnt={}; ms.forEach(m=>{if(m.n) cnt[m.n]=(cnt[m.n]||0)+1}); const dupes=Object.keys(cnt).filter(n=>cnt[n]>1);
  return {rows,planned,plannedN,foodPool,allPool,foodUn,ownUnN,catInfo,totFW,lodgeTotal,excluded,bad,orphan,catTot:catAll,nightTot,roomInfo,unassigned,payBy,lodgePaid,payNoPayer,notInRoom,dupes,kon,kh,poolIn,poolUsed,twNoRate:[...S.items,...S.pays].some(o=>isTW(o)&&num(o.f)&&fv(o).norate)};
}
const TRC={k:'',v:[]};
function transfers(st,rows,opt){ st=norm(st); const S=st; opt=opt||{}; const cs=opt.cs||'', CS=()=>cs, fmt=opt.fmt||fmt_, xMode=()=>'hub', transfersMin=transfersMin_;
  const D=S.done||{};
  if(xMode()==='min') return transfersMin(rows).map(x=>({...x,done:x.done}));
  // 每人只轉一次：欠錢的人直接轉給先墊錢的人；萬一某人收到的比該拿的多，再由他把多的（通常很少）轉給下一位
  const nm=r=>r.m.n||'(未命名)'; const base={}; rows.forEach(r=>{ base[nm(r)]=Math.round(r.bal) });
  const chain=bal=>{ const deb=[],cre=[]; Object.keys(bal).forEach(n=>{ const v=Math.round(bal[n]); if(v>=1) deb.push({n,v}); else if(v<=-1) cre.push({n,v:-v}) });
    if(!deb.length||!cre.length) return []; const by=(x,y)=>y.v-x.v||x.n.localeCompare(y.n); deb.sort(by); cre.sort(by);
    // 給定「每個欠錢的人轉給誰」→ 收太多的人把多的往下傳（多的人排前面），算出要轉手幾次、轉手多少
    const build=asg=>{ const got=cre.map(()=>0); asg.forEach((c,i)=>{ got[c]+=deb[i].v }); const sur=cre.map((c,j)=>({j,s:got[j]-c.v})).filter(x=>Math.abs(x.s)>=1).sort((x,y)=>((y.s>0)-(x.s>0))||(x.s>0?y.s-x.s:x.s-y.s)||x.j-y.j);
      const out=deb.map((d,i)=>({from:d.n,to:cre[asg[i]].n,v:d.v})); let run=0, fw=0, nf=0;
      for(let k=0;k<sur.length-1;k++){ run+=sur[k].s; if(run>=1){ out.push({from:cre[sur[k].j].n,to:cre[sur[k+1].j].n,v:run}); fw+=run; nf++ } else if(run<=-1) return null }
      return {out,cost:nf*1e7+fw*10+out.length} };
    let best=null; const n=deb.length, m=cre.length;
    if(Math.pow(m,n)<=30000){ const asg=new Array(n).fill(0);
      const rec=i=>{ if(i===n){ const r=build(asg); if(r&&(!best||r.cost<best.cost)) best=r; return } for(let c=0;c<m;c++){ asg[i]=c; rec(i+1) } }; rec(0) }
    else { // 人太多：照順序把每個人分給還差最多的先墊錢的人
      const need=cre.map(c=>c.v), asg=deb.map(d=>{ let k=0; need.forEach((v,j)=>{ if(v>need[k]) k=j }); need[k]-=d.v; return k }); best=build(asg) }
    return best?best.out.sort((x,y)=>y.v-x.v):[] };
  // 先照原本的計畫走（已勾的轉帳若在計畫裡，計畫不變，其他人要轉給誰也不會跳來跳去）；計畫外的已轉帳當作已付款重新計算
  const dk=Object.keys(D).filter(k=>+D[k]).sort(); let legacy=dk, plan=[], full=true;
  const planFor=L=>{ const bal={...base}; L.forEach(k=>{ const [f,t]=k.split('>'), v=+D[k]||0; if(f in bal) bal[f]-=v; if(t in bal) bal[t]+=v }); return chain(bal) };
  // 找最少的「計畫外已轉帳」，讓其餘已勾的轉帳都還在計畫裡 → 勾了以後其他人的轉帳對象不會變
  const ck=JSON.stringify([base,D]); if(TRC.k===ck) return TRC.v.map(x=>({...x}));
  const t0=performance.now();
  if(dk.length<=8){ const subs=[]; for(let b=0;b<(1<<dk.length);b++) subs.push(b); subs.sort((x,y)=>{ const c=v=>v.toString(2).replace(/0/g,'').length; return c(x)-c(y)||x-y });
    for(const bm of subs){ const L=dk.filter((k,i)=>bm>>i&1), p=planFor(L), keys=new Map(p.map(x=>[x.from+'>'+x.to,x.v])); if(dk.every((k,i)=>(bm>>i&1)||(keys.has(k)&&(+D[k]||0)<=keys.get(k)+0.5))){ legacy=L; plan=p; full=false; break } if(performance.now()-t0>250) break } }
  if(full) plan=planFor(dk);
  const pend=[], done=[];
  plan.forEach(x=>{ const k=x.from+'>'+x.to, paid=full||legacy.includes(k)?0:(+D[k]||0); if(paid>=x.v-0.5) done.push({...x,v:paid,done:true}); else { if(paid>0) done.push({...x,v:paid,done:true}); pend.push({...x,v:x.v-paid,done:false}) } });
  legacy.forEach(k=>{ const [f,t]=k.split('>'), v=+D[k]||0; if(v&&((f in base)||(t in base))) done.push({from:f,to:t,v,done:true,lg:1}) });
  { const outD={},inD={}; done.forEach(x=>{ (outD[x.from]=outD[x.from]||[]).push(x); if(x.lg) (inD[x.to]=inD[x.to]||[]).push(x) });
    pend.forEach(x=>{ const same=(outD[x.from]||[]).find(y=>y.to===x.to);
      const sum=a=>(a||[]).reduce((t,y)=>t+y.v,0);
      const of=sum(outD[x.from]), ot=sum(outD[x.to]);
      if(of&&base[x.from]>0&&of<base[x.from]-0.5) x.note=`之前已轉 ${CS()}${fmt(same?same.v:of)}，補差額 ${CS()}${fmt(x.v)}`;
      else if(ot&&base[x.to]>0&&ot>base[x.to]+0.5) x.note=`${x.to} 之前已轉 ${CS()}${fmt(ot)}，多轉的 ${CS()}${fmt(ot-base[x.to])} 退回`; }); }
  const res=[...pend,...done]; TRC.k=ck; TRC.v=res.map(x=>({...x})); return res }
function transfersMin_(rows){
  const d=rows.map(r=>({n:r.m.n||'(未命名)',v:Math.round(r.bal)})).filter(x=>x.v!==0);
  const pay=d.filter(x=>x.v>0).sort((a,b)=>b.v-a.v), get=d.filter(x=>x.v<0).map(x=>({n:x.n,v:-x.v})).sort((a,b)=>b.v-a.v);
  const out=[]; let i=0,j=0;
  while(i<pay.length&&j<get.length){const t=Math.min(pay[i].v,get[j].v); if(t>0) out.push({from:pay[i].n,to:get[j].n,v:t}); pay[i].v-=t; get[j].v-=t; if(pay[i].v===0)i++; if(get[j].v===0)j++;}
  return out }
// 給旅遊小幫手的簡單版：每人應攤／已付／結餘＋轉帳建議（轉帳用名字，跟分帳小幫手的 done 勾選 key「A>B」一樣）
function summary(st,opt){ st=norm(st); const C=calc(st); const T=transfers(st,C.rows,opt);
  const ids={}; C.rows.forEach(r=>{ ids[r.m.n||'(未命名)']=r.m.id });
  return { rows:C.rows.map(r=>({id:r.m.id,n:r.m.n||'',food:r.food,lodge:r.lodge,owe:r.food+r.lodge,paid:r.pd,bal:r.bal,kh:r.kh})),
    transfers:T.map(x=>Object.assign({},x,{fromId:ids[x.from]||'',toId:ids[x.to]||'',key:x.from+'>'+x.to})),
    tot:{food:C.foodPool,lodge:C.lodgeTotal,all:C.foodPool+C.lodgeTotal,planned:C.planned,poolIn:C.poolIn,poolUsed:C.poolUsed}, full:C } }
root.SplitCore={ver:1,evalFee,num,norm,calc,transfers,summary,fv:fv_,isTW:isTW_,cyOf,toTW,foodW:foodW_,lodgeW:lodgeW_,itemW:itemW_,members:sortedMembers};
})(typeof window!=='undefined'?window:globalThis);
