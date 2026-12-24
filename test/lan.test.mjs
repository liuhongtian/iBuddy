import test from 'node:test'
import assert from 'node:assert/strict'
import tls from 'node:tls'
import {setTimeout as wait} from 'node:timers/promises'
import {Office} from '../desktop/office.mjs'
import {network,pack,merge} from '../desktop/lan.mjs'
import {configPacket} from '../desktop/provision.mjs'
import {encode} from '../desktop/usb.mjs'
import {randomBytes} from 'node:crypto'
const noop=()=>({})
test('peer replacement immediately reuses its released number at capacity',()=>{
 const o=new Office()
 const row=i=>({agent:'codex',id:String(i).padStart(24,'0'),state:'run'})
 o.event({agent:'pi',id:'local',state:'run'})
 const data=Array.from({length:127},(_,i)=>row(i))
 merge(o,'mac','MAC',data)
 merge(o,'mac','MAC',[row(128),...data.slice(1)])
 const rows=o.view().rows
 assert.equal(rows.length,128)
 assert.equal(rows.at(-1).num,2)
 assert.equal(new Set(rows.map(r=>r.num)).size,128)
})
const key=()=>randomBytes(16).toString('hex')
async function until(f){
  for(let i=0;i<140;i++){if(f())return;await wait(50)}
  assert.fail('Timed out: '+f)
}
test('Wi-Fi frame restores the same palette, alert and pixels',()=>{
 const office=new Office()
 for(let i=0;i<8;i++)office.event({agent:'pi',id:String(i),state:'run'})
 const a=encode(office.view(),2,1234),b=pack(a)
 const bytes=[...b.subarray(0,65)]
 for(const v of b.subarray(65))for(let i=0;i<=v>>5;i++)bytes.push(v&31)
 assert.deepEqual(Buffer.from(bytes),a.subarray(1,-1))
 assert.ok(b.length<a.length/2)
})
test('configuration layout and bounds',()=>{
 const token=key()
 const b=configPacket({operation:'save',ssid:'office',password:'12345678',mode:2,host:'10.1.2.3'},token)
 assert.equal(b.length,137)
 assert.equal(b.subarray(98,130).toString(),token)
 assert.deepEqual([...b.subarray(131,135)],[10,1,2,3])
 assert.equal(b[136],b.subarray(1,136).reduce((n,v)=>n+v,0)&255)
 assert.throws(()=>configPacket({operation:'save',ssid:'a'.repeat(32),password:'12345678',mode:2},token))
})
test('TLS hub, two publishers, one display, input, bad key, revoke and disconnect',async t=>{
 const ip='127.0.0.1',office=new Office(),wio=key()
 const hub=network(office,noop,{ip,role:'hub',name:'PC',peers:{},wio},noop)
 const cleanup=[hub]
 t.after(()=>{for(const n of cleanup.reverse())n.dispose()})
 await wait(150)
 const event={agent:'codex',id:'same',state:'run'}
 office.event(event)
 const clients=[]
 for(const name of ['A','B']){
   const o=new Office()
   o.event(event)
   const {token}=hub.change({action:'invite',name})
   const n=network(o,noop,{role:'peer',name,host:ip,token,peers:{}},noop)
   cleanup.push(n);clients.push({n,o})
 }
 await until(()=>office.sessions.size===3)
 assert.deepEqual(office.view().rows.map(r=>r.host).sort(),['A','B','PC'])
 clients[0].o.event({...event,state:'wait'})
 await until(()=>office.view().rows.some(r=>r.host==='A'&&r.state==='wait'))
 const connect=secret=>tls.connect({host:ip,port:17323,minVersion:'TLSv1.2',maxVersion:'TLSv1.2',ciphers:'PSK-AES128-GCM-SHA256',rejectUnauthorized:false,pskCallback:()=>({identity:'wio',psk:Buffer.from(secret,'hex')})})
 const bad=connect(key())
 let rejected=false
 bad.on('error',()=>rejected=true)
 await until(()=>rejected)
 const s=connect(wio)
 t.after(()=>s.destroy())
 let bytes=0
 s.on('data',buf=>{bytes+=buf.length;if(bytes===buf.length)s.write('RSSI -55\nACK\nmute\n')})
 await until(()=>hub.link().rssi===-55&&office.muted&&bytes>1024)
 hub.change({action:'revoke',id:hub.status().peers[0].id})
 assert.equal(office.sessions.size,2)
 clients[1].n.dispose()
 await until(()=>office.view().rows.some(r=>r.host==='B'&&r.state==='lost'))
})
