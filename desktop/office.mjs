export const agents = ['codex','pi','cursor','opencode','workbuddy']
export const states = ['idle','run','code','test','wait','done','error','lost','close']
export class Office {
  sessions = new Map()
  selected = null
  detail = false
  muted = false
  freeNumber(){
    const used = new Set(Array.from(this.sessions.values(), row=>row.num))
    let num = 1
    while(used.has(num)) num++
    return num
  }
  alert = 0
  event({agent,id,state,project}, now=Date.now()){
    if(!agents.includes(agent)||!states.includes(state)||typeof id!=='string'||!id.trim()||id.length>256) return false
    const key = agent+':'+id
    const old = this.sessions.get(key)
    if(state==='close'){this.sessions.delete(key); return true}
    if(!old) this.expire(now)
    if(!old && this.sessions.size>=128) return false
    const row = old ?? {agent,key,num:this.freeNumber(),start:now}
    if(['idle','done','error','lost'].includes(row.state) && !['idle','done','error','lost'].includes(state)) row.start=now
    if(row.state!==state && ['wait','error','done'].includes(state)){
      this.alert = this.muted ? 0 : ({done:1,wait:2,error:3})[state]
      if(state!=='done'){this.selected=key; this.detail=false}
    }
    if(typeof project==='string' && project) row.project=project.split(/[\\/]/).filter(Boolean).pop()?.slice(0,40)
    Object.assign(row,{state,last:now})
    this.sessions.set(key,row)
    return true
  }
  expire(now){
    for(const [key,row] of this.sessions){
      const age=now-row.last
      if(age>900000 && ['idle','done','error','lost'].includes(row.state)) this.sessions.delete(key)
      else if(age>1800000) Object.assign(row,{state:'lost',last:now})
    }
  }
  view(now=Date.now()){
    this.expire(now)
    const rows=[...this.sessions.values()].map(r=>this.host&&!r.remote?{...r,host:this.host}:r)
    const index=Math.max(0,rows.findIndex(r=>r.key===this.selected))
    this.selected=rows[index]?.key
    if(!rows.length) this.detail=false
    return {rows,index,muted:this.muted,detail:this.detail}
  }
  key(k){
    const {rows,index}=this.view()
    if(k==='mute'){this.muted=!this.muted;this.alert=0}
    if(k==='detail' && rows.length) this.detail=!this.detail
    if(k==='home') this.detail=false
    const delta={left:-1,right:1,up:-3,down:3}[k]
    if(delta && rows.length) this.selected=rows[(index+delta+rows.length*3)%rows.length].key
  }
}
