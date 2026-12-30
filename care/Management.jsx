'use client'
import React,{useRef,useState} from 'react'
import {Activity,Archive,BookOpen,Check,ChevronDown,Clock3,FileText,KeyRound,MessagesSquare,Pencil,Plug,Search,Send,ShieldCheck,Sparkles,UserPlus,Users,X} from 'lucide-react'
import {defaults} from './model.mjs'
import './management.css'

const stamp=value=>new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
const owner=data=>data.me.role==='Owner'
const manager=data=>owner(data)||data.me.role==='Supervisor'
const filter=(array,q,fields)=>array.filter(row=>fields.map(f=>row[f]).join(' ').toLowerCase().includes(q.toLowerCase().trim()))
function Heading({icon:Icon,children}){return <h3 className="row"><Icon size={19}/>{children}</h3>}
function Tag({active,children}){return <span className={'mgTag'+(active?' mgActive':'')}>{children}</span>}
function Find({query,setQuery,label}){return <label className="mgFind"><Search size={17}/><input type="search" placeholder={label} aria-label={label} value={query} onChange={e=>setQuery(e.target.value)}/></label>}
function Empty({children}){return <div className="mgEmpty">{children}</div>}

const blankMember={email:'',name:'',role:'Agent',shift:''}
function Team({data,act,busy,toast,open,demo}){
  const [edit,setEdit]=useState(null),[msg,setMsg]=useState(''),[q,setQ]=useState(''),[selected,setSelected]=useState('')
  const roster=useRef(null)
  const mine=data.members.find(m=>m.id===data.me.email)
  const onDuty=data.members.filter(m=>m.available&&m.status!=='Disabled')
  const members=filter(data.members,q,['name','id','status','shift'])
  const change=ev=>setEdit({...edit,[ev.target.name]:ev.target.value})
  async function save(ev){
    ev.preventDefault()
    if(!edit.id&&data.members.some(m=>m.id===edit.email.trim().toLowerCase()))return toast('That email is already on the roster. Edit the existing member.')
    if(await act({action:'member',...edit,email:edit.email.trim().toLowerCase()})){
      setEdit(null);setQ('');toast('Team access updated.')
    }
  }
  async function post(ev){
    ev.preventDefault()
    if(await act({action:'chat',text:msg.trim()}))setMsg('')
  }
  return <div className="mgColumns">
    <div className="stack">
      <div className="box stack" ref={roster}>
        <div className="row spreadCC"><Heading icon={Users}>Team directory</Heading>
          {owner(data)&&<button className="btn primary" onClick={()=>setEdit(blankMember)}><UserPlus size={17}/>Add member</button>}
          {!owner(data)&&mine&&<button disabled={busy||demo} className="btn" onClick={()=>act({action:'availability',available:!mine.available})}>{mine.available?'Set away':'Set available'}</button>}
        </div>
        <div className="row"><Tag active={onDuty.length>0}>{onDuty.length} available</Tag><span className="mgMeta">{data.members.filter(x=>x.status!=='Disabled').length} staff · Current workspace</span></div>
        {edit&&<form className="stack mgInset" onSubmit={save}>
          <div className="row spreadCC"><b>{edit.id?'Edit member':'New member'}</b><button type="button" className="square" aria-label="Cancel editing" onClick={()=>setEdit(null)}><X size={17}/></button></div>
          <div className="gridCC">
            <label className="mgField">Name<input name="name" required value={edit.name} onChange={change} maxLength={80}/></label>
            <label className="mgField">Sign-in email<input name="email" type="email" required maxLength={180} readOnly={!!edit.id} value={edit.email} onChange={change}/></label>
            <label className="mgField">Access<select name="role" value={edit.role} onChange={change}>
              <option>Agent</option><option>Supervisor</option>{edit.id&&<option>Disabled</option>}
            </select></label>
            <label className="mgField">Shift and time zone<input name="shift" value={edit.shift} onChange={change} maxLength={80} placeholder="Mon–Fri, 9 am–5 pm ET"/></label>
          </div>
          <p>{edit.role==='Disabled'?'This removes staff access. Reassign any outstanding tickets in the inbox.':demo?'Use fictitious names and example.com addresses for practice.':'This grants access to customer conversations in this workspace. Staff sign in with the email shown above. No invitation is sent.'}</p>
          <div className="row"><button className="btn primary" disabled={busy||!edit.name.trim()}>{edit.role==='Disabled'?'Disable access':'Save member'}</button></div>
        </form>}
        <Find query={q} setQuery={setQ} label="Search name, role or shift"/>
        {!members.length&&<Empty>{data.members.length?'No matching team members.':'Add a support agent or supervisor to start your team.'}</Empty>}
        <div>{members.map(m=>{
          const assigned=data.tickets.filter(t=>t.assignee===m.id), resolved=assigned.filter(t=>t.status==='Resolved').length
          const avg=field=>{const vals=assigned.map(t=>t[field]).filter(v=>Number.isFinite(v));return vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1)+'/5':'—'}
          const active=selected===m.id
          return <div key={m.id} className="mgLine stack">
            <div className="row spreadCC">
              <div className="row mgFlex"><span className="mgInitial">{m.name.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase()}</span>
                <div className="mgFlex"><b>{m.name}</b><div className="mgMeta">{m.id}</div></div>
              </div>
              <div className="row"><Tag active={m.available&&m.status!=='Disabled'}>{m.status==='Disabled'?'Disabled':m.available?'Available':'Away'}</Tag>
                {owner(data)&&<button className="square" title="Edit role and shift" aria-label={'Edit '+m.name} onClick={()=>{setEdit({id:m.id,email:m.id,name:m.name,role:m.status,shift:m.shift||''});roster.current?.scrollIntoView({block:'start'})}}><Pencil size={16}/></button>}
              </div>
            </div>
            <span className="row mgMeta"><Clock3 size={15}/>{m.status} · {m.shift||'No scheduled shift'}</span>
            <div className="mgStats">{[['Open',assigned.length-resolved],['Resolved',resolved],['CSAT',avg('rating')],['QA',avg('qa')]].map(([key,value])=><div key={key}><span>{key}</span><b>{value}</b></div>)}</div>
            {!!assigned.length&&<div><button className="mgLink" aria-expanded={active} onClick={()=>setSelected(active?'':m.id)}>{active?'Hide':'Review'} recent tickets <ChevronDown size={15}/></button>
            {active&&assigned.slice(0,5).map(t=><button key={t.id} className="mgItem" onClick={()=>open(t.id)}><b>{t.subject}</b><span className="mgMeta">{t.id} · {t.status} · {t.qa?'QA '+t.qa+'/5':'Not scored'}</span></button>)}</div>}
          </div>
        })}</div>
        <p>Performance uses the loaded tickets currently assigned to each person. QA is the mean supervisor score. CSAT is the mean customer rating.</p>
      </div>
    </div>
    <div className="box stack">
      <Heading icon={MessagesSquare}>Team messages</Heading>
      <p>Only staff in this workspace can read this conversation.</p>
      <form className="stack" onSubmit={post}>
        <textarea rows={3} aria-label="Internal message" placeholder="Share a handoff or an update…" required maxLength={3200} value={msg} onChange={e=>setMsg(e.target.value)}/>
        <div className="row"><button className="btn primary" disabled={busy||!msg.trim()}><Send size={16}/>Post message</button></div>
      </form>
      {!data.chat.length&&<Empty>New messages will appear here.</Empty>}
      <div className="mgScroll">{data.chat.map((m,i)=><div className="mgLine" key={m.id||i}><b>{m.name}</b><div className="mgMeta">{stamp(m.updated)}</div><div className="mgProse">{m.text}</div></div>)}</div>
    </div>
  </div>
}

function Security({data,act,demo,busy,toast,open}){
  const [key,setKey]=useState(''),[code,setCode]=useState(''),[q,setQ]=useState(''),[snap,setSnap]=useState(''),[ref,setRef]=useState(''),[recovered,setRecovered]=useState('')
  const events=filter(data.events,q,['event','actor','ref'])
  async function confirm(ev){
    ev.preventDefault()
    if(await act({action:'unlock',code})){setCode('');setKey('');toast('Authenticator enabled.')}
  }
  async function restore(ev){
    ev.preventDefault()
    const r=await act({action:'recover',id:snap,reference:ref.trim()})
    if(r?.id){toast('Recovered a private copy.');setRecovered(r.id);setRef('')}
  }
  return <div className="stack">
    <div className="gridCC">
      <div className="box stack">
        <div className="row spreadCC"><Heading icon={ShieldCheck}>Two-step sign-in</Heading><Tag active={data.factor}>{demo?'Training':data.factor?'Enabled':'Optional'}</Tag></div>
        <p>{demo?'Authenticator setup and recovery are available in the live workspace.':data.factor?'This workspace asks for a time-based code when your eight-hour staff session expires.':'Protect your staff access with a second step after sign-in. Each workspace has its own authenticator key.'}</p>
        {!demo&&!data.factor&&(!key?<div className="row"><button className="btn" disabled={busy} onClick={async()=>{const r=await act({action:'factor'});if(r?.key)setKey(r.key)}}><KeyRound size={16}/>Set up authenticator</button></div>:
          <form className="mgInset stack" onSubmit={confirm}>
            <p>In your authenticator, add a time-based account for {data.tenant.name}. Enter this private key manually and save the account. Keep your authenticator backed up.</p>
            <code className="mgSecret">{key}</code>
            <label className="mgField">Six-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
            <div className="row"><button className="btn primary" disabled={busy||code.length!==6}>Confirm and enable</button><button className="btn" type="button" onClick={()=>{setKey('');setCode('')}}>Cancel</button></div>
          </form>)}
      </div>
      <div className="box stack">
        <Heading icon={Activity}>Workspace health</Heading>
        {demo?<Empty>Training mode uses simulated records. Live status checks are off.</Empty>:<>
          {[['Database',data.health.db?'Responding':'Unavailable'],['File storage',data.health.files?'Configured':'Unavailable'],['Last server read',data.health.latency+' ms'],['Your access',data.me.role]].map(([k,v])=><div className="row spreadCC" key={k}><span className="mgMeta">{k}</span><b>{v}</b></div>)}
        </>}
      </div>
    </div>
    {owner(data)&&<div className="box stack">
      <div className="row spreadCC"><Heading icon={Archive}>Backups and recovery</Heading><button className="btn" disabled={demo||busy} onClick={async()=>{if(await act({action:'backup'}))toast('Snapshot saved.')}}>Create snapshot</button></div>
      <p>Save up to 1,000 ticket, article, message, ledger and attachment records in this workspace. Snapshots exclude attachment contents. Recovery creates a separate ticket with internal notes and keeps the original intact.</p>
      {!demo&&!!data.backups.length&&<form className="stack" onSubmit={restore}>
        <div className="gridCC"><label className="mgField">Snapshot<select required value={snap} onChange={e=>setSnap(e.target.value)}><option value="">Choose a snapshot</option>{data.backups.map(b=><option key={b.id} value={b.id}>{stamp(b.updated)} · {b.count} records</option>)}</select></label>
        <label className="mgField">Original ticket number<input required maxLength={100} value={ref} placeholder="MC-…" onChange={e=>setRef(e.target.value)}/></label></div>
        <div className="row"><button className="btn" disabled={busy||!snap||!ref.trim()}>Recover as private copy</button></div>
      </form>}
      {recovered&&<div className="row"><button className="mgLink" onClick={()=>open(recovered)}>View recovered ticket {recovered}</button></div>}
    </div>}
    {manager(data)&&<div className="box stack">
      <div className="row spreadCC"><Heading icon={FileText}>Recent audit activity</Heading><Find query={q} setQuery={setQ} label="Search actor, activity or ticket"/></div>
      {!events.length&&<Empty>No activity matches.</Empty>}
      <div className="mgScroll">{events.map((e,i)=><div className="mgLog mgLine" key={e.id||i}><div><b>{e.event}</b><div className="mgMeta">{e.actor}</div></div>
        {data.tickets.some(t=>t.id===e.ref)?<button className="mgLink" onClick={()=>open(e.ref)}>{e.ref}</button>:<span className="mgMeta">{e.ref}</span>}<time className="mgMeta">{stamp(e.updated)}</time></div>)}</div>
    </div>}
  </div>
}

function Integrations({data,act,busy,demo}){
  const [type,setType]=useState('commerce'),[selected,setSelected]=useState(''),[reference,setReference]=useState(''),[result,setResult]=useState(null)
  const items=data.providers.filter(p=>p.type===type)
  const p=items.find(provider=>provider.name===selected)
  function select(name){setSelected(name);setReference('');setResult(null)}
  async function lookup(e){
    e.preventDefault()
    setResult(null)
    setResult(await act({action:'lookup',provider:selected,reference:reference.trim()}))
  }
  return <div className="stack">
    <div className="box stack">
      <div className="row spreadCC"><Heading icon={Plug}>Provider connections</Heading><Tag active={!demo&&data.inbound}>{demo?'Training only':data.inbound?'Inbound key configured':'Inbound key missing'}</Tag></div>
      <p>{demo?'Explore the available adapters. Training mode blocks network requests and external messages.':'Configured means the expected settings are present. Verify each connection with an authorized lookup or a consented reply from the inbox.'}</p>
      {!demo&&manager(data)&&<details className="mgGuide"><summary>Connection instructions <ChevronDown size={16}/></summary>
        <p>Store authorized provider credentials in the server secret <code>CARE_PROVIDERS</code>, inside the JSON object keyed by <code>{data.tenant.id}</code>. Select a provider below to see the required field names. Keep credentials out of chat and tickets.</p>
        <p>For incoming messages, use a trusted gateway that verifies the provider and forwards signed events to <code>/api/care?tenant={data.tenant.id}&amp;inbound=1</code>. Set <code>INBOUND_SECRET</code> for the same workspace. Outbound replies require a verified recipient and consent.</p>
      </details>}
    </div>
    <div className="row">{[['commerce','Orders and shipping'],['channel','Messaging and voice']].map(([id,title])=><button key={id} disabled={busy} className={'btn'+(id===type?' primary':'')} aria-pressed={id===type} onClick={()=>{setType(id);select('')}}>{title}</button>)}</div>
    <div className="mgColumns">
      <div className="mgProviders">{items.map((provider,i)=><button key={provider.name} disabled={busy} className="box mgProvider" aria-pressed={selected===provider.name} onClick={()=>select(provider.name)}>
        <div className="row"><span className={'mgInitial mgHue'+i%4}>{provider.name.slice(0,2)}</span><b>{provider.name}</b></div>
        <span className="mgMeta">{provider.description}</span>
        <Tag active={provider.configured}>{demo?'Demo':provider.configured?'Configured':'Setup required'}</Tag>
      </button>)}</div>
      <div className="box stack">
        {!p?<><h3>{type==='commerce'?'Look up a record':'Channel setup'}</h3><p>{type==='commerce'?'Select a provider to review setup or check a record. These lookups are read-only.':'Select a channel for setup details. Once configured, reply to incoming conversations from the inbox.'}</p></>:<>
          <h3>{p.name}</h3><p>{p.description}</p>
          {!!p.fields?.length&&<div><b>Required fields</b><div className="mgTokens">{p.fields.map(field=><code key={field}>{field}</code>)}</div></div>}
          {!demo&&p.type==='channel'&&<p>Reply from the inbox after confirming consent. Review the delivery status with your provider.</p>}
          {!demo&&p.type==='commerce'&&p.configured&&manager(data)&&<form className="stack" onSubmit={lookup}>
            <label className="mgField">Provider reference<input required value={reference} maxLength={180} disabled={busy} onChange={e=>{setReference(e.target.value);setResult(null)}}/></label>
            <p>Verify customer ownership before sharing the result.</p>
            <button className="btn primary" disabled={busy||!reference.trim()}>Check status</button>
            {result&&<div className="mgInset stack" role="status">{['number','status','tracking','carrier'].filter(k=>result[k]).map(k=><div key={k}><span className="mgMeta">{k[0].toUpperCase()+k.slice(1)}</span><div>{result[k]}</div></div>)}</div>}
          </form>}
          {!demo&&!manager(data)&&<p>Contact your supervisor for provider lookups or setup changes.</p>}
        </>}
      </div>
    </div>
  </div>
}

const recipes={
  Tracking:['Where can I find my tracking number?','Open My orders and select the order to see its status. When tracking is available, it appears with the order.'],
  'Delayed delivery':['What can I do about a late delivery?','Check My orders for an updated shipping status. If the expected delivery window has passed, include the expected date in your request.'],
  'Missing package':['What should I do about a missing package?','Check nearby safe locations and any delivery photo. If you cannot find the package, submit a request and include the date and carrier.'],
  'Damaged item':['How can I report damage?','Keep the packaging and attach a clear photo of the damage if safe. Avoid including your address or payment details in the photo.'],
  'Wrong item':['What if I received the wrong item?','Please tell us which item you expected and what arrived. Include a photo of the product label if possible.'],
  Exchange:['How do I ask for an exchange?','Include the original item and your preferred size, color or replacement. Wait for instructions before sending the item back.'],
  Return:['How do I start a return?','Select Returns & exchanges and identify the item and reason for your return. Wait for the team to confirm what to do next.'],
  Refund:['Where can I ask about a refund?','Choose Payments & refunds, then Refund request. Include the item and the date of any previous return.'],
  'Payment dispute':['How can I report an unfamiliar charge?','Use Payments & refunds to request a review. Include the charge date and amount. Keep full card numbers and security codes private.'],
  Cancellation:['Can I cancel an order?','Contact support as soon as possible. We will check the fulfillment status before confirming whether cancellation is available.'],
  'Address change':['Can I change my delivery address?','Contact support promptly to check if shipping details can still be updated. Do not post your address in a public review.'],
  'Account access':['How can I get help with my account?','Sign in with the account you used to place the order. Never share your password or a verification code.'],
  'Product question':['How do I ask about a product?','Include the product name or listing link and the detail you want checked, such as sizing, materials or availability.'],
  'Human support':['How can I contact a person?','Open My requests and select your conversation. Choose Request an agent, or use New request to start a separate conversation.'],
  'General inquiry':['Where can I find help?','Search the help center or start a chat with MercAI. You can track signed-in conversations under My requests.']
}
const emptyArticle={title:'',text:''}
function Knowledge({data,act,busy,toast}){
  const [article,setArticle]=useState(emptyArticle),[q,setQ]=useState(''),[drafts,setDrafts]=useState(false)
  const editor=useRef(null)
  const counts=new Map()
  for(const ticket of data.tickets){
    const intent=ticket.analysis?.intent
    if(Object.hasOwn(recipes,intent))counts.set(intent,(counts.get(intent)||0)+1)
  }
  const ranked=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,5)
  function edit(values){
    setArticle(values)
    editor.current?.scrollIntoView({block:'nearest'})
    editor.current?.focus({preventScroll:true})
  }
  async function save(e){
    e.preventDefault()
    const publish=e.nativeEvent.submitter?.name==='publish'
    const payload={action:'article',title:article.title.trim(),text:article.text.trim(),publish}
    if(article.id)payload.id=article.id
    if(article.published&&!publish)return
    if(await act(payload)){
      setArticle(emptyArticle);setQ('');setDrafts(!publish);toast(publish?'Article published.':'Draft saved for review.')
    }
  }
  const rows=filter(drafts?data.drafts:data.articles,q,['title','body'])
  return <div className="mgColumns">
    <div className="box stack">
      <Heading icon={BookOpen}>Help articles</Heading>
      <div className="row">{[false,true].map(d=><button key={String(d)} aria-pressed={drafts===d} className={'btn'+(drafts===d?' primary':'')} onClick={()=>setDrafts(d)}>{d?'Drafts':'Published'} · {(d?data.drafts:data.articles).length}</button>)}</div>
      <Find query={q} setQuery={setQ} label="Find an article"/>
      {!rows.length&&<Empty>{q?'No matching articles.':drafts?'No drafts waiting for review.':'No articles published yet.'}</Empty>}
      <div>{rows.map(a=>{
        const standard=!drafts&&defaults.some(d=>d.id===a.id)
        return <div className="mgLine" key={a.id}>
          <b>{a.title}</b><p className="mgProse">{a.body}</p>
          <button className="mgLink" onClick={()=>edit({id:manager(data)&&!standard?a.id:undefined,title:a.title,text:a.body,published:manager(data)&&!standard&&!drafts})}>
            <Pencil size={15}/>{standard||!manager(data)?'Use as template':drafts?'Review draft':'Edit article'}
          </button>
        </div>
      })}</div>
    </div>
    <div className="stack">
      <form className="box stack" onSubmit={save}>
        <div className="row spreadCC"><h3>{article.id?article.published?'Edit article':'Review draft':'New article'}</h3>{(article.title||article.text)&&<button className="mgLink" type="button" onClick={()=>setArticle(emptyArticle)}>Clear</button>}</div>
        <label className="mgField">Question<input required maxLength={140} ref={editor} value={article.title} onChange={e=>setArticle({...article,title:e.target.value})}/></label>
        <label className="mgField">Answer<textarea rows={7} required maxLength={3200} value={article.text} onChange={e=>setArticle({...article,text:e.target.value})}/></label>
        <p>{manager(data)?'Published answers are visible to customers and available to MercAI. Review for accuracy and remove any private details.':'Submit a draft for supervisor review. Leave out customer and order details.'}</p>
        <div className="row">
          {!article.published&&<button disabled={busy||!article.text.trim()||!article.title.trim()} name="draft" className="btn">Save draft</button>}
          {manager(data)&&<button disabled={busy||!article.text.trim()||!article.title.trim()} name="publish" className="btn primary"><Check size={16}/>{article.published?'Publish changes':'Approve and publish'}</button>}
        </div>
      </form>
      <div className="box stack">
        <Heading icon={Sparkles}>Suggested answers</Heading>
        <p>Start a draft from a frequent topic. Suggestions use issue counts and exclude customer messages.</p>
        {!ranked.length&&<Empty>Suggestions appear after tickets arrive.</Empty>}
        {ranked.map(([intent,n])=><div key={intent} className="row spreadCC"><div><b>{intent}</b><div className="mgMeta">{n.toLocaleString()} {n===1?'ticket':'tickets'}</div></div>
          <button className="btn" onClick={()=>edit({title:recipes[intent][0],text:recipes[intent][1]})}>Generate draft</button></div>)}
      </div>
    </div>
  </div>
}

export default function Management(props){
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  async function act(payload){
    if(lock.current)return null
    lock.current=true;setBusy(true)
    try{return await props.act(payload)}
    finally{lock.current=false;setBusy(false)}
  }
  const View={Team,Security,Integrations,'Knowledge base':Knowledge}[props.page]
  return <div className="mgmt">{View&&<View key={props.data.tenant.id+':'+props.data.me.email+':'+props.demo} {...props} act={act} busy={busy}/>}</div>
}
