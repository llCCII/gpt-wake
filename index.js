import {engine} from './core.js'
import {account,dataDir} from './codex.js'
export const name='gpt-wake',inject=['credentials','webServer']
export async function discover(store){
  const keys=new Map([[1,'llm-pi-ai/openai-codex'],[2,'llm-pi-ai/openai-codex-two']])
  for(const {key} of await store.listRecords()){
    const n=Number(/^gpt-accounts\/account-([1-9]\d*)$/.exec(key)?.[1])
    if(Number.isSafeInteger(n)&&n>2)keys.set(n,key)
  }
  const rows=[]
  for(const [n,key] of keys){
    const a=await account(n,async()=> (await store.readRecord(key))?.payload)()
    if(a)rows.push(a)
  }
  return rows
}
export function apply(ctx){
  const app=engine(dataDir(),()=>discover(ctx.credentials))
  ctx.effect(()=>{app.start();return ()=>app.close()})
  ctx.effect(()=>ctx.webServer.register({kind:'prefix',path:'/gpt-wake/api',async handler(req,res){
    const reply=(code,x)=>{res.writeHead(code,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(x))}
    const h=req.headers,local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    const bridge=!h.origin&&!h['sec-fetch-site']&&h.cookie
    if(!local||req.method!=='POST'||! /^(localhost|127\.0\.0\.1|\[::1\]):\d+$/.test(h.host)||
       h['x-gpt-wake']!=='1'||(!bridge&&h.origin!=='http://'+h.host)||h['content-type']!=='application/json')return reply(403,{})
    try{
      let text='';for await(const chunk of req){text+=chunk;if(text.length>8192)return reply(413,{})}
      const {op,config}=JSON.parse(text)
      if(!['save','view','check','wake'].includes(op))return reply(400,{})
      reply(200,await app.run(op,config))
    }catch(e){reply(400,{error:e.message==='busy'?'正在检查，稍后重试':'请检查时间范围和本地存储'})}
  }}))
}
