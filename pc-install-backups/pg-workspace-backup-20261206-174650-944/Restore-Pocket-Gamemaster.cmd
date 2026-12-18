@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Restore-Pocket-Gamemaster.ps1"
set "rc=%errorlevel%"
if not "%rc%"=="0" echo Restore did not complete. See the message above.
pause
exit /b %rc%
