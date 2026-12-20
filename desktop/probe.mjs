import {SerialPort,ReadlineParser} from 'serialport'
import {encode} from './usb.mjs'
import {Office,agents} from './office.mjs'
import {setTimeout as delay} from 'node:timers/promises'
const office=new Office()
;['code','wait','run','done','idle','test','error','run'].forEach((state,i)=>office.event({state,agent:agents[i%5],id:String(i)}))
office.selected='codex:0'
const [device,...others]=(await SerialPort.list()).filter(d=>d.vendorId?.toLowerCase()==='2886'&&d.productId?.toLowerCase()==='802d')
if(!device||others.length)throw Error('Connect exactly one Wio')
for(let round=0;round<2;round++){
 const port=new SerialPort({path:device.path,baudRate:115200})
 const parser=port.pipe(new ReadlineParser())
 let ready=false,acks=0
 parser.on('data',s=>{if(s.trim()==='IBUDDY1')ready=true;if(s.trim()==='ACK')acks++})
 await new Promise(resolve=>port.once('open',resolve))
 port.set({dtr:true,rts:true})
 await delay(500)
 for(let i=0;i<4&&!ready;i++){port.write('?');await delay(500)}
 if(!ready)throw Error('No handshake')
 for(let i=0;i<30;i++){
   port.write(encode(office.view(),i===5?1:0))
   await delay(200)
 }
 await delay(500)
 console.log(device.path,'round',round+1,'ACKs',acks)
 await new Promise(resolve=>port.close(resolve))
 if(acks!==30)process.exitCode=1
 await delay(3800)
}
