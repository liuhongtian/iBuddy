import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,unlinkSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join,dirname} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
const root=process.env.IBUDDY_HOME||homedir()
const remove=process.argv.includes('--remove')
const here=import.meta.dirname
const installer=process.argv.includes('--installer')
const existingOnly=process.argv.includes('--existing')
const json=v=>JSON.stringify(v,null,2)+'\n'
function save(file,s){
  mkdirSync(dirname(file),{recursive:true})
  if(existsSync(file)){
    if(readFileSync(file,'utf8')===s)return
    copyFileSync(file,file+'.ibuddy-'+Date.now()+'.bak')
  }
  writeFileSync(file,s)
  console.log('Updated',file)
}
const common=['SessionStart','UserPromptSubmit','PreToolUse','PostToolUse','Stop']
for(const [agent,path,events] of [
  ['codex','.codex/hooks.json',[...common,'PermissionRequest','Interrupt']],
  ['cursor','.cursor/hooks.json',['beforeSubmitPrompt','preToolUse','postToolUse','stop']],
  ['workbuddy','.workbuddy/settings.json',common]
]){
  const file=join(root,path)
  if(existingOnly&&!existsSync(dirname(file)))continue
  const config=existsSync(file)?JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')):agent==='cursor'?{version:1}:{}
  const before=structuredClone(config)
  config.hooks??={}
  for(const event of events){
    const command=('"'+process.execPath+'" "'+join(here,'hook.mjs')+'" '+agent+' '+event).replaceAll('\\','/')
    const entry=agent==='cursor'?{command,timeout:2}:{hooks:[{type:'command',command,timeout:2}]}
    const list=config.hooks[event]||[]
    if(installer&&!remove&&list.some(v=>[v,...(v.hooks||[])].some(h=>
      typeof h.command==='string'&&h.command.includes('/integrations/hook.mjs" '+agent+' '+event))))continue
    if(remove){
      const rest=list.filter(v=>!isDeepStrictEqual(v,entry))
      if(rest.length!==list.length){
        if(rest.length)config.hooks[event]=rest
        else delete config.hooks[event]
      }
    }else if(!list.some(v=>isDeepStrictEqual(v,entry)))config.hooks[event]=[...list,entry]
  }
  if(!Object.keys(config.hooks).length)delete config.hooks
  if(!isDeepStrictEqual(before,config))save(file,json(config))
}
for(const [path,name] of [['.pi/agent/extensions','ibuddy.ts'],['.config/opencode/plugins','ibuddy.js']]){
  if(existingOnly&&!existsSync(dirname(join(root,path))))continue
  const file=join(root,path,name),src=readFileSync(join(here,name),'utf8')
  const marker=join(here,name+'.installed')
  const current=existsSync(file)?readFileSync(file,'utf8'):null
  const legacy=!remove&&name==='ibuddy.js'&&current&&createHash('sha256').update(current.replaceAll('\r\n','\n')).digest('hex')==='777cf3399adbf75645b152fef0e803e37f9533214174128b0ef3b66a2bfa2ace'
  if(installer&&current!==null&&!existsSync(marker)&&!legacy)continue
  if(current!==null&&current!==src&&!legacy)throw Error('Existing extension differs: '+file)
  if(remove){if(existsSync(file))unlinkSync(file)}
  else {
    save(file,src)
    if(installer)writeFileSync(marker,'1')
  }
}
