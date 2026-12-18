@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not exist "%~dp0Install-Update.bat" (
  echo Extract the full ZIP first. Keep both batch files together.
  pause
  exit /b 1
)
"%~dp0Install-Update.bat" restore
