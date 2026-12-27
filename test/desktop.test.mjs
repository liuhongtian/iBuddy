import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,appendFileSync,rmSync,utimesSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Office} from '../desktop/office.mjs'
import {normalize} from '../integrations/hook.mjs'
import {desktopScanner} from '../desktop/codex-desktop.mjs'

test('stale Windows mtime permits recovery and subsequent appended events',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ibuddy-stale-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const office=new Office(),scan=desktopScanner(office,dir)
  const old=new Date(Date.now()-7200000)
  const event=(type,time)=>JSON.stringify({timestamp:time,type:'event_msg',payload:{type}})+'\n'
  function create(id,time){
    const path=join(dir,'rollout-'+id+'.jsonl')
    const payload={id,originator:'Codex Desktop',source:'vscode',thread_source:'user'}
    writeFileSync(path,JSON.stringify({type:'session_meta',payload})+'\n'+event('task_started',time))
    utimesSync(path,old,old)
    return path
  }
  const active=create('active',new Date(Date.now()-10000))
  const dormant=create('dormant',old)
  await scan()
  assert.deepEqual(office.view().rows.map(r=>r.state),['run'])
  for(const [path,type] of [[active,'task_complete'],[dormant,'task_started']]){
    appendFileSync(path,event(type,new Date()))
    utimesSync(path,old,old)
  }
  await scan()
  assert.deepEqual(office.view().rows.map(r=>r.state).sort(),['done','run'])
})

test('Desktop recovers user sessions, ignores guardian and previous completions, merges hooks',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ibuddy-desktop-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const office=new Office()
  const scan=desktopScanner(office,dir)
  const base=Date.now()-5000
  const line=(type,time=base)=>JSON.stringify({timestamp:new Date(time).toISOString(),ordinal:2,type:'event_msg',payload:{type}})+'\n'
  for(const id of ['user','guardian','finished','second']){
    const payload={originator:'Codex Desktop',id,cwd:'D:\\code\\demo',source:'vscode',thread_source:id==='guardian'?'guardian_review':'user'}
    writeFileSync(join(dir,'rollout-'+id+'.jsonl'),JSON.stringify({type:'session_meta',payload})+'\n'+line('task_started')+(id==='finished'?line('task_complete'):''))
  }
  await scan()
  assert.equal(office.sessions.size,2)
  assert.equal(office.alert,0)
  const hook=normalize('codex','PermissionRequest',{session_id:'user'})
  office.event(hook)
  assert.equal(office.sessions.size,2)
  const file=join(dir,'rollout-user.jsonl')
  const done=line('task_complete',Date.now()+100)
  appendFileSync(file,'x'.repeat(80000)+'\n'+done.slice(0,-1))
  await scan()
  const row=office.sessions.get('codex:'+hook.id)
  assert.equal(row.state,'wait')
  appendFileSync(file,'\n')
  await scan()
  assert.equal(row.state,'done')
  office.alert=0
  await scan()
  assert.equal(office.alert,0)
  appendFileSync(file,line('task_started',Date.now()+200))
  await scan()
  assert.equal(row.state,'run')
  appendFileSync(file,line('turn_aborted',Date.now()+300))
  await scan()
  assert.equal(row.state,'idle')
})
