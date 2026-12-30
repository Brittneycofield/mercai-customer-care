import test from 'node:test'
import assert from 'node:assert/strict'
import { listProviders, lookup, sendReply } from './providers.mjs'

// Synthetic fixtures only. Block all real network requests for the entire suite.
const calls=[]
let fixture
globalThis.fetch = async (url,options) => {
  calls.push({url,...options})
  if (fixture instanceof Error) throw fixture
  return fixture instanceof Response ? fixture : Response.json(fixture)
}
const config = Object.fromEntries(listProviders().flatMap(p=>p.fields.map(f=>[f,'test-credential'])))
Object.assign(config,{
  SHOPIFY_STORE:'unit-shop', ETSY_SHOP_ID:'2222', ETSY_API_KEY:'unit:key',
  EMAIL_FROM:'help@example.com', TWILIO_SID:'AC'+'0'.repeat(32),
  SMS_FROM:'+12025550110', WHATSAPP_FROM:'+12025550111', PHONE_FROM:'+12025550112',
  IG_USER_ID:'123456',FB_PAGE_ID:'777777',META_VERSION:'v24.0'
})
test('reports only field names and setup state, isolated per tenant',()=>{
  assert.equal(listProviders().length,16)
  assert(listProviders(config).every(p=>p.configured))
  assert(!listProviders({}).some(p=>p.configured))
  assert(!JSON.stringify(listProviders(config)).includes('test-credential'))
  const first=listProviders(config)[0]
  first.fields.length=0
  assert.equal(listProviders()[0].configured,false)
  assert(!listProviders({...config,SHOPIFY_STORE:'myshopify.com@example.com'})[0].configured)
})

const tracking='1234567890'
const statuses = [
  {status:'Shipped',trackingInfo:{trackingNumber:tracking,carrierName:{carrier:'USPS'}}},
  {status:'Created'}
]
const checks = [
  ['Shopify','123', {data:{order:{id:'gid://shopify/Order/123',name:'#42',displayFulfillmentStatus:'FULFILLED',fulfillments:[{trackingInfo:[{number:tracking,company:'USPS'}]}]}}},'FULFILLED','unit-shop.myshopify.com','POST'],
  ['Stripe','pi_test1234',{id:'pi_test1234',object:'payment_intent',status:'succeeded',client_secret:'redact-me'},'succeeded','api.stripe.com','GET'],
  ['PayPal','PP12345',{id:'PP12345',status:'COMPLETED',payer:{email_address:'redact-me'}},'COMPLETED','api-m.paypal.com','GET'],
  ['Amazon','123-0000000-1111111',{order:{orderId:'123-0000000-1111111',fulfillment:{fulfillmentStatus:'SHIPPED'},packages:[{trackingNumber:tracking,carrier:'USPS'}]}},'SHIPPED','sellingpartnerapi-na.amazon.com','GET'],
  ['Walmart','98765',{order:{purchaseOrderId:'98765',orderLines:{orderLine:[{orderLineStatuses:{orderLineStatus:statuses}}]}}},'Shipped, Created','marketplace.walmartapis.com','GET'],
  ['Etsy','1234',{receipt_id:1234,status:'paid',shipments:[{tracking_code:tracking,carrier_name:'USPS'}]},'paid','openapi.etsy.com','GET'],
  ['USPS',tracking,[{trackingNumber:tracking,status:'Delivered'}],'Delivered','apis.usps.com','POST'],
  ['UPS',tracking,{trackResponse:{shipment:[{package:[{trackingNumber:tracking,currentStatus:{description:'In transit'}}]}]}},'In transit','onlinetools.ups.com','GET'],
  ['FedEx',tracking,{output:{completeTrackResults:[{trackingNumber:tracking,trackResults:[{latestStatusDetail:{description:'Delivered'}}]}]}},'Delivered','apis.fedex.com','POST'],
  ['DHL',tracking,{shipments:[{id:tracking,status:{statusCode:'delivered'}}]},'delivered','api-eu.dhl.com','GET']
]
for (const [name,ref,sample,status,host,method] of checks) {
  test(name+' normalizes provider response without returning private fields',async ()=>{
    fixture=sample
    const result=await lookup(config,name,ref)
    const req=calls.at(-1)
    assert.equal(new URL(req.url).hostname,host)
    assert(!req.url.includes('test-credential'))
    assert.equal(req.method,method)
    assert.equal(req.redirect,'error')
    assert.equal(req.cache,'no-store')
    assert.equal(result.number,name==='Shopify'?'#42':ref)
    assert.equal(result.status,status)
    assert.equal(result.tracking,['Stripe','PayPal'].includes(name)?'':tracking)
    assert.equal(result.provider,name)
    assert(!JSON.stringify(result).includes('redact-me'))
    if (name==='Shopify') assert(!req.body.includes('mutation'))
    if (name==='USPS') assert.deepEqual(JSON.parse(req.body),[{trackingNumber:ref}])
  })
}
const number='+12025550113'
for (const [name,recipient,host] of [
  ['SMS',number,'api.twilio.com'],['WhatsApp',number,'api.twilio.com'],['Phone',number,'api.twilio.com'],
  ['Email','client@example.com','api.resend.com'],['Instagram','333444','graph.instagram.com'],['Messenger','555666','graph.facebook.com']
]) {
  test(name+' sends a single text reply to the supplied verified address',async ()=>{
    const expected='A & B <Dial>555</Dial>'
    fixture={id:'email',sid:'twilio',message_id:'meta'}
    const res=await sendReply(config,name,recipient,expected)
    const req=calls.at(-1)
    assert.equal(new URL(req.url).hostname,host)
    assert.equal(req.method,'POST')
    assert.equal(req.redirect,'error')
    if (host==='api.twilio.com'){
      const form=new URLSearchParams(req.body)
      assert.equal(form.get('To'),(name==='WhatsApp'?'whatsapp:':'')+number)
      if (name==='Phone') assert.equal(form.get('Twiml'),'<Response><Say>A &amp; B &lt;Dial&gt;555&lt;/Dial&gt;</Say></Response>')
      else assert.equal(form.get('Body'),expected)
      assert.equal(res.id,'twilio')
    }else{
      const params=JSON.parse(req.body)
      if (name==='Email') {
        assert.deepEqual(params.to,[recipient])
        assert.equal(params.text,expected)
        assert.equal(res.id,'email')
      } else {
        assert.equal(params.recipient.id,recipient)
        assert.equal(params.message.text,expected)
        assert.equal(res.id,'meta')
      }
    }
  })
}
test('invalid references, incomplete setup and malformed addresses fail before any fetch',async()=>{
  const before=calls.length
  for (const [name] of checks) await assert.rejects(lookup(config,name,'../../other?leak=evil'))
  await assert.rejects(lookup({},'Stripe','pi_test1234'),/incomplete/)
  await assert.rejects(lookup({...config,SHOPIFY_STORE:'evil.test/'},'Shopify','123'),/incomplete/)
  await assert.rejects(lookup(config,'toString','123'))
  await assert.rejects(sendReply(config,'Phone','+1555@evil.example','x'))
  await assert.rejects(sendReply(config,'Email','someone@example.org,b@example.org','x'))
  await assert.rejects(sendReply(config,'SMS',number,' '.repeat(30)))
  await assert.rejects(sendReply(config,'Messenger','112233','x'.repeat(2001)))
  assert.equal(calls.length,before)
})
test('unrelated records and partial GraphQL errors are never confirmed',async()=>{
  fixture={data:checks[0][2].data,errors:[{message:'do not expose'}]}
  await assert.rejects(lookup(config,'Shopify','123'),/matching/)
  fixture={...checks[1][2],id:'pi_another'}
  await assert.rejects(lookup(config,'Stripe','pi_test1234'),/matching/)
  fixture={shipments:[{id:tracking},{id:tracking}]}
  await assert.rejects(lookup(config,'DHL',tracking),/matching/)
})
test('sanitizes provider errors and does not retry delivery attempts',async()=>{
  for (const value of [
    new Error('redact-me'),new Response('redact-me',{status:401}),new Response('redact-me',{status:429}),
    new Response('redact-me',{status:500}),{sid:'a',status:'failed'},{}
  ]) {
    fixture=value
    const before=calls.length
    await assert.rejects(sendReply(config,'SMS',number,'Hi'),error=>!error.message.includes('redact-me'))
    assert.equal(calls.length,before+1)
  }
})
