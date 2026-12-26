@echo off
rem Updates ErAi Studio. Keeps .env.local, the database, projects and music.
cd /d "%~dp0"
if not exist package.json (echo Put update.bat into the ErAi Studio folder & pause & exit /b 1)
if exist prisma\erai.db copy /y prisma\erai.db prisma\backup.db >nul
rem One block on purpose: this file is replaced while it runs.
(
  curl -fL -o update.zip https://github.com/kushenovanazerket-netizen/nazerke/archive/refs/heads/claude/project-thread-5b9lk5.zip && tar -xf update.zip --strip-components=1 && del update.zip && call npm install && call npm run dev
  pause
  exit /b
)
