import {basename} from 'node:path'
export default function ibuddy(pi:any){
  let queue=Promise.resolve()
  const events:Record<string,string>={
    session_start:'idle',agent_start:'run',agent_end:'done',tool_execution_start:'run',
    tool_execution_end:'run',ui_prompt_start:'wait',ui_prompt_end:'run',session_shutdown:'close'
  }
  for(const [name,initial] of Object.entries(events)){
    pi.on(name,(event:any,ctx:any)=>{
      let state=initial
      if(name==='tool_execution_start' && /edit|write/i.test(event.toolName))state='code'
      if(name==='agent_end'){
        const reason=event.messages?.at(-1)?.stopReason
        if(reason==='error')state='error'
        if(reason==='aborted')state='idle'
      }
      const body=JSON.stringify({agent:'pi',state,id:ctx.sessionManager.getSessionId(),project:basename(ctx.cwd||'')})
      queue=queue.then(async()=>{
        await fetch('http://127.0.0.1:17321/event',{method:'POST',body,headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(400)})
      }).catch(()=>{})
      if(name==='session_shutdown')return queue
    })
  }
}
