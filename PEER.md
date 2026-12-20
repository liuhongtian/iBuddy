# iBuddy 分机

1. 把整个压缩包解压到固定目录，安装 Node.js 24。分机不需要 npm install、PlatformIO 或 Wio 开发板。
2. 双击 peer-setup.cmd，会为已有用户配置目录的客户端合并状态插件，修改前保存备份。重新打开客户端，Codex 需在 /hooks 中审核新增项。已有 iBuddy 适配器时只运行一个实例，避免重复注册。
3. 双击 peer-start.cmd，打开 http://127.0.0.1:17321/network 。非 Windows 系统可分别执行 node integrations/setup.mjs --existing 和 node desktop/server.mjs --peer-only。
4. 主电脑进入同一地址的“其他电脑”，填此电脑的英文简称，点“生成配对码”。将配对码在分机本地填入。主电脑地址可留空自动发现，或填写 10.235.1.162。点“应用模式”。主机上显示的分机简称由主机生成配对码时指定。
5. 在分机上开始任务。Wio 摇杆切换，B 查看来源。下次只需 peer-start.cmd。Ctrl+C 停止。主机可以单独撤销配对。卸载前在解压目录运行 node integrations/setup.mjs --remove。

分机仅向已配对的主机发送智能体名、会话标识摘要、项目目录末级名称、状态和时长。配对信息保存在用户目录 .ibuddy/lan.json，请勿分享。主机需要持续运行。
