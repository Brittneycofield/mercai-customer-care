import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {createSandbox,host,port,origin} from './local.mjs'

function localApi(){
  return {
    name:'mercai-loopback',
    apply:'serve',
    configResolved(config){
      if(config.server.host!==host || config.server.port!==port || !config.server.strictPort) throw Error('Use npm run dev on 127.0.0.1:5173 only.')
    },
    configureServer(server){
      const sandbox=createSandbox(process.env.CARE_LOCAL_ID || 'guest')
      server.httpServer?.once('close',()=>sandbox.close())
      server.middlewares.use(async (req,res,next)=>{
        if(req.headers.host!==host+':'+port || req.socket.remoteAddress!==host){res.writeHead(403).end();return}
        const path=req.url || '/'
        if(path.split('?')[0]!=='/api/care'){next();return}
        try{
          const headers=new Headers()
          for(const field of ['content-type','origin','cookie','sec-fetch-site']){
            if(typeof req.headers[field]==='string') headers.set(field,req.headers[field])
          }
          const chunks=[]
          let size=0
          for await(const chunk of req){
            size+=chunk.length
            if(size>=4600000){res.writeHead(413).end();return}
            chunks.push(chunk)
          }
          const method=req.method
          if(method==='POST')headers.set('content-length',String(size))
          const request=new Request(origin+path,{method,headers,body:method==='POST'?Buffer.concat(chunks):undefined})
          const result=await sandbox.handle(request)
          res.writeHead(result.status,Object.fromEntries(result.headers))
          res.end(Buffer.from(await result.arrayBuffer()))
        }catch{if(!res.headersSent)res.writeHead(400);res.end()}
      })
    }
  }
}
export default defineConfig({
  plugins:[react(),localApi()],
  server:{host,port,strictPort:true,cors:false},
  preview:{host,port,strictPort:true,cors:false}
})
