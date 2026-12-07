@echo off
title TIMACA - Tunel SIP en Vivo (Alejandra)
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0conectar_tunel_sip.ps1" -OperatorName "Alejandra Tesara" -SlotId "alejandra"
pause
