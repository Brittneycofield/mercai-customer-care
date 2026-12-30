// Development only. One synthetic identity per loopback process. No remote services.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {serve} from './care/server.mjs'

export const host='127.0.0.1'
export const port=5173
export const origin='http://'+host+':'+port
const identity = name => ({userId:'local-'+name,email:name+'@example.test',displayName:'Test '+name})
const deny = (status=403) => Response.json({error:'Local request refused.'},{status})

export function createSandbox(mode='guest'){
  if(!['guest','customer','owner'].includes(mode)) throw Error('CARE_LOCAL_ID must be guest, customer or owner.')
  const user=mode==='guest'?null:identity(mode)
  const db=new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('./care/schema.sql', import.meta.url),'utf8'))
  const DB={
    prepare(query){
      const stmt=db.prepare(query)
      function bind(...args) {
        const run=()=>({success:true,meta:{changes:stmt.run(...args).changes}})
        return {bind,execute:run,run:async()=>run(),first:async()=>stmt.get(...args)??null,all:async()=>({results:stmt.all(...args)})}
      }
      return bind()
    },
    async batch(statements){
      db.exec('BEGIN')
      try {
        const results=statements.map(s=>s.execute())
        db.exec('COMMIT')
        return results
      }catch(error){db.exec('ROLLBACK'); throw error}
    }
  }
  const blobs=new Map()
  const BUCKET={
    async put(key,body){blobs.set(key,body)},
    async get(key){return blobs.has(key)?{body:blobs.get(key),json:async()=>JSON.parse(blobs.get(key))}:null}
  }
  const env={DB,BUCKET,MARKET_OWNER:identity('owner').email,CARE_PROVIDERS:'{}'}
  // The desk owner can create a case in customer view and answer it in staff view.
  if(user) db.prepare('INSERT INTO records(id,kind,owner,status,data,created) VALUES(?,?,?,?,?,?)').run(
    'DEMO1001','order',user.userId,'Shipped',
    JSON.stringify({carrier:'Example Express',tracking:'TEST-0001',lines:[{title:'Everyday tote · sample item'}]}),Date.now()-86400000
  )
  return {
    close(){blobs.clear();db.close()},
    async handle(request){
      const url=new URL(request.url)
      if(url.origin!==origin || url.pathname!=='/api/care' || url.searchParams.has('inbound')) return deny()
      if(!['GET','POST'].includes(request.method)) return deny(405)
      const from=request.headers.get('origin')
      if((request.method==='POST'||from)&&from!==origin) return deny()
      const site=request.headers.get('sec-fetch-site')
      if(site&&!['same-origin','none'].includes(site)) return deny()
      return serve(request,env,user)
    }
  }
}
