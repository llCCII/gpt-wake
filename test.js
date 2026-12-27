import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {engine,defaults,mode,next,settings} from './core.js'
import {discover} from './index.js'
import {parseQuota} from './codex.js'
const at=(h,m=0)=>new Date(2026,11,27,h,m)
for(const [h,m,v] of [[5,19,''],[5,20,'morning'],[5,21,''],[6,59,''],[7,0,'day'],[22,59,'day'],[23,0,'']])assert.equal(mode(defaults,at(h,m)),v)
assert.equal(next(defaults,+at(6),[]),+at(7))
assert.equal(next(defaults,+at(8),[{next:+at(8,3)}]),+at(8,3)+3000)
assert.equal(next({...defaults,day:false,morning:false},+at(10),[]),null)
assert.throws(()=>settings({...defaults,end:'06:00'}))
assert.throws(()=>settings({...defaults,at:'25:01'}))
const dir=mkdtempSync(join(tmpdir(),'wake-test-'))
let now=+at(5,20),sent=0
const accounts=()=>[100,99,0,100,100,100].map((left,i)=>({id:String(i),label:'GPT-0'+(i+1),quota:async()=>{
  if(i===4)throw Error('login')
  return {left,week:i===3?0:80}
},send:async()=>{sent++;if(i===5)throw Error('timeout')}}))
let e=engine(dir,accounts,()=>now)
await e.run('check');assert.equal(sent,0)
await e.run('auto');assert.equal(sent,2)
e.close();now=+at(7);e=engine(dir,accounts,()=>now)
await e.run('auto');assert.equal(sent,2)
now=+at(10,21);await e.run('save',{...defaults,off:['GPT-06']})
await e.run('auto');assert.equal(sent,3)
now=+at(23);await e.run('auto');assert.equal(sent,3);e.close()
const grant={access:'test-only',accountId:'mock'}
const list=await discover({listRecords:async()=>[{key:'gpt-accounts/account-4'}],readRecord:async key=>key.endsWith('4')?{payload:grant}:null})
assert.equal(list[0].label,'GPT-04')
assert.ok(parseQuota({rate_limit:{}}).blocked)
let calls=0
globalThis.fetch=async(url,o)=>{
  assert.equal(new URL(url).hostname,'chatgpt.com');assert.equal(o.redirect,'error')
  if(o.method==='POST'){
    calls++;assert.equal(JSON.parse(o.body).input[0].content[0].text,'Reply OK')
    return new Response('data: {"type":"response.completed","response":{"status":"completed"}}\n\n')
  }
  return Response.json({rate_limit:{primary_window:{used_percent:0,limit_window_seconds:18000,reset_at:calls?now/1000+18000:0},secondary_window:{used_percent:30,limit_window_seconds:604800}}})
}
now=+at(9);e=engine(dir,()=>list,()=>now)
const b=engine(dir,()=>list,()=>now)
const views=await Promise.all([e.run('auto'),b.run('auto')]);assert.equal(calls,1)
assert.ok(views.some(v=>v.rows[0].status==='已确认新周期'));assert.ok(!JSON.stringify(views).includes('test-only'))
e.close();b.close()
// Import cold, delay slots and React, then verify rollback and hot disposal.
let registration,provide,dispose,ready=false,tries=0,failIcon=true
const active=new Set()
globalThis.window={__ModuleLoader__:{load:r=>{registration=r}}}
await import('./client.js')
assert.equal(registration.id,'dsh-gpt-wake')
const plugin=registration.factory(spec=>{
  tries++;if(!ready||spec!=='react')throw Error('not seeded')
  return {createElement(){throw Error('rendered during boot')}}
})
plugin.apply({inject(names,fn){assert.deepEqual(names,['slots']);provide=fn}})
assert.equal(tries,0)
const ui={effect(fn){dispose=fn()},slots:{inject(name,fn){fn();return ()=>active.delete(name)},register({name}){
  if(name==='sidebar.panellist'&&failIcon){failIcon=false;throw Error('slot not ready')}
  assert.ok(!active.has(name));active.add(name)
}}}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
provide(ui);assert.equal(tries,0);await pause(30);assert.equal(tries,1);ready=true
await pause(300);assert.equal(active.size,0);await pause(550)
assert.deepEqual([...active],['main','sidebar.panellist']);dispose();assert.equal(active.size,0)
provide(ui);dispose();await pause(20);assert.equal(tries,3);delete globalThis.window
console.log('PASS cold import, delayed slots/React, partial rollback, disposal')
for(const file of ['package.json','locale/en.json','locale/zh.json'])JSON.parse(readFileSync(new URL(file,import.meta.url)))
console.log('PASS time boundaries, reset scheduling, exclusions, invalid settings, login, timeout, restart, concurrency, DSH discovery, SSE, confirmation, privacy, metadata; simulated sends:',sent,'mock POST:',calls)
