@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0.."
set "PACKAGE_ROOT=%~dp0.."
set "DB_HOME=%PACKAGE_ROOT%\database\mariadb"
set "DATA_HOME=%PACKAGE_ROOT%\database\data"
set "DB_PORT=3306"
set "GROCERY_POS_CONFIG=%PACKAGE_ROOT%\database\config.env"
set "DB_MODE=local"
if exist "%GROCERY_POS_CONFIG%" for /f "tokens=1,* delims==" %%A in ('findstr /b "DB_MODE=" "%GROCERY_POS_CONFIG%"') do set "DB_MODE=%%B"

if /I "%DB_MODE%"=="shared-client" goto shared_client
if /I "%DB_MODE%"=="shared-server" goto shared_server

echo تشغيل قاعدة البيانات المحلية...
if not exist "%DATA_HOME%\mysql" (
  echo First setup: creating local database files...
  "%DB_HOME%\bin\mariadb-install-db.exe" --datadir="%DATA_HOME%" --password= --port=%DB_PORT%
  if errorlevel 1 ( echo Database initialization failed. & pause & exit /b 1 )
)
if not exist "%DATA_HOME%\mariadbd.pid" (
  start "Qwader Market Database" /min cmd /c ""%DB_HOME%\bin\mariadbd.exe" --datadir="%DATA_HOME%" --port=%DB_PORT% --bind-address=127.0.0.1 --console"
  timeout /t 4 /nobreak >nul
)
call :prepare_db 127.0.0.1 local
if errorlevel 1 exit /b 1
goto launch_app

:shared_server
echo تشغيل قاعدة البيانات المشتركة على الشبكة المحلية...
if not exist "%DATA_HOME%\mysql" (
  "%DB_HOME%\bin\mariadb-install-db.exe" --datadir="%DATA_HOME%" --password= --port=%DB_PORT%
  if errorlevel 1 ( echo Database initialization failed. & pause & exit /b 1 )
)
if not exist "%DATA_HOME%\mariadbd.pid" (
  start "Qwader Shared Database" /min cmd /c ""%DB_HOME%\bin\mariadbd.exe" --datadir="%DATA_HOME%" --port=%DB_PORT% --bind-address=0.0.0.0 --console"
  timeout /t 4 /nobreak >nul
)
call :prepare_db 127.0.0.1 shared
if errorlevel 1 exit /b 1
netsh advfirewall firewall add rule name="Makhzani MariaDB 3306" dir=in action=allow protocol=TCP localport=3306 >nul 2>&1
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /R /C:"IPv4 Address" /C:"Adresse IPv4"') do echo عنوان هذا الجهاز على الشبكة: %%A
 echo على أجهزة الكاشير الأخرى اختر shared-client واستخدم عنوان هذا الجهاز.
goto launch_app

:shared_client
echo الاتصال بقاعدة بيانات مشتركة...
if not exist "%GROCERY_POS_CONFIG%" ( echo Missing database\config.env. & pause & exit /b 1 )

goto launch_app

:prepare_db
"%DB_HOME%\bin\mariadb.exe" -uroot -h%1 -P%DB_PORT% -e "CREATE DATABASE IF NOT EXISTS grocery_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" >nul 2>&1
if errorlevel 1 ( echo تعذر الاتصال بقاعدة البيانات. أغلق أي MySQL/MariaDB آخر على المنفذ 3306 ثم أعد المحاولة. & pause & exit /b 1 )
if /I "%2"=="shared" (
  for /f "usebackq delims=" %%P in (`powershell.exe -NoProfile -Command "$b=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Fill($b); [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')"`) do set "MAKHZANI_DB_PASSWORD=%%P"
  if not defined MAKHZANI_DB_PASSWORD ( echo تعذر إنشاء كلمة مرور قاعدة البيانات الآمنة. & pause & exit /b 1 )
  "%DB_HOME%\bin\mariadb.exe" -uroot -h%1 -P%DB_PORT% -e "CREATE USER IF NOT EXISTS 'makhzani'@'%%' IDENTIFIED BY '%MAKHZANI_DB_PASSWORD%'; ALTER USER 'makhzani'@'%%' IDENTIFIED BY '%MAKHZANI_DB_PASSWORD%'; GRANT ALL PRIVILEGES ON grocery_pos.* TO 'makhzani'@'%%'; FLUSH PRIVILEGES;" >nul 2>&1
  if errorlevel 1 ( echo تعذر إعداد حساب قاعدة البيانات المشتركة. & pause & exit /b 1 )
  >"%GROCERY_POS_CONFIG%" echo DB_MODE=shared-server
  >>"%GROCERY_POS_CONFIG%" echo MAKHZANI_DB_PASSWORD=%MAKHZANI_DB_PASSWORD%
  >>"%GROCERY_POS_CONFIG%" echo NODE_ENV=production
  >>"%GROCERY_POS_CONFIG%" echo OFFLINE_MODE=true
)
if not exist "%PACKAGE_ROOT%\database\data\.schema-installed" (
  echo Installing application tables...
  for %%F in ("%PACKAGE_ROOT%\migrations\*.sql") do "%DB_HOME%\bin\mariadb.exe" -uroot -h%1 -P%DB_PORT% grocery_pos < "%%~fF"
  if errorlevel 1 ( echo Database table installation failed. & pause & exit /b 1 )
  echo ready>"%PACKAGE_ROOT%\database\data\.schema-installed"
)
exit /b 0

:launch_app
if not exist "%PACKAGE_ROOT%\app\Qwader Market POS.exe" ( echo Qwader Market POS.exe is missing. & pause & exit /b 1 )
start "Qwader Market POS" "%PACKAGE_ROOT%\app\Qwader Market POS.exe"
endlocal
exit /b 0
