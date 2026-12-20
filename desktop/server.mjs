import {launchTray} from './tray.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {Office,agents} from './office.mjs'
import {network} from './lan.mjs'
import {configPacket} from './provision.mjs'
import {connect} from './usb.mjs'
import {watchDesktop} from './codex-desktop.mjs'

const demo=process.argv.includes('--demo')
const office=new Office()
const peerOnly=process.argv.includes('--peer-only')
const device=peerOnly?()=>({usb:null,device:null,acks:0}):connect(office,process.env.IBUDDY_PORT)
const lan=demo?null:network(office,device)
if(!demo && process.env.IBUDDY_CODEX_DESKTOP!=='0')watchDesktop(office)
if(demo){
  const make=(i,state)=>office.event({agent:agents[i%5],id:String(i),project:['iBuddy','Atlas','Web','Shell','Reports','Docs','Core','CLI'][i],state})
  ;['code','wait','run','done','idle','test','error','run'].forEach((s,i)=>make(i,s))
  office.selected='codex:0';office.alert=0
  let step=0
  setInterval(()=>make(0,['run','code','test','done','idle'][step++%5]),6000)
}
const html=readFileSync(new URL('../simulator/index.html',import.meta.url))
const art=readFileSync(new URL('../simulator/art.mjs',import.meta.url))
const settings=readFileSync(new URL('../simulator/network.html',import.meta.url))
const port=demo?17322:17321
createServer(async(req,res)=>{
  function end(status,body='',type='text/plain'){
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'})
    res.end(body)
  }
  if(req.headers.host!=='127.0.0.1:'+port || (req.headers.origin && req.headers.origin!=='http://'+req.headers.host))return end(403)
  if(req.method==='GET'){
    if(req.url==='/')return end(200,html,'text/html')
    if(lan&&req.url==='/network')return end(200,settings,'text/html')
    if(lan&&req.url==='/settings')return end(200,JSON.stringify({peerOnly,...lan.status(),...device(),...lan.link()}),'application/json')
    if(req.url==='/art.mjs')return end(200,art,'text/javascript')
    if(req.url==='/view')return end(200,JSON.stringify({...office.view(),...device(),...lan?.link(),demo},(k,v)=>k==='key'?undefined:v),'application/json')
  }
  if(req.method==='POST'&&req.headers['content-type']==='application/json'){
    try{
      let s=''
      req.setEncoding('utf8')
      for await(const chunk of req){s+=chunk;if(s.length>4096)return end(413)}
      const data=JSON.parse(s)
      if(lan&&req.url==='/settings'){
        if(req.headers.origin!=='http://'+req.headers.host)return end(403)
        if(peerOnly && (data.action==='usb'||data.role==='hub'))return end(400)
        if(data.action==='usb'){
          if(data.operation==='test'&&lan.config.role==='hub'){
            device.testWifi()
            return end(200,'{}','application/json')
          }
          if(data.operation==='save'&&lan.config.role!=='hub')return end(400)
          await device.configure(data.operation==='probe'?Buffer.from('V'):configPacket(data,lan.config.wio))
          return end(200,'{}','application/json')
        }
        return end(200,JSON.stringify(lan.change(data)),'application/json')
      }
      if(req.url==='/key'){office.key(data.key);return end(204)}
      if(req.url==='/event'&&!demo)return end(office.event(data)?204:400)
    }catch{return end(400)}
  }
  end(404)
}).listen(port,'127.0.0.1',()=>{
  console.log('iBuddy http://127.0.0.1:'+port)
  if(!demo)launchTray(office,device,lan,peerOnly)
})

