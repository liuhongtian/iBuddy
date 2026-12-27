import {open,readdir,stat} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {normalize} from '../integrations/hook.mjs'

const horizon=30*60*1000
const states={task_started:'run',task_complete:'done',turn_aborted:'idle',task_failed:'error'}

// Only extract session identity, directory and source from the header.
function identity(header){
  if(!header.includes('"type":"session_meta"'))return
  const field=name=>{
    const value=header.match(new RegExp('"'+name+'":("(?:[^"\\\\]|\\\\.)*")'))?.[1]
    return value && JSON.parse(value)
  }
  if(field('originator')!=='Codex Desktop'||field('source')!=='vscode')return
  if(field('thread_source') && field('thread_source')!=='user')return
  return normalize('codex','SessionStart',{session_id:field('id'),cwd:field('cwd')})
}

// Keep only short record prefixes across read boundaries. Never parse message bodies.
function consume(cursor,bytes){
  let last
  for(let start=0;start<bytes.length;){
    const end=bytes.indexOf(10,start)
    const limit=end<0?bytes.length:end
    if(cursor.prefix.length<240){
      cursor.prefix+=bytes.toString('latin1',start,Math.min(limit,start+240-cursor.prefix.length))
    }
    if(end<0)break
    const match=cursor.prefix.match(/^\{"timestamp":"([^"]+)",(?:"ordinal":\d+,)?"type":"event_msg","payload":\{"type":"([a-z_]+)"/)
    if(match && Object.hasOwn(states,match[2]))last={time:Date.parse(match[1]),state:states[match[2]]}
    cursor.prefix=''
    start=end+1
  }
  return last
}

// Windows can keep mtime unchanged until Codex closes the writer. Only skip
// history when the last complete record itself predates the recovery window.
async function oldTail(file,size,cutoff){
  const length=Math.min(size,65536)
  const tail=Buffer.allocUnsafe(length)
  const {bytesRead}=await file.read(tail,0,length,size-length)
  if(bytesRead!==length||tail[length-1]!==10||length<2)return false
  const start=tail.lastIndexOf(10,length-2)+1
  if(!start&&size>length)return false
  const time=tail.toString('latin1',start,start+64).match(/^\{"timestamp":"([^"]+)"/)?.[1]
  return Date.parse(time)<cutoff
}

export function desktopScanner(office,root=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions')){
  const cursors=new Map()
  const started=Date.now()
  return async function scan(){
    const files=await readdir(root,{recursive:true,withFileTypes:true})
    const active=new Set()
    for(const entry of files){
      if(!entry.isFile()||!/^rollout-.*\.jsonl$/.test(entry.name))continue
      const path=join(entry.parentPath,entry.name)
      try{
        const {mtimeMs,size}=await stat(path)
        if(!size)continue
        active.add(path)
        let cursor=cursors.get(path)
        if(cursor?.ignored||cursor?.offset===size)continue
        const file=await open(path,'r')
        try{
          if(!cursor||cursor.offset>size){
            const header=Buffer.alloc(4096)
            const {bytesRead}=await file.read(header,0,header.length,0)
            const data=identity(header.toString('utf8',0,bytesRead).split('\n',1)[0])
            if(!data){
              if(bytesRead===header.length||header.includes(10))cursors.set(path,{ignored:true})
              continue
            }
            cursor={data,offset:0,prefix:''}
            if(mtimeMs<started-horizon && await oldTail(file,size,started-horizon))cursor.offset=size
            cursors.set(path,cursor)
          }
          const buffer=Buffer.allocUnsafe(65536)
          let latest
          while(cursor.offset<size){
            const {bytesRead}=await file.read(buffer,0,Math.min(buffer.length,size-cursor.offset),cursor.offset)
            if(!bytesRead)break
            latest=consume(cursor,buffer.subarray(0,bytesRead))||latest
            cursor.offset+=bytesRead
          }
          if(!latest||!Number.isFinite(latest.time))continue
          const {time,state}=latest
          if(time<started && (state!=='run'||started-time>horizon))continue
          const old=office.sessions.get('codex:'+cursor.data.id)
          if(old && (old.state===state||old.last>=time))continue
          office.event({...cursor.data,state},time)
        }finally{await file.close()}
      }catch(e){if(e.code!=='ENOENT')console.warn('Desktop event read:',e.code||e.name)}
    }
    for(const path of cursors.keys())if(!active.has(path))cursors.delete(path)
  }
}

export function watchDesktop(office){
  const scan=desktopScanner(office)
  async function poll(){
    try{await scan()}catch(e){if(e.code!=='ENOENT')console.warn('Desktop sessions:',e.code||e.name)}
    setTimeout(poll,2000).unref()
  }
  poll()
}
