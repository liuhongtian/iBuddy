@echo off
cd /d "%~dp0"
node -e "if(+process.versions.node.split('.')[0]<24)process.exit(1)"
if errorlevel 1 (
  echo Please install Node.js 24 or newer.
  pause
  exit /b 1
)
echo iBuddy peer - http://127.0.0.1:17321/network
node desktop/server.mjs --peer-only
pause
