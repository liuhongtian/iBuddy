import fs from 'node:fs'
import assert from 'node:assert/strict'
import http from 'node:http'
const peer=fs.existsSync('peer.flag')
if(peer){
 process.argv.push('--peer-only')
 assert.ok(!fs.existsSync('node_modules'))
}else{
 const m=await import('serialport')
 assert.equal(typeof m.SerialPort,'function')
}
const listen=http.Server.prototype.listen
let server
http.Server.prototype.listen=function(port,address,callback){
 server=this
 return listen.call(this,0,address,callback)
}
await import('./desktop/server.mjs')
await new Promise(done=>server.once('listening',done))
const res=await new Promise((resolve,reject)=>http.get({host:'127.0.0.1',port:server.address().port,path:'/settings',headers:{Host:'127.0.0.1:17321'}},resolve).on('error',reject))
let body=''
for await(const b of res)body+=b
const cfg=JSON.parse(body)
assert.equal(cfg.peerOnly,peer)
assert.equal(cfg.role,'off')
console.log(peer?'Peer OK':'Hub OK',process.version)
process.exit(0)
