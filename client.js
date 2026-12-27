;window.__ModuleLoader__.load({id:'dsh-gpt-wake',factory(require){
  const id='gpt-wake'
  let R,h
  const date=t=>t?new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'—'
  const pct=x=>x==null?'—':x+'%'
  function Icon({size}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8},h('path',{d:'M9 3a9.5 9.5 0 1 0 8 1M14 2 7 13h5l-2 9 7-12h-5Z'}))}
  function Page(){
    const [s,set]=R.useState(),[c,edit]=R.useState(),[msg,note]=R.useState(''),[loading,load]=R.useState(false)
    async function call(op){
      load(true);note('')
      try{
        const res=await fetch('/gpt-wake/api',{method:'POST',headers:{'x-gpt-wake':'1','content-type':'application/json'},body:JSON.stringify({op,config:c})})
        const v=await res.json();if(!res.ok)throw Error(v.error||'请从本机 DSH 打开')
        set(v);edit(old=>op==='save'?v.config:old||v.config);note(op==='save'?'已保存':v.error)
      }catch(e){note(e.message)}finally{load(false)}
    }
    R.useEffect(()=>{call('view')},[])
    R.useEffect(()=>{if(!s||loading)return;const timer=setTimeout(()=>call('view'),s.busy?3000:60000);return ()=>clearTimeout(timer)},[s,loading])
    if(!c)return h('div',{style:{padding:24}},msg||'正在读取 GPT Wake…')
    const field=k=>h('input',{type:'time','aria-label':k,value:c[k],onChange:e=>edit({...c,[k]:e.target.value})})
    const toggle=(k,t)=>h('label',null,h('input',{type:'checkbox',checked:c[k],onChange:e=>edit({...c,[k]:e.target.checked})}),t)
    const dirty=JSON.stringify(c)!==JSON.stringify(s.config)
    const button=(op,t)=>h('button',{disabled:loading||s.busy||(op!=='save'&&dirty),onClick:()=>call(op)},t)
    return h('div',{className:'gw',style:{height:'100%',overflow:'auto'}},
      h('style',null,`.gw main{max-width:820px;margin:auto;padding:32px 5%;font-size:14px;line-height:1.6}.gw section{border:1px solid color-mix(in srgb,currentColor 17%,transparent);border-radius:14px;padding:18px;margin:18px 0;overflow:auto}.gw p{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.gw button,.gw input[type=time]{font:inherit;color:inherit;border:1px solid color-mix(in srgb,currentColor 23%,transparent);background:transparent;border-radius:8px;padding:5px 12px}.gw button:enabled:hover{background:color-mix(in srgb,currentColor 10%,transparent);cursor:pointer}.gw button:disabled,.gw small{opacity:.65}.gw table{width:100%;white-space:nowrap;text-align:left;border-collapse:collapse}.gw td,.gw th{padding:9px 8px;border-bottom:1px solid color-mix(in srgb,currentColor 12%,transparent)}.gw label,.gw summary{cursor:pointer}`),
      h('main',null,h('h2',null,'GPT Wake  ·  额度唤醒'),
        h('small',null,`上次检查 ${date(s.last)}　 /　${s.busy?'正在检查…':'下次检查 '+date(s.due)}　 /　本机时间`),
        h('section',null,h('p',null,toggle('morning','晨间唤醒'),field('at')),h('p',null,toggle('day','日间唤醒'),field('start'),'至',field('end')),
          h('small',null,'仅在宿主运行时自动执行。每个新周期发送一次 Reply OK，会消耗少量额度。')),
        h('section',null,h('table',null,h('thead',null,h('tr',null,...['参与账号','5h 剩余','周剩余','5h 重置','状态'].map(t=>h('th',{key:t},t)))),
          h('tbody',null,...s.rows.map(r=>h('tr',{key:r.label},h('td',null,h('label',null,h('input',{type:'checkbox',checked:!c.off.includes(r.label),onChange:e=>edit({...c,off:e.target.checked?c.off.filter(k=>k!==r.label):[...c.off,r.label]})}),r.label)),... [pct(r.left),pct(r.week),date(r.reset),r.status].map((v,i)=>h('td',{key:i},v)))))),
          !s.rows.length&&h('p',null,'暂无账号数据，点击「立即检查」读取已登录账号。')),
        h('p',null,button('save','保存设置'),button('check','立即检查'),button('wake','唤醒可用账号'),h('span',{role:'status'},msg||(dirty?'有未保存的设置':''))),
        h('details',null,h('summary',null,'运行记录 · 最近 60 条'),...s.events.map((e,i)=>h('p',{key:i},date(e.t),e.label,e.status)))))
  }
  // Keep UI work outside the required client graph's import and activation path.
  function mount(ctx){
    ctx.effect(()=>{
      let timer,disposed=false,attempt=0
      const cleanups=[]
      function clear(){
        for(const off of cleanups.splice(0).reverse())try{off()}catch(e){console.warn('[GPT Wake] detach',e)}
      }
      function attach(){
        if(disposed)return
        try{
          R=require('react');h=R.createElement
          if(typeof h!=='function')throw Error('React not ready')
          const slots=ctx.slots
          for(const [opts,component] of [[{name:'main',key:id},Page],[{name:'sidebar.panellist',id,order:35.5,label:()=> 'GPT Wake'},Icon]]){
            const off=slots.inject(opts.name,()=>{
              if(!disposed)slots.register(opts,component)
              return ()=>{}
            })
            if(typeof off==='function')cleanups.push(off)
          }
        }catch(e){
          clear()
          if(attempt<4)timer=setTimeout(attach,250*2**attempt++)
          else console.warn('[GPT Wake] panel unavailable',e)
        }
      }
      timer=setTimeout(attach,0)
      return ()=>{disposed=true;clearTimeout(timer);clear()}
    })
  }
  return {name:'dsh-gpt-wake',apply(ctx){
    if(typeof ctx.inject==='function')ctx.inject(['slots'],mount)
    else mount(ctx)
  }}
}});
