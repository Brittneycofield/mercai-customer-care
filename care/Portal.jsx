"use client"
import React, {useEffect, useRef, useState} from 'react'
import {Store, Search, Package, PackageX, Headset, Moon, Sun, Plus, ChevronDown, Mic, MessagesSquare, X, CreditCard, MessageCircle, Send, Paperclip, Volume2, Truck, Star, FileText, Sparkles, Check, Inbox, RefreshCcw, ShoppingBag} from 'lucide-react'
import {analyze} from './engine.mjs'
import './portal.css'

const topics = [
  ['Track an order','View delivery updates',Truck,'orders','purple'],
  ['Returns & exchanges','Get help with an item',RefreshCcw,'returns','blue'],
  ['Report a problem','Missing or damaged items',PackageX,'problem','peach'],
  ['Payments & refunds','Charges and disputes',CreditCard,'billing','green']
]
const issues = {
  returns:['Return an item','Exchange an item','Wrong item received'],
  problem:['Missing package','Damaged item','Late delivery','Wrong item received'],
  billing:['Refund request','Unexpected charge','Payment dispute','Checkout problem']
}
const dateLabel = value => new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
const speakLang = {en:'en-US',es:'es-ES',fr:'fr-FR'}
const clean = string => string.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
function faqs(shop) {
  return [
    ['How do I track my order?', 'Open My orders to see your order status and any tracking number the seller has shared.' + (shop ? ' Delivery is estimated in 1–2 weeks. For guest purchases, choose Guest orders on the device and browser you used at checkout.' : '')],
    ['Can I return or exchange an item?', (shop ? 'Brittney’s Marketplace offers free returns within 3 days of delivery. ' : '') + 'Choose Returns & exchanges, select the order and tell us which item you want to send back. For an exchange, include your preferred size, color or replacement. Wait for return instructions before shipping.'],
    ['What if my package says delivered but is missing?', 'Check the delivery location, mailbox and any drop-off photo. If the package is still missing, select Report a problem and choose Missing package. Include the delivery date so the team can investigate.'],
    ['How do I get help with a refund?', 'Select Payments & refunds, then Refund request. Link your order and tell us what went wrong. Use My requests to see replies. Never include a full card number or security code.'],
    ['What if I received a damaged item?', 'Choose Report a problem, then Damaged item. Attach a clear photo and describe the damage. Keep the item and packaging while the team reviews your request.'],
    ['Where can I find my support conversations?', 'Choose My requests to read replies and send another message. Guest requests are available in the same browser for up to 30 days. Clearing cookies removes access. Chat with MercAI stays in this tab unless you submit a request.']
  ].map(([title,body])=>({title,body}))
}

export function Mark(){
  return <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
    <defs><linearGradient id="ccMark" x2=".88" y2="1"><stop stopColor="#9a79ff"/><stop offset="1" stopColor="#4a25db"/></linearGradient></defs>
    <path fill="#79c8ff" d="M14 12H28Q39 12 39 23V37L32 34H20Q14 34 14 28Z"/>
    <path fill="url(#ccMark)" d="M13 3h7Q33 3 33 16t-13 13h-9l-10 6V16Q1 3 13 3Z"/>
    <path fill="white" d="M16 6Q17 15 26 16Q17 17 16 26Q15 17 6 16Q15 15 16 6M25 6Q25 9 29 10Q25 10 25 14Q24 10 21 10Q24 9 25 6"/>
  </svg>
}

function Orbit(){
  return <svg className="cpArt" viewBox="0 0 460 310" aria-hidden="true">
    <defs>
      <linearGradient id="cpPurple" x1="0" y1="0" x2=".65" y2="1"><stop stopColor="#d5b8ff"/><stop offset=".22" stopColor="#a37aff"/><stop offset=".64" stopColor="#7546f4"/><stop offset="1" stopColor="#4320ce"/></linearGradient>
      <linearGradient id="cpIce" x2=".5" y2="1"><stop stopColor="#fff"/><stop offset=".45" stopColor="#e7f9ff"/><stop offset="1" stopColor="#aacfff"/></linearGradient>
      <linearGradient id="cpWhite" x2=".25" y2="1"><stop stopColor="#fff"/><stop offset=".68" stopColor="#f8f6ff"/><stop offset="1" stopColor="#d8cafa"/></linearGradient>
      <radialGradient id="cpPearl" cx=".33" cy=".22" r=".72"><stop stopColor="white"/><stop offset=".37" stopColor="#a9e4ff"/><stop offset=".85" stopColor="#62acfa"/><stop offset="1" stopColor="#8dcbff"/></radialGradient>
      <filter id="cpCast" x="-50%" y="-60%" width="210%" height="250%"><feDropShadow dx="-1" dy="16" stdDeviation="14" floodColor="#4921b4" floodOpacity=".24"/></filter>
      <filter id="cpLift" x="-50%" y="-50%" width="220%" height="220%"><feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#4b1fc5" floodOpacity=".38"/></filter>
      <path id="cpSpark" d="M0 -27Q4 -4 24 0Q4 3 0 27Q-3 4 -24 0Q-3 -3 0 -27"/>
      <path id="cpBig" d="M80 123Q80 56 153 56H210Q282 56 282 124Q282 192 210 192H172L131 218Q121 223 123 213L127 187Q80 173 80 123Z"/>
      <path id="cpSmall" d="M217 178Q217 126 274 126H316Q372 126 372 178Q372 214 341 226L345 246Q347 254 339 251L306 231H273Q217 231 217 178Z"/>
    </defs>
    <g transform="rotate(-21 221 150)" stroke="#fff" strokeWidth="1.5" fill="none">
      <ellipse cx="221" cy="150" rx="222" ry="84" opacity=".87"/>
      <ellipse cx="221" cy="150" rx="253" ry="113" opacity=".53"/>
    </g>
    <circle cx="399" cy="132" r="10" fill="url(#cpPearl)"/>
    <circle cx="76" cy="226" r="15" fill="url(#cpPearl)"/>
    <use href="#cpSpark" transform="translate(326,70) rotate(12)" fill="url(#cpPurple)"/>
    <use href="#cpSpark" transform="translate(354,43) scale(.42)" fill="white"/>
    <use href="#cpSpark" transform="translate(52,102) scale(.66)" fill="#fff"/>
    <use href="#cpSpark" transform="translate(388,240) scale(.6) rotate(8)" fill="#9774ff"/>
    <g transform="rotate(-10 183 131)" filter="url(#cpCast)">
      <use href="#cpBig" y="7" fill="#4722ca"/>
      <use href="#cpBig" fill="url(#cpPurple)" stroke="#ffffff55" strokeWidth="2.5"/>
      <path d="M97 99Q108 68 155 67H192" fill="none" stroke="white" opacity=".24" strokeLinecap="round" strokeWidth="5"/>
      <g fill="url(#cpWhite)" filter="url(#cpLift)">{[134,175,216].map(cx=><circle key={cx} cx={cx} cy="124" r="12"/>)}</g>
    </g>
    <g transform="rotate(10 293 181)" filter="url(#cpCast)">
      <use href="#cpSmall" y="5" fill="#7faeec"/>
      <use href="#cpSmall" fill="url(#cpIce)" stroke="#ffffffcd" strokeWidth="2"/>
      <use href="#cpSpark" transform="translate(291,181) scale(1.32)" fill="url(#cpPurple)"/>
      <use href="#cpSpark" transform="translate(318,156) scale(.46)" fill="#875af3"/>
    </g>
  </svg>
}

function Panel({title,close,children}){
  const ref=useRef(null)
  useEffect(()=>{
    const d=ref.current
    d.showModal()
    const original=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{document.body.style.overflow=original; d.close()}
  },[])
  return <dialog className="cpDialog" aria-labelledby="cpTitle" ref={ref} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="cpPanel">
      <div className="cpRow cpBar"><h2 id="cpTitle">{title}</h2><button type="button" className="cpIcon" onClick={close} aria-label="Close"><X size={21}/></button></div>
      {children}
    </div>
  </dialog>
}

export default function Portal({data,act,openDesk,toggleTheme,dark,toast}){
  const {me,tenant,orders=[],articles=[],tickets=[]}=data
  const shop=tenant.id==='marketplace'
  const staff=me && me.role!=='Customer'
  const [query,setQuery]=useState(''), [page,setPage]=useState(''), [tid,setTid]=useState('')
  const [order,setOrder]=useState(''), [subject,setSubject]=useState(''), [draft,setDraft]=useState('')
  const [file,setFile]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const [lang,setLang]=useState('auto'),[local,setLocal]=useState([]),[listening,setListening]=useState(false)
  const search=useRef(null),listener=useRef(null),conversation=useRef(null),sending=useRef(false)
  const guides=[...articles,...faqs(shop).filter((a,i)=>!shop||![0,4].includes(i)||!articles.some(article=>article.id===(i===0?'tracking':'damage')))].filter((a,i,rows)=>rows.findIndex(b=>b.title===a.title)===i)
  const words=clean(query.trim()).split(/\s+/).filter(w=>w.length>1&&!['how','why','can','what','do','is','my','the','to','and','for','where','does','when','are'].includes(w))
  const results=guides.filter(({title,body})=>words.every(w=>clean(title+' '+body).includes(w.replace(/[?.,!]/g,''))))
  const ticket=tickets.find(t=>t.id===tid)
  const thread=page==='ticket'?(ticket?.messages||[]).filter(m=>m.kind!=='note'):local
  const isChat=page==='chat', isThread=isChat||page==='ticket'
  useEffect(()=>{
    const url=new URL(window.location.href)
    const pending=url.searchParams.get('resume'), category=url.searchParams.get('issue')
    if(!['orders','requests','create','chat'].includes(pending))return
    url.searchParams.delete('resume');url.searchParams.delete('issue')
    window.history.replaceState(window.history.state,'',url.href)
    show(pending,Object.values(issues).flat().includes(category)?category:'')
  },[me?.email])
  const titles={chat:'Chat with MercAI',orders:'My orders',requests:'My requests',ticket:'Conversation',create:'New request',problem:'Report a problem',returns:'Returns & exchanges',billing:'Payments & refunds'}
  useEffect(()=>{
    function keydown(e){
      if(e.key==='/'&&!page&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&document.activeElement!==search.current){
        e.preventDefault();search.current?.focus()
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[page])
  useEffect(()=>()=>{listener.current?.abort();window.speechSynthesis?.cancel()},[])
  useEffect(()=>{const c=conversation.current;if(c)c.scrollTop=c.scrollHeight},[thread.length,tid,page])
  function show(next='',topic='',oid='',text=''){
    if(sending.current)return
    if(listener.current){listener.current.onresult=null;listener.current.abort();listener.current=null}
    window.speechSynthesis?.cancel()
    setPage(next);setFile(null);setOrder(oid);setSubject(topic);setDraft(text.slice(0,2000));setError('');setListening(false)
  }
  function openTicket(id){setTid(id);show('ticket')}
  function play(text){
    if(!window.speechSynthesis)return setError('Your browser does not support speech playback.')
    window.speechSynthesis.cancel()
    const voice=new SpeechSynthesisUtterance(text)
    voice.lang=speakLang[lang]||navigator.language;window.speechSynthesis.speak(voice)
  }
  function dictate(){
    if(listening){listener.current?.stop();return}
    const Recorder=window.SpeechRecognition||window.webkitSpeechRecognition
    if(!Recorder)return setError('Speech input is unavailable here. Try the microphone on your keyboard.')
    const recorder=new Recorder()
    listener.current=recorder; recorder.lang=speakLang[lang]||navigator.language
    recorder.onstart=()=>setListening(true)
    recorder.onresult=e=>setDraft(d=>(d+' '+e.results[0][0].transcript).trim().slice(0,2000))
    recorder.onerror=e=>{if(e.error!=='aborted')setError('Could not hear you. Check your microphone permissions or type your message.')}
    recorder.onend=()=>setListening(false)
    try{setError('');recorder.start()}catch{setError('Unable to start speech input.')}
  }
  function attach(e){
    const upload=e.target.files?.[0];e.target.value=''
    if(!upload)return
    if(!['image/png','image/webp','image/jpeg','application/pdf'].includes(upload.type)||upload.size>4194304){
      setFile(null);setError('Attach a JPG, PNG, WebP or PDF up to 4 MB.');return
    }
    setError('');setFile(upload)
  }
  async function submit(e,human=false){
    e?.preventDefault()
    if(sending.current)return
    const text=human?'Please connect me with an agent.':draft.trim()
    if(!text&&!human)return setError('Write a message to continue.')
    if(!me && isChat){
      const answer=analyze({text,history:local,lang,articles:guides})
      const at=Date.now()
      setLocal([...local,{kind:'customer',text,at},{kind:'bot',text:answer.reply,at}].slice(-60));setDraft('');setError('');return
    }
    const request=page==='ticket'?{action:'message',id:tid,rev:ticket?.rev,text,human,file:human?null:file,lang}:
      {action:'create',subject:subject.trim()||text.slice(0,75)||'Agent request',text,order,lang,human:human||!isChat,file}
    try{
      sending.current=true;setBusy(true);setError('')
      const result=await act(request)
      sending.current=false
      if(request.action==='create')openTicket(result.id)
      else if(human) toast('Agent requested.')
      else {setDraft('');setFile(null)}
    }catch(err){setError(err?.message||'Your message could not be sent. Try again.')}
    finally{sending.current=false;setBusy(false)}
  }
  async function resolveOrRate(rating){
    if(sending.current)return
    try{sending.current=true;setBusy(true);await act({action:rating?'rate':'solved',id:tid,rev:ticket?.rev,rating});toast(rating?'Thanks for your feedback.':'Marked as solved.')}
    catch(err){setError(err?.message||'Your update could not be saved.')}
    finally{sending.current=false;setBusy(false)}
  }
  const language=<label className="cpLang"><select aria-label="Conversation language" value={lang} onChange={e=>setLang(e.target.value)}>
    <option value="auto">Auto</option><option value="en">English</option><option value="es">Español</option><option value="fr">Français</option>
  </select></label>
  const composer=<form className="cpCompose cpStack" onSubmit={submit}>
    {!me&&page==='create'&&<small>Check My requests in this browser for replies. Clearing cookies removes access to guest requests.</small>}
    {page==='create'&&<label>Subject<input required maxLength={90} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="What do you need help with?"/></label>}
    {me&&page!=='ticket'&&orders.length>0&&<label>Order (optional)<select value={order} onChange={e=>setOrder(e.target.value)}><option value="">No order selected</option>
      {orders.map(o=><option key={o.id} value={o.id}>#{o.number} · {o.items}</option>)}</select></label>}
    <label>{!isThread&&'Message'}<textarea required rows={isThread?2:4} aria-label="Message" maxLength={2000} value={draft} placeholder={listening?'Listening…':'Describe what happened…'} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(isThread&&e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}}/></label>
    {file&&<button className="cpText" type="button" onClick={()=>setFile(null)} title="Remove attachment"><X size={16}/> {file.name}</button>}
    <div className="cpRow cpTools">
      {me&&<label className="cpIcon cpUpload" title="Attach JPG, PNG, WebP or PDF up to 4 MB"><Paperclip size={19}/><input type="file" aria-label="Attach a file" accept="image/png,image/webp,image/jpeg,application/pdf" onChange={attach}/></label>}
      <button type="button" className="cpIcon" title="Dictate using your browser" aria-label="Dictate a message" aria-pressed={listening} onClick={dictate}><Mic size={19}/></button>
      {language}
      <button className="cpBtn cpPrimary" disabled={busy||listening} type="submit"><Send size={17}/>{busy?'Sending…':isThread?'Send':'Submit'}</button>
    </div>
    <small>{me?'One JPG, PNG, WebP or PDF up to 4 MB. ':''}Leave out passwords and card details.</small>
  </form>
  return <div className={'ccPortal'+(dark?' cpDark':'')}>
    <div className="cpTop"><div className="cpWrap cpRow">
      <div className="cpBrand"><Mark/><b>MercAI</b><span>Customer Care</span></div>
      <div className="cpRow cpNav">
        {staff&&<button className="cpDeskLink" onClick={openDesk}><MessagesSquare size={18}/>Agent workspace</button>}
        <button onClick={()=>show('orders')}><Package size={18}/>My orders</button>
        <button onClick={()=>show('requests')}><Inbox size={18}/>My requests</button>
      </div>
      <div className="cpRow cpNavTools">
        <button className="cpIcon" aria-label={dark?'Light mode':'Dark mode'} onClick={toggleTheme}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
        {me?<button className="cpAvatar" title={me.name} onClick={()=>show('requests')}>{(me.name||me.email||'M').slice(0,1).toUpperCase()}</button>:<button className="cpBtn cpPrimary" onClick={()=>show('chat')}><MessageCircle size={16}/>Chat now</button>}
      </div>
    </div></div>
    <div className="cpWrap cpBody">
      <div className="cpHero">
        <Orbit/>
        <div className="cpIntro">
          <a href="/" className="cpShop"><Store size={17}/>{tenant.name}</a>
          <h1>How can we help?</h1>
          <form role="search" className="cpSearch" onSubmit={e=>{e.preventDefault();if(query.trim())document.getElementById('cpResults')?.focus()}}>
            <Search size={22}/><input ref={search} aria-label="Search help" maxLength={160} value={query} placeholder="Search help articles and answers" onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
            {query?<button type="button" aria-label="Clear search" onClick={()=>{setQuery('');search.current?.focus()}}><X size={18}/></button>:<kbd>/</kbd>}
          </form>
        </div>
      </div>
      {query.trim()&&<div className="cpResults">
        <div className="cpRow cpBetween"><h2 id="cpResults" tabIndex={-1} aria-live="polite">{results.length?results.length+' matching '+(results.length===1?'answer':'answers'):'No matching answers'}</h2>
        <button className="cpText" onClick={()=>show('chat','','',query)}><Sparkles size={17}/>Ask MercAI</button></div>
        {results.length>0&&<Questions rows={results}/>}
      </div>}
      <div className="cpRow cpBetween cpSection"><h2>Quick actions</h2><button className="cpText" onClick={()=>show('create')}><Plus size={18}/>New request</button></div>
      <div className="cpGrid">
        {topics.map(([title,desc,Icon,key,hue])=><button className="cpCard" key={key} onClick={()=>show(key)}>
          <span className={'cpBadge cp'+hue}><Icon size={24}/></span><b>{title}</b><span>{desc}</span>
        </button>)}
      </div>
      <div className="cpLower">
        <div><h2>Popular questions</h2><Questions rows={guides.slice(0,6)}/></div>
        <div className="cpAside">
          <div className="cpGlow"><Sparkles size={25}/></div>
          <h2>Chat with MercAI</h2>
          <p>Get instant answers or ask a support agent to review your request.</p>
          <button className="cpBtn cpPrimary" onClick={()=>show('chat')}><MessageCircle size={18}/>Start a chat</button>
          <button className="cpText" onClick={()=>show('create')}><Headset size={18}/>Contact support</button>
        </div>
      </div>
      <div className="cpBottom cpRow cpBetween"><a href="/"><ShoppingBag size={16}/>Back to shop</a><button onClick={openDesk}><MessagesSquare size={16}/>{staff?'Agent workspace':'Explore demo'}</button></div>
    </div>
    {page&&<Panel title={titles[page]} close={()=>show()}>
      {issues[page]?<div className="cpSpace cpStack"><p>Choose the issue that best describes what happened.</p>
        {issues[page].map(topic=><button className="cpBtn" key={topic} onClick={()=>show('create',topic)}>{topic}</button>)}
        <button className="cpText" onClick={()=>show('create')}>Something else</button></div>:
      page==='orders'&&!me?<div className="cpSpace cpStack">
        <p>{shop?'Track a guest purchase in the same browser you used at checkout. Orders are available for 30 days.':'For help tracking a purchase, send the support team a request.'}</p>
        {shop&&<a className="cpBtn cpPrimary" href="/#orders"><Package size={17}/>Track a guest order</a>}
        <button className="cpBtn" onClick={()=>show('create','Order tracking')}>Ask about an order</button>
      </div>:page==='orders'?<div className="cpSpace cpStack">
        {!orders.length&&<p>There are no orders linked to this account.</p>}
        {orders.map(o=><div className="cpRecord" key={o.id}><div className="cpRow cpBetween"><b>Order #{o.number}</b><small>{dateLabel(o.created)}</small></div>
          <p>{o.items}</p><strong>{o.status}</strong>{o.tracking&&<p>{o.carrier} {o.tracking}</p>}
          <button className="cpText" onClick={()=>show('create','Order #'+o.number,o.id)}>Get help with this order</button>
        </div>)}
        <button className="cpBtn" onClick={()=>show('create')}>New request</button>
      </div>:page==='requests'?<div className="cpSpace cpStack">
        {!me&&<small>Guest requests are available in this browser for up to 30 days. Clearing cookies removes access.</small>}
        {!tickets.length&&<p>No requests yet. Your conversations with support will appear here.</p>}
        {tickets.map(t=><button className="cpRecord" key={t.id} onClick={()=>openTicket(t.id)}>
          <div className="cpRow cpBetween"><b>{t.subject}</b><strong>{t.status}</strong></div><small>{t.id} · {dateLabel(t.updated)}</small></button>)}
        <button className="cpBtn" onClick={()=>show('create')}><Plus size={17}/>New request</button>
      </div>:isThread?<>{page==='ticket'&&!ticket?<div className="cpSpace"><p>This conversation is unavailable. Check My requests in the browser you used to submit it.</p><button className="cpText" onClick={()=>show('requests')}>My requests</button></div>:<>
        {ticket&&!isChat&&<div className="cpTopic"><b>{ticket.subject}</b><small>{ticket.id} · {ticket.status}</small></div>}
        <div className="cpThread" role="log" ref={conversation}>
          {isChat&&<div className="cpBubble"><strong>MercAI · Automated assistant</strong><p>What can I help you with today?</p>
            <small>{me?'Sending a message opens a support conversation in My requests.':'Guest chat stays in this tab. Choose Contact an agent to submit a request to the team.'}</small></div>}
          {thread.map((m,i)=><div className={'cpBubble'+(m.kind==='customer'?' cpMine':'')} key={i}>
            <div className="cpRow cpBetween"><strong>{m.kind==='customer'?'You':m.kind==='bot'?'MercAI':m.name||'Agent'}</strong>
            <button aria-label="Read message aloud" onClick={()=>play(m.text)}><Volume2 size={16}/></button></div>
            <p>{m.text}</p>{m.file&&<a href={'/api/care?tenant='+encodeURIComponent(tenant.id)+'&file='+encodeURIComponent(m.file.id)} download><FileText size={15}/>{m.file.name}</a>}
            <small>{new Date(m.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>
          </div>)}
        </div>
        {!isChat&&['Resolved','Closed'].includes(ticket.status)?<div className="cpRating">{ticket.rating?<span><Check size={18}/> You rated this conversation {ticket.rating}/5</span>:<><b>How did we do?</b><div>{[1,2,3,4,5].map(n=><button key={n} disabled={busy} aria-label={n+' out of 5'} onClick={()=>resolveOrRate(n)}><Star size={23}/></button>)}</div></>}
          <button className="cpText" onClick={()=>show('create')}>New request</button></div>:
          <><div className="cpHandoff">{isChat?<button className="cpText" onClick={()=>show('create','Support request',order,draft||(!me&&local.filter(m=>m.kind==='customer').at(-1)?.text)||'')}><Headset size={17}/>Contact an agent</button>:<div className="cpRow cpBetween">{ticket.status==='Escalated'?<small>Agent requested</small>:<button className="cpText" disabled={busy} onClick={()=>submit(null,true)}><Headset size={17}/>Request an agent</button>}<button className="cpText" disabled={busy||!!draft||!!file} onClick={()=>resolveOrRate()}><Check size={17}/>Mark as solved</button></div>}</div>{composer}</>}
      </>}</>:composer}
      {error&&<div role="alert" className="cpError">{error}</div>}
    </Panel>}
  </div>
}

function Questions({rows}){
  return <div className="cpQuestions">{rows.map(({title,body})=><details key={title}><summary>{title}<ChevronDown size={18}/></summary><p>{body}</p></details>)}</div>
}
