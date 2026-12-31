@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Blender - kurs
pushd "%~dp0" || (
  echo Nie mozna otworzyc folderu projektu.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo Brakuje package.json. Umiesc start.bat w pelnym folderze projektu.
  goto :error
)
if not exist "package-lock.json" (
  echo Brakuje package-lock.json. Skopiuj go razem z projektem.
  goto :error
)

call :find_node
if not errorlevel 1 goto :dependencies

where /q winget.exe
if errorlevel 1 (
  echo Brakuje Node.js z npm i narzedzia WinGet.
  goto :node_install_help
)
echo Instalowanie Node.js LTS z npm przez WinGet...
winget.exe install --id OpenJS.NodeJS.LTS --exact --source winget --no-upgrade
if errorlevel 1 goto :node_install_help
call :find_node
if errorlevel 1 goto :node_install_help

:dependencies
if exist "node_modules\vite\bin\vite.js" if exist "node_modules\.package-lock.json" goto :start
echo Instalowanie zaleznosci projektu z package-lock.json...
call npm.cmd ci --include=dev
if errorlevel 1 goto :error

:start
echo Uruchamianie kursu pod http://127.0.0.1:5173/
echo Zamknij to okno, aby zatrzymac serwer.
node.exe "node_modules\vite\bin\vite.js" --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 goto :error
popd
exit /b 0

:find_node
where /q node.exe && where /q npm.cmd && exit /b 0
rem Biezace okno moze jeszcze nie miec PATH zaktualizowanego przez instalator.
for %%D in ("%ProgramW6432%\nodejs" "%ProgramFiles%\nodejs") do (
  if exist "%%~D\node.exe" if exist "%%~D\npm.cmd" (
    set "PATH=%%~D;%PATH%"
    exit /b 0
  )
)
exit /b 1

:node_install_help
echo Zainstaluj Node.js LTS z npm z https://nodejs.org/en/download i uruchom start.bat ponownie.

:error
echo Nie udalo sie uruchomic kursu. Sprawdz komunikat powyzej.
pause
popd
exit /b 1
