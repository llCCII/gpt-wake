import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
export const dataDir=()=>join(homedir(),'.gpt-wake')
export function parseQuota({rate_limit:l}){
  const windows=[l?.primary_window,l?.secondary_window]
  const find=s=>windows.find(w=>w?.limit_window_seconds===s)
  const h=find(18000),w=find(604800)
  const left=v=>Number.isFinite(v?.used_percent)?100-v.used_percent:null
  const reset=v=>Number.isSafeInteger(v?.reset_at)?v.reset_at*1000:null
  return {left:left(h),week:left(w),reset:reset(h),weekReset:reset(w),blocked:!h||!w||l?.allowed===false||!!l?.limit_reached}
}
export function account(n,read,model='gpt-6.2-sol'){
  return async()=>{
    const g=await read()
    if(!g?.accountId)return null
    const id=createHash('sha256').update(g.accountId).digest('hex')
    async function request(path,signal,body){
      const current=await read()
      if(current?.accountId!==g.accountId||!current.access)throw Error('login')
      const res=await fetch('https://chatgpt.com/backend-api/'+path,{
        method:body?'POST':'GET',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(body?30000:10000)]),
        headers:{Authorization:`Bearer ${current.access}`,'ChatGPT-Account-Id':current.accountId,
          'Content-Type':'application/json',Accept:body?'text/event-stream':'application/json',originator:'codex_cli_rs'},
        body:body&&JSON.stringify(body)
      })
      if(!res.ok){await res.body?.cancel();throw Error(res.status===401?'login':'rejected')}
      return res
    }
    return {id,label:'GPT-'+String(n).padStart(2,'0'),
      async quota(signal){return parseQuota(await (await request('wham/usage',signal)).json())},
      async send(signal){
        const res=await request('codex/responses',signal,{model,store:false,stream:true,instructions:'Reply OK.',
          input:[{role:'user',content:[{type:'input_text',text:'Reply OK'}]}],reasoning:{effort:'low'}})
        let buf=''
        for await(const chunk of res.body.pipeThrough(new TextDecoderStream())){
          buf+=chunk
          if(buf.length>262144)throw Error('size')
          const lines=buf.split('\n');buf=lines.pop()
          for(const line of lines){
            if(!line.startsWith('data:')||line.includes('[DONE]'))continue
            const ev=JSON.parse(line.slice(5))
            if(ev.type==='response.completed'&&ev.response?.status==='completed')return
            if(['error','response.failed'].includes(ev.type))throw Error('rejected')
          }
        }
        throw Error('incomplete')
      }}
  }
}
