import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {Office} from '../desktop/office.mjs'
import {encode} from '../desktop/usb.mjs'
import {normalize} from '../integrations/hook.mjs'
import pi from '../integrations/ibuddy.ts'
import iBuddy from '../integrations/ibuddy.js'
test('reuse lowest closed or expired number without renumbering other pages',()=>{
 const o=new Office()
 const send=(id,state,now=0)=>o.event({agent:'pi',id:String(id),state},now)
 for(let i=1;i<=7;i++)send(i,i===3?'done':'run')
 send(5,'close')
 send(2,'close')
 for(let i=0;i<500;i++){
   send('temp','run')
   assert.equal(o.sessions.get('pi:temp').num,2)
   send('temp','close')
 }
 send(8,'run')
 send(9,'run',900001)
 assert.deepEqual(o.view(900001).rows.map(r=>r.num),[1,4,6,7,2,3])
})
test('same-agent sessions, pages, alerts, selection, expiration',()=>{
 const o=new Office()
 for(let i=0;i<8;i++)o.event({agent:'codex',id:String(i),state:'code'})
 o.key('left')
 assert.equal(o.view().index,7)
 o.key('detail')
 assert.ok(o.detail)
 o.event({agent:'codex',id:'1',state:'wait'})
 assert.equal(o.view().index,1)
 assert.equal(o.alert,2)
 assert.equal(o.detail,false)
 o.key('mute')
 o.event({agent:'codex',id:'2',state:'done'})
 assert.equal(o.alert,0)
 assert.equal(o.view().rows[0].state,'code')
 assert.equal(o.view(Date.now()+1900000).rows.length,7)
 assert.equal(o.view(Date.now()+1900000).rows[0].state,'lost')
 assert.equal(o.view(Date.now()+2900000).rows.length,0)
})
test('wire checksum, dimensions, motion',()=>{
 const o=new Office()
 o.event({agent:'pi',id:'a',state:'code'})
 const a=encode(o.view(),2,0)
 assert.equal(a.length,19267)
 assert.equal(a[0],255)
 assert.equal(a[1],2)
 assert.equal(a.at(-1),a.subarray(1,-1).reduce((s,b)=>s+b,0)%256)
 assert.ok(a.subarray(66,-1).every(v=>v<32))
 assert.notDeepEqual(a,encode(o.view(),2,200))
})
test('hooks discard sensitive fields and use session identity',()=>{
 for(const agent of ['codex','cursor','workbuddy']){
 const p={session_id:'s1',conversation_id:'c1',tool_name:'apply_patch',prompt:'secret',cwd:'C:/private/demo'}
 const data=normalize(agent,'preToolUse',p)
 assert.equal(data.state,'code')
 assert.equal(data.project,'demo')
 assert.ok(!JSON.stringify(data).includes('secret'))
 assert.equal(normalize(agent,'Stop',p).id,data.id)
 }
})
test('Pi and OpenCode events',async t=>{
 const seen=[]
 t.mock.method(globalThis,'fetch',async(_,req)=>{seen.push(JSON.parse(req.body))})
 const handlers={}
 pi({on:(k,f)=>handlers[k]=f})
 for(const k of ['agent_start','ui_prompt_start','agent_end','session_shutdown'])await handlers[k]({},{sessionManager:{getSessionId:()=>'1'}})
 const plugin=await iBuddy.server({directory:'C:/office'})
 for(const type of ['session.status','permission.asked','permission.replied','session.idle'])await plugin.event({event:{type,properties:{sessionID:'2'}}})
 assert.deepEqual(seen.map(s=>s.state),['run','wait','done','close','run','wait','run','done'])
})
test('reversible, idempotent install beside existing hooks',()=>{
 const home=mkdtempSync(join(tmpdir(),'ibuddy-'))
 try{
 mkdirSync(join(home,'.codex'))
 const config=join(home,'.codex/hooks.json')
 const original={hooks:{Stop:[{hooks:[{command:'original'}]}]}}
 writeFileSync(config,JSON.stringify(original))
 const setup=(...args)=>execFileSync(process.execPath,['integrations/setup.mjs',...args],{env:{...process.env,IBUDDY_HOME:home}})
 setup();setup()
 assert.equal(JSON.parse(readFileSync(config)).hooks.Stop.length,2)
 setup('--remove')
 assert.deepEqual(JSON.parse(readFileSync(config)),original)
 }finally{rmSync(home,{recursive:true,force:true})}
})

test('coffee office, untextured wall, black bars and labels, cream keys, LCD byte order',()=>{
 const frame=encode({rows:[{agent:'pi',state:'run',num:1},{agent:'cursor',state:'idle',num:2}],index:0},0,1000)
 const color=(x,y)=>frame.readUInt16BE(2+2*frame[66+160*y+x])
 for(let x=0;x<160;x++){
   assert.equal(color(x,0),0)
   assert.equal(color(x,13),0xd5f4)
   for(let y=107;y<120;y++)assert.ok([0,0xffbc].includes(color(x,y)))
 }
 assert.equal(color(6,111),0xffbc)
 assert.equal(color(4,44),0xfe8c)
 assert.equal(color(5,45),0)
 assert.equal(color(57,44),0)
 assert.equal(color(133,38),0xac0b)
 assert.equal(color(116,41),0x7aa7)
})

test('OpenCode v2 default definition streams execution, forms and permissions, then disposes',async t=>{
  const rows=[]
  t.mock.method(globalThis,'fetch',async(_,req)=>{rows.push(JSON.parse(req.body));return {ok:true}})
  assert.equal(iBuddy.id,'ibuddy')
  let token,finish
  const flushed=new Promise(resolve=>finish=resolve)
  const dispose=await iBuddy.setup({directory:'C:/office',event:{async *subscribe({signal}){
    token=signal
    for(const type of ['session.created','session.execution.started','permission.asked','permission.replied','form.created','form.replied','session.execution.succeeded','session.execution.started','session.execution.failed','session.execution.interrupted','session.deleted']){
      yield {type,data:type==='form.created'?{form:{sessionID:'s'}}:{sessionID:'s'}}
    }
    finish()
    await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
  }}})
  await flushed
  await dispose()
  assert.ok(token.aborted)
  assert.deepEqual(rows.map(r=>r.state),['idle','run','wait','run','wait','run','done','run','error','idle','close'])
  assert.ok(rows.every(r=>r.id==='s'&&r.project==='office'))
})
