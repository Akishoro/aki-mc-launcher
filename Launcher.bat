@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js was not found in PATH.
    echo Install it from https://nodejs.org/ and run this file again.
    pause
    exit /b 1
)

node index.js %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo Launcher exited with code %EXIT_CODE%.
    pause
)

endlocal & exit /b %EXIT_CODE%
