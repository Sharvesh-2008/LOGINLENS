@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   LoginLens - starting services
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install Node.js 18+ and try again.
  pause
  exit /b 1
)

if not exist "backend\node_modules\" (
  echo [INFO] Installing backend dependencies...
  pushd backend
  call npm install
  if errorlevel 1 (
    echo [ERROR] Backend npm install failed.
    popd
    pause
    exit /b 1
  )
  popd
)

if not exist "frontend\node_modules\" (
  echo [INFO] Installing frontend dependencies...
  pushd frontend
  call npm install
  if errorlevel 1 (
    echo [ERROR] Frontend npm install failed.
    popd
    pause
    exit /b 1
  )
  popd
)

if not exist "backend\.env" (
  if exist "backend\.env.example" (
    echo [INFO] Creating backend .env from .env.example...
    copy /Y "backend\.env.example" "backend\.env" >nul
  ) else (
    echo [WARN] backend\.env.example not found; backend may fail without .env.
  )
)

if not exist "backend\dev.db" (
  echo [INFO] No backend\dev.db found. If this is first run, initialize the DB in a terminal:
  echo        cd backend ^&^& npx prisma generate ^&^& npx prisma db push ^&^& npm run seed
  echo.
)

echo [INFO] Starting backend (http://localhost:4000)...
start "LoginLens Backend" /D "%~dp0backend" cmd /k "npm run dev"

echo [INFO] Starting frontend (http://localhost:5173)...
start "LoginLens Frontend" /D "%~dp0frontend" cmd /k "npm run dev"

echo [INFO] Waiting for services to start...
timeout /t 6 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Backend:  http://localhost:4000
echo Frontend: http://localhost:5173
echo.
echo Close the opened terminal windows to stop the services.
echo.
pause
