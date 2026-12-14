@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" (
  "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" Sign.java play
) else (
  java Sign.java play
)
pause
