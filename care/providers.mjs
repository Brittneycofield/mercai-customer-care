/**
 * Server-only adapters. Resolve the tenant on the server BEFORE selecting a config.
 * Never use customer-supplied identifiers to authorize access to an order.
 * The caller is responsible for request authentication, recipient verification,
 * messaging windows, rate limits, consent, replay prevention and audit logging.
 */
const definitions = [
  ['Shopify','Numeric Shopify order ID · fulfillment and tracking','SHOPIFY_STORE SHOPIFY_TOKEN'],
  ['Stripe','PaymentIntent ID (pi_…) · payment status only','STRIPE_KEY'],
  ['PayPal','PayPal checkout order ID · order status','PAYPAL_TOKEN'],
  ['Amazon','US Seller Central order ID · fulfillment and packages','AMAZON_TOKEN'],
  ['Walmart','US purchase order ID · line and shipment status','WALMART_TOKEN'],
  ['Etsy','Numeric shop receipt ID · status and tracking','ETSY_SHOP_ID ETSY_API_KEY ETSY_TOKEN'],
  ['USPS','Tracking number · package status','USPS_TOKEN'],
  ['UPS','Tracking number · package status','UPS_TOKEN'],
  ['FedEx','Tracking number · latest shipment status','FEDEX_TOKEN'],
  ['DHL','Tracking number · unified shipment status','DHL_API_KEY'],
  ['Email','Plain-text email via Resend','RESEND_API_KEY EMAIL_FROM',true],
  ['SMS','Twilio text reply','TWILIO_SID TWILIO_TOKEN SMS_FROM',true],
  ['WhatsApp','Twilio WhatsApp session reply','TWILIO_SID TWILIO_TOKEN WHATSAPP_FROM',true],
  ['Instagram','Instagram professional account reply','IG_USER_ID IG_TOKEN META_VERSION',true],
  ['Messenger','Facebook Page reply','FB_PAGE_ID FB_TOKEN META_VERSION',true],
  ['Phone','Requested voice callback via Twilio','TWILIO_SID TWILIO_TOKEN PHONE_FROM',true]
].map(([name,description,keys,channel]) => ({
  name, description, fields: keys.split(' '), type: channel ? 'channel' : 'commerce'
}))

const phone = /^\+[1-9]\d{6,14}$/
const email = /^[a-z0-9][a-z0-9_.+%-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
const numeric = /^\d{1,30}$/
const formats = {
  SHOPIFY_STORE: /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i,
  ETSY_SHOP_ID: numeric, ETSY_API_KEY: /^[a-z\d_-]+:[a-z\d_-]+$/i,
  EMAIL_FROM: email, SMS_FROM: phone, WHATSAPP_FROM: phone, PHONE_FROM: phone,
  TWILIO_SID: /^AC[0-9a-f]{32}$/i, IG_USER_ID: numeric, FB_PAGE_ID: numeric,
  META_VERSION: /^v[1-9]\d?\.\d$/
}
function configured(config, fields) {
  return fields.every(key => {
    const val = config?.[key]
    return typeof val === 'string' && /^[!-~]{1,8192}$/.test(val) && (!formats[key] || formats[key].test(val))
  })
}
export function listProviders(config={}) {
  return definitions.map(d => ({...d, fields:[...d.fields], configured: configured(config,d.fields)}))
}
function requireProvider(config, name, type) {
  const provider = definitions.find(d => d.name === name && d.type === type)
  if (!provider) throw new Error('Unsupported provider.')
  if (!configured(config, provider.fields)) throw new Error('Provider setup is incomplete.')
}
const bearer = token => ({ Authorization: 'Bearer '+token })
const invalid = () => {throw new Error('Provider returned no matching status. Check the reference and permissions.')}
const clean = value => typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,140) : ''
async function request(url, headers, body) {
  // Endpoints are fixed, with validated identifiers. Never forward credentials on redirects.
  const post = body !== undefined
  const form = body instanceof URLSearchParams
  const control = new AbortController()
  const timer = setTimeout(()=>control.abort(), 9000)
  let response
  try {
    response = await fetch(url,{
      method:post ? 'POST' : 'GET',
      headers: { Accept:'application/json', ...headers,
        ...(post ? {'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}:{}) },
      body: post ? (form ? body.toString() : JSON.stringify(body)) : undefined,
      signal:control.signal, redirect:'error', cache:'no-store'
    })
    if (response.ok) {
      const data = await response.json()
      if (data && typeof data === 'object') return data
    }
  } catch {
    throw new Error('Provider response unavailable. Check provider activity before retrying.')
  } finally { clearTimeout(timer) }
  if ([401,403].includes(response.status)) throw new Error('Provider access denied. Check credentials and permissions.')
  if (response.status === 429) throw new Error('Provider rate limit reached. Try again later.')
  if (response.status === 404) throw new Error('Provider record unavailable.')
  throw new Error('Provider request was not confirmed. Check provider activity before retrying.')
}

// Read-only GraphQL and tracking operations require POST on several providers.
export async function lookup(config, name, reference) {
  requireProvider(config,name,'commerce')
  const ref = typeof reference === 'string' ? reference.trim() : ''
  const format = {
    Shopify:numeric, Stripe:/^pi_[a-zA-Z0-9]{4,96}$/, PayPal:/^[a-zA-Z0-9]{3,36}$/,
    Amazon:/^\d{3}-\d{7}-\d{7}$/, Walmart:/^[a-zA-Z0-9-]{3,40}$/, Etsy:numeric
  }[name] || /^[a-zA-Z0-9-]{5,60}$/
  if (!format.test(ref)) throw new Error('Enter a valid provider reference.')
  const assertRef = id => {
    if (String(id ?? '').toUpperCase() !== ref.toUpperCase()) invalid()
  }
  const result = (status, tracking, carrier, number=ref) => {
    if (!clean(status)) invalid()
    return {number:clean(number) || ref,status:clean(status),tracking:clean(tracking),carrier:clean(carrier),provider:name}
  }
  switch (name) {
    case 'Shopify': {
      const id = 'gid://shopify/Order/'+ref
      const data = await request('https://'+config.SHOPIFY_STORE+'.myshopify.com/admin/api/2026-04/graphql.json',
        {'X-Shopify-Access-Token':config.SHOPIFY_TOKEN},
        { query:'query CareOrder($id:ID!){order(id:$id){id name cancelledAt displayFulfillmentStatus fulfillments(first:10){status trackingInfo{company number}}}}',variables:{id} })
      const order = data.data?.order
      if (data.errors?.length || order?.id !== id) invalid()
      const shipment = order.fulfillments?.find(f => f.status !== 'CANCELLED' && f.trackingInfo?.[0]?.number)?.trackingInfo[0]
      return result(order.cancelledAt ? 'Cancelled' : order.displayFulfillmentStatus, shipment?.number, shipment?.company,order.name)
    }
    case 'Stripe': {
      const data = await request('https://api.stripe.com/v1/payment_intents/'+ref,bearer(config.STRIPE_KEY))
      if (data.id !== ref || data.object !== 'payment_intent') invalid()
      return result(data.status)
    }
    case 'PayPal': {
      const data = await request('https://api-m.paypal.com/v2/checkout/orders/'+ref,bearer(config.PAYPAL_TOKEN))
      assertRef(data.id)
      return result(data.status)
    }
    case 'Amazon': {
      const data = await request('https://sellingpartnerapi-na.amazon.com/orders/2026-01-01/orders/'+ref+'?includedData=FULFILLMENT,PACKAGES',
        {'x-amz-access-token':config.AMAZON_TOKEN, 'User-Agent':'MercaiCustomerCare/1.0 (Language=JavaScript)'})
      const order = data.order
      assertRef(order?.orderId)
      const pack = order.packages?.[0]
      return result(order.fulfillment?.fulfillmentStatus,pack?.trackingNumber,pack?.carrier)
    }
    case 'Walmart': {
      const data = await request('https://marketplace.walmartapis.com/v3/orders/'+ref,{
        'WM_SEC.ACCESS_TOKEN':config.WALMART_TOKEN,'WM_QOS.CORRELATION_ID':crypto.randomUUID(),'WM_SVC.NAME':'Walmart Marketplace'
      })
      const order = data.order ?? data
      assertRef(order.purchaseOrderId)
      if (!Array.isArray(order.orderLines?.orderLine)) invalid()
      const statuses = order.orderLines.orderLine.flatMap(line => line.orderLineStatuses?.orderLineStatus ?? [])
      const shipment = statuses.find(item => item.trackingInfo?.trackingNumber)?.trackingInfo
      const names = new Set(statuses.map(item => clean(item.status)).filter(Boolean))
      return result([...names].join(', '),shipment?.trackingNumber,shipment?.carrierName?.carrier ?? shipment?.carrierName?.otherCarrier)
    }
    case 'Etsy': {
      const data = await request('https://openapi.etsy.com/v3/application/shops/'+config.ETSY_SHOP_ID+'/receipts/'+ref,
        {...bearer(config.ETSY_TOKEN),'x-api-key':config.ETSY_API_KEY})
      assertRef(data.receipt_id)
      return result(data.status,data.shipments?.[0]?.tracking_code,data.shipments?.[0]?.carrier_name)
    }
    case 'USPS': {
      const data = await request('https://apis.usps.com/tracking/v3r2/tracking',bearer(config.USPS_TOKEN),[{trackingNumber:ref}])
      const parcel = data[0]
      assertRef(parcel?.trackingNumber)
      return result(parcel.status || parcel.statusCategory,ref,name)
    }
    case 'UPS': {
      const data = await request('https://onlinetools.ups.com/api/track/v1/details/'+ref,
        {...bearer(config.UPS_TOKEN),transId:crypto.randomUUID().replaceAll('-',''),transactionSrc:'MercAICare'})
      const pack = data.trackResponse?.shipment?.[0]?.package?.find(p => String(p.trackingNumber).toUpperCase()===ref.toUpperCase())
      return result(pack?.currentStatus?.description || pack?.activity?.[0]?.status?.description,ref,name)
    }
    case 'FedEx': {
      const data = await request('https://apis.fedex.com/track/v1/trackingnumbers',bearer(config.FEDEX_TOKEN),
        {includeDetailedScans:false,trackingInfo:[{trackingNumberInfo:{trackingNumber:ref}}]})
      const parcel = data.output?.completeTrackResults?.[0]
      assertRef(parcel?.trackingNumber)
      const records = parcel.trackResults
      if (!Array.isArray(records) || records.length !== 1 || records[0].error) invalid()
      const status = records[0].latestStatusDetail
      return result(status?.description || status?.statusByLocale,ref,name)
    }
    case 'DHL': {
      const data = await request('https://api-eu.dhl.com/track/shipments?trackingNumber='+ref,{'DHL-API-Key':config.DHL_API_KEY})
      if (data.shipments?.length !== 1) invalid()
      const parcel = data.shipments[0]
      assertRef(parcel?.id)
      return result(parcel.status?.status || parcel.status?.statusCode,ref,name)
    }
  }
}

// This helper only accepts the original sender of a verified inbound event.
// No arbitrary recipient input may be forwarded from a browser. No automatic retries.
export async function sendReply(config, name, recipient, text) {
  requireProvider(config,name,'channel')
  const isMeta = name === 'Instagram' || name === 'Messenger'
  const expected = name === 'Email' ? email : isMeta ? numeric : phone
  if (typeof recipient !== 'string' || recipient.length>254 || !expected.test(recipient))
    throw new Error('Verified channel recipient required.')
  const limit = {Email:8000, SMS:1600, WhatsApp:1600, Phone:600, Instagram:1000, Messenger:2000}[name]
  if (typeof text !== 'string' || !text.trim() || text.length>limit || /[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/.test(text))
    throw new Error('Use a plain text reply of 1 to '+limit+' characters.')
  let id
  if (name === 'Email') {
    const response = await request('https://api.resend.com/emails',bearer(config.RESEND_API_KEY),
      {from:config.EMAIL_FROM,to:[recipient],subject:'Your customer support request',text})
    id = response.id
  } else if (isMeta) {
    const ig = name === 'Instagram'
    const root = ig ? 'https://graph.instagram.com/' : 'https://graph.facebook.com/'
    const account = ig ? config.IG_USER_ID : config.FB_PAGE_ID
    const response = await request(root+config.META_VERSION+'/'+account+'/messages',bearer(ig?config.IG_TOKEN:config.FB_TOKEN),
      {recipient:{id:recipient},message:{text},...(ig?{}:{messaging_type:'RESPONSE'})})
    id = response.message_id
  } else {
    const voice = name === 'Phone'
    const prefix = name === 'WhatsApp' ? 'whatsapp:' : ''
    const fields = new URLSearchParams({To:prefix+recipient,From:prefix+config[name.toUpperCase()+'_FROM']})
    if (voice) {
      const escaped = text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      fields.set('Twiml','<Response><Say>'+escaped+'</Say></Response>')
    } else fields.set('Body',text)
    const endpoint = 'https://api.twilio.com/2010-04-01/Accounts/'+config.TWILIO_SID+'/'+(voice?'Calls':'Messages')+'.json'
    const response = await request(endpoint,{Authorization:'Basic '+btoa(config.TWILIO_SID+':'+config.TWILIO_TOKEN)},fields)
    if (!response.error_code && !['failed','undelivered','canceled'].includes(response.status)) id = response.sid
  }
  if (typeof id !== 'string' || !id || id.length > 512) throw new Error('Reply not confirmed. Check provider activity before retrying.')
  return {id}
}
