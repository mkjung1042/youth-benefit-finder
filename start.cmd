@echo off
chcp 65001 >nul
setlocal
title 청년혜택 찾기 - local server
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto :nonode
echo 이 창을 닫으면 서버가 꺼져요.
start "" http://localhost:3000
node server.js
pause
exit /b
:nonode
echo Node.js가 없어요. https://nodejs.org 에서 LTS 버전을 설치한 뒤 다시 실행하세요.
pause
exit /b 1
