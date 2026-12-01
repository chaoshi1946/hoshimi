@echo off
cd /d "%~dp0"
title Hoshimi Development Server

set "NODE_EXE="
if exist "runtime\node.exe" set "NODE_EXE=runtime\node.exe"
if not defined NODE_EXE (
  where node >nul 2>nul
  if not errorlevel 1 set "NODE_EXE=node"
)

if not defined NODE_EXE (
  echo.
  echo Node.js 20+ was not found.
  echo Install Node.js, or put runtime\node.exe back into this folder.
  echo.
  pause
  exit /b 1
)

if "%~1"=="" (
  "%NODE_EXE%" server.js --no-open
) else (
  "%NODE_EXE%" server.js --no-open --port=%~1
)
