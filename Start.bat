@echo off
title AkI Minecraft Launcher
cd /d "%~dp0"
.\runtime\node.exe index.js
if %errorlevel% neq 0 pause
