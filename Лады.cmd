@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath 'node.exe' -ArgumentList 'server.mjs','--open' -WorkingDirectory (Get-Location).Path -WindowStyle Hidden"
