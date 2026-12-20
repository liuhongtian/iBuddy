import {spawn} from 'node:child_process'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'

const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version
export function menuState(view,network,peer){
  const rows=view.rows
  const waiting=rows.filter(r=>r.state==='wait').length
  const running=rows.filter(r=>['run','code','test'].includes(r.state)).length
  const remote=peer||network.role==='peer'
  const link=remote?(network.connected?'主机已连接':'主机未连接'):
    (view.device?'Wio · '+view.device:'Wio 未连接')+(network.role==='hub'?' · 在线分机 '+network.peers.filter(p=>p.online).length:'')
  return [link,'会话 '+rows.length+' · 工作 '+running+' · 等待 '+waiting,remote?'-':Number(view.muted),waiting,
    'iBuddy '+version+' · '+(remote?'分机':'主机')].join('\t')+'\n'
}
export function launchTray(office,device,lan,peer){
  const win=process.platform==='win32'
  if((!win&&process.platform!=='darwin')||process.env.IBUDDY_NO_TRAY==='1')return
  const binary=win?'iBuddyTray.exe':'iBuddyMenu'
  const path=[join(import.meta.dirname,'..',binary),join(import.meta.dirname,'../.build',binary)].find(f=>existsSync(f))
  if(!path)return
  const child=spawn(path,[],{windowsHide:true,stdio:['pipe','pipe','inherit']})
  let last='',timer
  function update(){
    const line=menuState({...office.view(),...device(),...lan.link()},lan.status(),peer)
    if(last!==line&&child.stdin.writable){child.stdin.write(line);last=line}
  }
  child.stdin.on('error',()=>{})
  child.on('error',e=>console.warn('iBuddy menu:',e.message))
  child.on('close',code=>{clearInterval(timer);if(code)console.warn('Menu exited',code)})
  createInterface({input:child.stdout}).on('line',action=>{
    if(action==='ready'){console.log('iBuddy menu ready');update();return}
    if(action==='quit'){child.stdin.end();process.exit(0)}
    if(action==='mute'){office.key('mute');update();return}
    if(action!=='office'&&action!=='settings')return
    const url='http://127.0.0.1:17321/'+(action==='office'?'':'network')
    const app=spawn(win?'explorer.exe':'/usr/bin/open',[url],{stdio:'ignore',windowsHide:true})
    app.on('error',e=>console.warn(e.message))
    app.unref()
  })
  timer=setInterval(update,1500)
}
