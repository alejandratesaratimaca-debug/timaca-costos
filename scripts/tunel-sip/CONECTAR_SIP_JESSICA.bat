@echo off
title TIMACA - Tunel SIP en Vivo (Jessica)
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0conectar_tunel_sip.ps1" -OperatorName "Jessica Navarro" -SlotId "jessica"
pause
