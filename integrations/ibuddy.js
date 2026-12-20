import {basename} from 'node:path'
export const iBuddy = async ({directory})=>{
  const waiting=new Set()
  const previous=new Map()
  return {event:async({event:{type,properties:p={}}})=>{
    const id=p.sessionID||p.info?.id
    if(!id)return
    let state=({'session.created':'idle','session.deleted':'close','session.error':'error',
      'session.idle':'done','question.asked':'wait','permission.asked':'wait',
      'permission.replied':'run','question.replied':'run','question.rejected':'run'})[type]
    if(type==='session.status')state=p.status?.type==='idle'?'done':waiting.has(id)?'wait':'run'
    if(!state||previous.get(id)===state)return
    if(state==='done'&&previous.get(id)==='error')return
    if(state==='wait')waiting.add(id)
    else waiting.delete(id)
    previous.set(id,state)
    if(state==='close')previous.delete(id)
    try{
      await fetch('http://127.0.0.1:17321/event',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({agent:'opencode',id,state,project:basename(directory||'')}),signal:AbortSignal.timeout(400)})
    }catch{previous.delete(id)}
  }}
}
