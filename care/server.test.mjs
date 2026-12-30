/**
 * MercAI Customer Care end-to-end API tests, Node 24.
 * The actual request handler runs on a private, per-test SQLite database.
 * All account data and evidence are synthetic. No production API calls.
 */
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHmac, randomUUID} from 'node:crypto'
import {serve} from './server.mjs'
import {code} from './auth.mjs'
import {state,metrics,home} from './model.mjs'

const schema=readFileSync(new URL('./schema.sql',import.meta.url),'utf8')
const origin='https://support.example.test'
const person=name=>({userId:'test-'+name,email:name+'@example.test',displayName:name})
const [owner,agent,supervisor,customer,other]=['owner','agent','supervisor','customer','other'].map(person)
const order='order-0001'
const staff='mode=desk'
const noNetwork=async()=>{throw Error('Network disabled in service tests')}
globalThis.fetch=noNetwork

function suite(t,providerFields={}) {
  const sqlite=new DatabaseSync(':memory:')
  sqlite.exec(schema)
  t.after(()=>sqlite.close())
  const DB={
    prepare(query){
      const stmt=sqlite.prepare(query)
      const build=(args=[])=>({
        bind:(...params)=>build(params),
        first:async()=>stmt.get(...args)??null,
        all:async()=>({results:stmt.all(...args)}),
        execute:()=>({success:true,meta:{changes:stmt.run(...args).changes}}),
        async run(){return this.execute()}
      })
      return build()
    },
    async batch(statements){
      sqlite.exec('begin')
      try {
        const res=statements.map(s=>s.execute())
        sqlite.exec('commit')
        return res
      } catch(error) {sqlite.exec('rollback');throw error}
    }
  }
  const blobs=new Map()
  const BUCKET={
    async put(name,data){blobs.set(name,data)},
    async get(name){const body=blobs.get(name);return body===undefined?null:{body,json:async()=>JSON.parse(body)}}
  }
  const secret=randomUUID()
  const env={MARKET_OWNER:owner.email, DB, BUCKET, CARE_PROVIDERS:JSON.stringify({[home]:{INBOUND_SECRET:secret,...providerFields}})}
  function addOrder(id,buyer){
    const info={tracking:'1234567890',carrier:'Test courier',lines:[{title:'Sample item'}],privateField:'never-project-this'}
    sqlite.prepare('insert into records(id,kind,owner,status,data,created) values(?,?,?,?,?,?)')
      .run(id,'order',buyer.userId,'Shipped',JSON.stringify(info),Date.now())
  }
  addOrder(order,customer)
  addOrder('other-order',other)
  async function request(user,body,q='',extra={}){
    const form=body instanceof FormData
    const post=body!==undefined
    const headers={origin,...(form?{}:{'content-type':'application/json'}),...extra}
    return serve(new Request(origin+'/api/care?'+q,{
      method:post?'POST':'GET',headers,
      body:!post||form||typeof body==='string'?body:JSON.stringify(body)
    }),env,user)
  }
  async function api(user,body,q='',status=200,headers){
    const res=await request(user,body,q,headers)
    const data=await res.json()
    assert.equal(res.status,status,JSON.stringify({body,q,data}).slice(0,450))
    assert.match(res.headers.get('cache-control'),/no-store/)
    return data
  }
  const desk=(user=owner,tenant=home)=>api(user,undefined,staff+'&tenant='+tenant)
  const assign=(user,role)=>api(owner,{action:'member',role,email:user.email,name:user.displayName,shift:'Monday'},staff)
  const create=async (buyer=customer,patch={},query='')=>(await api(buyer,{action:'create',text:'Where is my order?',...patch},query)).id
  async function inbound(payload,expected=200,stamp=Math.floor(Date.now()/1000),key=secret){
    const raw=JSON.stringify(payload)
    const signature=createHmac('sha256',key).update(stamp+'.'+raw).digest('hex')
    return api(null,raw,'inbound',expected,{'x-care-timestamp':String(stamp),'x-care-signature':signature})
  }
  return {api,request,create,desk,assign,sqlite,blobs,inbound}
}

test('anonymous readers see published help only, signed-in writes enforce origin and access',async t=>{
  const {api,create,assign}=suite(t)
  await create()
  await assign(agent,'Agent')
  const data=await api(null,undefined,staff)
  assert.equal(data.me,null)
  assert(data.articles.length)
  assert.deepEqual(data.orders,[])
  assert.deepEqual(data.tickets,[])
  assert(!data.members&&!data.events&&!data.providers)
  await api(null,{action:'create',text:'Hello'},'',401)
  await api(customer,{action:'create',text:'Hello'},'',403,{origin:'https://another.example.test'})
  await api(customer,{action:'create',text:'Hello'},'',403,{origin:''})
  await api(customer,{action:'create',text:'Hello'},'',400,{'content-type':'text/plain'})
  await api(customer,{action:'member',role:'Agent'},staff,403)
  await api(customer,undefined,'tenant=missing',404)
})

test('order ownership, chat, escalation, internal notes, staff response, rating and audit',async t=>{
  const {api,create,desk,assign}=suite(t)
  await assign(agent,'Agent')
  await api(agent,{action:'availability',available:true},staff)
  await api(other,{action:'create',text:'Check my order',order},'',400)
  const id=await create(customer,{order})
  const duplicate=await api(customer,{action:'create',text:'Where is my order?',order})
  assert.deepEqual(duplicate,{id,duplicate:true})
  const page=await api(customer)
  assert.equal(page.orders.length,1)
  assert.equal(page.orders[0].id,order)
  assert(!JSON.stringify(page).includes('never-project-this'))
  assert.deepEqual(page.tickets[0].messages.map(m=>m.kind),['customer','bot'])
  assert.equal((await desk(agent)).tickets[0].assignee,agent.email)
  assert.equal((await api(agent,{action:'investigate',id},staff)).tracking,'1234567890')
  await api(other,{action:'message',id,text:'Check please'},'',404)
  assert.equal((await desk(other)).tickets.length,0)
  await api(customer,{action:'message',id,text:'Can someone help?',human:true})
  assert.equal((await api(customer)).tickets[0].status,'Escalated')
  await api(agent,{action:'message',id,text:'Team only',note:true},staff)
  await api(agent,{action:'message',id,text:'I can help.'},staff)
  const fresh=(await api(customer)).tickets[0]
  assert.equal(fresh.status,'Waiting')
  assert(!JSON.stringify(fresh).includes('Team only'))
  assert.equal(fresh.messages.at(-1).kind,'agent')
  assert(!fresh.analysis&&!fresh.assignee)
  await api(customer,{action:'solved',id})
  await api(customer,{action:'rate',id,rating:99},'',400)
  await api(customer,{action:'rate',id,rating:5})
  const {tickets,events}=await desk()
  assert(events.some(e=>e.event==='Internal note'&&e.ref===id))
  assert(events.some(e=>e.event==='Staff reply'&&e.ref===id))
  assert(tickets[0].messages.some(m=>m.kind==='note'))
  const stats=metrics(tickets)
  assert.equal(stats.closed,1)
  assert.equal(stats.csat,5)
  assert.equal(stats.first,100)
  await api(customer,{action:'message',id,text:'Follow-up after closing'})
  assert((await desk()).tickets[0].reopened)
})

test('an enrolled team member receives only assigned permissions and loses access on disable',async t=>{
  const {api,assign,desk,create}=suite(t)
  await assign(agent,'Agent')
  await assign(supervisor,'Supervisor')
  const id=await create()
  await api(agent,{action:'update',id,priority:'High',request:'Refund review'},staff)
  await api(agent,{action:'update',id,qa:4},staff,403)
  await api(agent,{action:'backup'},staff,403)
  await api(supervisor,{action:'update',id,qa:4},staff)
  await api(supervisor,{action:'update',id,decision:'Approved'},staff,403)
  await api(owner,{action:'update',id,decision:'Approved'},staff)
  await api(owner,{action:'update',id,decision:'Approved'},staff,400)
  await api(owner,{action:'ledger',amount:18.47,type:'Refund',text:'Example reporting entry'},staff)
  assert.equal((await desk()).ledger.length,1)
  assert.equal((await desk(supervisor)).ledger.length,0)
  assert.equal((await desk(agent)).events.length,0)
  const ticket=(await desk(supervisor)).tickets[0]
  assert.equal(ticket.approval.state,'Approved')
  assert.equal(ticket.qa,4)
  assert.equal(ticket.priority,'High')
  await assign(agent,'Disabled')
  assert.equal((await desk(agent)).me.role,'Customer')
  await api(agent,{action:'update',id,priority:'Low'},staff,403)
})

test('workspace membership, brand help, orders, private conversations and reports are tenant-scoped',async t=>{
  const {api,create,desk,assign}=suite(t)
  await assign(agent,'Agent')
  const source=await create(customer,{order})
  const {id:tenant}=await api(owner,{action:'tenant',name:'Separate workspace'},staff)
  const query='tenant='+tenant
  const mode=staff+'&'+query
  const empty=await desk(owner,tenant)
  assert.equal(empty.tickets.length,0)
  assert.equal(empty.members.length,0)
  assert.equal(empty.articles.length,0)
  assert.equal((await desk(agent,tenant)).me.role,'Customer')
  await api(agent,{action:'chat',text:'Other workspace'},mode,403)
  assert.deepEqual((await api(customer,undefined,query)).orders,[])
  await api(customer,{action:'create',text:'Review',order},query,400)
  await api(owner,{action:'update',id:source,status:'Resolved'},mode,404)
  const local=await create(customer,{text:'New tenant request'},query)
  assert.equal((await desk(owner,tenant)).tickets[0].id,local)
  assert.equal((await desk(owner)).tickets[0].id,source)
  await api(owner,{action:'article',title:'Tenant FAQ',text:'Tenant detail',publish:true},mode)
  assert.equal((await api(null,undefined,query)).articles[0].title,'Tenant FAQ')
  assert(!(await api(null)).articles.some(a=>a.title==='Tenant FAQ'))
})

test('only published knowledge and public replies reach customers',async t=>{
  const {api,assign,desk}=suite(t)
  await assign(agent,'Agent')
  await assign(supervisor,'Supervisor')
  const article={action:'article',title:'Draft FAQ',text:'Pending guidance'}
  await api(agent,article,staff)
  const draft=(await desk(agent)).drafts[0]
  assert(!(await api(null)).articles.some(a=>a.id===draft.id))
  await api(agent,{...article,id:draft.id,publish:true},staff,403)
  await api(supervisor,{...article,id:draft.id,publish:true},staff)
  assert((await api(null)).articles.some(a=>a.id===draft.id))
  await api(agent,{action:'chat',text:'Private shift handover'},staff)
  assert.equal((await desk(supervisor)).chat[0].text,'Private shift handover')
  assert(!(await api(customer,undefined,staff)).chat)
})

test('attachment downloads enforce type, ticket ownership, tenant and staff-note privacy',async t=>{
  const {api,request,desk}=suite(t)
  function upload(payload,content='%PDF-1.7\nSynthetic example'){
    const form=new FormData()
    form.set('data',JSON.stringify(payload))
    form.set('file',new File([content],'receipt.pdf',{type:'application/pdf'}))
    return form
  }
  await api(customer,upload({action:'create',text:'Damage report'},'invalid file'),'',400)
  const {id}=await api(customer,upload({action:'create',text:'Damage report'}))
  const first=(await api(customer)).tickets[0].messages[0].file
  const response=await request(customer,undefined,'file='+first.id)
  assert.equal(response.status,200)
  assert.match(response.headers.get('content-disposition'),/attachment/)
  assert.equal(response.headers.get('x-content-type-options'),'nosniff')
  assert.match(await response.text(),/^%PDF/)
  await api(other,undefined,'file='+first.id,403)
  await api(null,undefined,'file='+first.id,401)
  const tenant=(await api(owner,{action:'tenant',name:'Second store'},staff)).id
  await api(owner,undefined,'tenant='+tenant+'&file='+first.id,403)
  await api(owner,upload({action:'message',id,text:'Internal attachment',note:true}),staff)
  const note=(await desk()).tickets[0].messages.at(-1)
  await api(customer,undefined,'file='+note.file.id,403)
  assert.equal((await request(owner,undefined,'file='+note.file.id)).status,200)
})

test('the authenticator step issues a protected cookie, blocks reuse and requires the right identity',async t=>{
  const {api,request,create}=suite(t)
  const id=await create()
  await api(customer,{action:'factor'},staff,403)
  const {key}=await api(owner,{action:'factor'},staff)
  assert.match(key,/^[A-Z2-7]{32}$/)
  const passcode=await code(key,Math.floor(Date.now()/30000))
  const unlocked=await request(owner,{action:'unlock',code:passcode},staff)
  assert.equal(unlocked.status,200)
  const header=unlocked.headers.get('set-cookie')
  for(const attr of ['HttpOnly','Secure','SameSite=Strict'])assert(header.includes(attr))
  const cookie=header.split(';')[0]
  const locked=await api(owner,undefined,staff)
  assert(locked.locked&&!locked.tickets)
  await api(owner,{action:'update',id,priority:'Urgent'},staff,403)
  await api(owner,{action:'unlock',code:passcode},staff,403)
  const permitted=await api(owner,undefined,staff,200,{cookie})
  assert.equal(permitted.tickets[0].id,id)
  assert(permitted.factor)
  assert(!JSON.stringify(permitted).includes(key))
  const customerView=await api(other,undefined,staff,200,{cookie})
  assert.equal(customerView.me.role,'Customer')
  assert.equal(customerView.tickets.length,0)
})

test('signed gateway validates event time and identity, deduplicates and honors consent',async t=>{
  const {api,desk,inbound}=suite(t)
  const payload={channel:'SMS',recipient:'+12025550121',text:'Track my parcel',event:'evt-001',consent:false}
  await inbound(payload,403,Math.floor(Date.now()/1000)-600)
  await inbound(payload,403,undefined,'invalid-test-secret')
  const {id}=await inbound(payload)
  const repeat=await inbound(payload)
  assert.equal(repeat.duplicate,true)
  const queue=await desk()
  assert.equal(queue.tickets.length,1)
  assert.equal(queue.tickets[0].channel,'SMS')
  assert(!queue.tickets[0].recipient)
  assert(!JSON.stringify(queue).includes(payload.recipient))
  await inbound({...payload,event:'evt-002',ticket:id,recipient:'+12025550122'},403)
  await inbound({...payload,event:'evt-003',ticket:id,text:'Additional detail'})
  const fresh=(await desk()).tickets[0]
  assert.equal(fresh.messages.length,2)
  await api(owner,{action:'message',id,text:'Reply',confirm:true,rev:fresh.rev},staff,403)
  assert.equal((await api(customer)).tickets.length,0)
})

test('concurrent staff edits preserve one revision, reject stale writes and audit once',async t=>{
  const {create,request,desk}=suite(t)
  const id=await create()
  const rev=(await desk()).tickets[0].rev
  const results=await Promise.all(['High','Urgent'].map(priority=>request(owner,{action:'update',id,rev,priority},staff)))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const page=await desk()
  assert.equal(page.tickets[0].rev,rev+1)
  assert.equal(page.events.filter(e=>e.ref===id&&e.event.includes('priority')).length,1)
})

test('snapshot recovery preserves the original and creates a separate staff-only record',async t=>{
  const {api,desk,create,blobs,assign}=suite(t)
  const id=await create(customer,{order})
  await assign(agent,'Agent')
  await api(owner,{action:'backup'},staff)
  const snapshot=(await desk()).backups[0]
  assert.equal(snapshot.count,1)
  assert.equal(blobs.size,1)
  const recovery={action:'recover',id:snapshot.id,reference:id}
  await api(agent,recovery,staff,403)
  const tenant=(await api(owner,{action:'tenant',name:'Separate store'},staff)).id
  await api(owner,recovery,staff+'&tenant='+tenant,403)
  const copy=await api(owner,recovery,staff)
  const page=await desk()
  assert.equal(page.tickets.length,2)
  assert.equal((await desk(agent)).tickets.length,1)
  const restored=page.tickets.find(t=>t.id===copy.id)
  assert.equal(restored.status,'Resolved')
  assert.equal(restored.order,'')
  assert(restored.messages.every(m=>m.kind==='note'&&!m.file))
  assert.equal((await api(customer)).tickets.length,1)
  assert.equal((await api(customer)).tickets[0].id,id)
})

test('time-based escalation respects resolved tickets, due follow-ups and urgency',()=>{
  const now=Date.now()
  const overdue={status:'Open',priority:'Urgent',created:now-2*3600000}
  assert.equal(state(overdue,now),'Escalated')
  assert.equal(state({...overdue,priority:'Low'},now),'Open')
  assert.equal(state({...overdue,firstReply:now-1000,followup:now-1},now),'Escalated')
  assert.equal(state({...overdue,status:'Resolved'},now),'Resolved')
})

test('rate control applies per customer and leaves other customers unaffected',async t=>{
  const {api,create}=suite(t)
  const id=await create()
  await api(customer,{action:'solved',id})
  for(let i=0;i<22;i++) await api(customer,{action:'rate',id,rating:5})
  await api(customer,{action:'rate',id,rating:5},'',429)
  assert(await create(other))
})

test('small concurrent load sample keeps customer threads isolated',async t=>{
  const {api,create,desk}=suite(t)
  const group=Array.from({length:50},(_,i)=>person('sample'+i))
  const start=performance.now()
  const keys=await Promise.all(group.map((p,i)=>create(p,{text:'Delivery question '+i})))
  assert.equal(new Set(keys).size,group.length)
  const reads=await Promise.all(group.map(p=>api(p)))
  for(const [i,page] of reads.entries()){
    assert.equal(page.tickets.length,1)
    assert.equal(page.tickets[0].id,keys[i])
  }
  assert.equal((await desk()).tickets.length,group.length)
  t.diagnostic('50 concurrent ticket creates, 50 isolated reads and 1 desk read in '+Math.round(performance.now()-start)+' ms on in-memory SQLite. Hosted latency is not measured.')
})

test('authorized gateway response uses stored recipient and prevents duplicate sends',async t=>{
  const {api,desk,inbound}=suite(t,{EMAIL_FROM:'service@example.test',RESEND_API_KEY:'mock'})
  const calls=[]
  globalThis.fetch=async(url,options)=>{
    calls.push({url,data:JSON.parse(options.body)})
    return Response.json({id:'test-delivery'})
  }
  t.after(()=>{globalThis.fetch=noNetwork})
  const verified='customer@example.test'
  const {id}=await inbound({channel:'Email',recipient:verified,text:'Help on my order',event:'mail-01',consent:true})
  const ticket=(await desk()).tickets[0]
  const body={action:'message',id,rev:ticket.rev,text:'Thanks for reaching out.',recipient:'another@example.test'}
  await api(owner,body,staff,403)
  assert.equal(calls.length,0)
  body.confirm=true
  await api(owner,body,staff)
  await api(owner,body,staff,409)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://api.resend.com/emails')
  assert.deepEqual(calls[0].data.to,[verified])
  assert.equal(calls[0].data.text,body.text)
  assert.equal((await desk()).tickets[0].status,'Waiting')
})

test('unconfirmed provider delivery blocks automatic retry and preserves the ticket',async t=>{
  const {api,desk,inbound}=suite(t,{EMAIL_FROM:'service@example.test',RESEND_API_KEY:'mock'})
  let attempts=0
  globalThis.fetch=async()=>{attempts++;throw Error('Synthetic connection error')}
  t.after(()=>{globalThis.fetch=noNetwork})
  const {id}=await inbound({channel:'Email',recipient:'person@example.test',text:'My question',event:'mail-02',consent:true})
  const body={action:'message',id,rev:(await desk()).tickets[0].rev,text:'We can help.',confirm:true}
  await api(owner,body,staff,502)
  await api(owner,body,staff,409)
  assert.equal(attempts,1)
  const queue=await desk()
  assert.equal(queue.tickets[0].messages.length,1)
  assert(queue.events.some(e=>e.event==='Delivery unconfirmed'&&e.ref===id))
})

test('legacy store tickets retain existing workflow with manager-only replies',async t=>{
  const {sqlite,api,desk,assign}=suite(t)
  const id='legacy-ticket'
  sqlite.prepare('insert into records(id,kind,owner,status,data,created) values(?,?,?,?,?,?)')
    .run(id,'ticket',customer.userId,'Open',JSON.stringify({message:'Store question'}),Date.now())
  await assign(agent,'Agent')
  await assign(supervisor,'Supervisor')
  assert.equal((await desk(agent)).legacy.length,0)
  assert.equal((await desk(supervisor)).legacy[0].text,'Store question')
  const reply={action:'legacy',id,text:'Our team can help.'}
  await api(agent,reply,staff,403)
  await api(supervisor,reply,staff)
  await api(owner,reply,staff,409)
  const closed=(await desk()).legacy[0]
  assert.equal(closed.status,'Closed')
  assert.equal(closed.answer,reply.text)
})

test('existing Marketplace account restrictions apply to support actions',async t=>{
  const {sqlite,api}=suite(t)
  sqlite.prepare('insert into records(id,kind,owner,status,data,created) values(?,?,?,?,?,?)')
    .run('user:'+customer.userId,'user',customer.userId,'Blocked','{}',Date.now())
  await api(customer,undefined,'',403)
  await api(customer,{action:'create',text:'Test message'},'',403)
  assert.equal((await api(other)).me.role,'Customer')
})

test('customer policy replies are scoped by marketplace and language',async t=>{
 const {api,create,desk}=suite(t)
 for(const [text,expected] of [['What is the return policy?',/3 days/],['¿Cómo hago una devolución?',/3 días/],['Quelle est la politique de retour?',/3 jours/],['How long is shipping?',/1–2 weeks/]]){
  const id=await create(customer,{text})
  const reply=(await desk()).tickets.find(t=>t.id===id).messages.at(-1)
  assert.match(reply.text,expected)
 }
 const team=await api(owner,{action:'tenant',name:'Second store'},staff)
 const scope='tenant='+team.id
 await api(customer,{action:'create',text:'What is the return policy?'},scope)
 assert.doesNotMatch((await api(customer,undefined,scope)).tickets[0].messages.at(-1).text,/3 days/)
})
test('sensitive numbers are redacted, and overdue chats get a reminder in the portal',async t=>{
 const {api,create,desk,sqlite}=suite(t)
 const id=await create(customer,{text:'CVV: 999, 4111 1111 1111 1111',subject:'CVV: 999'})
 const res=(await desk()).tickets[0]
 assert.doesNotMatch(JSON.stringify(res),/4111|999,/)
 await api(owner,{action:'message',id,text:'How can I assist?'},staff)
 sqlite.exec("update care set body=json_set(body,'$.followup',1) where kind='ticket'")
 const follow=(await api(customer)).tickets[0]
 assert.equal(follow.status,'Escalated')
 assert.match(follow.messages.at(-1).text,/still need help/)
})

test('guest support is browser-bound and exposes only public replies',async t=>{
  const {api,request,create,desk}=suite(t)
  const otherId=await create()
  const payload={action:'create',subject:'Return help',text:'Please help with a return.',human:true}
  const start=async()=>{
    const response=await request(null,payload)
    assert(response.ok)
    const header=response.headers.get('set-cookie')||''
    assert.match(header,/^__Host-care_guest=[^;\s]{32,};/)
    for(const attr of ['HttpOnly','Secure','Path=/','SameSite=Lax'])assert(header.includes(attr))
    assert.doesNotMatch(header,/Domain=/i)
    const {id}=await response.json()
    assert(id)
    return {id,cookie:header.split(';')[0]}
  }
  const {id,cookie}=await start(), second=await start()
  assert.notEqual(cookie,second.cookie)
  assert.notEqual(id,second.id)
  assert.deepEqual((await api(null)).tickets,[])
  const page=()=>api(null,undefined,'',200,{cookie})
  const before=await page()
  assert.equal(before.me,null)
  assert.deepEqual(before.orders,[])
  assert.deepEqual(before.tickets.map(x=>x.id),[id])
  assert.deepEqual((await api(null,undefined,'',200,{cookie:second.cookie})).tickets.map(x=>x.id),[second.id])
  assert.deepEqual((await api(customer,undefined,'',200,{cookie})).tickets.map(x=>x.id),[otherId])
  await api(null,{action:'message',id,text:'It arrived today.'},'',200,{cookie})
  assert((await desk()).tickets.find(x=>x.id===id).messages.some(m=>m.kind==='customer'&&m.text==='It arrived today.'))
  await api(owner,{action:'message',id,note:true,text:'Internal details'},staff)
  await api(owner,{action:'message',id,text:'Thanks for the update.'},staff)
  const thread=(await page()).tickets[0]
  assert.equal(thread.messages.at(-1).text,'Thanks for the update.')
  assert(!thread.messages.some(m=>m.kind==='note'))
  await api(null,{action:'solved',id},'',200,{cookie})
  await api(null,{action:'rate',id,rating:5},'',200,{cookie})
  const closed=(await page()).tickets[0]
  assert.equal(closed.status,'Resolved')
  assert.equal(closed.rating,5)
})

test('guest tickets cannot grant staff, order, attachment or cross-browser access',async t=>{
  const {api,request,create,blobs}=suite(t)
  const payload={action:'create',subject:'Delivery help',text:'My package is late.',human:true}
  const blocked=async(body,q='',headers={})=>{
    const r=await request(null,body,q,headers)
    assert(r.status>=400&&r.status<500,'Expected rejection for '+body.action+', got '+r.status)
  }
  await blocked(payload,'',{origin:'https://other.example.test'})
  await blocked(payload,'',{origin:''})
  const r=await request(null,payload)
  assert(r.ok)
  const {id}=await r.json(),cookie=r.headers.get('set-cookie').split(';')[0]
  const customerId=await create(customer,{order})
  const deskResponse=await request(null,undefined,staff,{cookie})
  if(deskResponse.ok){
    const guestDesk=await deskResponse.json()
    assert.equal(guestDesk.me,null)
    assert(!guestDesk.members&&!guestDesk.events&&!guestDesk.providers&&!guestDesk.chat)
    assert(!guestDesk.tickets.some(t=>t.id===customerId))
  }else assert(deskResponse.status>=400&&deskResponse.status<500)
  await blocked({...payload,order},'',{cookie})
  await blocked({action:'message',id:customerId,text:'Please send details.'},'',{cookie})
  await blocked({action:'message',id,text:'Cross-site request'},'',{cookie,origin:'https://other.example.test'})
  await blocked({action:'message',id,text:'Wrong browser'})
  await blocked({action:'member',email:owner.email,role:'Agent',name:'Test'},staff,{cookie})
  await blocked({action:'update',id,status:'Resolved'},staff,{cookie})
  await blocked({action:'backup'},staff,{cookie})
  const form=new FormData()
  form.set('data',JSON.stringify({action:'message',id,text:'Attachment'}))
  form.set('file',new File(['%PDF-1.7\nSynthetic example'],'receipt.pdf',{type:'application/pdf'}))
  await blocked(form,'',{cookie})
  assert.equal(blobs.size,0)
})

test('guest intake is rate limited even when cookies are cleared',async t=>{
  const {request}=suite(t)
  const b={action:'create',human:true,subject:'Guest request',text:'Please help with delivery'}
  const attempt=address=>request(null,b,'',{'cf-connecting-ip':address})
  for(let i=0;i<20;i++)assert.equal((await attempt('192.0.2.41')).status,200)
  assert.equal((await attempt('192.0.2.41')).status,429)
  assert.equal((await attempt('192.0.2.42')).status,200)
})
