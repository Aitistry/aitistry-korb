; Korb – Installationsprogramm für Windows (pro Benutzer, keine Administratorrechte nötig)
; Bauen: npm run dist  (packt die App und ruft makensis auf)
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APPNAME "Korb"
!define APPID "de.aitistry.korb"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!define PUBLISHER "Aitistry"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPID}"

Name "${APPNAME}"
OutFile "dist\Korb-Setup-${VERSION}.exe"
; Fester Ordner im Benutzerprofil (wie bei Teams, Discord, VS Code)
InstallDir "$LOCALAPPDATA\Programs\Korb"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Korb ${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow

!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Korb installieren"
!define MUI_WELCOMEPAGE_TEXT "Korb ist der gemeinsame Einkaufswagen für euren Haushalt.$\r$\n$\r$\nDie App wird für dein Windows-Konto installiert und bekommt einen Eintrag im Startmenü und auf dem Desktop.$\r$\n$\r$\nKlicke auf „Weiter“, um fortzufahren."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Korb.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Korb jetzt starten"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_GERMAN} "ProductName" "Korb"
VIAddVersionKey /LANG=${LANG_GERMAN} "FileDescription" "Korb – Installationsprogramm"
VIAddVersionKey /LANG=${LANG_GERMAN} "CompanyName" "${PUBLISHER}"
VIAddVersionKey /LANG=${LANG_GERMAN} "LegalCopyright" "${PUBLISHER}"
VIAddVersionKey /LANG=${LANG_GERMAN} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_GERMAN} "ProductVersion" "${VERSION}"

Section "Korb"
  ; Läuft Korb gerade? Dann zum Aktualisieren beenden
  nsExec::Exec 'taskkill /IM Korb.exe /F'
  Sleep 800
  SetOutPath "$INSTDIR"
  ; Alte Programmdateien entfernen (Einstellungen und Anmeldung liegen woanders und bleiben)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"

  CreateShortcut "$SMPROGRAMS\Korb.lnk" "$INSTDIR\Korb.exe" "" "$INSTDIR\Korb.exe" 0 SW_SHOWNORMAL "" "Korb – der gemeinsame Einkaufswagen"
  CreateShortcut "$DESKTOP\Korb.lnk" "$INSTDIR\Korb.exe" "" "$INSTDIR\Korb.exe" 0 SW_SHOWNORMAL "" "Korb – der gemeinsame Einkaufswagen"

  ; Eintrag unter Einstellungen → Apps (zum Deinstallieren)
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "Korb"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\Korb.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${PUBLISHER}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Deinstallieren.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Korb.exe /F'
  Sleep 800
  Delete "$SMPROGRAMS\Korb.lnk"
  Delete "$DESKTOP\Korb.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTKEY}"
SectionEnd
