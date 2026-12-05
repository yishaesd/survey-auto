@echo off
REM 启动一个带调试端口的 Chrome（独立 profile，第一次要在这个窗口里登录问卷平台）
REM 用法：start-browser.cmd [端口] [profile目录]

set PORT=%1
if "%PORT%"=="" set PORT=9222

set PROFILE=%2
if "%PROFILE%"=="" set PROFILE=%USERPROFILE%\survey-profile

set CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

echo 端口: %PORT%
echo 配置目录: %PROFILE%
echo 浏览器: %CHROME%
echo.

start "" %CHROME% --remote-debugging-port=%PORT% --user-data-dir="%PROFILE%" --no-first-run --no-default-browser-check

timeout /t 3 >nul
echo 验证：http://127.0.0.1:%PORT%/json/version
