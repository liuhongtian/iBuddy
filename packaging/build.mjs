import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,readdirSync,existsSync} from 'node:fs'
import {dirname,join,relative,resolve} from 'node:path'
import {createHash} from 'node:crypto'
process.chdir(resolve(import.meta.dirname,'..'))
if(process.arch!=='x64'||process.version!=='v24.14.0')throw Error('Use Node 24.14.0 x64')
const run=(cmd,args)=>execFileSync(cmd,args,{stdio:'inherit'})
const hash=createHash('sha512').update(readFileSync('.build/nsis.7z')).digest('base64')
if(hash!=='VKMiizYdmNdJOWpRGz4trl4lD++BvYP2irAXpMilheUP0pc93iKlWAoP843Vlraj8YG19CVn0j+dCo/hURz9+Q==')throw Error('NSIS checksum')
const version=JSON.parse(readFileSync('package.json')).version
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Expected a numeric version')
writeFileSync('.build/Version.cs','[assembly:System.Reflection.AssemblyVersion("'+version+'.0")]\n[assembly:System.Reflection.AssemblyFileVersion("'+version+'.0")]\n[assembly:System.Reflection.AssemblyInformationalVersion("'+version+'")]')
mkdirSync('.build/compiler',{recursive:true})
for(const [name,source] of [['iBuddy','Launcher'],['iBuddyTray','Tray']])
run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),['/nologo','/target:winexe','/codepage:65001','/reference:System.Management.dll','/out:'+resolve('.build/compiler/'+name+'.exe'),resolve('packaging/'+source+'.cs'),resolve('.build/Version.cs')])
for(const exe of ['iBuddy.exe','iBuddyTray.exe']){
  try{copyFileSync('.build/compiler/'+exe,'.build/'+exe)}
  catch(e){if(!['EBUSY','EPERM','EACCES'].includes(e.code))throw e;console.warn('Development copy in use:',exe)}
}
mkdirSync('dist/Windows',{recursive:true})
const checks=[]
for(const role of ['Hub','Peer']){
  const hub=role==='Hub',root=join('.build',role)
  const files=new Set()
  function add(file,source=file){
    const dest=join(root,file)
    mkdirSync(dirname(dest),{recursive:true})
    copyFileSync(source,dest)
    files.add(relative(root,dest))
  }
  function write(file,data){
    writeFileSync(join(root,file),data)
    files.add(file)
  }
  add('node.exe',process.execPath)
  add('iBuddyTray.exe','.build/compiler/iBuddyTray.exe')
  add('iBuddy.exe','.build/compiler/iBuddy.exe')
  add('LICENSE-node.txt','.build/LICENSE-node.txt')
  for(const f of ['package.json','desktop/server.mjs','desktop/tray.mjs','desktop/lan.mjs','desktop/usb.mjs','desktop/provision.mjs','desktop/office.mjs','desktop/codex-desktop.mjs','integrations/setup.mjs','integrations/hook.mjs','integrations/ibuddy.js','integrations/ibuddy.ts','simulator/art.mjs','simulator/index.html','simulator/network.html'])add(f)
  if(hub){
    for(const file of readdirSync('node_modules',{recursive:true,withFileTypes:true})){
      if(!file.isFile())continue
      const f=join(file.parentPath,file.name)
      if(f.includes('\\prebuilds\\')&&!f.includes('\\win32-x64\\'))continue
      if(/\.(js|cjs|json|node)$|\\licen[sc]e(\.md|\.txt)?$/i.test(f)&&!f.endsWith('.package-lock.json'))add(f)
    }
  }else write('peer.flag','peer')
  write('使用说明.txt','\ufeffiBuddy '+version+'  系统托盘可查看状态、打开办公室与设置、退出服务。  '+(hub?'主机版':'分机版')+'\r\n\r\n'+(hub?
  '连接已烧录 iBuddy 双模固件的 Wio。选择主电脑、局域网 IPv4 网卡，并应用模式。在本机页面通过 USB 配网。在其他电脑区域生成独立配对码。\r\n如有防火墙拦截，请仅为安装目录内的 node.exe 在受信任的网卡及子网放行 TCP 17323、UDP 17324。旧规则可能只适用于原来的 Node 路径。':
  '在主机为本机生成专用配对码。在分机设置中选其他电脑、填入配对码并应用模式。自动发现失败时请填写主机 IPv4 地址。主机和分机均须保持运行。')+
  '\r\n\r\n设置地址 http://127.0.0.1:17321/network\r\n从开始菜单可停止服务和添加智能体插件。重启客户端并在 Codex /hooks 中信任新增项。若从源码版迁移，请先在旧目录执行 npm run setup -- --remove，然后停止旧服务。\r\n卸载保留用户目录 .ibuddy 内的配对配置。请勿分享该目录。')
  const dirs=new Set()
  for(const f of readdirSync(root,{recursive:true,withFileTypes:true})){
    const path=relative(root,join(f.parentPath,f.name))
    if(f.isDirectory())dirs.add(path)
    else if(!files.has(path))throw Error('Unexpected staging file: '+path)
  }
  const cleanup=[...files].map(f=>'Delete "$INSTDIR\\'+f+'"').concat([...dirs].sort((a,b)=>b.length-a.length).map(f=>'RMDir "$INSTDIR\\'+f+'"'))
  writeFileSync('.build/remove-'+role+'.nsh','\ufeff'+cleanup.join('\r\n')+'\r\n')
  run('.build/nsis/Bin/makensis.exe',['/V2','/INPUTCHARSET','UTF8','/DVERSION='+version,...(hub?['/DHUB']:[]),resolve('packaging/installer.nsi')])
  const filename='iBuddy-'+role+'-'+version+'-win-x64.exe'
  checks.push(createHash('sha256').update(readFileSync('dist/Windows/'+filename)).digest('hex')+'  '+filename)
  console.log(filename)
}
writeFileSync('dist/Windows/SHA256SUMS.txt',checks.join('\r\n')+'\r\n')
