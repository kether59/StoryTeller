@echo off
REM StoryTeller - demarrage rapide (Windows)
setlocal
cd /d "%~dp0app"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est requis ^(20 ou plus recent^).
  exit /b 1
)

for /f %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo Node.js 20+ est requis.
  exit /b 1
)

if not exist node_modules (
  echo Installation des dependances...
  call npm install || exit /b 1
)

if not exist web\dist\index.html (
  echo Compilation du front...
  call npm run build || exit /b 1
)

echo Verification du compte de l'atelier...
call npm run setup || exit /b 1

echo Demarrage - http://localhost:5175
call npm start
