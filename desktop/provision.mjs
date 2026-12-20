import {isIPv4} from 'node:net'
export function configPacket({mode,ssid,password,host,operation},token){
  if(![0,1,2].includes(mode))throw Error('mode')
  const data=Buffer.alloc(137)
  data[0]=254
  data[1]=mode
  if(operation==='save'){
    if(typeof ssid!=='string'||!ssid.length||Buffer.byteLength(ssid)>31||ssid.includes('\0'))throw Error('ssid')
    if(typeof password!=='string'||!(/^[ -~]{8,63}$/).test(password))throw Error('password')
    if(host && !isIPv4(host))throw Error('host')
    if(!/^[a-f0-9]{32}$/.test(token))throw Error('token')
    data.write(ssid,2)
    data.write(password,34)
    data.write(token,98)
    if(host)data.set(host.split('.').map(Number),131)
  }else if(operation==='mode')data[98]=75
  else if(operation!=='clear'||mode!==1)throw Error('operation')
  data[135]=178
  data[136]=data.subarray(1,136).reduce((a,b)=>a+b,0)&255
  return data
}
