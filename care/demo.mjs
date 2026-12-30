import {analyze} from './engine.mjs'
import {signedOut,market} from './model.mjs'
const people=['Maya Collins','Jordan Lee','Sofia Reyes','Marcus Brooks','Amelia Park','Jasmine Ellis','Noah Reyes','Aria Patel','Leo Martin','Riley Stone','Zoe Carter','Avery Garcia','Harper Price','Luca Nguyen','Vera Cruz','Olivia Bell','Evan Torres','Grace Howard','Anthony Parker','Tyler Jones','Evelyn Young','Liam King','Katherine Claire','Hannah Young']
const issues=[
 ['Where is my order?','My order was shipped last week. Could you help me track the package?'],
 ['Return request for a handbag','I would like to return my new bag. I received it yesterday. Can I send it back?'],
 ['Package marked as delivered','It says delivered but my package is missing. I checked with my neighbors.'],
 ['Refund status update','When will my refund arrive? I returned this last week.'],
 ['Change my delivery address','Could I change the shipping address before it leaves the warehouse?'],
 ['Wrong size received','I received the wrong item. It was supposed to be a size medium.'],
 ['Damaged sunglasses','My sunglasses arrived damaged. The left lens is cracked.'],
 ['Exchange for a different color','Can I exchange this for a blue one?'],
 ['Charged twice at checkout','I see a duplicate charge for the same order. Please help.'],
 ['Delivery estimate','How long will delivery take? I am going on vacation next week.']
]
export function demoData(){
 const now=Date.now(),tickets=[],day=86400000
 const members=['Alex Morgan','Jamie Lewis','Sam Patel'].map((name,i)=>({name,id:name.split(' ')[0].toLowerCase()+'@example.com',available:i!==1,shift:i?'12 pm – 8 pm':'8 am – 4 pm',status:i?'Agent':'Supervisor'}))
 const series=[27,39,31,45,38,47,42,54,37,61,43,32,58,49,42,54,33,47,35,59,42,54,39,67,46,55,43,68]
 let n=0
 const midnight=new Date().setHours(0,0,0,0)
 for(let i=0;i<60;i++){
 const qty=series[(60-i+23)%28]
 for(let j=0;j<qty;j++){
  const ix=n++,name=people[(ix+Math.floor(ix/24)*7)%people.length],email=name.toLowerCase().replace(' ','.')+'@example.com'
  const created=i?midnight-(i-1)*day-((j+1)*day/(qty+1)):now-((j+1)*Math.max(60000,now-midnight)/(qty+1))
  const [subject,text]=issues[(ix+Math.floor(ix/8))%issues.length],order='BM-'+(8531+ix),analysis=analyze({text})
  const channel=['Live chat','Email','WhatsApp','Instagram','Live chat','Email','Phone','Live chat','WhatsApp','Email','Live chat','Live chat'][(n-1)%12]
  const status=i<7&&j<[19,6,9,4,7,6,3][i]&&ix%5!==3?['Open','In progress','Escalated','Waiting','Open'][ix%5]:'Resolved'
  const messages=[{kind:'customer',name,text,at:created},{kind:'bot',name:'MercAI',text:analysis.reply,at:created+500}]
  const byBot=status==='Resolved'&&ix%3===0,firstReply=byBot||status==='Open'||status==='Escalated'?null:created+([51,80,30,97,40,68,35][i%7]+((ix*37)%235))*1000
  if(firstReply)messages.push({kind:'agent',name:members[ix%3].name,text:'Thanks for reaching out. I’ve located your order and I’m checking the details with our team.',at:firstReply})
  tickets.push({id:'MC-'+(52019-ix),channel,name,email,owner:email,subject,created,updated:Math.min(now,firstReply||created),firstReply,order,analysis,status,messages,priority:analysis.priority,byBot,assignee:status==='Open'?'':members[ix%3].id,rating:status==='Resolved'?(ix%(8+i%5)===0?3:ix%(4+i%4)===2?4:5):null,qa:status==='Resolved'?4+(ix%2):null,...(ix===1||ix===8?{approval:{state:'Pending',reason:'Review a refund request for '+order,by:'Alex Morgan'}}:{})})
 }
 }
 return {...signedOut,me:{role:'Owner',name:'Demo owner',email:'demo@example.com'},members,tickets,events:[{event:'Simulation started',actor:'Demo owner',updated:now,ref:'Training data'}],legacy:[],chat:[],drafts:[],backups:[],ledger:[{amount:145.99,status:'Refund',updated:now},{amount:325,status:'Recovered',updated:now},{amount:109,status:'Expense',updated:now}],teams:[{id:'marketplace',name:market}],health:{},providers:['Shopify','Stripe','PayPal','Amazon','Walmart','Etsy','USPS','UPS','FedEx','DHL','Email','SMS','WhatsApp','Instagram','Messenger','Phone'].map((name,i)=>({name,fields:[],description:'External connections are disabled in training.',type:i<10?'commerce':'channel'}))}
}
export function simulate(data,b){
 const id=b.id||'MC-'+Math.random().toString(36).slice(2,9).toUpperCase(),t=data.tickets.find(t=>t.id===b.id),now=Date.now(),name=data.me.name
 if(b.action==='create'){
 const analysis=analyze({text:b.text})
 data.tickets.unshift({id,created:now,updated:now,analysis,channel:'Live chat',subject:b.subject,name:'Sample customer',email:'sample@example.com',status:'Open',priority:analysis.priority,messages:[{name:'Sample customer',kind:'customer',text:b.text,at:now}]})
 }else if(b.action==='message'){
 t.messages.push({kind:b.note?'note':'agent',name,text:b.text,at:now})
 if(!b.note){t.firstReply||=now;t.status='Waiting'}
 t.updated=now
 }else if(b.action==='update'){
 for(const k of ['priority','status','assignee','qa','followup'])if(b[k]!==undefined)t[k]=b[k]
 if(b.request)t.approval={reason:b.request,by:name,state:'Pending'}
 if(b.decision)t.approval.state=b.decision
 t.updated=now
 }else if(b.action==='article'){
 data.drafts=data.drafts.filter(d=>d.id!==id)
 data.articles=data.articles.filter(d=>d.id!==id)
 data[b.publish?'articles':'drafts'].unshift({id,title:b.title,body:b.text})
 }else if(b.action==='chat')data.chat.unshift({name,text:b.text,updated:now})
 else if(b.action==='member')data.members=[{...b,id:b.email,status:b.role},...data.members.filter(m=>m.id!==b.email)]
 else if(b.action==='ledger')data.ledger.unshift({...b,status:b.type,updated:now})
 else if(b.action==='investigate')return {number:t.order,status:'Shipped',items:'Sample order',tracking:'Example tracking only'}
 else throw Error('Open your live owner workspace to use this option.')
 data.events.unshift({event:'Demo · '+b.action,actor:name,updated:now,ref:id})
 return {id}
}
