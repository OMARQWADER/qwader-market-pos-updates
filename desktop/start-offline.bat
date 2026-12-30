@echo off
setlocal
cd /d "%~dp0.."
if not exist ".env" (
  echo Missing .env file. Copy .env.offline.example to .env and set DATABASE_URL first.
  pause
  exit /b 1
)
if not exist "dist\index.js" (
  echo Missing production build. Run npm install and npm run build on a supported machine first.
  pause
  exit /b 1
)
start "Grocery POS Server" /min cmd /c "set NODE_ENV=production&&set OFFLINE_MODE=true&&node dist\index.js"
timeout /t 3 /nobreak >nul
start "Grocery POS" http://127.0.0.1:3000/
endlocal
