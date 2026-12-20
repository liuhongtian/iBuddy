import {existsSync,readFileSync,writeFileSync,mkdirSync,cpSync,renameSync,rmSync,unlinkSync,lstatSync} from 'node:fs'
import {homedir} from 'node:os'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'

const action=process.argv[2]
const home=homedir()
const root=join(home,'Applications','iBuddy')
const app=join(root,'runtime')
const node=join(app,'node')
const label='local.ibuddy.office'
const domain='gui/'+process.getuid()
const automatic=join(home,'Library','LaunchAgents',label+'.plist')
const manual=join(app,label+'.plist')
const base='http://127.0.0.1:17321'
const src=import.meta.dirname
const role=readFileSync(join(src,'role'),'utf8').trim()
const peer=role==='Peer'
const marker=join(root,'.ibuddy-install')
const ours=()=>existsSync(marker)&&!lstatSync(root).isSymbolicLink()&&readFileSync(marker,'utf8')===role
function run(tool,args,options={}){return execFileSync(tool,args,{stdio:'inherit',...options})}
function loaded(){
  try{run('/bin/launchctl',['print',domain+'/'+label],{stdio:'ignore'});return true}catch{return false}
}
async function stop(){
  if(loaded())run('/bin/launchctl',['bootout',domain+'/'+label])
  for(let i=0;i<30&&loaded();i++)await sleep(150)
}
function plist(){
  const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const args=[node,join(app,'desktop/server.mjs'),...(peer?['--peer-only']:[])]
  return '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>'+
   '<key>Label</key><string>'+label+'</string><key>ProgramArguments</key><array>'+
   args.map(x=>'<string>'+esc(x)+'</string>').join('')+'</array>'+
   '<key>WorkingDirectory</key><string>'+esc(app)+'</string><key>RunAtLoad</key><true/>'+
   '<key>StandardErrorPath</key><string>'+esc(join(root,'service.log'))+'</string></dict></plist>\n'
}
async function settings(){
  try{return await (await fetch(base+'/settings',{signal:AbortSignal.timeout(750)})).json()}catch{return null}
}
async function start(){
  if(!loaded()){
    if(await settings())throw Error('已有服务使用 17321，请先停止旧服务。')
    const file=existsSync(automatic)?automatic:manual
    writeFileSync(file,plist(),{mode:0o600})
    run('/bin/launchctl',['bootstrap',domain,file])
  }
  for(let i=0;i<40;i++){
    const s=await settings()
    if(s&&s.peerOnly===peer){run('/usr/bin/open',[base+'/network']);return}
    await sleep(250)
  }
  throw Error('服务未启动，请检查 ~/Applications/iBuddy/service.log')
}
function adapter(remove){
  run(node,[join(app,'integrations/setup.mjs'),'--installer',remove?'--remove':'--existing'])
}
async function main(){
  if(process.platform!=='darwin'||process.getuid()===0)throw Error('请使用 Mac 普通用户运行。')
  if(action==='install'){
    if(existsSync(root)&&!ours())throw Error('安装目录已存在，请先检查或卸载另一版本。')
    if(src===app)throw Error('请从解压目录安装。')
    const file=join(home,'.ibuddy/lan.json')
    if(peer&&existsSync(file)&&JSON.parse(readFileSync(file,'utf8')).role==='hub')throw Error('请先在原主机设置中关闭主电脑模式。')
    if(!peer)await import('serialport')
    if(ours()){await stop();await sleep(500)}
    mkdirSync(root,{recursive:true,mode:0o700})
    writeFileSync(marker,role)
    cpSync(src,app,{recursive:true})
    for(const f of ['启动','停止','接入智能体','测试连接','登录自启','取消自启','卸载','使用说明.txt'])
      cpSync(join(dirname(src),f+(f.endsWith('.txt')?'':'.command')),join(root,f+(f.endsWith('.txt')?'':'.command')))
    console.log('已安装到 '+root+'。配对完成后请运行“接入智能体”。')
    return start()
  }
  if(!ours())throw Error('请先安装相应版本。')
  if(action==='start')return start()
  if(action==='stop')return stop()
  if(action==='hooks'){adapter(false);console.log('请重启客户端，并在 Codex 的 /hooks 中审核新增项。');return}
  if(action==='test'){
    const s=await settings()
    if(!s||s.peerOnly!==peer||(peer&&!s.connected))throw Error('请先启动并完成配对。')
    const id=randomUUID()
    async function post(state){
      const res=await fetch(base+'/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({agent:'pi',id,state,project:'Mac-Test'})})
      if(!res.ok)throw Error('上报失败')
    }
    try{await post('run');console.log('已发送 Mac-Test，15 秒后自动清理。');await sleep(15000)}finally{await post('close')}
    return
  }
  if(action==='enable'){
    mkdirSync(dirname(automatic),{recursive:true})
    writeFileSync(automatic,plist(),{mode:0o600})
    console.log('下次登录自动运行。');return
  }
  if(action==='disable'||action==='remove'){
    if(existsSync(automatic))unlinkSync(automatic)
    if(action==='disable')return
    await stop()
    adapter(true)
    const trash=join(home,'.Trash','iBuddy-'+Date.now())
    renameSync(root,trash)
    console.log('已移至废纸篓。配对设置仍保存在 ~/.ibuddy。')
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
