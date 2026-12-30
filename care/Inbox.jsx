import React,{useState} from 'react'
import {Sparkles,Paperclip,Flag,Clock3,X,CheckCircle2,Send,Star,Inbox,Package,ChevronDown,MessageCircle,Mail,Phone,Camera as Instagram,MessagesSquare,ExternalLink,Ellipsis} from 'lucide-react'
import {priorities,statuses,sla} from './model.mjs'
import {date,duration} from './Reports'
export const ago=d=>{const n=Math.max(0,(Date.now()-d)/60000);return n<1?'Just now':n<60?Math.floor(n)+'m ago':n<1440?Math.floor(n/60)+'h ago':Math.floor(n/1440)+'d ago'}
export function Avatar({name=''}){return <span className="avatar" style={{'--avatar':['#7853df','#1383c2','#d17136','#bf4e91','#218774'][name.charCodeAt(0)%5]}}>{name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()}</span>}
export function Tag({v}){return <span className={'pill p'+v.replaceAll(' ','')}>{v}</span>}
const channelIcons={'Live chat':MessageCircle,Email:Mail,Phone,Instagram,WhatsApp:MessagesSquare}
export const matches=(t,q)=>!q||[t.subject,t.name,t.email,t.channel,t.status,t.id,t.order,t.analysis?.intent,t.assignee,t.priority,...t.messages.map(m=>m.text)].join(' ').toLowerCase().includes(q.trim().toLowerCase())
export function TicketList({data,open,compact,filter,search='',act}){
 const [status,S]=useState('All statuses'),[priority,P]=useState('All priorities'),[selected,set]=useState([]),[limit,L]=useState(25)
 const tickets=data.tickets.filter(t=>matches(t,search)&&(status.startsWith('All')||status===t.status)&&(priority.startsWith('All')||priority===t.priority)).slice().sort((a,b)=>b.updated-a.updated)
 const shown=tickets.slice(0,compact?6:limit)
 async function bulk(v){
 if(!v)return
 const ids=shown.filter(t=>selected.includes(t.id))
 let n=0
 for(let t of ids){if(await act({action:'update',id:t.id,rev:t.rev,status:v},true))n++}
 set([]);await act({action:'refresh',count:n})
 }
 return <div className="box ticketList">
 <div className="spreadCC"><h3>{compact?'Recent tickets':tickets.length+' tickets'}</h3>
 {compact?<button className="linkCC" onClick={()=>filter('')}>View all tickets</button>:<div className="row">
 {selected.length>0&&<select aria-label="Update selected" value="" onChange={e=>bulk(e.target.value)}><option value="">Update selected ({selected.length})</option>{statuses.map(v=><option key={v}>{v}</option>)}</select>}
 <select aria-label="Filter status" value={status} onChange={e=>{S(e.target.value);set([])}}>{['All statuses',...statuses].map(s=><option key={s}>{s}</option>)}</select>
 <select aria-label="Filter priority" value={priority} onChange={e=>{P(e.target.value);set([])}}>{['All priorities',...priorities].map(s=><option key={s}>{s}</option>)}</select></div>}</div>
 <div className="scrollCC"><table><thead><tr>{!compact&&<th><input type="checkbox" aria-label="Select visible" checked={!!shown.length&&shown.every(t=>selected.includes(t.id))} onChange={e=>set(e.target.checked?shown.map(t=>t.id):[])}/></th>}
 {['Customer','Subject','Channel','Priority','Status','Updated'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
 {shown.map(t=>{const Icon=channelIcons[t.channel]||MessagesSquare;return <tr key={t.id} onClick={()=>open(t.id)}>
 {!compact&&<td onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={'Select '+t.id} checked={selected.includes(t.id)} onChange={e=>set(e.target.checked?[...selected,t.id]:selected.filter(x=>x!==t.id))}/></td>}
 <td><button><Avatar name={t.name}/>{t.name}</button></td><td><span className="subject">{t.subject}</span></td>
 <td><Icon size={16}/> {t.channel}</td><td><span className={'flag f'+t.priority}><Flag size={14} fill="currentColor"/>{t.priority}</span></td><td><Tag v={t.status}/></td><td>{ago(t.updated)}</td></tr>})}</tbody></table></div>
 {!shown.length&&<div className="emptyCC"><Inbox/><b>{data.tickets.length?'No matching tickets':'Your inbox is clear'}</b><small>{data.tickets.length?'Try a different search or filter.':'New support requests will appear here.'}</small></div>}
 {!compact&&tickets.length>limit&&<button className="btn" onClick={()=>L(limit+25)}>Load more tickets</button>}
 </div>
}
export function Thread({t,data,act,close,open,demo}){
 const [reply,set]=useState(''),[note,N]=useState(false),[file,F]=useState(null),[order,O]=useState(),[busy,B]=useState(false),[approval,A]=useState('')
 const owner=data.me.role==='Owner',supervisor=data.me.role!=='Agent',external=t.channel!=='Live chat'&&!demo
 const update=patch=>act({action:'update',rev:t.rev,id:t.id,...patch})
 const due=t.followup||t.created+sla(t.priority),analysis=t.analysis
 async function send(e){
  e.preventDefault()
  if(busy||!reply.trim())return
  if(external&&!note&&!confirm('Send this reply via '+t.channel+' to the verified contact?'))return
  B(true)
  const ok=await act({action:'message',id:t.id,rev:t.rev,file,note,text:reply,confirm:external&&!note})
  B(false)
  if(ok){set('');F(null)}
 }
 return <div className="stack">
 <div className="spreadCC"><div className="row"><button className="btn" onClick={close}>All tickets</button><b>{t.id}</b><Tag v={t.status}/></div><button className="btn primary" onClick={()=>update({status:t.status==='Resolved'?'Open':'Resolved'})}><CheckCircle2 size={17}/>{t.status==='Resolved'?'Reopen':'Resolve ticket'}</button></div>
 <div className="threadCC"><div className="stack">
 <div className="box stack"><h2>{t.subject}</h2><div className="row"><Avatar name={t.name}/><b>{t.name}</b><small>{t.email} · {t.channel}</small></div>
 {t.guest&&<small>Guest request · This browser has no verified account or purchase. Verify ownership before discussing private order details.</small>}
 <div className="messagesCC">{t.messages.map((m,i)=><div key={i} className={'msgCC '+m.kind}><div className="spreadCC"><b>{m.kind==='bot'?'MercAI':m.name}{m.kind==='note'?' · Internal note':''}</b><small>{date(m.at)}</small></div><p>{m.text}</p>{m.file&&!demo&&<a className="linkCC" href={'/api/care?tenant='+data.tenant.id+'&file='+m.file.id}><Paperclip size={16}/>{m.file.name}</a>}</div>)}</div>
 <form className="stack" onSubmit={send}><div className="row">{['Reply','Internal note'].map((v,i)=><button key={v} className={note===!!i?'linkCC':''} type="button" onClick={()=>N(!!i)}>{v}</button>)}</div>
 <textarea value={reply} onChange={e=>set(e.target.value)} required maxLength={3200} rows="4" placeholder={note?'Write a note for the team…':'Write your reply…'}/>
 <div className="row"><button className="btn" type="button" onClick={()=>set('Hi '+t.name.split(' ')[0]+',\n\n'+analysis.reply+'\n\nThank you,\n'+data.me.name)}><Sparkles size={16}/>Draft reply</button>
 {!demo&&(!external||note)&&<label className="btn"><Paperclip size={16}/>{file?.name||'Attach'}<input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={e=>F(e.target.files[0])}/></label>}
 <button disabled={busy} className="btn primary"><Send size={16}/>{note?'Save note':external?'Send via '+t.channel:'Send reply'}</button></div></form>
 </div>
 <div className="box stack"><h3>Owner review</h3>
 {t.approval&&<><p>{t.approval.reason} · {t.approval.state}</p>{owner&&t.approval.state==='Pending'&&<div className="row">{['Approved','Declined'].map(s=><button className="btn" key={s} onClick={()=>update({decision:s})}>{s==='Approved'?'Approve request':'Decline'}</button>)}</div>}</>}
 {t.approval?.state!=='Pending'&&<form className="row" onSubmit={async e=>{e.preventDefault();if(await update({request:approval}))A('')}}><input value={approval} onChange={e=>A(e.target.value)} required placeholder="Refund or account change"/><button className="btn">Request approval</button></form>}
 <small>Approval records a decision. Carry out any refund or account change in the authorized system.</small></div></div>
 <div className="stack"><div className="box stack aiCard"><h3><Sparkles size={19}/> MercAI insights</h3><p>{analysis.summary}</p><b>Suggested next step</b><p>{analysis.action}</p>
 {analysis.flags.map(f=><small key={f}>• {f}</small>)}{t.duplicate&&<button className="linkCC" onClick={()=>open(t.duplicate)}>Related ticket {t.duplicate}</button>}
 {t.order&&<button className="btn" onClick={async()=>O(await act({action:'investigate',id:t.id}))}><Package size={17}/>Check linked order</button>}
 {order&&<p>#{order.number} · {order.status}<br/>{order.items}<br/>{order.tracking}</p>}</div>
 <div className="box stack"><h3>Ticket details</h3>
 {t.status!=='Resolved'&&<small><Clock3 size={15}/> {t.followup?'Follow-up due '+date(due):t.firstReply?'First reply in '+duration((t.firstReply-t.created)/60000):due<Date.now()?'First response overdue':'Reply by '+date(due)}</small>}
 {[['Status','status',statuses],['Priority','priority',priorities],['Assign to','assignee',[...new Set(['',data.me.email,...data.members.filter(m=>m.status!=='Disabled').map(m=>m.id),t.assignee||''])]]].map(([label,k,options])=><label className="field" key={k}>{label}<select value={t[k]||''} onChange={e=>update({[k]:e.target.value})}>{options.map(v=><option key={v} value={v}>{v||'Unassigned'}</option>)}</select></label>)}
 <label className="field">Schedule follow-up<select value="" onChange={e=>{if(e.target.value)update({followup:Date.now()+Number(e.target.value)*3600000})}}><option value="">Choose a reminder</option>{[1,4,24,48,72].map(v=><option value={v} key={v}>{v} {v===1?'hour':'hours'}</option>)}</select></label>
 {supervisor&&<label className="field">Quality review<select value={t.qa||''} onChange={e=>update({qa:Number(e.target.value)})}><option disabled value="">Rate handling</option>{[1,2,3,4,5].map(v=><option key={v} value={v}>{v} / 5</option>)}</select></label>}</div></div>
 </div></div>
}
export function Legacy({data,act}){
 const [id,S]=useState(null)
 return <div className="box stack"><h3>Marketplace requests & disputes</h3>{data.legacy.map(t=><div key={t.id} className="stack"><button className="spreadCC" onClick={()=>S(id===t.id?null:t.id)}><b>{t.name} · {t.kind}</b>{t.status} · {date(t.created)}</button>{id===t.id&&<><p>{t.text}</p><p>{t.answer}</p>{t.kind==='ticket'&&t.status==='Open'&&<form className="row" onSubmit={async e=>{e.preventDefault();if(await act({action:'legacy',id,text:e.target.elements.reply.value}))S(null)}}><input name="reply" placeholder="Reply to customer" required/><button className="btn">Reply & close</button></form>}</>}</div>)}</div>
}
