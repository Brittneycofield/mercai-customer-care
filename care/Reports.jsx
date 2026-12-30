import React,{useId,useState} from 'react'
import {MessagesSquare,Clock3,Inbox,Star,CheckCheck,CalendarDays,Download,ChartNoAxesCombined,SlidersHorizontal,TrendingUp,TrendingDown,Sparkles} from 'lucide-react'
import {metrics} from './model.mjs'
export const shortDate=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric'})
export const date=d=>shortDate(d)+' · '+new Date(d).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})
export const duration=x=>x==null?'—':x<1?Math.round(x*60)+'s':x<60?Math.floor(x)+'m '+Math.floor((x%1)*60)+'s':(x/60).toFixed(1)+'h'
export const pct=x=>x==null?'—':x.toFixed(1)+'%'
export function csv(name,rows){
 const data=rows.map(row=>row.map(v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')
 const link=document.createElement('a');link.download=name+'.csv';link.href=URL.createObjectURL(new Blob([data],{type:'text/csv'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const palette=['#7042f4','#4ba4ff','#2fc4a5','#ffad53','#e875b5','#9c96bd','#f06776']
const day=86400000
function curve(pts){
 return pts.map(([x,y],i)=>{if(!i)return 'M'+x+' '+y;const [px,py]=pts[i-1],dx=(x-px)*.48;return 'C'+(px+dx)+' '+py+' '+(x-dx)+' '+y+' '+x+' '+y}).join('')
}
function Line({values,max,stroke,fill=true}){
 const id='cc'+useId().replace(/[^a-z0-9]/gi,''), path=curve(values.map((v,i)=>[i*500/(values.length-1),99-(v||0)/max*96]))
 return <svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop stopColor={stroke} stopOpacity=".2"/><stop offset="1" stopColor={stroke} stopOpacity=".01"/></linearGradient></defs>
 {fill&&<path d={path+'L500 100H0Z'} fill={'url(#'+id+')'}/>}
 <path d={path} fill="none" stroke={stroke} strokeWidth="2.4" vectorEffect="non-scaling-stroke" strokeLinecap="round"/></svg>
}
function Volume({days,rows}){
 const [at,set]=useState(null),[show,setShow]=useState([true,true])
 const counts=rows.map(a=>a.total),solved=rows.map(a=>a.closed)
 const max=Math.max(4,Math.ceil(Math.max(...counts)/4)*4)
 return <div className="box volume"><div className="spreadCC"><h3>Ticket volume</h3><div className="row keys">{['Received','Resolved'].map((v,i)=><button key={v} aria-pressed={show[i]} onClick={()=>setShow(show.map((s,n)=>i===n?!s:s))}><i style={{background:palette[i]}}/>{v}</button>)}</div></div>
 <div className="plot" onMouseLeave={()=>set(null)}>{[4,3,2,1,0].map(v=><div key={v} style={{top:(4-v)*25+'%'}} className="rule"><span>{v*max/4}</span></div>)}
 {show[0]&&<Line values={counts} max={max} stroke={palette[0]}/>}{show[1]&&<Line values={solved} max={max} stroke={palette[1]} fill={false}/>}
 {days.map((d,i)=><button key={i} className="hit" style={{left:i*100/(days.length-1)+'%',width:100/days.length+'%'}} onFocus={()=>set(i)} onClick={()=>set(i)} onMouseEnter={()=>set(i)} onBlur={()=>set(null)} aria-label={shortDate(d)+' · '+counts[i]+' received · '+solved[i]+' resolved'}>{(i%Math.ceil(days.length/7)===0&&days.length-i>Math.floor(days.length/9)||i===days.length-1)&&<span>{shortDate(d)}</span>}</button>)}
 {at!==null&&days[at]&&<div className="tip" style={{left:Math.max(0,Math.min(68,at*100/(days.length-1)))+'%'}}>{shortDate(days[at])}<br/>{counts[at]} received<br/>{solved[at]} resolved</div>}
 </div></div>
}
export function groups(tickets,get){
 const map=new Map()
 for(let t of tickets){const k=get(t)||'Other';map.set(k,(map.get(k)||0)+1)}
 return [...map].sort((a,b)=>b[1]-a[1])
}
function Channels({tickets,filter}){
 const list=groups(tickets,t=>t.channel);let sum=0
 const segments=list.map(([k,n],i)=>{const start=sum;sum+=100*n/tickets.length;return palette[i%7]+' '+start+'% '+Math.max(start,sum-.65)+'%, var(--card) 0 '+sum+'%'}).join(',')
 return <div className="box"><h3>Support channels</h3><div className="donutGrid"><div className="ring" style={{background:segments?'conic-gradient('+segments+')':'var(--line)'}}><div><b>{tickets.length.toLocaleString()}</b><small>Tickets</small></div></div><div className="stack">{list.map(([k,n],i)=><button className="channel" key={k} onClick={()=>filter(k)}><i style={{background:palette[i%7]}}/>{k}<strong>{Math.round(100*n/tickets.length)}%</strong></button>)}{!list.length&&<small>No tickets in this period</small>}</div></div></div>
}
export default function Reports({data,filter,detail,act,daysN,setDays,toast}){
 const [choice,setChoice]=useState(false),[hidden,hide]=useState(()=>JSON.parse(localStorage.getItem('careHide')||'[]'))
 const end=new Date().setHours(0,0,0,0)+day,start=end-daysN*day
 const days=Array.from({length:daysN},(_,i)=>start+i*day)
 const tickets=data.tickets.filter(t=>t.created>=start)
 const m=metrics(tickets),prev=metrics(data.tickets.filter(t=>t.created>=start-daysN*day&&t.created<start))
 const rows=days.map(d=>metrics(tickets.filter(t=>t.created>=d&&t.created<d+day)))
 const keys=[['Total tickets','total',MessagesSquare,palette[0]],['Open tickets','open',Inbox,palette[1]],['Avg. first reply','reply',Clock3,'#09ad90'],['Satisfaction','csat',Star,'#f5992f'],['Resolved','closed',CheckCheck,palette[2]]]
 const value=(m,k)=>k==='reply'?duration(m.reply):k==='csat'?m.csat?.toFixed(2)||'—':m[k].toLocaleString()
 const intents=groups(tickets,t=>t.analysis.intent)
 const total=k=>data.ledger.filter(e=>e.status===k&&e.updated>=start).reduce((s,t)=>s+t.amount,0)
 const repeat=groups(tickets,t=>t.owner).filter(([,n])=>n>1).length
 return <>
 <div className="spreadCC headCC"><h1>{detail?'Analytics':'Overview'}</h1><div className="row">
 <label className="dateChoice"><CalendarDays size={17}/><select aria-label="Date range" value={daysN} onChange={e=>setDays(Number(e.target.value))}>{[7,14,30].map(n=><option key={n} value={n}>Last {n} days</option>)}</select></label>
 <button className="square" title="Customize dashboard" onClick={()=>setChoice(!choice)}><SlidersHorizontal size={17}/></button>
 <button className="btn primary" onClick={()=>{csv('MercAI-report',[['Date','Tickets created','Of these resolved','Open','First response (min)','Satisfaction / 5','First contact %','Auto resolved %'],...rows.map((v,i)=>[shortDate(days[i]),v.total,v.closed,v.open,v.reply,v.csat,v.first,v.auto])]);toast('Report exported')}}><Download size={16}/>Export<span className="wideOnly"> report</span></button>
 </div></div>
 {choice&&<div className="box row">Show metrics {keys.map(([name,k])=><label key={k} className="row"><input type="checkbox" checked={!hidden.includes(k)} onChange={()=>{const h=hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k];localStorage.setItem('careHide',JSON.stringify(h));hide(h)}}/>{name}</label>)}</div>}
 <div className="statsCC">{keys.filter(([,k],i)=>!hidden.includes(k)&&(i!==4||detail||choice||hidden.length>0)).map(([name,k,Icon,color])=>{
 const diff=m[k]!=null&&prev[k]?(m[k]/prev[k]-1)*100:null,good=diff===null||(['reply','open'].includes(k)?diff<=0:diff>=0)
 const series=rows.map(v=>v[k]||0),floor=Math.min(...series)*.95
 const line=series.map(v=>v-floor),max=Math.max(.2,...line)
 return <div className="box stat" key={k}><div className="row"><span className="badgeIcon" style={{color,background:color+'16'}}><Icon size={18}/></span>{name}</div>
 <div className="number">{value(m,k)}{k==='csat'&&m.csat&&<small> / 5</small>}</div>
 {m.total>0&&<div className="spark"><Line values={line} max={max} stroke={color}/></div>}
 <small>{diff===null?'No prior comparison':<><strong className={good?'positive':'negative'}>{diff>=0?<TrendingUp size={14}/>:<TrendingDown size={14}/>}{Math.abs(diff).toFixed(1)}%</strong> vs prior {daysN} days</>}</small></div>})}</div>
 <div className="reportGrid"><Volume rows={rows} days={days}/><Channels tickets={tickets} filter={filter}/></div>
 {detail&&<>
 <div className="gridCC"><div className="box stack"><h3>Contact outcomes</h3>
 {[['First-contact resolution',pct(m.first)],['Confirmed automated resolution',pct(m.auto)],['Customers with multiple requests',repeat],['Satisfaction responses',m.ratings],['Returning buyers · 30 days',data.retention?.base?pct(100*data.retention.kept/data.retention.base):'—']].map(([k,v])=><div className="spreadCC" key={k}>{k}<b>{v}</b></div>)}
 <small>Based on tickets opened during the period. A single agent reply with no reopen counts as first-contact resolution. Returning buyers measures the share of buyers from the previous 30 days who bought again in the latest 30 days.</small></div>
 <div className="box stack"><h3>Top reasons for contact</h3>{intents.slice(0,5).map(([k,n])=><button className="spreadCC" key={k} onClick={()=>filter(k)}>{k}<b>{n}</b></button>)}
 <small><Sparkles size={15}/> {intents.length?'Review '+intents[0][0].toLowerCase()+' guidance first. Check recurring cases for missing information.':'Insights will appear as tickets arrive.'}</small></div>
 </div>
 <div className="box stack"><h3>Financial reporting</h3><div className="row">{['Expense','Recovered','Refund'].map(k=><b key={k}>{k} · ${total(k).toFixed(2)}</b>)}</div>
 <small>Owner-entered records only. Entries never move money.</small>
 <form className="row" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;const values=Object.fromEntries(new FormData(f));if(await act({action:'ledger',...values,amount:Number(values.amount)}))f.reset()}}><select name="type" aria-label="Entry type"><option>Expense</option><option>Recovered</option><option>Refund</option></select><input name="amount" aria-label="Amount" placeholder="USD" type="number" min=".01" step=".01" required/><input name="text" placeholder="Reference" aria-label="Reference" required/><button className="btn">Record amount</button></form>
 {data.ledger.slice(0,10).map((e,i)=><div key={i} className="spreadCC"><span>{e.status} · {e.text}</span><b>${e.amount.toFixed(2)}</b></div>)}</div>
 </>}
 {data.tickets.length===500&&<small>Reporting covers the latest 500 updated requests.</small>}
 </>
}
