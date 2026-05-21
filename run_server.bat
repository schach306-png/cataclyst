@echo off
title Coexist Wildlife Emergency Agent Server
echo ===================================================
echo   COEXIST WILDLIFE EMERGENCY VOICE AGENT DEVELOPER PORTAL
echo ===================================================
echo.
echo Searching for local server runtime...

:: Check for Python
where python >nul 2>nul
if %errorlevel% equ 0 (
    echo Python detected. Starting Python HTTP Server on port 8000...
    echo Browser opening at http://localhost:8000
    start http://localhost:8000
    python -m http.server 8000
    goto end
)

:: Check for Node / Npx
where npx >nul 2>nul
if %errorlevel% equ 0 (
    echo Node.js/npx detected. Starting server on port 8000...
    echo Browser opening at http://localhost:8000
    start http://localhost:8000
    npx serve -l 8000 .
    goto end
)

:: Fallback: Open index.html directly
echo.
echo WARNING: Python or Node.js not detected.
echo Opening index.html directly. Note: Chrome may require microphone permissions 
echo on every listen attempt when running from a local file (file://).
echo Installing Python or Node.js is recommended for the best experience.
echo.
pause
start index.html

:end
pause
