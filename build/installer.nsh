!ifndef APP_GUID
  !define APP_GUID "com.vrigo.app"
!endif
!ifndef VERSION
  !define VERSION "1.0.0"
!endif

!macro customInit
  SetRegView 64

  ; 1. Check registry for previous installation (64-bit HKLM, then HKCU, then app keys)
  ReadRegStr $R0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "DisplayVersion"
  ${If} $R0 == ""
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "DisplayVersion"
  ${EndIf}
  ${If} $R0 == ""
    ReadRegStr $R0 HKLM "Software\Vrigo" "Version"
  ${EndIf}
  ${If} $R0 == ""
    ReadRegStr $R0 HKCU "Software\Vrigo" "Version"
  ${EndIf}

  ; Check 32-bit registry if still not found
  ${If} $R0 == ""
    SetRegView 32
    ReadRegStr $R0 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "DisplayVersion"
    ${If} $R0 == ""
      ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "DisplayVersion"
    ${EndIf}
    SetRegView 64
  ${EndIf}

  ; 2. If existing installation is detected, trigger Update Flow
  ${If} $R0 != ""
    ; Retrieve existing installation directory to avoid duplicate side-by-side installations
    ReadRegStr $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "InstallLocation"
    ${If} $R1 == ""
      ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_GUID}" "InstallLocation"
    ${EndIf}
    ${If} $R1 == ""
      ReadRegStr $R1 HKLM "Software\Vrigo" "InstallLocation"
    ${EndIf}
    ${If} $R1 != ""
      StrCpy $INSTDIR $R1
    ${EndIf}

    ; Display update notification to user
    MessageBox MB_ICONINFORMATION|MB_OKCANCEL \
      "Vrigo'nun kurulu bir sürümü tespit edildi: v$R0$\r$\nYeni Kurulacak Sürüm: v${VERSION}$\r$\n$\r$\nMevcut kitaplarınız, kapaklarınız, karakterleriniz, ilişkileriniz ve ayarlarınız %100 korunarak güncelleme yapılacaktır.$\r$\n$\r$\nGüncellemeye devam etmek için 'Tamam' butonuna tıklayın." \
      IDOK proceedWithUpdate
    Abort

    proceedWithUpdate:
  ${EndIf}
!macroend

!macro customInstall
  SetRegView 64
  ; Save installation location and version for future update detection
  WriteRegStr HKLM "Software\Vrigo" "Version" "${VERSION}"
  WriteRegStr HKLM "Software\Vrigo" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Vrigo" "Version" "${VERSION}"
  WriteRegStr HKCU "Software\Vrigo" "InstallLocation" "$INSTDIR"
!macroend

!macro customUnInstall
  ; Data preservation guarantee:
  ; AppData (%APPDATA%\Vrigo) and User Documents (%USERPROFILE%\Documents\VRIGO)
  ; are intentionally NOT removed during uninstall/reinstall.
!macroend
