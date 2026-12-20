import {createRequire} from 'node:module'
import {draw,palette} from '../simulator/art.mjs'

export function encode(view,alert,now){
  const buf=Buffer.alloc(19267)
  buf[0]=255
  buf[1]=alert
  palette.forEach((hex,i)=>{
    const c=parseInt(hex,16)
    // Seeed LCD 1.6.0 on SAMD51 streams the buffer as-is even with setSwapBytes(true).
    buf.writeUInt16BE(((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31),2+i*2)
  })
  buf.set(draw(view,now),66)
  buf[19266]=buf.subarray(1,-1).reduce((a,b)=>a+b,0)&255
  return buf
}
export function connect(office,path){
  const {SerialPort,ReadlineParser}=createRequire(import.meta.url)('serialport')
  let lastAck=0,acks=0,port,ready=false,pending=0,scanning=false
  let mode=0,capable=false,configured=false,transaction,rtl='',hello=0,stage=''
  let pauseUntil=0,settleUntil=0
  function finish(ok){
    const tx=transaction
    if(!tx)return
    transaction=null
    clearTimeout(tx.timer)
    ok?tx.resolve():tx.reject(Error('USB configuration'))
  }
  async function scan(){
    if(port||scanning)return
    scanning=true
    try{
      const devices=(await SerialPort.list()).filter(d=>path?d.path===path:
        d.vendorId?.toLowerCase()==='2886' && d.productId?.toLowerCase()==='802d')
      if(devices.length!==1)return
      const p=port=new SerialPort({path:devices[0].path,baudRate:115200,autoOpen:false})
      function reset(){
        if(port===p){port=null;ready=false;pending=0;capable=false;mode=0;lastAck=0;finish(false)}
      }
      p.on('error',e=>{console.warn(e.message);if(p.isOpen)p.close();else reset()})
      p.on('close',reset)
      p.pipe(new ReadlineParser()).on('data',line=>{
        if(port!==p)return
        const k=line.trim()
        if(k==='IBUDDY1'){if(!ready)console.log('iBuddy USB',p.path);ready=true;hello=Date.now()}
        else if(/^CAP2 [012] [01]$/.test(k)){capable=true;mode=Number(k[5]);configured=k[7]==='1'}
        else if(k==='SAVED'||k==='BADCFG'){
          if(k==='SAVED'){settleUntil=Date.now()+12000;lastAck=0;stage=''}
          finish(k==='SAVED')
        }
        else if(k.startsWith('NET '))stage=k.slice(4,60)
        else if(k.startsWith('RTL ')){rtl=k.slice(4,70);finish(true)}
        else if(ready && ['ACK','NAK'].includes(k)){pending=0;if(k==='ACK')lastAck=Date.now();if(k==='ACK'&&++acks===10) console.log('10 USB frames acknowledged')}
        else if(ready)office.key(k)
      })
      p.open(e=>{if(e){console.warn(e.message);reset();return}
        console.log('Opened',p.path)
        p.set({dtr:true,rts:true})
        for(const delay of [300,1200,2400,4200])setTimeout(()=>{if(port===p && !ready && p.isOpen)p.write("?")},delay)
        setTimeout(()=>{if(port===p && !ready && p.isOpen)p.close()},6000)
      })
    }catch(e){console.warn(e.message)}finally{scanning=false}
  }
  setInterval(scan,2500); scan()
  setInterval(()=>{
    const view=office.view()
    if(!ready||!port?.isOpen||Date.now()-hello<120)return
    if(transaction){
      if(!transaction.sent && !pending){
        transaction.sent=true
        port.write(transaction.data)
      }
      return
    }
    if(mode===2||Date.now()<pauseUntil||Date.now()-pending<1500)return
    if(pending&&Date.now()<settleUntil)return
    if(pending && (!lastAck || Date.now()-lastAck>4500)){ready=false;port.close();return}
    pending=Date.now()
    port.write(encode({...view,link:"usb"},office.alert,pending))
    office.alert=0
  },200)
  function status(){
    const device=ready&&port?.isOpen&&mode!==2&&Date.now()-lastAck<3500?port.path:null
    return {testing:Math.max(0,Math.ceil((pauseUntil-Date.now())/1000)),device,link:device?'usb':'',acks,usb:ready&&capable?{mode,configured,rtl,stage,path:port.path}:null}
  }
  status.testWifi=()=>{
    if(!ready||!configured||mode!==0||transaction)throw Error('Auto mode required')
    pauseUntil=Date.now()+25000
    settleUntil=pauseUntil+10000
  }
  status.configure=data=>new Promise((resolve,reject)=>{
    if(Date.now()<pauseUntil||transaction||!capable||!ready||!port?.isOpen)return reject(Error('USB unavailable'))
    transaction={resolve,reject,data,timer:setTimeout(()=>finish(false),22000)}
  })
  return status
}




