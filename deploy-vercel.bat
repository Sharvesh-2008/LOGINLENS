@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo   LoginLens - Vercel deployment helper
echo ==========================================
echo.
echo This will deploy:
echo   - backend  (Vercel serverless, demo SQLite in /tmp)
echo   - frontend (Vercel static Vite app)
echo.
echo NOTE: Backend writes reset on cold starts/redeploys.
echo       For persistent production, use Docker/Render/Railway.
echo.

where vercel >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Vercel CLI not found. Install with: npm i -g vercel
  pause
  exit /b 1
)

echo [STEP 1] Login to Vercel (browser will open if needed)...
call vercel whoami >nul 2>nul
if errorlevel 1 (
  call vercel login
  if errorlevel 1 (
    echo [ERROR] Vercel login failed.
    pause
    exit /b 1
  )
)

echo.
echo [STEP 2] Deploying backend...
cd /d "%~dp0backend"
call vercel --prod --yes
if errorlevel 1 (
  echo [ERROR] Backend deploy failed.
  pause
  exit /b 1
)

echo.
echo [STEP 3] Deploying frontend...
echo If the frontend cannot reach the API, set VITE_API_URL in Vercel:
echo   VITE_API_URL=https://^<your-backend-vercel-domain^>/api
echo then redeploy frontend.
cd /d "%~dp0frontend"
call vercel --prod --yes
if errorlevel 1 (
  echo [ERROR] Frontend deploy failed.
  pause
  exit /b 1
)

echo.
echo Done. If API calls fail, set VITE_API_URL on the frontend Vercel project
echo to your backend URL (ending with /api) and redeploy the frontend.
echo.
pause
