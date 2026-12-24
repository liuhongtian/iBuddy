import tls from 'node:tls'
import dgram from 'node:dgram'
import {isIPv4} from 'node:net'
import {networkInterfaces,hostname,homedir} from 'node:os'
import {createHash,randomBytes} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {encode} from './usb.mjs'
import {agents,states} from './office.mjs'

const options={minVersion:'TLSv1.2',maxVersion:'TLSv1.2',ciphers:'PSK-AES128-GCM-SHA256:PSK-AES256-GCM-SHA384'}
const secret=()=>randomBytes(16).toString('hex')
const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,24)
const localIP=ip=>isIPv4(ip)&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
const label=s=>String(s||'').trim().replace(/[^a-zA-Z0-9_-]/g,'').slice(0,12)
const peersHome=join(homedir(),'.ibuddy')
const filename=join(peersHome,'lan.json')
export function readSettings(){
  try{return JSON.parse(readFileSync(filename,'utf8'))}
  catch(e){if(e.code!=='ENOENT')throw e}
  return {role:'off',name:label(hostname())||'PC',wio:secret(),peers:{}}
}
export function saveSettings(settings){
  mkdirSync(peersHome,{recursive:true,mode:0o700})
  writeFileSync(filename+'.tmp',JSON.stringify(settings),{mode:0o600})
  renameSync(filename+'.tmp',filename)
}
export function pack(frame){
  // Wi-Fi: 65 bytes alert/palette, then runs of 1..8 pixels. TLS checks integrity.
  const out=Buffer.allocUnsafe(frame.length)
  frame.copy(out,0,1,66)
  let n=65
  for(let i=66;i<frame.length-1;){
    let count=1
    while(count<8&&frame[i+count]===frame[i]&&i+count<frame.length-1)count++
    out[n++]=frame[i]|((count-1)<<5)
    i+=count
  }
  return out.subarray(0,n)
}
function lines(socket,max,receive){
  let pending=''
  socket.setEncoding('utf8')
  socket.on('data',chunk=>{
    pending+=chunk
    while(pending.includes('\n')){
      const end=pending.indexOf('\n')
      if(end>max)return socket.destroy()
      const line=pending.slice(0,end).trim()
      pending=pending.slice(end+1)
      try{receive(line)}catch{socket.destroy();return}
    }
    if(pending.length>max)socket.destroy()
  })
}
export function snapshot(office){
  const now=Date.now()
  return JSON.stringify(office.view(now).rows.filter(r=>!r.remote).map(r=>({
    agent:r.agent,id:hash(r.key),state:r.state,project:r.project,age:Math.max(0,now-r.start),
    quiet:Math.max(0,now-r.last)
  })))+'\n'
}
export function merge(office,id,name,data){
  if(!Array.isArray(data)||data.length>128)throw Error('snapshot')
  const incoming=new Map(),now=Date.now()
  for(const item of data){
    const {agent,state,project}=item
    if(typeof project!=='undefined' && (typeof project!=='string'||project.length>40))throw Error('project')
    if(!agents.includes(agent)||!states.includes(state)||state==='close'||typeof item.id!=='string'||!/^[a-f0-9]{24}$/.test(item.id))throw Error('row')
    const key=agent+':remote:'+id+':'+item.id
    incoming.set(key,item)
  }
  for(const [key,r] of office.sessions)if(r.remote===id&&!incoming.has(key))office.sessions.delete(key)
  for(const [key,item] of incoming){
    const {agent,state,project}=item
    const old=office.sessions.get(key)
    if(!old||old.state!==state||old.project!==project){
      if(!office.event({agent,id:key.slice(agent.length+1),project,state}))continue
    }
    const row=office.sessions.get(key)
    row.remote=id
    row.host=name
    row.start=now-Math.max(0,Number(item.age)||0)
    row.last=now-Math.max(0,Number(item.quiet)||0)
  }
}
export function localAddresses(){
  return Object.entries(networkInterfaces()).flatMap(([nic,list])=>list.filter(i=>localIP(i.address)&&!i.internal).map(i=>({nic,ip:i.address})))
}
export function network(office,usb,config=readSettings(),persist=saveSettings){
  let server,udp,client,screen,timer,discovery,lastError='',wifiAcks=0,rssi=null,pending=0,connected=false
  const links=new Map()
  const dispose=()=>{
    clearInterval(timer);clearInterval(discovery)
    server?.close();udp?.close();client?.destroy();screen?.destroy()
    for(const s of links.values())s.destroy()
    for(const [key,r] of office.sessions)if(r.remote)office.sessions.delete(key)
    links.clear()
    server=udp=client=screen=undefined
    connected=false;pending=0;rssi=null;lastError=''
  }
  function fail(e){lastError=e.code||'NETWORK_ERROR'}
  function hub(){
    const ip=config.ip
    const allowed=addr=>isIPv4(addr)&&addr.slice(0,addr.lastIndexOf('.'))===ip.slice(0,ip.lastIndexOf('.'))
    server=tls.createServer({...options,handshakeTimeout:6000,pskCallback(socket,identity){
      const key=identity==='wio'?config.wio:config.peers[identity]?.token
      if(!key||!allowed(socket.remoteAddress))return null
      socket.ibuddy=identity
      return Buffer.from(key,'hex')
    }},socket=>{
      const id=socket.ibuddy
      if(!id)return socket.destroy()
      lastError=''
      socket.setNoDelay();socket.setTimeout(10000,()=>socket.destroy());socket.on('error',()=>{})
      if(id==='wio'){
        socket.setMaxSendFragment(1024)
        screen?.destroy();screen=socket;wifiAcks=0;pending=0;rssi=null
        lines(socket,64,line=>{
          if(socket!==screen)return
          if(line==='ACK'){wifiAcks++;pending=0}
          else if(/^RSSI -?\d+$/.test(line))rssi=Number(line.slice(5))
          else if(['home','detail','mute','left','right','up','down'].includes(line))office.key(line)
        })
        socket.on('close',()=>{if(screen===socket){screen=null;rssi=null;pending=0}})
      }else{
        const peer=config.peers[id]
        if(!peer)return socket.destroy()
        links.get(id)?.destroy();links.set(id,socket)
        lines(socket,65536,line=>{
          if(links.get(id)===socket)merge(office,id,peer.name,JSON.parse(line))
        })
        socket.on('close',()=>{
          if(links.get(id)!==socket)return
          links.delete(id)
          for(const r of office.sessions.values())if(r.remote===id){r.state='lost';r.last=Date.now()}
        })
      }
    })
    server.on('tlsClientError',(e,s)=>{lastError=e.code||'TLS_HANDSHAKE_FAILED'})
    server.maxConnections=24
    server.on('error',fail)
    server.listen(17323,ip)
    udp=dgram.createSocket('udp4')
    udp.on('error',fail)
    udp.on('message',(msg,from)=>{
      if(allowed(from.address)&&msg.toString()==='IBUDDY2?')udp?.send('IBUDDY2!',from.port,from.address)
    })
    // Only use the chosen interface. Announce to /24 peers listening on 17325.
    udp.bind(17324,ip,()=>{
      udp.setBroadcast(true)
      discovery=setInterval(()=>udp.send('IBUDDY2!',17325,ip.slice(0,ip.lastIndexOf('.'))+'.255'),1500)
    })
    timer=setInterval(()=>{
      if(!screen||screen.destroyed)return
      if(usb().device){screen.destroy();return}
      if(pending){if(Date.now()-pending>5000)screen.destroy();return}
      pending=Date.now()
      const view={...office.view(),link:'wifi',rssi}
      screen.write(pack(encode(view,office.alert,pending)))
      office.alert=0
    },200)
  }
  function satellite(){
    function dial(ip){
      if(client||!isIPv4(ip))return
      const s=client=tls.connect({...options,host:ip,port:17323,
        // A PSK-only suite has no X.509 certificate. The handshake verifies the shared secret.
        rejectUnauthorized:false,pskCallback:()=>({identity:hash(config.token),psk:Buffer.from(config.token,'hex')})})
      s.on('error',fail)
      s.setTimeout(6000,()=>{if(!connected)s.destroy()})
      s.on('close',()=>{if(s===client){client=null;connected=false}})
      s.on('secureConnect',()=>{
        if(client!==s)return
        connected=true;lastError='';s.write(snapshot(office))
      })
    }
    udp=dgram.createSocket({type:'udp4',reuseAddr:true})
    udp.on('error',fail)
    udp.on('message',(b,r)=>{if(!config.host&&localIP(r.address)&&b.toString()==='IBUDDY2!')dial(r.address)})
    const seek=()=>{
      if(client)return
      if(config.host)dial(config.host)
      else udp.send('IBUDDY2?',17324,'255.255.255.255')
    }
    udp.bind(config.host?0:17325,()=>{udp.setBroadcast(true);seek()})
    discovery=setInterval(seek,3000)
    timer=setInterval(()=>{if(connected&&!client.writableNeedDrain)client.write(snapshot(office))},1000)
  }
  function start(){
    office.host=config.role==='off'?'':config.name
    if(config.role==='hub')hub()
    if(config.role==='peer')satellite()
  }
  function change(data){
    if(data.action==='invite'&&config.role==='hub'){
      const name=label(data.name)
      if(!name||name===config.name||Object.values(config.peers).some(p=>p.name===name))throw Error('name')
      const token=secret()
      config.peers[hash(token)]={name,token}
      persist(config)
      return {token}
    }
    if(data.action==='revoke'&&Object.hasOwn(config.peers,data.id)){
      delete config.peers[data.id];links.get(data.id)?.destroy();merge(office,data.id,'',[])
      persist(config);return {}
    }
    const {role,ip,host,token}=data
    if(!['hub','peer','off'].includes(role))throw Error('role')
    if(data.action!=='role')throw Error('operation')
    if(role==='hub'&&!localAddresses().some(i=>i.ip===ip))throw Error('ip')
    if(role==='peer'&&((host&&!localIP(host))||!/^[a-f0-9]{32}$/.test(token)))throw Error('peer')
    dispose()
    Object.assign(config,{role,name:label(data.name)||config.name,ip,host,token:role==='peer'?token:undefined})
    persist(config);start()
    return {}
  }
  start()
  return {change,dispose,config,
    status:()=>({role:config.role,name:config.name,ip:config.ip,addresses:localAddresses(),error:lastError,
      peers:Object.entries(config.peers).map(([id,p])=>({id,name:p.name,online:links.has(id)})),connected}),
    link:()=>screen&&wifiAcks&&!usb().device?{device:'Wi-Fi',link:'wifi',rssi,acks:wifiAcks}:{}}
}
