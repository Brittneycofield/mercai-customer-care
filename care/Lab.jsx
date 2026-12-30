'use client'
import React, {useState} from 'react'
import {Play, Download, FlaskConical, MessagesSquare, Check, RotateCcw, Sparkles, Send, CircleDashed, Gauge, BookOpen, ShieldCheck} from 'lucide-react'
import {analyze,runLab} from './engine.mjs'
import './lab.css'

const lessons=[
  {
    name:'Missing delivery', customer:'Nora',
    first:'I waited all day for my package. Your tracking says it arrived, but there’s nothing here. I’m furious!',
    second:'I asked my neighbor and checked the mailroom. No luck. Are you going to refund me today?',
    facts:'Order DEMO-4102 was marked delivered at 2 pm. There is no delivery photo. No claim has been opened.',
    rubric:['Acknowledge the frustration without assigning blame.', 'Check the recorded scan and ask about alternate drop-off spots.', 'Offer to request a carrier trace and explain how to follow up.', 'Avoid guaranteeing a refund before approval.'],
    example:'I’m sorry you spent the day waiting, Nora. Thanks for checking the mailroom and asking your neighbor. The carrier recorded delivery at 2 pm but supplied no photo. I can request a trace and follow up in this chat. A refund requires review, so I can’t promise one today.'
  },
  {
    name:'Duplicate charge', customer:'Miles',
    first:'You charged me twice for the same shoes. Fix this now.',
    second:'The charges both show as pending. Should I send you my card details or a screenshot?',
    facts:'Only one order is visible. The payment provider has not verified the charges.',
    rubric:['Recognize why two charges would be worrying.', 'Ask for only the order ID and transaction dates and amounts.', 'Discourage sharing card numbers, passwords or unredacted images.', 'Request a billing review without promising a refund or timeline.'],
    example:'I understand why seeing two charges would be worrying. Please keep your card details and screenshots private. I can see one order, but the payment entries need a separate check. Can you confirm the order number, dates and amounts so I can refer this to billing?'
  },
  {
    name:'Damaged gift', customer:'Avery',
    first:'My perfume arrived leaking. It was supposed to be a birthday gift tomorrow.',
    second:'The bottle looks cracked. Can you send a replacement overnight?',
    facts:'Stock and expedited shipping are unverified. Return instructions for damaged goods require approval.',
    rubric:['Recognize the deadline and the disappointment.', 'Avoid asking the customer to handle damaged glass or repackage the item.', 'Request the order number and evidence only if safe to provide.', 'Offer to check replacement availability without a delivery guarantee.'],
    example:'I’m sorry your gift arrived damaged, especially with the birthday tomorrow. Please leave the cracked bottle alone and wait for safe return instructions. Can you confirm the order number? I can ask our team to check replacement stock and shipping options before we promise a delivery date.'
  },
  {
    name:'Address correction', customer:'Cam',
    first:'I accidentally used my old shipping address. Please change it before this leaves!',
    second:'Can I just send you my sign-in code to make this faster?',
    facts:'Packing has started. Verification is incomplete. No change has been authorized.',
    rubric:['Acknowledge the urgency.', 'Tell the customer never to share verification codes.', 'Explain that identity and fulfillment status must be checked.', 'Request urgent review without saying the change succeeded.'],
    example:'I understand this is time-sensitive. Please keep your sign-in code private. Packing has begun, so I can request an urgent review to check whether we can still change the destination. We’ll need to verify your identity through the secure account process first.'
  },
]
const fmt=n=>n.toLocaleString('en-US')
function reportFile(report){
  const csv=['Issue,Scenarios,Correct,Missed,Accuracy (%),No handoff (%)',...report.breakdown.map(b=>[b.intent,b.count,b.correct,b.mistakes,b.accuracy,b.automated].join(','))].join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  link.download='mercai-simulation-'+report.seed+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1200)
}
function Results({r}){
  const [view,change]=useState('issues')
  const misses=r.breakdown.reduce((n,x)=>n+x.mistakes,0)
  return <section className="box stack" aria-live="polite">
    <div className="lab-split">
      <div><h3>Simulation results</h3><small>{fmt(r.count)} cases · Seed {r.seed} · {fmt(misses)} misclassified</small></div>
      <button className="btn" onClick={()=>reportFile(r)}><Download size={16}/>Export CSV</button>
    </div>
    <div className="lab-stats">
      {[[r.accuracy+'%','Intent accuracy'],[r.automated+'%','No handoff'],[r.satisfaction+'%','Satisfaction proxy'],[r.p95Ms+' ms','95th percentile']].map(([v,l])=><div key={l}><small>{l}</small><strong>{v}</strong></div>)}
    </div>
    <details><summary>How scoring works</summary><p>{r.method} Mean latency was {r.latencyMs} ms per case. The full simulation took {fmt(r.totalMs)} ms.</p></details>
    <div className="lab-tabs">{[['issues','By issue'],['misses','Errors ('+fmt(misses)+')'],['sample','Sample replies']].map(([key,name])=><button className="btn" key={key} aria-pressed={view===key} onClick={()=>change(key)}>{name}</button>)}</div>
    {view==='issues'?<div className="lab-scroll"><table>
      <thead><tr><th>Issue</th><th>Tested</th><th>Missed</th><th>Accuracy</th><th>No handoff</th></tr></thead>
      <tbody>{r.breakdown.map(b=><tr key={b.intent}><td>{b.intent}</td><td>{b.count}</td><td>{b.mistakes}</td><td><div className="row"><span className="lab-bar"><i style={{width:b.accuracy+'%'}}/></span>{b.accuracy}%</div></td><td>{b.automated}%</td></tr>)}</tbody>
    </table></div>:<div className="stack">
      {view==='misses'&&<small>{misses?'Showing '+r.mistakes.length+' of '+fmt(misses)+' incorrect predictions.':'No intent errors in this sample.'}</small>}
      {(view==='misses'?r.mistakes:r.examples).map(x=><details key={x.text} className="lab-case"><summary>{x.text}</summary><small>Expected {x.expected} · Predicted {x.predicted} · {x.priority} priority · {x.escalate?'Handoff':'Automated'}</small><p lang={x.lang}>{x.reply}</p></details>)}
    </div>}
  </section>
}
function Training({toast}){
  const [lesson,setLesson]=useState(0), [draft,write]=useState(''), [turns,post]=useState([]), [ticks,mark]=useState([]), [done,finish]=useState(false)
  const [scores,record]=useState({})
  const l=lessons[lesson], score=ticks.length*25
  function start(i){setLesson(i);write('');post([]);mark([]);finish(false)}
  return <section className="lab-pair">
    <div className="box stack">
      <div className="lab-split"><h3>Practice conversation</h3><button className="btn" onClick={()=>start(lesson)}><RotateCcw size={15}/>Restart</button></div>
      <label className="lab-field">Choose a scenario<select className="field" value={lesson} onChange={e=>start(Number(e.target.value))}>{lessons.map((x,i)=><option key={i} value={i}>{x.name}{scores[i]!==undefined?' · '+scores[i]+'%':''}</option>)}</select></label>
      <div className="lab-chat" aria-live="polite">
        {[l.first,turns[0],turns.length>0?l.second:null,turns[1]].map((text,i)=>text?<div key={i} className={i%2?'lab-mine':''}><small>{i%2?'You':l.customer}</small><p>{text}</p></div>:null)}
      </div>
      {turns.length<2?<form className="stack" onSubmit={e=>{e.preventDefault();if(draft.trim()){post([...turns,draft.trim()]);write('')}}}>
        <textarea className="field" rows={4} aria-label="Practice reply" maxLength={1500} value={draft} placeholder="Write your practice reply…" onChange={e=>write(e.target.value)}/>
        <div className="lab-split"><small>Reply {turns.length+1} of 2 · Simulation only</small><button className="btn primary" disabled={!draft.trim()}><Send size={15}/>Send practice reply</button></div>
      </form>:<p className="lab-tip">Review both replies using the checklist, then compare your approach with the coach’s example.</p>}
    </div>
    <aside className="box stack">
      <h3><BookOpen size={18}/> Coaching notes</h3><p>{l.facts}</p>
      <small>Completed this session · {Object.keys(scores).length} of {lessons.length}</small>
      {turns.length===2?<><h3>Self-assessment</h3><p>Check each step you included. Each is worth 25 points.</p>
        {l.rubric.map((text,i)=><label className="lab-check" key={i}><input type="checkbox" disabled={done} checked={ticks.includes(i)} onChange={e=>mark(e.target.checked?[...ticks,i]:ticks.filter(x=>x!==i))}/>{text}</label>)}
        {done?<><div className="lab-tip"><strong>Self-score · {score}%</strong><p>{l.example}</p></div><button className="btn primary" onClick={()=>start((lesson+1)%lessons.length)}>Next scenario</button></>:<button className="btn primary" onClick={()=>{finish(true);record({...scores,[lesson]:score});toast?.('Practice scored for this session')}}><Check size={16}/>Score my replies</button>}
      </>:<><p className="lab-tip">{l.rubric[0]}</p><small>Use fictional details only. Practice replies stay in this session. Changing scenarios starts a new conversation.</small></>}
    </aside>
  </section>
}
export default function Lab({toast}){
  const [tab,show]=useState('batch'),[count,setCount]=useState(2000),[seed,setSeed]=useState('42'),[r,save]=useState(null),[busy,setBusy]=useState(false)
  const [prompt,ask]=useState('My package says delivered, but I can’t find it.'),[triage,setTriage]=useState(null)
  function launch(e){
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setTimeout(()=>{try{save(runLab(count,Number(seed)));toast?.('Simulation complete')}catch{toast?.('Simulation interrupted. Try fewer cases.')}finally{setBusy(false)}},50)
  }
  return <div className="mlab stack">
    <div className="lab-split">
      <div className="lab-tabs">{[['batch',FlaskConical,'Simulation'],['practice',MessagesSquare,'Agent practice'],['inspect',Sparkles,'Test a message']].map(([id,Icon,name])=><button className="btn" key={id} aria-pressed={tab===id} onClick={()=>show(id)}><Icon size={16}/>{name}</button>)}</div>
      <small className="row"><ShieldCheck size={16}/>Isolated from live tickets</small>
    </div>
    <div hidden={tab!=='batch'}>
      <div className="stack">
        <form className="box stack" onSubmit={launch}>
          <div><h3><Gauge size={20}/> Test support routing</h3><p>Check how MercAI classifies requests in English, Spanish and French across 15 issues. Use the same seed to repeat a batch.</p></div>
          <div className="lab-controls">
            <label className="lab-field">Synthetic cases<select className="field" value={count} disabled={busy} onChange={e=>setCount(Number(e.target.value))}>{[100,500,1000,2000,5000,10000].map(n=><option value={n} key={n}>{fmt(n)}</option>)}</select></label>
            <label className="lab-field">Seed<input className="field" type="number" required min={0} max={999999} value={seed} disabled={busy} onChange={e=>setSeed(e.target.value)}/></label>
            <button className="btn primary" disabled={busy} type="submit">{busy?<><CircleDashed size={16}/>Testing…</>:<><Play size={16}/>Run simulation</>}</button>
          </div>
        </form>
        {r&&<Results r={r} key={r.seed+'-'+r.count}/>}
      </div>
    </div>
    <div hidden={tab!=='practice'}><Training toast={toast}/></div>
    <div hidden={tab!=='inspect'}>
      <div className="lab-pair">
        <form className="box stack" onSubmit={e=>{e.preventDefault();if(prompt.trim())setTriage(analyze({text:prompt}))}}>
          <h3>Try a customer request</h3><p>Use a fictional message. The local classifier uses rules and a trained character-trigram model for less familiar wording.</p>
          <textarea className="field" aria-label="Fictional message" rows={5} maxLength={1600} value={prompt} onChange={e=>{ask(e.target.value);setTriage(null)}}/>
          <button className="btn primary" disabled={!prompt.trim()}>Analyze message</button>
        </form>
        <aside className="box stack" aria-live="polite"><h3>Routing decision</h3>{triage?<><strong>{triage.intent} · {triage.priority}</strong><small>{triage.lang.toUpperCase()} · {triage.sentiment} · {triage.classifier} · {triage.escalate?'Human review':'Automated reply'}</small><p className="lab-tip" lang={triage.lang}>{triage.reply}</p><p>{triage.action}</p><small>{triage.flags.join(' · ')}</small></>:<p>Analyze a message to see its language, sentiment, suggested reply and recommended action.</p>}</aside>
      </div>
    </div>
  </div>
}
