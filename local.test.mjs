import test from 'node:test'
import assert from 'node:assert/strict'
import {origin, createSandbox} from './local.mjs'

function request(body,query='',headers={}) {
  return new Request(origin+'/api/care'+query,body===undefined?{headers}:{
    method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)
  })
}
test('guest by default, no header or parameter can select a staff identity',async t=>{
  const app=createSandbox()
  t.after(()=>app.close())
  const r=await app.handle(request(undefined,'?mode=desk&role=owner',{'oai-authenticated-user-email':'owner@example.test'}))
  assert.equal((await r.json()).me,null)
  assert.equal((await app.handle(request({action:'create',text:'Where is my order?'}))).status,401)
  assert.throws(()=>createSandbox('arbitrary'))
})
test('customer can ask about a sample order, with no staff or cross-site access',async t=>{
  const app=createSandbox('customer')
  t.after(()=>app.close())
  const state=await (await app.handle(request())).json()
  assert.equal(state.me.role,'Customer')
  const created=await (await app.handle(request({action:'create',text:'Where is my package?',order:state.orders[0].id}))).json()
  assert.match(created.id,/^MC-/)
  assert.equal((await app.handle(request({action:'backup'},'?mode=desk'))).status,403)
  assert.equal((await app.handle(request(undefined,'',{origin:'https://example.test'}))).status,403)
  assert.equal((await app.handle(request({},'?inbound'))).status,403)
  assert.equal((await app.handle(request({action:'solved',id:created.id},'',{origin:'https://example.test'}))).status,403)
})
test('test owner can inspect the same case, snapshot and restore in process',async t=>{
  const app=createSandbox('owner')
  t.after(()=>app.close())
  const post=async body=>app.handle(request(body,'?mode=desk'))
  const read=async()=> (await app.handle(request(undefined,'?mode=desk'))).json()
  const created=await (await app.handle(request({action:'create',text:'My bag is torn'}))).json()
  assert.equal((await post({action:'backup'})).status,200)
  const desk=await read()
  assert.equal(desk.me.role,'Owner')
  assert.ok(desk.providers.every(p=>!p.configured))
  assert.equal((await post({action:'recover',id:desk.backups[0].id,reference:created.id})).status,200)
  assert.equal((await read()).tickets.length,2)
})
