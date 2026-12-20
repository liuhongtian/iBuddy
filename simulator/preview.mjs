import {draw,palette} from './art.mjs'
import {crc32,deflateSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
const view=!process.argv[2]?{rows:['code','wait','run','done','idle'].map((state,i)=>({agent:['codex','pi','cursor','opencode','workbuddy','codex'][i],state,num:i+1})),index:1}:await (await fetch('http://127.0.0.1:'+(process.argv[2]||17322)+'/view')).json()
const img=draw(view,1000)
const data=Buffer.alloc(641*480)
for(let y=0;y<480;y++)for(let x=0;x<640;x++)data[y*641+x+1]=img[(y>>2)*160+(x>>2)]
function n(i){const b=Buffer.alloc(4);b.writeUInt32BE(i);return b}
function chunk(k,b){const c=Buffer.concat([Buffer.from(k),b]);return Buffer.concat([n(b.length),c,n(crc32(c))])}
writeFileSync('simulator/preview.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
chunk('IHDR',Buffer.concat([n(640),n(480),Buffer.from([8,3,0,0,0])])),
chunk('PLTE',Buffer.from(palette.join(''),'hex')),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]))

