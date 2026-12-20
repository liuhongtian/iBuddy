import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {normalize} from './hook.mjs'
import {iBuddy} from './ibuddy.js'
import pi from './ibuddy.ts'
import assert from 'node:assert/strict'
const root='http://127.0.0.1:17321'
const view=async()=>await (await fetch(root+'/view')).json()
const before=await view()
const project='Check-'+Date.now()
const events=[]
try{
 for(const agent of ['codex','cursor','workbuddy','codex']){
   const p={session_id:project+events.length,cwd:project,tool_name:'Edit'}
   events.push(normalize(agent,'PreToolUse',p))
   execFileSync(process.execPath,[join(import.meta.dirname,'hook.mjs'),agent,'PreToolUse'],{input:JSON.stringify(p)})
 }
 const handlers={}
 pi({on:(k,f)=>handlers[k]=f})
 events.push({agent:'pi',id:project})
 handlers.agent_start({},{cwd:project,sessionManager:{getSessionId:()=>project}})
 const plugin=await iBuddy({directory:project})
 events.push({agent:'opencode',id:project})
 await plugin.event({event:{type:'session.status',properties:{sessionID:project,status:{type:'busy'}}}})
 await delay(1800)
 const after=await view()
 const rows=after.rows.filter(r=>r.project===project)
 console.log('Synthetic sessions',rows.map(r=>[r.agent,r.state]),'USB',after.device,'new ACKs',after.acks-before.acks)
 assert.equal(rows.length,6)
 assert.ok(after.device&&after.acks>before.acks)
}finally{
 for(const data of events)await fetch(root+'/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,state:'close'})})
}
