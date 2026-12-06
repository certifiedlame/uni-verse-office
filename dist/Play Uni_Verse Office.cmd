@echo off
rem Opens the office in its own app window (Edge, or Chrome as a fallback).
rem Walking out of the front door closes the window again.
set "GAME=%~dp0Uni_Verse_Office.html"
set "URL=file:///%GAME:\=/%"
set "PROFILE=%TEMP%\UniVerseOffice"
start "" msedge --app="%URL%" --start-fullscreen --user-data-dir="%PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required 2>nul && exit /b
start "" chrome --app="%URL%" --start-fullscreen --user-data-dir="%PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required 2>nul && exit /b
start "" "%GAME%"
