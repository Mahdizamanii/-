@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

set "GRADLE_VERSION=8.9"
set "GRADLE_HOME=%USERPROFILE%\.gradle\finance-dist\gradle-%GRADLE_VERSION%"
set "GRADLE_EXE=%GRADLE_HOME%\bin\gradle.bat"

if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined ANDROID_SDK_ROOT set "ANDROID_SDK_ROOT=%ANDROID_HOME%"

echo ================================================
echo Personal Finance - Android APK build
echo ================================================
echo.

if not exist "%ANDROID_HOME%\platforms\android-35\android.jar" (
    echo Android SDK Platform 35 was not found.
    echo Install Android Studio, then open SDK Manager and install:
    echo   - Android SDK Platform 35
    echo   - Android SDK Build-Tools
    echo Then run this file again.
    echo.
    pause
    exit /b 1
)

if not exist "%GRADLE_EXE%" (
    echo Gradle %GRADLE_VERSION% is not cached. Downloading it now...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $root=Join-Path $env:USERPROFILE '.gradle\finance-dist'; New-Item -ItemType Directory -Force -Path $root | Out-Null; $zip=Join-Path $root 'gradle-%GRADLE_VERSION%-bin.zip'; Invoke-WebRequest -Uri 'https://services.gradle.org/distributions/gradle-%GRADLE_VERSION%-bin.zip' -OutFile $zip; Expand-Archive -LiteralPath $zip -DestinationPath $root -Force; Remove-Item -LiteralPath $zip -Force"
    if errorlevel 1 (
        echo Could not download Gradle. Check your internet connection and try again.
        pause
        exit /b 1
    )
)

call "%GRADLE_EXE%" --no-daemon :app:assembleDebug
if errorlevel 1 (
    echo.
    echo APK build failed. Review the Gradle error above.
    pause
    exit /b 1
)

echo.
echo APK created successfully:
echo app\build\outputs\apk\debug\app-debug.apk
pause
