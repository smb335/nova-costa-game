@echo off
rem Saves all changes to git. Sends them to GitHub too, if it is connected.
cd /d "%~dp0"
where git >nul 2>nul
if errorlevel 1 goto nogit
if not exist ".git" git init -b main
if errorlevel 1 goto fail
git config user.email >nul
if errorlevel 1 goto noname
git add -A
if errorlevel 1 goto fail
git diff --cached --quiet
if not errorlevel 1 goto nothing
if exist commit-message.txt goto withfile
git commit -m "Manual changes"
if errorlevel 1 goto fail
goto push
:withfile
git commit -F commit-message.txt
if errorlevel 1 goto fail
del commit-message.txt
goto push
:nothing
echo Nothing new to save.
:push
git remote get-url origin >nul 2>nul
if errorlevel 1 goto ok
git push -u origin main
if errorlevel 1 goto pushfail
:ok
echo.
echo SAVED. Last versions:
git --no-pager log --oneline -5
if not "%~1"=="nopause" pause
exit /b 0
:pushfail
echo.
echo Saved on this computer, but NOT sent to GitHub. See the text above.
if not "%~1"=="nopause" pause
exit /b 0
:nogit
echo Git is not installed. Get it from https://git-scm.com/download/win
goto stop
:noname
echo Git does not know your name yet. Run these two commands once:
echo   git config --global user.name "Your Name"
echo   git config --global user.email "you@example.com"
goto stop
:fail
echo.
echo NOT SAVED. See the text above.
:stop
pause
exit /b 1
