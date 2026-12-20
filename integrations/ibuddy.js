import {basename} from 'node:path'
const iBuddy = async ({directory})=>{
  const waiting=new Set()
  const previous=new Map()
  return {event:async({event:{type,properties:p={}}})=>{
    const id=p.sessionID||p.info?.id||p.form?.sessionID
    if(!id)return
    let state=({
      'session.execution.started':'run','session.execution.succeeded':'done',
      'session.execution.failed':'error','session.execution.interrupted':'idle',
      'form.created':'wait','form.replied':'run','form.cancelled':'run',
      'session.created':'idle','session.deleted':'close','session.error':'error',
      'session.idle':'done','question.asked':'wait','permission.asked':'wait',
      'permission.replied':'run','question.replied':'run','question.rejected':'run'})[type]
    if(type==='session.status')state=p.status?.type==='idle'?'done':waiting.has(id)?'wait':'run'
    if(typeof state!=='string'||previous.get(id)===state)return
    if(state==='done'&&previous.get(id)==='error')return
    if(state==='wait')waiting.add(id)
    else waiting.delete(id)
    previous.set(id,state)
    if(state==='close')previous.delete(id)
    try{
      const response=await fetch('http://127.0.0.1:17321/event',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({agent:'opencode',id,state,project:basename(typeof directory==='string'?directory:'')}),signal:AbortSignal.timeout(400)})
      if(response?.ok===false)previous.delete(id)
    }catch{previous.delete(id)}
  }}
}

// V2 owns the subscription lifecycle. Keep the V1 server factory for older clients.
async function setup(ctx){
  const controller=new AbortController()
  const hooks=await iBuddy({directory:ctx.directory??ctx.location?.directory})
  const events=ctx.event.subscribe({signal:controller.signal})
  const consume=async()=>{
    for await(const {type,data} of events){
      if(controller.signal.aborted)break
      if(!data||typeof data!=='object')continue
      await hooks.event({event:{type,properties:data}})
    }
  }
  const running=consume().catch(()=>{
    if(!controller.signal.aborted)console.warn('[iBuddy] OpenCode event subscription stopped')
  })
  return async()=>{controller.abort();await running}
}

export default {id:'ibuddy',server:iBuddy,setup}
