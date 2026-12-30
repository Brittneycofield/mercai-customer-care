import {analyze} from './engine.mjs'
import {listProviders,lookup,sendReply} from './providers.mjs'
import {random,seed,code,hash,verify} from './auth.mjs'
import {home,market,priorities,statuses,state,defaults} from './model.mjs'
const text=(s,max=200)=>typeof s==='string'?s.trim().slice(0,max):''
const fail=(ok,msg='Access denied.',status=403)=>{if(!ok)throw Object.assign(Error(msg),{status})}
const valid=(ok,msg='Check the submitted fields.')=>fail(ok,msg,400)
const out=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...headers}})
const unpack=r=>r&&({...JSON.parse(r.body),id:r.uid,owner:r.owner,status:r.status,rev:r.rev,updated:r.updated})
const project=({id,subject,status,order,created,updated,rating,messages,rev})=>({id,subject,status,order,created,updated,rating,messages:messages.filter(m=>m.kind!=='note'),rev})
const safeOrder=r=>{let d=JSON.parse(r.data);return {id:r.id,number:r.id.slice(0,8),created:r.created,status:r.status,tracking:text(d.tracking,400),carrier:text(d.carrier),items:(d.lines||[]).map(l=>l.title).join(', ').slice(0,600)}}
const redact=s=>s.replace(/(?:\d[ .-]*){13,19}/g,'[private number]').replace(/\b(?:cvv|cvc|otp|pin|password|passcode|verification code)\s*(?:(?:is|es|est)\s+|[:=]\s*|(?=\d))\S+/gi,'[private]')
const emailOK=s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
const newId=()=>'MC-'+random().replaceAll('-','').slice(0,10).toUpperCase()
export async function serve(req,env,user){
 try{return await handle(req,env,user)}
 catch(e){
  if(!Number.isInteger(e.status))console.error('care_error',e.name,req.method)
  return out({error:e.status?e.message:'Unable to complete this action. Please refresh and try again.'},e.status||503)
 }
}
async function handle(req,env,user){
 const url=new URL(req.url),q=url.searchParams,tenant=q.get('tenant')||home,now=Date.now()
 valid(/^[a-z0-9-]{2,50}$/.test(tenant),'Unknown workspace.')
 const db=env.DB,sql=(s,...args)=>args.length?db.prepare(s).bind(...args):db.prepare(s)
 const get=async(kind,id)=>unpack(await sql('select * from care where tenant=? and kind=? and uid=?',tenant,kind,id).first())
 const list=async(kind,filter='',args=[],limit=300)=>(await sql('select * from care where tenant=? and kind=? '+filter+' order by updated desc limit ?',tenant,kind,...args,limit).all()).results.map(unpack)
 const insert=(kind,id,owner,status,data,scope=tenant)=>sql('insert into care(tenant,kind,uid,owner,status,body,updated) values(?,?,?,?,?,?,?)',scope,kind,id,owner,status,JSON.stringify(data),now)
 const upsert=(kind,id,owner,status,data)=>sql('insert into care(tenant,kind,uid,owner,status,body,updated) values(?,?,?,?,?,?,?) on conflict(tenant,kind,uid) do update set status=excluded.status,body=excluded.body,owner=excluded.owner,rev=care.rev+1,updated=excluded.updated',tenant,kind,id,owner,status,JSON.stringify(data),now)
 const email=(user?.email||'').toLowerCase()
 let uid=user?.userId||'',name=text(user?.displayName||email,80)
 const root=!!uid&&!!email&&email===String(env.MARKET_OWNER||'').toLowerCase()
 const space=tenant===home?{name:market,id:home}:await get('tenant',tenant)
 fail(space,'Workspace not found.',404)
 const info={name:space.name,id:tenant}
 let config={}
 try{config=JSON.parse(env.CARE_PROVIDERS||'{}')[tenant]||{}}catch{console.error('care_provider_settings_invalid')}
 const log=(event,ref)=>insert('audit',random(),uid||'gateway','Recorded',{event,ref,actor:name||'Channel gateway'})
 const hook=req.method==='POST'&&q.has('inbound')
 if(hook){
  fail(config.INBOUND_SECRET&&Number(req.headers.get('content-length')||0)<50000);const raw=await req.text();valid(raw.length<12000)
  fail(await verify(config.INBOUND_SECRET,raw,req.headers.get('x-care-timestamp')||'',req.headers.get('x-care-signature')||''))
  const b=JSON.parse(raw),channel=text(b.channel),recipient=text(b.recipient),event=text(b.event)
  valid(['Email','SMS','Instagram','Messenger','WhatsApp','Phone'].includes(channel)&&recipient&&event&&text(b.text))
  const eid=await hash(channel+':'+event),owner='external:'+await hash(channel+':'+recipient)
  if(await get('event',eid))return out({duplicate:true})
  const prior=b.ticket?await get('ticket',text(b.ticket)):null
  if(prior)fail(prior.owner===owner)
  const id=prior?.id||newId(),msg=text(b.text,3200),analysis=analyze({text:msg})
  const obj={...prior,subject:prior?.subject||redact(text(b.subject,140))||analysis.intent,channel,recipient,consent:b.consent===true,name:text(b.name,80)||channel+' customer',created:prior?.created||now,analysis,priority:analysis.priority,order:'',messages:[...(prior?.messages||[]),{kind:'customer',text:redact(msg),name:text(b.name,80)||'Customer',at:now}]}
  valid(obj.messages.length<=150)
  const stmt=prior?sql('update care set body=?,updated=?,status=?,rev=rev+1 where tenant=? and kind=? and uid=? and rev=?',JSON.stringify(obj),now,'Open',tenant,'ticket',id,prior.rev):insert('ticket',id,owner,'Open',obj)
  // Fail the transaction if a concurrent write has changed the expected revision.
  await db.batch([stmt,sql("insert into care(tenant,kind,uid,owner,status,body,updated) values(?,'event',case when changes()=1 then ? else null end,?,'Accepted','{}',?)",tenant,eid,owner,now),log('Received '+channel,id)])
  return out({id})
 }
 if(uid&&!root)fail(!(await sql("select 1 from records where id=? and status='Blocked'",'user:'+uid).first()))
 const member=uid?await get('member',email):null
 const role=root?'Owner':member&&['Supervisor','Agent'].includes(member.status)?member.status:'Customer'
 const staff=role!=='Customer',manager=root||role==='Supervisor'
 const me=uid?{name,email,role}:null
 const articles=(await list('article',"and status='Published'")).map(({title,body,id})=>({title,body,id})).concat(tenant===home?defaults:[])
 // Guest access is restricted to explicitly submitted support messages from this
 // browser. It never supplies a marketplace identity, an order grant or a staff role.
 const guest=!uid
 let guestToken='',guestHeader={}
 const guestLife=30*86400000
 if(guest){
  const token=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith('__Host-care_guest='))?.split('=')[1]||''
  const stamp=Number(token.split('.')[0])
  if(/^\d{13}\.[a-f0-9]{64}$/.test(token)&&stamp<=now&&stamp>now-guestLife){
   guestToken=token
   uid='care-guest:'+await hash(tenant+':'+token)
  }
  if(req.method==='GET'){
   fail(!q.has('file')||!!uid,'File unavailable.',401)
   if(!uid||q.get('mode')==='desk')return out({me,tenant:info,orders:[],tickets:[],articles})
  }
 }
 let b={},file
 if(req.method==='POST'){
  fail(req.headers.get('origin')===url.origin,'Open Customer Care on this site to continue.')
  valid(Number(req.headers.get('content-length')||0)<4600000,'File is too large.')
  const mime=req.headers.get('content-type')||''
  if(guest)fail(mime.startsWith('application/json')&&!q.has('file')&&q.get('mode')!=='desk','Guest requests only support text messages.')
  if(mime.startsWith('multipart/form-data')){
   const form=await req.formData();file=form.get('file');b=JSON.parse(String(form.get('data')))
  }else{valid(mime.startsWith('application/json'));const body=await req.text();valid(body.length<=30000);b=JSON.parse(body)}
  valid(b&&typeof b==='object'&&JSON.stringify(b).length<=30000)
  if(guest){
   fail(['create','message','solved','rate'].includes(b.action)&&!b.order&&!b.file&&!b.note,'Only guest support messages are available.')
   if(b.action==='create'){
    fail(b.human===true&&text(b.subject)&&text(b.text),'Use the guest request form.',401)
    // Also limit new conversations per network when a trusted edge address is present.
    const address=req.headers.get('cf-connecting-ip')
    if(address){
     const bucket=await hash(tenant+':'+Math.floor(now/600000)+':'+address)
     const rate=await sql("insert into care(tenant,kind,uid,owner,status,body,updated) values(?,'intake',?,'','Rate','1',?) on conflict(tenant,kind,uid) do update set body=cast(body as integer)+1 where cast(body as integer)<20",tenant,bucket,now).run()
     fail(rate.meta.changes===1,'Too many requests. Please try again later.',429)
     await sql("delete from care where rowid in (select rowid from care where tenant=? and kind='intake' and updated<? limit 30)",tenant,now-600000).run()
    }
    if(!guestToken){
     guestToken=now+'.'+(random()+random()).replaceAll('-','')
     uid='care-guest:'+await hash(tenant+':'+guestToken)
     guestHeader={'Set-Cookie':'__Host-care_guest='+guestToken+'; Max-Age=2592000; Path=/; HttpOnly; Secure; SameSite=Lax'}
    }
   }
   fail(uid,'Open My requests in the original browser.',401)
  }
  const recent=await sql("select count(*) as n from care where tenant=? and kind='audit' and owner=? and updated>?",tenant,uid,now-60000).first()
  fail(recent.n<(staff?100:24),'Too many updates. Try again in a minute.',429)
 }
 if(guest)name='Guest '+uid.slice(-6).toUpperCase()
 const a=b.action,desk=q.get('mode')==='desk'
 const factor=staff?await get('factor',uid):null,enabled=factor?.status==='On'
 const cookieName='__Host-care_mfa_'+tenant+'='
 const cookie=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName))?.split('=')[1]||''
 const unlocked=!enabled||factor.until>now&&factor.digest===await hash(cookie)
 if(staff&&a==='factor'){
  fail(unlocked&&!enabled)
  const key=seed();await db.batch([upsert('factor',uid,uid,'Setup',{key}),log('Authenticator setup',role)])
  return out({key})
 }
 if(staff&&a==='unlock'){
  valid(factor&&/^\d{6}$/.test(b.code),'Enter the six-digit code.')
  const step=Math.floor(now/30000)
  await log('Authenticator challenge',role).run()
  fail((await sql("select count(*) n from care where tenant=? and kind='audit' and owner=? and updated>? and json_extract(body,'$.event')='Authenticator challenge'",tenant,uid,now-300000).first()).n<=8,'Try again in five minutes.',429)
  const ok=(await Promise.all([step-1,step,step+1].map(async n=>n>(factor.step||0)&&await code(factor.key,n)===b.code?n:0))).find(v=>v)
  fail(ok,'Code expired or incorrect. Wait for the next code.')
  const token=random(),digest=await hash(token)
  const r=await sql("update care set status='On',body=?,rev=rev+1 where tenant=? and kind='factor' and uid=? and rev=?",JSON.stringify({key:factor.key,step:ok,until:now+8*3600000,digest}),tenant,uid,factor.rev).run()
  fail(r.meta.changes===1)
  return out({ok:true},200,{'Set-Cookie':cookieName+token+'; Path=/; Max-Age=28800; HttpOnly; Secure; SameSite=Strict'})
 }
 if(!unlocked&&desk&&req.method==='GET'&&!q.has('file'))return out({locked:true,me,tenant:info})
 if(desk||q.has('file')||req.method==='POST')fail(unlocked,'Unlock your workspace to continue.')
 const elevated=staff&&desk
 const orderById=async(id,owner)=>{
  if(guest||!id||tenant!==home)return null
  const r=await sql("select * from records where kind='order' and id=? and owner=?",id,owner).first()
  return r?safeOrder(r):null
 }
 const ticket=async id=>{const t=await get('ticket',text(id));fail(t&&(!t.recovery||root&&elevated)&&(elevated||t.owner===uid),'Request not found.',404);return t}
 if(req.method==='GET'){
  if(q.has('file')){
   const f=await get('file',q.get('file'));fail(f)
   const t=await get('ticket',f.ticket);fail(t&&(staff||t.owner===uid)&&t.messages.some(m=>m.file?.id===f.id&&(staff||m.kind!=='note')))
   const obj=await env.BUCKET.get('care/'+tenant+'/'+f.id);fail(obj,'File not found.',404)
   return new Response(obj.body,{headers:{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name),'Content-Type':'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
  }
  const tickets=await list('ticket',elevated?'':'and owner=?',elevated?[]:[uid],500)
  const orders=!guest&&tenant===home&&!elevated?(await sql("select * from records where kind='order' and owner=? order by created desc limit 200",uid).all()).results.map(safeOrder):[]
  for(const t of tickets){
   if(t.followup&&t.followup<=now&&t.status==='Waiting'&&t.channel==='Live chat'){
    const reminders={en:'Do you still need help? Reply here for support, or mark this request as solved.',es:'¿Aún necesitas ayuda? Responde aquí o marca esta solicitud como resuelta.',fr:'Avez-vous encore besoin d’aide ? Répondez ici ou indiquez que la demande est résolue.'}
    t.messages.push({kind:'bot',name:'MercAI',text:reminders[t.analysis.lang]||reminders.en,at:t.followup})
   }
  }
  const data={me,tenant:info,articles,orders,tickets:tickets.filter(t=>!t.recovery||root&&elevated).map(t=>{t.status=state(t,now);if(!elevated)return project(t);delete t.recipient;return t})}
  if(elevated){
   const [members,events,chat,drafts,ledger,teams,backups,legacy]=await Promise.all([
    list('member'),manager?list('audit','',[],120):[],list('chat','',[],80),list('article',"and status='Draft'"),root?list('ledger'):[],
    root?(await sql("select tenant as id,json_extract(body,'$.name') as name from care where kind='tenant' order by updated desc limit 100").all()).results:[],
    root?list('snapshot','',[],20):[],manager&&tenant===home?(await sql("select * from records where kind in ('ticket','dispute') order by created desc limit 200").all()).results.map(r=>{const d=JSON.parse(r.data);return {id:r.id,name:d.email||'Marketplace customer',text:d.message||d.reason,answer:d.answer,order:d.order,status:r.status,kind:r.kind,created:r.created}}):[]
   ])
   if(root&&tenant===home)data.retention=await sql("select count(*) as base,coalesce(sum(returned),0) as kept from (select owner,max(case when created>=? then 1 else 0 end) as returned from records where kind='order' and status in ('Paid','Shipped','Delivered','Completed') and created>=? group by owner having min(created)<?)",now-2592000000,now-5184000000,now-2592000000).first()
   Object.assign(data,{members,events,chat,drafts,ledger,legacy,backups,teams:[{id:home,name:market},...teams],factor:!!enabled,providers:listProviders(config),inbound:!!config.INBOUND_SECRET,health:{db:true,files:!!env.BUCKET,latency:Date.now()-now},rules:(await get('rules','active'))||{}})
  }
  return out(data)
 }
 const id=text(b.id),msg=text(b.text,3200)
 async function attach(ticketId){
  if(!file)return
  valid(file.size>0&&file.size<=4194304,'Choose a file up to 4 MB.')
  const buf=await file.arrayBuffer(),sig=Array.from(new Uint8Array(buf.slice(0,12)),n=>n.toString(16).padStart(2,'0')).join('')
  valid(/^(ffd8ff|89504e470d0a1a0a|255044462d|52494646........57454250)/.test(sig),'Choose an image or PDF.')
  const ref={id:random(),name:text(file.name,100)||'Attachment'}
  await env.BUCKET.put('care/'+tenant+'/'+ref.id,buf)
  await insert('file',ref.id,uid,'Private',{name:ref.name,ticket:ticketId}).run()
  return ref
 }
 const edit=async(t,update,event)=>{
  const updated={...t,...update}
  valid(updated.messages.length<=150&&JSON.stringify(updated).length<450000,'This conversation is full. Open a follow-up request.')
  if(b.rev!=null)fail(b.rev===t.rev,'This ticket changed. Refresh before trying again.',409)
  const r=await db.batch([sql("update care set body=?,status=?,updated=?,rev=rev+1 where tenant=? and kind='ticket' and uid=? and rev=?",JSON.stringify(updated),updated.status,now,tenant,t.id,t.rev),sql("insert into care(tenant,kind,uid,owner,status,body,updated) select ?,'audit',?,?,'Recorded',?,? where changes()=1",tenant,random(),uid,JSON.stringify({event,ref:t.id,actor:name}),now)])
  fail(r[0].meta.changes===1,'Ticket changed. Refresh and try again.',409)
 }
 if(a==='create'||a==='message'&&!elevated){
  valid(msg||file,'Enter your message.')
  const existing=a==='message'?await ticket(id):null
  const order=existing?existing.order:text(b.order),linked=await orderById(order,uid)
  if(order)fail(linked,'Choose one of your own orders.',400)
  const analysis=analyze({text:msg,lang:b.lang,order:linked,articles,history:existing?.messages.filter(m=>m.kind!=='note')||[]})
  const human=!!(b.human||analysis.escalate||existing?.human||existing?.firstReply)
  const status=human?'Escalated':'Open'
  const prior=existing?null:(await list('ticket',"and owner=? and status!='Resolved'",[uid],30)).find(t=>t.order===order&&t.analysis.intent===analysis.intent)
  if(prior&&prior.messages[0]?.text===msg&&!file&&now-prior.created<60000)return out({id:prior.id,duplicate:true})
  const key=existing?.id||newId()
  const messages=[...existing?.messages||[],{kind:'customer',name,text:redact(msg),at:now,file:await attach(key)}]
  if(!existing?.firstReply)messages.push({kind:'bot',name:'MercAI',text:analysis.reply,at:now+1})
  if(existing)await edit(existing,{messages,analysis,human,status,followup:0,rating:null,reopened:existing.reopened||existing.status==='Resolved'},'Customer reply')
  else{
   const agents=(await list('member')).filter(m=>['Agent','Supervisor'].includes(m.status)&&m.available)
   const assignee=agents.length?agents[now%agents.length].id:''
   const obj={name,email,guest,subject:redact(text(b.subject,140))||analysis.intent,priority:analysis.priority,channel:'Live chat',order,created:now,analysis,messages,human,assignee,duplicate:prior?.id}
   await db.batch([insert('ticket',key,uid,status,obj),log('New request',key)])
  }
  return out({id:key},200,guestHeader)
 }
 if(a==='rate'||a==='solved'){
  const t=await ticket(id);fail(t.owner===uid)
  if(a==='rate')valid(t.status==='Resolved'&&Number.isInteger(b.rating)&&b.rating>=1&&b.rating<=5)
  await edit(t,a==='rate'?{rating:b.rating}:{status:'Resolved',closed:now,byBot:!t.firstReply},a==='rate'?'Rated':'Closed by customer')
  return out({id})
 }
 fail(elevated)

 if(a==='message'){
  const t=await ticket(id);valid(msg||file)
  let sent=null
  if(t.recipient&&!b.note){
   valid(msg===redact(msg),'Remove sensitive details from your message.')
   fail(t.consent&&b.confirm===true&&msg&&!file,'This channel requires a verified opt-in and confirmed text reply.')
   fail(!['WhatsApp','Instagram','Messenger'].includes(t.channel)||now-(t.messages.filter(m=>m.kind==='customer').at(-1)?.at||0)<86400000,'The reply window has expired.')
   fail(t.rev===b.rev,'Refresh this conversation before sending.',409)
   const key=await hash(t.id+':'+t.rev)
   fail(!await get('outbound',key),'A send was already attempted for this revision. Check delivery before retrying.',409)
   await insert('outbound',key,uid,'Pending',{ticket:id}).run()
   try{sent=await sendReply(config,t.channel,t.recipient,msg)}catch{await log('Delivery unconfirmed',id).run();return out({error:'Delivery unconfirmed. Check the provider before trying again.'},502)}
   await upsert('outbound',key,uid,'Accepted',{ticket:id,ref:sent.id}).run()
  }
  const m={name,text:redact(msg),kind:b.note?'note':'agent',at:now,file:await attach(id)}
  await edit(t,{messages:[...t.messages,m],...(b.note?{}:{firstReply:t.firstReply||now,status:'Waiting',followup:now+48*3600000,assignee:t.assignee||email,human:true})},b.note?'Internal note':'Staff reply')
 }else if(a==='update'){
  const t=await ticket(id),patch={}
  if(b.status){valid(statuses.includes(b.status));patch.status=b.status;patch.followup=0;if(b.status==='Resolved')patch.closed=now;else if(t.status==='Resolved')patch.reopened=true}
  if(b.priority){valid(priorities.includes(b.priority));patch.priority=b.priority}
  if(b.assignee!==undefined){const assignee=text(b.assignee).toLowerCase();valid(!assignee||assignee===email||['Supervisor','Agent'].includes((await get('member',assignee))?.status));patch.assignee=assignee}
  if(b.followup){valid(Number.isFinite(b.followup)&&b.followup>now);patch.followup=b.followup}
  if(b.qa){fail(manager);valid(b.qa>=1&&b.qa<=5);patch.qa=Number(b.qa)}
  if(b.request){valid(!t.approval||t.approval.state!=='Pending');patch.approval={reason:text(b.request,300),state:'Pending',by:name}}
  if(b.decision){fail(root);valid(t.approval?.state==='Pending'&&['Approved','Declined'].includes(b.decision));patch.approval={...t.approval,state:b.decision,decided:now}}
  valid(Object.keys(patch).length)
  await edit(t,patch,'Updated '+Object.keys(patch).join(', ')+(b.decision?' · '+b.decision:''))
 }else if(a==='legacy'){
  fail(manager&&tenant===home);valid(msg)
  const r=await sql("update records set status='Closed',data=json_set(data,'$.answer',?) where kind='ticket' and id=? and status='Open'",msg,id).run()
  fail(r.meta.changes===1,'Request already closed or unavailable.',409)
  await log('Replied to store ticket',id).run()
 }else if(a==='investigate'){
  const t=await ticket(id)
  const o=await orderById(t.order,t.owner)
  fail(o,'No linked store order was found.',404)
  await log('Viewed linked order',id).run();return out(o)
 }else if(a==='lookup'){
  fail(manager);valid(text(b.reference))
  await log('Requested provider lookup',text(b.provider)).run()
  try{return out(await lookup(config,b.provider,text(b.reference)))}catch{return out({error:'Check the provider connection, permission and reference.'},400)}
 }else if(a==='member'){
  fail(root)
  const addr=text(b.email).toLowerCase()
  valid(emailOK(addr)&&addr!==email&&['Supervisor','Agent','Disabled'].includes(b.role)&&text(b.name))
  const old=await get('member',addr)
  await db.batch([upsert('member',addr,addr,b.role,{name:text(b.name,80),shift:text(b.shift,80),available:b.role!=='Disabled'&&!!old?.available}),log('Access · '+b.role,addr)])
 }else if(a==='availability'){
  fail(member&&!root)
  await db.batch([sql("update care set body=json_set(body,'$.available',json(?)),updated=? where tenant=? and kind='member' and uid=?",JSON.stringify(!!b.available),now,tenant,email),log('Availability updated',role)])
 }else if(a==='chat'){
  valid(msg);await db.batch([insert('chat',random(),uid,'Team',{text:msg,name}),log('Team message','Internal')])
 }else if(a==='article'){
  valid(text(b.title)&&msg)
  if(b.publish)fail(manager)
  const key=id||random()
  if(id)fail(manager||((await get('article',id))?.owner===uid&&(await get('article',id))?.status==='Draft'))
  await db.batch([upsert('article',key,uid,b.publish?'Published':'Draft',{title:text(b.title,140),body:msg}),log(b.publish?'Published article':'Saved draft',key)])
 }else if(a==='tenant'){
  fail(root);valid(text(b.name,80))
  const key='team-'+random().slice(0,10)
  await db.batch([insert('tenant',key,uid,'Active',{name:text(b.name,80)},key),log('Workspace created',key)])
  return out({id:key})
 }else if(a==='ledger'){
  fail(root);valid(['Expense','Refund','Recovered'].includes(b.type)&&b.amount>0&&b.amount<1e7&&msg)
  await db.batch([insert('ledger',random(),uid,b.type,{amount:Math.round(b.amount*100)/100,text:msg}),log('Recorded '+b.type,'Reporting only')])
 }else if(a==='backup'){
  fail(root)
  const rows=(await sql("select * from care where tenant=? and kind in ('ticket','article','file','ledger','chat') order by updated desc limit 1001",tenant).all()).results
  valid(rows.length<=1000,'Snapshot exceeds the interactive limit. Use your database export.')
  const key=random()
  await env.BUCKET.put('care/backups/'+tenant+'/'+key,JSON.stringify(rows))
  await db.batch([insert('snapshot',key,uid,'Ready',{count:rows.length}),log('Data snapshot',key)])
 }else if(a==='recover'){
  fail(root&&!!(await get('snapshot',id)))
  const snapshot=await env.BUCKET.get('care/backups/'+tenant+'/'+id)
  fail(snapshot,'Snapshot not found.',404)
  const rows=await snapshot.json(),target=rows.find(r=>r.kind==='ticket'&&r.uid===text(b.reference))
  valid(target&&target.tenant===tenant,'Ticket is not in this snapshot.')
  const key=newId(),prior=JSON.parse(target.body)
  // Recover a private copy for inspection. Never overwrite live customer correspondence.
  await db.batch([insert('ticket',key,uid,'Resolved',{...prior,recovery:true,order:'',recipient:null,consent:false,subject:'Recovery · '+target.uid,messages:prior.messages.map(({file,...m})=>({...m,kind:'note'}))}),log('Private recovery copy',key)])
  return out({id:key})
 }else fail(false,'Unknown action.',400)
 return out({ok:true,id})
}
