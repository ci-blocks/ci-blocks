@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

rem ===========================================================================
rem  CI Blocks launcher (Windows)
rem  Run: start.bat [--port 5199] [--build] [--installer npm] [--check]
rem  This script only locates Node.js, then hands over to start.mjs
rem ===========================================================================

echo.
echo === CI Blocks ===
echo.

rem ---------- 1. locate node ----------
set "NODE_EXE="
where node >nul 2>&1
if not errorlevel 1 set "NODE_EXE=node"

if not defined NODE_EXE (
    for %%P in (
        "%ProgramFiles%\nodejs\node.exe"
        "%ProgramFiles(x86)%\nodejs\node.exe"
        "%LOCALAPPDATA%\Programs\nodejs\node.exe"
        "%APPDATA%\nvm\node.exe"
        "%USERPROFILE%\scoop\shims\node.exe"
    ) do (
        if not defined NODE_EXE if exist "%%~P" set "NODE_EXE=%%~P"
    )
)

if not defined NODE_EXE (
    echo [X] Node.js not found.
    echo     Please install Node.js 18 or newer: https://nodejs.org/
    echo     Then reopen this window and try again.
    pause
    exit /b 1
)

rem Keep this file pure ASCII: cmd.exe reads batch files in the OEM code page,
rem so any UTF-8 comment can corrupt parsing. User-facing text lives in start.mjs.
rem ---------- 2. check version ----------
set "NODE_VER="
set "VER_FILE=%TEMP%\cib-node-ver-%RANDOM%.txt"
"%NODE_EXE%" -p "process.versions.node" > "%VER_FILE%" 2>nul
if exist "%VER_FILE%" (
    set /p NODE_VER=<"%VER_FILE%"
    del "%VER_FILE%" >nul 2>&1
)
if not defined NODE_VER (
    echo [X] Node.js cannot run: %NODE_EXE%
    pause
    exit /b 1
)
for /f "tokens=1 delims=." %%M in ("%NODE_VER%") do set "NODE_MAJOR=%%M"
if %NODE_MAJOR% LSS 18 (
    echo [X] Node.js v%NODE_VER% is too old, version 18+ is required.
    echo     Please upgrade from https://nodejs.org/
    pause
    exit /b 1
)
echo [OK] Node.js v%NODE_VER%

rem ---------- 3. project check ----------
if not exist "package.json" (
    echo [X] package.json not found. Run this from the project root.
    pause
    exit /b 1
)

rem ---------- 4. hand over ----------
"%NODE_EXE%" "%~dp0start.mjs" %*
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [X] Failed with exit code %EXIT_CODE%. See messages above.
    pause
)

endlocal & exit /b %EXIT_CODE%
