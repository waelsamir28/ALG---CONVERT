Unicode true
RequestExecutionLevel user
SetCompressor /SOLID zlib
Name "ALG-CONVERT"
OutFile "..\artifacts\ALG-CONVERT-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\ALG-CONVERT"
ShowInstDetails show
ShowUninstDetails show
!define Version "2.3.3"
BrandingText "ALG-CONVERT ${Version}"
VIProductVersion "${Version}.0"
VIAddVersionKey "ProductName" "ALG-CONVERT"
VIAddVersionKey "FileDescription" "ALG-CONVERT Setup (x64)"
VIAddVersionKey "ProductVersion" "${Version}"
VIAddVersionKey "FileVersion" "${Version}"
VIAddVersionKey "CompanyName" "م/ وائل الجمال"
VIAddVersionKey "LegalCopyright" "© وائل الجمال"
!define MUI_UI_HEADERIMAGE "..\artifacts\installer-ui\FullWidthHeader.dll"
!define MUI_UI_HEADERIMAGE_RIGHT "..\artifacts\installer-ui\FullWidthHeader.dll"
!define MUI_HEADER_TRANSPARENT_TEXT
!include "MUI2.nsh"
!include "LogicLib.nsh"
!define MUI_ICON "App.ico"
!define MUI_UNICON "App.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "Header.bmp"
!define MUI_HEADERIMAGE_BITMAP_RTL "HeaderRTL.bmp"
!define MUI_HEADERIMAGE_BITMAP_STRETCH "FitControl"
!define MUI_HEADERIMAGE_UNBITMAP "Header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP_RTL "HeaderRTL.bmp"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_WELCOMEFINISHPAGE_BITMAP "Welcome.bmp"
!define MUI_FINISHPAGE_RUN "$INSTDIR\alg-convert.exe"
!define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\ALG-CONVERT"
!define Verb "Software\Classes\*\shell\ALG-CONVERT"

!define MUI_WELCOMEPAGE_TEXT "$(MUI_TEXT_WELCOME_INFO_TEXT)$\r$\n$\r$\n$(ALG_WELCOME_HINT)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "English"
LangString ALG_WELCOME_HINT ${LANG_ARABIC} "اسحب ملفًا من مستكشف الملفات مع الضغط على Ctrl لإظهار الدائرة."
LangString ALG_WELCOME_HINT ${LANG_ENGLISH} "Hold Ctrl while dragging a file in File Explorer to show the radial menu."

Section "ALG-CONVERT"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "..\artifacts\win-x64\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${UninstallKey}" "DisplayName" "ALG-CONVERT"
  WriteRegStr HKCU "${UninstallKey}" "DisplayVersion" "${Version}"
  WriteRegStr HKCU "${UninstallKey}" "Publisher" "م/ وائل الجمال"
  WriteRegStr HKCU "${UninstallKey}" "DisplayIcon" "$INSTDIR\alg-convert.exe"
  WriteRegStr HKCU "${UninstallKey}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\alg-convert.exe" "" "$INSTDIR\alg-convert.exe"
  WriteRegStr HKCU "${Verb}" "" "تحويل بواسطة ALG-CONVERT"
  WriteRegStr HKCU "${Verb}" "Icon" "$INSTDIR\alg-convert.exe,0"
  WriteRegStr HKCU "${Verb}" "MultiSelectModel" "Player"
  WriteRegStr HKCU "${Verb}\command" "" '"$INSTDIR\alg-convert.exe" --wheel "%1"'
  CreateShortcut "$SMPROGRAMS\ALG-CONVERT.lnk" "$INSTDIR\alg-convert.exe"
  CreateShortcut "$SENDTO\ALG-CONVERT.lnk" "$INSTDIR\alg-convert.exe"
  SetOutPath "$INSTDIR"
  ${If} ${FileExists} "$INSTDIR\AlgShell.msix"
    nsExec::ExecToLog `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Add-AppxPackage -Path (Join-Path (Get-Location) 'AlgShell.msix') -ExternalLocation (Get-Location).Path"`
    Pop $0
    ${If} $0 != 0
      DetailPrint "Using classic Explorer menu. MSIX registration code: $0"
    ${EndIf}
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, p 0, p 0)'
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ${If} ${FileExists} "$INSTDIR\AlgShell.msix"
    nsExec::ExecToLog `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-AppxPackage -Name ALG.Convert.Shell | Remove-AppxPackage"`
    Pop $0
  ${EndIf}
  DeleteRegKey HKCU "${UninstallKey}"
  DeleteRegKey HKCU "${Verb}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\alg-convert.exe"
  Delete "$SMPROGRAMS\ALG-CONVERT.lnk"
  Delete "$SENDTO\ALG-CONVERT.lnk"
  !include "..\artifacts\uninstall.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x8000000, i 0, p 0, p 0)'
SectionEnd