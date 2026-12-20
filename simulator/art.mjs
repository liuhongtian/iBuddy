export const palette = ('000000 252744 38385b 54557b 888ab0 b8c7db fff5e1 ffffff '+
 '43dba9 1b997d 87ffe1 ffd166 ff8856 c65155 f25978 985797 '+
 '77c8ff 487fce 464c94 b59aff 825cc5 ffbcb2 d38860 ac805c '+
 '79553d d6bfa5 bd9e82 966c50 694932 d7aa80 ebc49d 523926').split(' ')
const font='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-.:!?/+ '.split('')
const glyphs='75557 26227 71747 71717 55711 74717 74757 71111 75757 75717 25755 65656 34443 65556 74647 74644 34553 55755 72227 11152 55655 44447 57755 57775 25552 65744 25573 65755 34216 72222 55557 55552 55775 55255 55222 71247 00700 00002 02020 22202 71202 11244 02720 00000'.split(' ')
const colors={run:10,code:16,test:19,wait:11,error:14,idle:5,lost:4,done:8}
const names={codex:'CODEX',pi:'PI',cursor:'CURSOR',opencode:'OPEN',workbuddy:'BUDDY'}
const coats={codex:10,pi:12,cursor:19,opencode:17,workbuddy:22}
export function draw({rows,index,muted,detail,link,rssi},now=Date.now()){
  const pixels=new Uint8Array(160*120)
  const tick=Math.floor(now/200)
  function box(x,y,w,h,c){
    for(let i=y;i<y+h;i++) pixels.fill(c,i*160+x,i*160+x+w)
  }
  function label(s,x,y,c,center=false){
    s=String(s).toUpperCase()
    if(center)x-=s.length*2
    for(const ch of s){
      const g=glyphs[font.indexOf(ch)]||'71202'
      for(let i=0;i<5;i++) for(let j=0;j<3;j++) if(g[i]&(4>>j)) box(x+j,y+i,1,1,c)
      x+=4
    }
  }
  function pet(x,y,{agent,state,num}){
    const coat=coats[agent], bot=agent==='codex', sleep=['idle','lost'].includes(state)
    const step=tick+num, bounce=state==='done'? [0,2,4,2,0,0][step%6]:Number(step%8<3)
    y-=bounce
    const b=(u,v,w,h,c)=>box(x+u,y+v,w,h,c)
    b(-7,0,15,10,0);b(-9,1,19,8,0);b(-6,9,13,5,0)
    b(-5,9,11,5,coat);b(-3,10,7,4,6)
    if(bot){
      b(0,-3,1,4,5);b(-1,-4,3,2,14);b(-10,3,21,4,17)
    }else if(agent==='opencode'){
      b(-4,-1,9,2,0);b(0,-3,2,3,17)
    }else for(const u of [-7,4]){
      b(u,-3,4,5,0);b(u+1,-2,2,4,coat)
      if(agent==='workbuddy'){b(u-1,-2,6,4,coat);b(u+1,-1,2,2,23)}else{b(u+1,-4,2,2,coat);b(u+(agent==='pi'?0:2),-5,2,2,coat)}
    }
    b(-6,1,13,8,coat);b(-8,2,17,6,coat)
    if(bot)b(-6,2,13,6,1)
    else {b(-6,5,13,3,6);b(-3,7,7,2,6)}
    for(const u of [-4,3]){
      b(u,4,2,sleep||step%21===0?1:2,bot?10:0)
      b(u<0?-6:5,6,2,1,bot?16:21)
    }
    if(!bot)b(-1,6,3,1,agent==='opencode'?11:0);if(agent==='cursor'){b(-10,6,4,1,4);b(7,6,4,1,4)}
    if(state==='error')b(6,0,2,3,16)
    if(sleep)label('Z',x+10,y-3,28)
    if(state==='wait'||state==='error'||state==='done'){
      b(9,-3,7,9,colors[state]);label(state==='wait'?'?':state==='done'?'+':'!',x+11,y-1,0)
    }
    for(const u of [-7,5]) b(u,state==='done'?8:12+Number(!sleep&&step%2===(u<0?1:0)),3,3,coat)
  }
  function desk(x,y,empty){
    // A low-contrast chair stays visible behind an unoccupied desk.
    if(empty){
      box(x-7,y+11,14,11,27)
      box(x-6,y+10,12,11,27)
      box(x-5,y+12,10,8,29)
      box(x-1,y+21,2,8,24)
      box(x-6,y+29,12,1,24)
    }
    for(const dx of [-17,14])box(x+dx,y+25,3,5,24)
    box(x-19,y+23,38,3,23)
    box(x-19,y+23,38,1,30)
    box(x-19,y+26,38,1,27)
  }
  function station(r,x,y,active){
    const c=colors[r.state]
    pet(x-5,y+9,r)
    desk(x,y,false)
    box(x-10,y+22,13,1,5)
    box(x+5,y+13,13,9,0);box(x+6,y+14,11,7,3)
    box(x+10,y+16,3,3,c);box(x+9,y+22,5,1,4)
    box(x-17,y+19,4,4,12);box(x-18,y+20,1,2,11)
    box(x-23,y+31,46,15,active?11:0);box(x-22,y+32,44,13,0)
    label(names[r.agent]+' '+r.num,x,y+33,6,true)
    label(r.state,x,y+39,c,true)
  }
  box(0,0,160,13,0)
  label('IBUDDY',5,4,10)
  label(muted?'MUTE':'SND',39,4,muted?14:5)
  label(rows.filter(r=>r.state==='wait').length+' WAIT',70,4,11)
  label((Math.floor(index/6)+1)+'/'+Math.max(1,Math.ceil(rows.length/6)),135,4,6)
  if(link==='usb')label('USB',108,4,10)
  if(link==='wifi'){
    const bars=rssi==null?1:rssi>=-55?4:rssi>=-68?3:rssi>=-78?2:1
    for(let i=0;i<4;i++)box(108+4*i,8-2*i,3,2+2*i,i<bars?10:3)
  }
  box(0,13,160,94,25)
  if(detail&&rows.length){
    const r=rows[index]
    station(r,80,15,true)
    box(8,65,144,38,0)
    label(r.agent+' / '+r.num,80,68,6,true)
    if(r.host)label(r.host.replaceAll("_","-"),80,76,10,true)
    label((r.project||'NO PROJECT').slice(0,32),80,84,6,true)
    const t=Math.max(0,Math.floor(((['done','error','lost'].includes(r.state)?r.last:now)-r.start)/1000))
    label(Math.floor(t/60)+'M '+t%60+'S',80,94,5,true)
  }else{
    for(let i=0;i<6;i++){
      const n=index-index%6+i,x=27+i%3*53,y=i<3?13:59
      if(rows[n])station(rows[n],x,y,n===index)
      else desk(x,y,true)
    }
    if(!rows.length)label('WAITING FOR AGENTS',80,55,31,true)
  }
  box(0,107,160,13,0)
  label('A HOME',5,111,6);label('B INFO',65,111,6);label('C MUTE',130,111,6)
  return pixels
}

