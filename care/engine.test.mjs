import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze, runLab} from './engine.mjs'

test('keeps the issue ahead of the remedy and preserves the customer language', () => {
  for (const [text, intent, lang] of [
    ['This is unacceptable. The parcel is missing, I want my money back.', 'Missing package', 'en'],
    ['El producto llegó roto y quiero un reembolso.', 'Damaged item', 'es'],
    ['Je souhaite une autre taille pour ma robe.', 'Exchange', 'fr'],
    ['I’m still waiting for my refund.', 'Refund', 'en'],
    ['Why haven’t I received my refund yet?', 'Refund', 'en'],
    ['¿Dónde está mi pedido?', 'Tracking', 'es'],
    ['My account is locked.', 'Account access', 'en'],
  ]) {
    const r = analyze({text})
    assert.equal(r.intent,intent,text)
    assert.equal(r.lang,lang,text)
  }
})
test('trained fallback tolerates misspellings and abstains on unknown topics', () => {
  assert.equal(analyze({text:'traking numbr'}).classifier, 'trigram')
  assert.equal(analyze({text:'I forgot my passwrod'}).intent, 'Account access')
  assert.equal(analyze({text:'Who plays the piano on Sunday?'}).intent, 'General inquiry')
})
test('human, security and financial requests are routed for review', () => {
  for (const text of ['Please get a human', 'I want a refund', 'Cancel it!', 'Change my address', 'Me cobraron dos veces', 'Je veux un remboursement', 'My account was hacked']) {
    assert.ok(analyze({text}).escalate, text)
  }
  const r = analyze({text:'Unauthorized payment with card 4111 1111 1111 1111 and CVV 213'})
  assert.equal(r.priority, 'Urgent')
  assert.doesNotMatch(JSON.stringify(r), /4111|213/)
})
test('only trusted order facts and published articles can provide answers', () => {
  const text = 'Where is my order #33122?'
  const verified = analyze({text, order:{number:'33122',tracking:'REAL123',carrier:'Demo',status:'In transit'}})
  assert.match(verified.reply, /REAL123/)
  assert.equal(verified.escalate, false)
  assert.equal(analyze({text}).escalate, true)
  assert.doesNotMatch(analyze({text}).reply,/REAL123/)
  const articles=[{title:'Return policy',body:'Visit the service desk to start a return.'}]
  const query = 'What is the return policy?'
  assert.match(analyze({text:query,articles}).reply, /service desk/)
  articles[0].status = 'draft'
  assert.doesNotMatch(analyze({text:query,articles}).reply, /service desk/)
})
test('conversation context skips private notes and identifies duplicates', () => {
  const text = 'Where is my order?'
  const history = [{kind:'customer',text},{kind:'note',text:'Private payment review'}]
  assert.ok(analyze({text,history}).duplicate)
  const r=analyze({text:'#32829',history})
  assert.equal(r.intent,'Tracking')
  assert.ok(r.followUp)
  assert.doesNotMatch(JSON.stringify(r), /Private payment/)
})
test('lab uses reproducible labels, actual predictions and bounded workloads', () => {
  const a = runLab(2000,8), b = runLab(2000,8)
  assert.equal(a.breakdown.length,15)
  assert.deepEqual(a.breakdown,b.breakdown)
  assert.equal(a.breakdown.reduce((n,row)=>n+row.count,0),a.count)
  assert.equal(a.accuracy, Math.round(a.breakdown.reduce((n,row)=>n+row.correct,0)/a.count*1000)/10)
  assert.ok(a.mistakes.every(r=>r.expected!==r.predicted))
  assert.ok(a.p95Ms>=0 && a.totalMs>=0)
  assert.equal(runLab(-1).count, 1)
})
