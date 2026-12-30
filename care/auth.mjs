// RFC 6238, 30-second authenticator app codes. Only the enrolled user receives the setup seed.
const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const random=()=>crypto.randomUUID()
export function seed(){
 let out=''
 for(const b of crypto.getRandomValues(new Uint8Array(32))) out+=abc[b%32]
 return out
}
export async function code(key,step){
 const bits=Array.from(key,c=>abc.indexOf(c).toString(2).padStart(5,'0')).join('')
 const bytes=new Uint8Array(bits.match(/.{8}/g).map(v=>parseInt(v,2)))
 const k=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-1'},false,['sign'])
 const c=new ArrayBuffer(8)
 new DataView(c).setBigUint64(0,BigInt(step))
 const mac=await crypto.subtle.sign('HMAC',k,c), view=new DataView(mac)
 return String((view.getUint32(view.getUint8(19)&15)&2147483647)%1000000).padStart(6,'0')
}
const bytes=s=>new TextEncoder().encode(s)
const hex=d=>Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('')
export async function hash(s){return hex(await crypto.subtle.digest('SHA-256',bytes(s)))}
export async function verify(key,raw,stamp,signature){
 if(!key||!/^\d{10}$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300||!/^[0-9a-f]{64}$/.test(signature))return false
 const signer=await crypto.subtle.importKey('raw',bytes(key),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 return crypto.subtle.verify('HMAC',signer,Uint8Array.from(signature.match(/../g),v=>parseInt(v,16)),bytes(stamp+'.'+raw))
}
