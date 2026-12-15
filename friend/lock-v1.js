/* lock-v1.js — 私密行程密碼上鎖（旅遊小幫手＋分帳小幫手共用）
   window.TLock.seal(obj, pw) → Promise<{v:1,s,i,c}>   (PBKDF2-SHA256 150000 → AES-GCM 256, base64)
   window.TLock.open(lk, pw)  → Promise<obj>           (密碼錯會 reject Error('badpw'))
   window.TLock.ok()          → 這台瀏覽器能不能用（需要 https 或 localhost）
   不要改動 v1 的格式；要改請做 lock-v2.js。 */
(function(){
  const te=new TextEncoder(),td=new TextDecoder(),IT=150000;
  const b64=u=>{let s='';const a=new Uint8Array(u);for(let i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s);};
  const unb=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const KC=new Map();
  async function key(pw,salt){
    const k=pw+'|'+b64(salt);if(KC.has(k))return KC.get(k);
    const base=await crypto.subtle.importKey('raw',te.encode(String(pw).normalize('NFC')),'PBKDF2',false,['deriveKey']);
    const out=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:IT,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    KC.set(k,out);return out;
  }
  async function seal(obj,pw){
    const s=crypto.getRandomValues(new Uint8Array(16)),i=crypto.getRandomValues(new Uint8Array(12));
    const c=await crypto.subtle.encrypt({name:'AES-GCM',iv:i},await key(pw,s),te.encode(JSON.stringify(obj)));
    return {v:1,s:b64(s),i:b64(i),c:b64(c)};
  }
  async function open(lk,pw){
    if(!lk||lk.v!==1)throw new Error('badfmt');
    try{const p=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb(lk.i)},await key(pw,unb(lk.s)),unb(lk.c));return JSON.parse(td.decode(p));}
    catch(e){throw new Error('badpw');}
  }
  const ok=()=>!!(window.crypto&&crypto.subtle&&window.isSecureContext!==false);
  window.TLock={seal,open,ok,v:1};
})();
