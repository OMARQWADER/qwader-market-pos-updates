@echo off
setlocal EnableExtensions
cd /d "%~dp0.."
set /p SERVER_IP=اكتب عنوان IP لجهاز قاعدة البيانات (مثال 192.168.1.20): 
if "%SERVER_IP%"=="" ( echo لم يتم إدخال العنوان. & pause & exit /b 1 )
set /p DB_PASSWORD=اكتب كلمة مرور قاعدة البيانات التي أنشأها جهاز الخادم: 
if "%DB_PASSWORD%"=="" ( echo لم يتم إدخال كلمة المرور. & pause & exit /b 1 )
>database\config.env echo DB_MODE=shared-client
>>database\config.env echo DATABASE_URL=mysql://makhzani:%DB_PASSWORD%@%SERVER_IP%:3306/grocery_pos
>>database\config.env echo NODE_ENV=production
>>database\config.env echo OFFLINE_MODE=true
>>database\config.env echo VITE_OFFLINE_MODE=true
echo تم الحفظ. شغّل start-makhzani.bat في هذا الجهاز.
pause
endlocal
