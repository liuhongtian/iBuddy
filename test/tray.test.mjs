import {test} from 'node:test'
import assert from 'node:assert/strict'
import {menuState} from '../desktop/tray.mjs'
test('tray reports host, waiting count and mute without exposing session details',()=>{
  const view={rows:['run','test','code','wait','done'].map(state=>({state,project:'private'})),device:'Wi-Fi',muted:true}
  const hub=menuState(view,{role:'hub',peers:[{online:true},{online:false}]},false)
  assert.match(hub,/Wi-Fi.*在线分机 1\t会话 5 · 工作 3 · 等待 1\t1\t1\tiBuddy .*主机/)
  assert.ok(!hub.includes('private'))
  assert.match(menuState(view,{role:'peer',connected:true},true),/^主机已连接\t.*\t-\t1\t.*分机/)
})
