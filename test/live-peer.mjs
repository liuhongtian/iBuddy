import {network} from '../desktop/lan.mjs'
import {Office} from '../desktop/office.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'

export async function live(){
 const base='http://127.0.0.1:17321'
 const request=async(path,body)=>{
   const r=await fetch(base+path,body?{method:'POST',body:JSON.stringify(body),headers:{Origin:base,'Content-Type':'application/json'}}:{})
   assert.ok(r.ok)
   return r.json()
 }
 const config=await request('/settings')
 assert.equal(config.role,'hub')
 const name='Test'+randomBytes(3).toString('hex')
 const {token}=await request('/settings',{action:'invite',name})
 let peer
 try{
   const office=new Office()
   office.event({agent:'pi',state:'run',id:'test',project:'LAN-Test'})
   peer=network(office,()=>({}),{role:'peer',name,token,host:config.ip,peers:{}},()=>{})
   await wait(2200)
   const view=await request('/view')
   assert.ok(view.rows.some(r=>r.host===name&&r.state==='run'))
   console.log('TLS publisher ->',config.ip,'OK. Display',view.device,'ACKs',view.acks)
 }finally{
   peer?.dispose()
   const id=(await request('/settings')).peers.find(p=>p.name===name)?.id
   if(id)await request('/settings',{action:'revoke',id})
 }
}
if(process.argv.includes('--live'))await live()
