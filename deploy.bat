@echo off
rem Saves all changes to git, then puts the game online.
cd /d "%~dp0"
call save.bat nopause
if errorlevel 1 exit /b 1
call firebase deploy --only hosting
echo.
echo If you see "Deploy complete!" above, the new version is online.
pause
