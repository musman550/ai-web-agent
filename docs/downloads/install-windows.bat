@echo off
REM AI Web Agent - one-click installer for Windows.
REM Downloads the extension to %USERPROFILE%\AI-Web-Agent, copies the path to the clipboard and opens chrome://extensions.
REM Chrome does not allow silent installs, so one click is left: Developer mode ON -> Load unpacked -> Ctrl+V -> Select Folder.
setlocal
set "DEST=%USERPROFILE%\AI-Web-Agent"
set "URL=https://musman550.github.io/ai-web-agent/downloads/ai-web-agent-extension.zip"
if defined ZIP_URL set "URL=%ZIP_URL%"
echo Downloading AI Web Agent ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $u='%URL%'; $d='%DEST%'; $z=Join-Path $env:TEMP 'ai-web-agent.zip'; $t=Join-Path $env:TEMP 'wa_extract'; Invoke-WebRequest -UseBasicParsing $u -OutFile $z; if (Test-Path $t) { Remove-Item $t -Recurse -Force }; Expand-Archive $z -DestinationPath $t -Force; New-Item -ItemType Directory -Force -Path $d | Out-Null; Copy-Item (Join-Path $t 'ai-web-agent\*') $d -Recurse -Force; Set-Clipboard -Value $d; Write-Host ('Installed to ' + $d + ' (path copied to clipboard)')"
if errorlevel 1 (
  echo.
  echo Download failed. Check your internet connection and try again.
  pause
  exit /b 1
)
start "" chrome "chrome://extensions" 2>nul || start "" msedge "edge://extensions" 2>nul
echo.
echo LAST STEP (10 seconds - Chrome requires it):
echo   1. Turn ON "Developer mode" (top right of chrome://extensions)
echo   2. Click "Load unpacked", press Ctrl+V in the folder box, then "Select Folder"
echo   3. Pin the extension, open Claude / ChatGPT / Gemini and click the icon - Auto Messenger
echo.
echo Updating later: run this file again, then press the reload arrow on the extension card.
pause
