from pathlib import Path
import json, tarfile, zipfile, hashlib, struct, os
os.chdir(Path(__file__).resolve().parents[2])
dist=Path('dist/macOS')
dist.mkdir(exist_ok=True,parents=True)
release=json.loads(Path('package.json').read_text())['version']
hashes=[]
version='24.14.0'
checks={'arm64':'a1a54f46a750d2523d628d924aab61758a51c9dad3e0238beb14141be9615dd3','x64':'f2879eb810e25993a0578e5d878930266fd2eafcffe9f2839b3d8db354d4879e'}
files=['package.json','desktop/server.mjs','desktop/tray.mjs','desktop/lan.mjs','desktop/office.mjs','desktop/usb.mjs','desktop/provision.mjs','desktop/codex-desktop.mjs','integrations/hook.mjs','integrations/ibuddy.js','integrations/ibuddy.ts','integrations/setup.mjs','simulator/art.mjs','simulator/index.html','simulator/network.html']
commands={'安装':'install','启动':'start','停止':'stop','接入智能体':'hooks','测试连接':'test','登录自启':'enable','取消自启':'disable','卸载':'remove'}
for arch,expected in checks.items():
    name=f'node-v{version}-darwin-{arch}'
    src=Path('.build',name+'.tar.gz')
    assert hashlib.sha256(src.read_bytes()).hexdigest()==expected
    with tarfile.open(src) as archive:
        node=archive.extractfile(name+'/bin/node').read()
        license=archive.extractfile(name+'/LICENSE').read()
    assert struct.unpack_from('<I',node,4)[0]=={'arm64':0x100000c,'x64':0x1000007}[arch]
    for role in ['Peer','Hub']:
        title=f'iBuddy-{role}-{release}-macOS-{arch}'
        out=dist/(title+'.zip')
        with zipfile.ZipFile(out,'w') as z:
            def add(path,content,exe=False):
                entry=zipfile.ZipInfo(title+'/'+path)
                entry.create_system=3
                entry.external_attr=(0o100755 if exe else 0o100644)<<16
                z.writestr(entry,content,compress_type=zipfile.ZIP_DEFLATED,compresslevel=3)
            add('runtime/node',node,True)
            add('runtime/iBuddyMenu',Path('.build/iBuddyMenu').read_bytes(),True)
            add('runtime/LICENSE-node.txt',license)
            add('runtime/role',role)
            add('runtime/manage.mjs',Path('packaging/mac/manage.mjs').read_bytes())
            for f in files:add('runtime/'+f,Path(f).read_bytes())
            if role=='Hub':
                for f in Path('node_modules').rglob('*'):
                    if not f.is_file() or f.name=='.package-lock.json':continue
                    if 'prebuilds' in f.parts and 'darwin-x64+arm64' not in f.parts:continue
                    if f.suffix in ['.js','.cjs','.json','.node'] or f.name.lower().startswith('license'):
                        data=f.read_bytes()
                        if f.suffix=='.node':
                            assert data[:4]==b'\xca\xfe\xba\xbe'
                            assert {struct.unpack_from('>I',data,i)[0] for i in (8,28)}=={0x100000c,0x1000007}
                        add('runtime/'+f.as_posix(),data,f.suffix=='.node')
            for label,action in commands.items():
                script='#!/bin/bash\nset -eu\numask 077\ncd "$(dirname "$0")"\n'
                if action in ('remove','hooks'):
                    script+='read -r -p "确认'+('停止服务并移至废纸篓' if action=='remove' else '备份并合并已安装智能体的插件配置')+'？[y/N] " choice\n[[ "$choice" = y || "$choice" = Y ]] || exit 0\n'
                script+='exec ./runtime/node ./runtime/manage.mjs '+action+'\n'
                add(label+'.command',script,True)
            add('使用说明.txt',f'iBuddy {role} / {arch} · macOS 13+\n'+Path('packaging/mac/使用说明.txt').read_text(encoding='utf8'))
        with zipfile.ZipFile(out) as z:
            assert z.testzip() is None
            assert len([n for n in z.namelist() if n.endswith('.node')])==int(role=='Hub')
            assert all(i.external_attr>>16 & 0o111 for i in z.infolist() if i.filename.endswith(('.command','/node')))
        hashes.append(hashlib.sha256(out.read_bytes()).hexdigest()+'  '+out.name)
        print(out,out.stat().st_size,flush=True)
(dist/'SHA256SUMS.txt').write_text('\n'.join(hashes)+'\n')
