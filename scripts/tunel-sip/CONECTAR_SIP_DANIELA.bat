@echo off
title TIMACA - Tunel SIP en Vivo (Daniela)
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0conectar_tunel_sip.ps1" -OperatorName "Daniela Riveros" -SlotId "daniela"
pause
