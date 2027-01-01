@echo off
title Stop RetroJoe
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0RetroJoe-Desktop.ps1" -Stop
