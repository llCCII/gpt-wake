import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {engine} from './core.js'
import {account,dataDir} from './codex.js'
const op=process.argv[2]||'check'
if(!['check','wake','watch'].includes(op))throw Error('node cli.js [check|wake|watch]')
const file=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'auth.json')
async function read(){
  const {tokens}=JSON.parse(await readFile(file,'utf8'))
  if(!tokens?.access_token||!tokens.account_id)throw Error('Codex file login required')
  return {access:tokens.access_token,accountId:tokens.account_id}
}
await read().catch(()=>{console.error('Codex file login required. Check CODEX_HOME and sign in.');process.exit(1)})
const app=engine(dataDir(),async()=>[await account(1,read,process.env.GPT_WAKE_MODEL)()])
if(op==='watch'){
  app.start();process.once('SIGINT',()=>app.close());process.once('SIGTERM',()=>app.close())
}else{
  try{console.table((await app.run(op)).rows)}finally{app.close()}
}
