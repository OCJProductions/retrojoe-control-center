@echo off
title Set up RetroJoe
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0RetroJoe-Desktop.ps1" -Configure
