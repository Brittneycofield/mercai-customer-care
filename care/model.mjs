export const home='marketplace'
export const market='Brittney’s Marketplace'
export const priorities=['Urgent','High','Normal','Low']
export const statuses=['Open','In progress','Waiting','Escalated','Resolved']
export const sla=p=>[1,4,24,48][Math.max(0,priorities.indexOf(p))]*3600000
export function state(t,now=Date.now()){
 if(t.status==='Resolved')return t.status
 if(t.followup&&t.followup<=now||!t.firstReply&&t.created+sla(t.priority)<now)return 'Escalated'
 return t.status
}
export const defaults=[
 {id:'tracking',title:'How can I track my order?',body:'Sign in to the account you used at checkout and choose Track order. When the seller adds shipment details, they appear with your order. For guest purchases, use Track order on the same browser you used at checkout.'},
 {id:'returns',title:'How do I request a return?',body:'Brittney’s Marketplace offers free returns within 3 days of delivery. Open a support request for your order and include the reason for returning it. Keep your item and its packaging until the team confirms the next steps.'},
 {id:'delivery',title:'When will my order arrive?',body:'Estimated delivery is 1–2 weeks. If your estimated delivery window has passed, contact the team with your order number so we can look into it.'},
 {id:'damage',title:'What if my order arrived damaged?',body:'Keep the packaging and attach a clear photo of the damage to your request. Avoid including addresses or payment details in photos.'}
]
export const signedOut={me:null,tenant:{id:home,name:market},tickets:[],orders:[],articles:defaults}
export function metrics(tickets){
 const closed=tickets.filter(t=>t.status==='Resolved')
 const mean=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null
 const replies=tickets.filter(t=>t.firstReply).map(t=>(t.firstReply-t.created)/60000)
 const scores=tickets.filter(t=>t.rating).map(t=>t.rating)
 const first=closed.filter(t=>t.messages.filter(m=>m.kind==='agent').length===1&&!t.reopened).length
 return {total:tickets.length,open:tickets.length-closed.length,closed:closed.length,reply:mean(replies),csat:mean(scores),ratings:scores.length,first:closed.length?first*100/closed.length:null,auto:closed.length?closed.filter(t=>t.byBot).length*100/closed.length:null}
}
