@echo off
cd /d "%~dp0"
node desktop/server.mjs
if errorlevel 1 pause
