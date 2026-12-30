'use client'
import React,{useState,useEffect,useRef} from 'react'
import {ChartNoAxesCombined,ShoppingBag,BookOpen,LayoutDashboard,Inbox,ShieldCheck,UsersRound,MessagesSquare,Sun,Moon,Search,Bell,FlaskConical,PanelsTopLeft,Plus,X,ChevronsUpDown,Menu,Plug,Headset,ClipboardCheck,Check,Ellipsis,UserRound,Settings2,ChevronDown,ExternalLink,ContactRound} from 'lucide-react'
import Portal,{Mark} from './Portal'
import Lab from './Lab'
import Reports,{groups,date} from './Reports'
import {TicketList,Thread,Legacy,Avatar,Tag,matches} from './Inbox'
import Management from './Management'
import {demoData,simulate} from './demo.mjs'
import {home,signedOut} from './model.mjs'
import './desk.css'
const route=(tenant,view='')=>'/care?tenant='+encodeURIComponent(tenant)+(view?'&view='+view:'')
export default function Care(){
 const [data,D]=useState(null),[dark,K]=useState(false),[view,V]=useState(''),[error,E]=useState(''),[message,M]=useState(''),[tenant,T]=useState(home)
 const ref=useRef(),timer=useRef(),last=useRef(0)
 const toast=msg=>{M(msg);clearTimeout(timer.current);timer.current=setTimeout(()=>M(''),4000)}
 const toggleTheme=()=>{localStorage.setItem('careTheme',dark?'light':'dark');K(!dark)}
 const demo=view==='demo',desk=demo||view==='desk'
 const endpoint=(t,v)=>'/api/care?tenant='+encodeURIComponent(t)+(v==='desk'?'&mode=desk':'')
 async function read(t,v){
  const serial=++last.current
  const res=await fetch(endpoint(t,v),{cache:'no-store'})
  if(!(res.headers.get('content-type')||'').includes('application/json'))throw Error('The support service is temporarily unavailable.')
  const result=await res.json()
  if(!res.ok)throw Error(result.error||'Please try again.')
  if(serial===last.current){D(result);E('');ref.current=result}
 }
 useEffect(()=>{
  const q=new URLSearchParams(location.search),v=q.get('view')||'',t=q.get('tenant')||home
  V(v);T(t);K(localStorage.getItem('careTheme')==='dark')
  if(v==='demo'){ref.current=demoData();D(ref.current);return}
  const update=()=>read(t,v).catch(e=>E(e.message))
  update()
  const id=setInterval(()=>{if(!document.hidden&&ref.current?.me&&!ref.current.locked)update()},13000)
  return ()=>clearInterval(id)
 },[])
 async function act(input,silent=false){
  if(input.action==='refresh'){if(!demo)await read(tenant,view);toast(input.count+' updated');return true}
  if(demo){
   const next={...ref.current},result=simulate(next,input)
   ref.current=next;D(next);if(!silent)toast('Demo updated · resets on reload');return result
  }
  const {file,...payload}=input
  const headers={},form=new FormData()
  if(file){form.append('data',JSON.stringify(payload));form.append('file',file)}
  else headers['Content-Type']='application/json'
  const response=await fetch(endpoint(tenant,view),{method:'POST',headers,body:file?form:JSON.stringify(payload)})
  const res=await response.json()
  if(!response.ok){read(tenant,view).catch(()=>{});throw Error(res.error||'Could not save. Try again.')}
  if(!silent){
   try{await read(tenant,view)}catch{toast('Saved. Refresh to see the change.');return res}
   if(desk&&!['lookup','investigate','factor'].includes(input.action))toast('Saved')
  }
  return res
 }
 async function safe(...args){try{return await act(...args)}catch(e){toast(e.message||'Could not complete the action.');return null}}
 const openDesk=()=>location.assign(route(tenant,data.me&&data.me.role!=='Customer'?'desk':'demo'))
 const portal=route(tenant)
 const banner=message||error
 const feedback=banner?<div className="ccFeedback" role="status">{banner}</div>:null
 if(!data&&!error)return <div className="ccLoad"><Mark/>Opening Customer Care…</div>
 if(!data||data.locked||desk&&(!data.me||data.me.role==='Customer')){
  const lock=data?.locked
  return <div className="ccdesk"><div className="ccLoad"><Mark/><h2>{lock?'Unlock your workspace':error?'Customer Care is unavailable':'Agent workspace'}</h2>
  <p>{lock?'Use your six-digit authenticator code.':error||'Sign in with an authorized team account to access live conversations.'}</p>
  {lock?<form className="row" onSubmit={e=>{e.preventDefault();safe({action:'unlock',code:e.target.elements.otp.value})}}><input name="otp" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" placeholder="Six-digit code" required/><button className="btn primary">Unlock</button></form>:error?<button className="btn" onClick={()=>location.reload()}>Retry</button>:<a className="btn primary" target="_top" href={'/signin-with-chatgpt?return_to='+encodeURIComponent(route(tenant,'desk'))}>Staff sign in</a>}
  <a href={portal}>Customer portal</a><a href="/care?view=demo">Explore demo</a></div>{message&&feedback}</div>
 }
 return <>{!desk?<Portal {...{data,dark,toggleTheme,act,openDesk,toast}}/>:<Desk {...{data,dark,toggleTheme,demo,toast,portal}} act={safe}/>}{feedback}</>
}
function Desk({data,dark,toggleTheme,demo,toast,act,portal}){
 const owner=data.me.role==='Owner',manager=data.me.role!=='Agent'
 const [page,P]=useState(owner?'Overview':'Inbox'),[id,I]=useState(''),[panel,Z]=useState(''),[mobile,U]=useState(false),[search,Q]=useState(''),[daysN,setDays]=useState(7)
 const ref=useRef()
 const {tickets}=data,active=tickets.filter(t=>t.status!=='Resolved'),pending=tickets.filter(t=>t.approval?.state==='Pending')
 const notices=active.filter(t=>t.status==='Escalated'||t.approval?.state==='Pending'||t.followup&&t.followup<Date.now())
 const go=(p,q='',id='')=>{P(p);I(id);Z('');U(false);Q(q);window.scrollTo(0,0)}
 const open=k=>{if(!tickets.some(t=>t.id===k))return toast('Ticket is outside this view.');go('Inbox','',k)}
 const filter=s=>go('Inbox',s)
 const t=tickets.find(t=>t.id===id)
 const groupsNav=[['Workspace',...(owner?[['Overview',LayoutDashboard]]:[]),['Inbox',Inbox,active.length],['Customers',ContactRound],['Approvals',ClipboardCheck,pending.length],['Knowledge base',BookOpen]],['Insights',...(owner?[['Analytics',ChartNoAxesCombined]]:[]),['Training lab',FlaskConical]],['Management',['Team',UsersRound],['Integrations',Plug],['Security',ShieldCheck]]]
 const ctx={data,act,demo,toast,open,page}
 useEffect(()=>{
 const key=e=>{if(e.key==='Escape'){Z('');U(false);Q('')}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();ref.current?.focus()}}
 addEventListener('keydown',key);return()=>removeEventListener('keydown',key)
 },[])
 const keys=['Overview','Analytics'].includes(page)
 const results=search?tickets.filter(t=>matches(t,search)).slice(0,6):[]
 const guides=search?data.articles.filter(a=>(a.title+a.body).toLowerCase().includes(search.toLowerCase())).slice(0,3):[]
 return <div className={'ccdesk'+(dark?' darkCC':'')}>
 {mobile&&<button aria-label="Close menu" className="veilCC" onClick={()=>U(false)}/>}
 <div className={'railCC'+(mobile?' visible':'')}>
 <button className="brandCC" onClick={()=>go(owner?'Overview':'Inbox')}><Mark/><span>MercAI<small>Customer Care</small></span></button>
 <button className="tenantCC" onClick={()=>Z('Workspaces')}><span><ShoppingBag size={18}/></span><b>{data.tenant.name}</b><ChevronsUpDown size={16}/></button>
 <div className="navCC">{groupsNav.map(([label,...items])=><div key={label}><small>{label}</small>{items.map(([v,Icon,count])=><button className={page===v?'chosen':''} key={v} onClick={()=>go(v)}><Icon size={19}/>{v}{count>0&&<strong>{count}</strong>}</button>)}</div>)}</div>
 <div className="railEnd"><a href={portal}><Headset size={19}/>Customer portal<ExternalLink size={15}/></a>
 <button onClick={()=>Z('Profile')}><Avatar name={data.me.name}/><b>{data.me.name}<small>{data.me.role}</small></b><Ellipsis size={18}/></button></div></div>
 <div className="mainCC">
 <div className="barCC"><button className="square mobileCC" aria-label="Open menu" onClick={()=>U(true)}><Menu size={20}/></button>
 <div className="searchCC"><Search size={19}/><input ref={ref} type="search" placeholder="Search tickets, customers, articles…" aria-label="Search workspace" value={search} onFocus={()=>Z('search')} onChange={e=>{Q(e.target.value);Z('search')}} onKeyDown={e=>{if(e.key==='Enter')filter(search)}}/><kbd>⌘ K</kbd>
 {panel==='search'&&search&&<><button aria-label="Close search" className="veilCC clearCC" onClick={()=>Z('')}/><div className="box popCC">{results.map(t=><button key={t.id} onClick={()=>open(t.id)}><b>{t.name}</b>{t.subject}</button>)}{guides.map(a=><details key={a.id}><summary>{a.title}</summary><p>{a.body}</p></details>)}<button className="linkCC" onClick={()=>filter(search)}>Search all tickets</button></div></>}
 </div>
 <div className="row toolsCC">{demo?<button className="trainingCC" onClick={()=>Z('Profile')}><FlaskConical size={15}/>Demo<span> data</span></button>:<span className="liveCC">Live</span>}
 <button aria-label="Change theme" onClick={toggleTheme}>{dark?<Sun size={20}/>:<Moon size={20}/>}</button><button aria-label="Notifications" className="bellCC" onClick={()=>Z('Notifications')}><Bell size={20}/>{notices.length>0&&<i/>}</button><button aria-label="Profile" onClick={()=>Z('Profile')}><Avatar name={data.me.name}/></button></div>
 </div>
 <div className="contentCC">
 {keys?<Reports {...{data,filter,detail:page==='Analytics',act,daysN,setDays,toast}}/>:!t&&<div className="spreadCC headCC"><h1>{page}</h1>{page==='Inbox'&&<button className="btn primary" onClick={()=>Z('New ticket')}><Plus size={17}/>New ticket</button>}</div>}
 {page==='Overview'&&<TicketList {...ctx} compact filter={filter}/>}
 {page==='Inbox'&&(t?<Thread key={t.id} t={t} {...ctx} close={()=>filter('')}/>:<>{search&&<button className="btn" onClick={()=>Q('')}>{search} <X size={15}/></button>}<TicketList {...ctx} filter={filter} search={search}/>{data.legacy.length>0&&<Legacy {...ctx}/>}</>)}
 {page==='Customers'&&<div className="box stack"><h3>Customer directory</h3><small>Grouped by customer account. Open a row for their tickets.</small>{groups(tickets,t=>t.owner||t.email).map(([k,n])=>{const first=tickets.find(t=>(t.owner||t.email)===k);return <button className="spreadCC directoryCC" key={k} onClick={()=>filter(first.email||first.name)}><span className="row"><Avatar name={first.name}/>{first.name}<small>{first.email}</small></span>{n} tickets · {first.analysis.sentiment}</button>})}</div>}
 {page==='Approvals'&&<div className="box stack"><p>Refund and account change decisions require owner review. Approval never moves funds.</p>{!pending.length&&<b>All caught up</b>}{tickets.filter(t=>t.approval).map(t=><button key={t.id} className="spreadCC directoryCC" onClick={()=>open(t.id)}><span>{t.id} · {t.approval.reason}</span><Tag v={t.approval.state}/></button>)}</div>}
 {page==='Training lab'&&<Lab toast={toast}/>}
 {['Team','Integrations','Security','Knowledge base'].includes(page)&&<Management key={page} {...ctx}/>}
 </div></div>
 {panel&&panel!=='search'&&<div className="veilCC dialogCC" onMouseDown={e=>{if(e.target===e.currentTarget)Z('')}}><div role="dialog" aria-modal="true" aria-label={panel} className="box stack">
 <div className="spreadCC"><h2>{panel}</h2><button className="square" aria-label="Close" onClick={()=>Z('')}><X size={18}/></button></div>
 {panel==='Notifications'&&<>{!notices.length&&<p>No urgent items.</p>}{notices.slice(0,40).map(t=><button className="stack directoryCC" key={t.id} onClick={()=>open(t.id)}><b>{t.subject}</b><small>{t.status} · {t.id} · {date(t.updated)}</small></button>)}</>}
 {panel==='Profile'&&<><b>{data.me.name} · {data.me.role}</b><p>{demo?'You are exploring fictional customer data. All changes reset on reload. No messages leave this workspace.':data.me.email}</p><a className="btn" href={portal}>Customer portal</a>{demo?<a className="btn primary" href="/care?view=desk">Open live workspace</a>:<><a className="btn" href="/care?view=demo">Explore demo</a><a target="_top" href="/signout-with-chatgpt?return_to=/care">Sign out</a></>}</>}
 {panel==='Workspaces'&&<>{data.teams.map(team=><a className="btn" key={team.id} href={demo?'/care?view=demo':route(team.id,'desk')}>{team.name}{team.id===data.tenant.id&&<Check size={17}/>}</a>)}
 {!owner&&<p>Open the link supplied by your workspace owner.</p>}
 {demo?<p>Business workspaces can be created by the owner on the live site.</p>:<><small>Customer link</small><input readOnly value={location.origin+portal} onClick={e=>e.target.select()}/>{owner&&<form className="stack" onSubmit={async e=>{e.preventDefault();const r=await act({action:'tenant',name:e.target.elements.org.value});if(r)location.assign(route(r.id,'desk'))}}><input name="org" placeholder="New business name" required/><button className="btn primary">Create workspace</button></form>}</>}</>}
 {panel==='New ticket'&&<form className="stack" onSubmit={async e=>{e.preventDefault();const r=await act({action:'create',...Object.fromEntries(new FormData(e.target)),human:true});if(r)open(r.id)}}><p>{demo?'Create a sample ticket in this tab.':'Open an internal request under your own account.'}</p><input required name="subject" placeholder="Subject"/><textarea required name="text" rows="5" placeholder="Describe the issue"/><button className="btn primary">Create ticket</button></form>}
 </div></div>}
 </div>
}
