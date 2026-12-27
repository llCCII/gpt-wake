import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

export const defaults={morning:true,day:true,at:'05:20',start:'07:00',end:'23:00',off:[]}
export function settings(x){
  const {morning,day,at,start,end,off}=x
  if (![morning,day].every(b=>typeof b==='boolean') || start>=end ||
      ![at,start,end].every(t=>typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
      !Array.isArray(off)||!off.every(k=>/^GPT-\d+$/.test(k))) throw Error('settings')
  return {morning,day,at,start,end,off:[...new Set(off)]}
}
const time=d=>[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
export function mode(c,d){
  const t=time(d)
  return c.morning&&t===c.at?'morning':c.day&&t>=c.start&&t<c.end?'day':''
}
export function next(c,now,rows){
  const times=[]
  for(const t of [c.morning&&c.at,c.day&&c.start].filter(Boolean)){
    const d=new Date(now); d.setHours(...t.split(':').map(Number),0,0)
    if(+d<=now)d.setDate(d.getDate()+1)
    times.push(+d)
  }
  const during=t=>c.day&&time(new Date(t))>=c.start&&time(new Date(t))<c.end
  if(during(now)) for(const t of [now+15*60000,...rows.map(r=>r.next+3000)])
    if(t>now&&during(t))times.push(t)
  return times.length?Math.min(...times):null
}
export function engine(dir,accounts,clock=Date.now){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const path=join(dir,'settings.json')
  let config=defaults
  try{config=settings(JSON.parse(readFileSync(path,'utf8')))}catch(e){if(e.code!=='ENOENT')throw e}
  const db=new DatabaseSync(join(dir,'wake.sqlite'))
  db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS claims(id TEXT PRIMARY KEY, until_ms INTEGER); CREATE TABLE IF NOT EXISTS events(t INTEGER,label TEXT,status TEXT)')
  let rows=[],timer,due=null,busy=false,closed=false,running=false,last=null,error=''
  const stop=new AbortController()
  function log(label,status){
    db.prepare('INSERT INTO events VALUES(?,?,?)').run(clock(),label,status)
    db.exec('DELETE FROM events WHERE rowid <= (SELECT max(rowid)-60 FROM events)')
  }
  function view(){return {config,rows,due,last,error,busy,events:db.prepare('SELECT * FROM events ORDER BY rowid DESC LIMIT 60').all()}}
  function arm(){
    clearTimeout(timer);due=null
    if(!running||closed)return
    due=next(config,clock(),rows)
    if(due)timer=setTimeout(tick,Math.max(50,due-clock()))
  }
  function tick(){if(!busy&&!closed)run('auto').catch(()=>{error='检查失败，请检查本地存储或账号服务'})}
  async function run(op,input){
    if(op==='view')return view()
    if(busy||closed)throw Error('busy')
    if(op==='save'){
      const c=settings(input),tmp=path+'.'+process.pid
      writeFileSync(tmp,JSON.stringify(c),{mode:0o600});renameSync(tmp,path);config=c;arm()
      if(running&&mode(c,new Date(clock())))tick()
      return view()
    }
    if(!['check','wake','auto'].includes(op))throw Error('operation')
    const begin=clock(),trigger=mode(config,new Date(begin))
    if(op==='auto'&&!trigger){arm();return view()}
    busy=true;error='';clearTimeout(timer);due=null
    try{
      const fresh=[]
      for(const a of await accounts()){
        if(closed)break
        const r={label:a.label,status:'已停用'};fresh.push(r)
        if(config.off.includes(a.label))continue
        try{
          const q=await a.quota(stop.signal);if(closed)break
          Object.assign(r,{left:q.left,reset:q.reset,next:q.reset,week:q.week})
          const now=clock(),until=db.prepare('SELECT until_ms FROM claims WHERE id=?').get(a.id)?.until_ms||0
          if(q.week===0){r.status='周额度耗尽';r.next=q.weekReset;continue}
          if(q.blocked||!(q.week>0&&q.week<=100&&q.left>=0&&q.left<=100)){r.status='额度不可用';continue}
          if(q.left!==100){r.status=q.left?'使用中':'等待重置';continue}
          if(until>now){r.status='本周期已处理';r.next=until;continue}
          r.status='可唤醒'
          if(op==='check'||(op==='auto'&&!mode(config,new Date(now))&&!(trigger==='morning'&&now-begin<300000)))continue
          // Claim before I/O: a crash or ambiguous timeout must not replay a paid request.
          const expiry=now+18000000
          if(!db.prepare('INSERT INTO claims VALUES(?,?) ON CONFLICT(id) DO UPDATE SET until_ms=excluded.until_ms WHERE until_ms<=?').run(a.id,expiry,now).changes){r.status='已去重';continue}
          r.next=expiry;r.status='发送结果待核实';log(a.label,r.status)
          try{
            await a.send(stop.signal)
            r.status='已发送，待确认周期'
            const after=await a.quota(stop.signal)
            if(after.reset>now&&after.reset<=expiry+120000&&(after.reset!==q.reset||after.left<100)){
              r.reset=r.next=after.reset;r.left=after.left;r.status='已确认新周期'
              db.prepare('UPDATE claims SET until_ms=? WHERE id=?').run(after.reset,a.id)
            }
          }catch(e){if(e.message==='rejected')r.status='请求被拒，本周期暂停'}
          log(a.label,r.status)
        }catch(e){r.status=e.message==='login'?'请重新登录':'查询失败';log(a.label,r.status)}
      }
      rows=fresh;last=clock();log(trigger||op,`检查 ${rows.length} 个账号`)
    }finally{busy=false;if(closed)db.close();else arm()}
    if(!closed)return view()
  }
  return {run,start(){running=true;tick()},close(){closed=true;clearTimeout(timer);stop.abort();if(!busy)db.close()}}
}
