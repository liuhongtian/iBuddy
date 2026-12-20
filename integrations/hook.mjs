import {basename} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
export function normalize(agent,event,p){
  const id=p.conversation_id||p.session_id||p.sessionId
  if(!id)return
  let state=({sessionstart:'idle',userpromptsubmit:'run',beforesubmitprompt:'run',
    pretooluse:'run',posttooluse:'run',permissionrequest:'wait',stop:'done',
    interrupt:'idle',sessionend:'close'})[event.toLowerCase()]
  if(!state)return
  if(state==='done'&&['error','failed','aborted','cancelled'].includes(p.status))state=p.status==='aborted'||p.status==='cancelled'?'idle':'error'
  if(event.toLowerCase()==='pretooluse'){
    const tool=p.tool_name||''
    if(/edit|patch|write/i.test(tool))state='code'
    if(/askuserquestion/i.test(tool))state='wait'
    if(/shell|bash/i.test(tool)&&/\b(test|pytest|vitest|jest)\b/.test(p.tool_input?.command||''))state='test'
  }
  return {agent,state,id:createHash('sha256').update(String(id)).digest('hex').slice(0,24),project:basename(p.cwd||p.workspace_roots?.[0]||'').slice(0,40)}
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [agent,event]=process.argv.slice(2)
  try{
    let raw=''
    process.stdin.setEncoding('utf8')
    for await(const chunk of process.stdin)if(raw.length<2e6) raw+=chunk
    const data=normalize(agent,event,JSON.parse(raw))
    if(data)await fetch('http://127.0.0.1:17321/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(400)})
  }catch{}
  if(agent==='cursor')console.log('{}')
}
