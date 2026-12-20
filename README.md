# iBuddy · 像素办公室

![模拟器示例](simulator/preview.png)

Windows / macOS + Node.js 24 + Wio Terminal。电脑生成 160×120 像素画面，Wio 将每个像素放大为 2×2，在 320×240 屏幕上显示。支持 USB CDC、局域网 Wi-Fi 及多电脑汇总，无需云服务或模型密钥。

[无线和多电脑使用指南](NETWORK.md) · [分机安装](PEER.md) · [本机连接设置](http://127.0.0.1:17321/network)

## 系统托盘与菜单栏

Windows 右键点击托盘机器人，双击进入办公室。macOS 点击菜单栏显示器图标，旁边数字表示等待会话数。菜单提供连接状态、会话统计、办公室、设备设置和退出。主机可切换蜂鸣器静音。退出会停止本机服务，关闭浏览器不会。设置 IBUDDY_NO_TRAY=1 可禁用菜单。

应用版本由 package.json 的 version 统一提供。Windows 运行 node packaging/build.mjs 输出至 dist/Windows。Mac 用 clang -fobjc-arc -O2 -arch arm64 -arch x86_64 -mmacosx-version-min=13.0 -framework Cocoa packaging/mac/Menu.m -o .build/iBuddyMenu 编译并执行 codesign -s - --force .build/iBuddyMenu，再在备齐依赖和运行时的打包机上运行 python packaging/mac/build.py 输出至 dist/macOS。

## 日常使用

- 插上设备，双击 start.cmd 或在本目录运行 npm start。已运行时直接打开 [实时预览](http://127.0.0.1:17321/)。前台启动用 Ctrl+C 停止，本项目后台启动的实例可在 PowerShell 执行 .\stop.ps1。没有注册开机自启。
- 启动服务后重新打开智能体会话。启动时恢复最近 30 分钟内开始且仍在运行的 Codex 桌面任务，不回放已结束的任务。没有会话时显示六套空桌椅和等待提示，第一条事件到达后切换到办公室。通过同一工具的不同会话 ID 区分工位，数字为本次服务分配的序号。
- 摇杆左右选择，跨页继续移动。上下跨三个位置。摇杆按下或 B 键切换详情，A 返回，C 静音。浏览器支持同样的方向键、Enter 和 A/B/C。
- 每页六席，最多保留 128 个会话。等待与错误自动选中，等待、结束、错误有不同音高提示。RUN 工作，CODE 写代码，TEST 测试，WAIT 等待，DONE 本轮结束，ERROR 异常，IDLE 休息，LOST 长时间没有更新。DONE 不保证任务结果正确。
- 空闲、结束、异常或未知状态保留 15 分钟，其他状态 30 分钟无事件后显示未知。详情仅支持有限的英文字符，中文项目名请看浏览器下方。
- 需要演示时先停止实时服务，运行 npm run demo，打开 [演示预览](http://127.0.0.1:17322/)。演示含八个模拟会话，也会使用真机。停止演示后恢复 npm start。

## 安装及卸载适配器

首次部署在仓库根目录运行 npm ci 和 npm run setup。请保留项目路径，三个命令型钩子引用本目录下的 integrations/hook.mjs。安装器合并配置并在写入已有 JSON 前创建同目录带时间戳的 .bak。迁移前先运行 npm run setup -- --remove，只撤销匹配本项目的配置和插件。备份可能含个人设置，请勿分享。

| 客户端 | 接入点 | 说明 |
| --- | --- | --- |
| Codex | ~/.codex/hooks.json | 在 CLI 输入 /hooks，核对并信任 iBuddy 的钩子。客户端可能要求重新加载。 |
| Cursor | ~/.cursor/hooks.json | 使用 IDE 的 beforeSubmitPrompt、preToolUse、postToolUse、stop。不同模式可能缺失事件。 |
| Pi | ~/.pi/agent/extensions/ibuddy.ts | 重启 Pi 或 /reload。监听任务、工具及交互事件。 |
| OpenCode | ~/.config/opencode/plugins/ibuddy.js | 支持 OpenCode 2.x 默认插件定义和事件订阅，保留旧版 server 入口。 |
| WorkBuddy | ~/.workbuddy/settings.json | 实验性用户级 Hook，取决于该版本是否读取 settings 中的 hooks 并提供 session_id。尚未验证原生事件。 |

钩子仅读取状态所需字段，发送会话标识、项目末级目录名、工具类别映射后的状态和智能体名称。管理和事件服务只监听 127.0.0.1:17321，数据存在内存中，无身份验证，本机其他进程也能读取状态或写入事件。不会自动授权、执行模型命令或转发原始提示词。工具执行日志、命令和文件内容不会发给显示设备。

## ChatGPT 桌面端的 Codex 任务

实时服务每两秒检查一次本机 CODEX_HOME/sessions（默认 ~/.codex/sessions）。通过本地 rollout 文件的会话头和事件前缀识别用户启动的 Codex Desktop 任务，排除后台审批。只读处理本地文件，不解析对话正文、不保存原始记录。首次扫描读取近期文件，后续仅处理新增内容。按会话 ID 与 Hooks 合并。基础事件可显示运行、结束、中断等状态，更细的授权和工具事件仍依赖 Hooks。

只支持写入对应本地事件的桌面任务。普通聊天、纯云端任务以及其他版本的记录格式可能无法识别。在 PowerShell 中设置 $env:IBUDDY_CODEX_DESKTOP='0' 后启动 npm start 可关闭此通道。演示模式默认关闭。

## 固件与测试

1. 安装 PlatformIO，在项目根目录执行 pio run -d firmware。LCD 库来自 Seeed Arduino 核心。
2. 停止实时及演示服务，确认 pio device list 中 2886:802D 对应的端口。执行 pio run -d firmware -t upload --upload-port COM6（按实际端口替换）。烧录覆盖板上程序。引导模式下设备为 2886:002D，端口可能改变。首次进入引导模式若驱动尚未就绪，等待识别后再烧录。
3. npm test 运行离线测试。node desktop/probe.mjs 要求服务已停止且只连接一块已烧录的 Wio，进行两轮串口测试。node integrations/check.mjs 在实时服务运行时发送六个临时事件，测试结束移除。该测试模拟事件，不会启动模型。node simulator/preview.mjs 生成示例图。
4. 服务自动识别单个 2886:802D。多板时可以用 $env:IBUDDY_PORT='COM6' 指定。若没有画面，检查其他串口监视器是否占用设备、USB 线是否支持数据传输，并查看 /view 中的 device 和 acks。

## 协议

POST /event，Content-Type 为 application/json。示例 {"agent":"pi","id":"session1","project":"demo","state":"run"}。state 为小写状态，close 立即移除。GET /view 用于浏览器镜像和诊断，POST /key 接收 {"key":"right"}。只使用 127.0.0.1 地址。

电脑打开 115200 CDC，发送问号，设备返回 IBUDDY1。每帧依次为 0xff、提示音编号、32 个高字节在前的 RGB565 颜色（适配 Seeed LCD 1.6.0 的直接字节传输）、19200 个逐行排列的调色板索引、8 位加和（不含起始字节）。设备完整校验并绘制后返回 ACK，校验失败返回 NAK。目标每秒五帧，同一时刻仅一帧在途。3.5 秒没有有效帧时设备显示等待连接。
