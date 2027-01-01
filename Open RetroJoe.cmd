@echo off
title Open RetroJoe
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0RetroJoe-Desktop.ps1"
