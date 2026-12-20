Unicode true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 16
!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
!include x64.nsh
!ifdef HUB
!define ROLE "Hub"
!define TITLE "iBuddy 主机版"
!define INTRO "汇总多台电脑的智能体状态，通过 USB 或 Wi-Fi 连接 Wio Terminal。安装后在设置中选择主电脑和网卡。"
!else
!define ROLE "Peer"
!define TITLE "iBuddy 分机版"
!define INTRO "将本机智能体状态发送到已配对的主电脑。安装后输入主电脑生成的独立配对码。"
!endif
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\iBuddy"
Name "${TITLE}"
OutFile "..\dist\Windows\iBuddy-${ROLE}-${VERSION}-win-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\iBuddy"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "ProductName" "${TITLE}"
VIAddVersionKey "FileDescription" "${TITLE} 安装程序"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "iBuddy"
!define MUI_WELCOMEPAGE_TITLE "安装 ${TITLE}"
!define MUI_WELCOMEPAGE_TEXT "${INTRO}$\r$\n$\r$\n内置 Node.js 运行环境。仅为当前用户安装。$\r$\n$\r$\n同一台电脑只需一个版本。若正在使用源码版，请先停止旧服务。"
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_FINISHPAGE_RUN "$INSTDIR\iBuddy.exe"
!define MUI_FINISHPAGE_RUN_TEXT "启动并打开设备与电脑设置"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Var CheckOnly
Function .onInit
  ${IfNot} ${RunningX64}
    Abort "需要 64 位 Windows。"
  ${EndIf}
  ${GetParameters} $0
  ${GetOptions} $0 "/CHECK=" $CheckOnly
  StrCmp $CheckOnly "1" done
  ReadRegStr $0 HKCU "${KEY}" "Role"
  StrCmp $0 "" done
  StrCmp $0 "${ROLE}" done
  MessageBox MB_OK "请先卸载另一版本的 iBuddy。" /SD IDOK
  Abort
  done:
FunctionEnd

Section "${TITLE} 和离线运行环境" Core
  SectionIn RO
  SetOutPath "$INSTDIR"
  IfFileExists "$INSTDIR\iBuddy.exe" 0 +2
  ExecWait '"$INSTDIR\iBuddy.exe" stop'
  Sleep 500
  File /r "..\.build\${ROLE}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  StrCmp $CheckOnly "1" done
  WriteRegStr HKCU "${KEY}" "DisplayName" "${TITLE}"
  WriteRegStr HKCU "${KEY}" "Role" "${ROLE}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\iBuddy.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  CreateDirectory "$SMPROGRAMS\iBuddy"
  CreateShortcut "$SMPROGRAMS\iBuddy\${TITLE}.lnk" "$INSTDIR\iBuddy.exe"
  CreateShortcut "$SMPROGRAMS\iBuddy\接入智能体.lnk" "$INSTDIR\iBuddy.exe" "hooks"
  CreateShortcut "$SMPROGRAMS\iBuddy\停止服务.lnk" "$INSTDIR\iBuddy.exe" "stop"
  CreateShortcut "$SMPROGRAMS\iBuddy\使用说明.lnk" "$INSTDIR\使用说明.txt"
  done:
SectionEnd

Section "桌面快捷方式" Desktop
  StrCmp $CheckOnly "1" done
  CreateShortcut "$DESKTOP\${TITLE}.lnk" "$INSTDIR\iBuddy.exe"
  done:
SectionEnd

Section /o "接入已安装的智能体" Hooks
  nsExec::ExecToLog '"$INSTDIR\node.exe" "$INSTDIR\integrations\setup.mjs" --existing --installer'
  Pop $0
  StrCmp $0 0 done
  MessageBox MB_OK "部分插件配置失败。请检查配置文件后从开始菜单重试。" /SD IDOK
  done:
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
!insertmacro MUI_DESCRIPTION_TEXT ${Core} "${INTRO}"
!insertmacro MUI_DESCRIPTION_TEXT ${Desktop} "从桌面打开设置。"
!insertmacro MUI_DESCRIPTION_TEXT ${Hooks} "为已检测到的客户端安装插件或合并 Hooks。原配置会备份。Codex 需审核新增项。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section Uninstall
  ${GetParameters} $0
  ${GetOptions} $0 "/CHECK=" $CheckOnly
  StrCmp $CheckOnly "1" files
  ExecWait '"$INSTDIR\iBuddy.exe" stop'
  Sleep 500
  nsExec::ExecToLog '"$INSTDIR\node.exe" "$INSTDIR\integrations\setup.mjs" --installer --remove'
  Pop $0
  Delete "$DESKTOP\${TITLE}.lnk"
  Delete "$SMPROGRAMS\iBuddy\${TITLE}.lnk"
  Delete "$SMPROGRAMS\iBuddy\接入智能体.lnk"
  Delete "$SMPROGRAMS\iBuddy\停止服务.lnk"
  Delete "$SMPROGRAMS\iBuddy\使用说明.lnk"
  RMDir "$SMPROGRAMS\iBuddy"
  DeleteRegKey HKCU "${KEY}"
  files:
  Delete "$INSTDIR\integrations\ibuddy.ts.installed"
  Delete "$INSTDIR\integrations\ibuddy.js.installed"
  !include "..\.build\remove-${ROLE}.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
