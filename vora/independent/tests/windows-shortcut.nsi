; Exercise electron-builder's new and retained links without touching the user's Start menu.
Unicode true
RequestExecutionLevel user
SilentInstall silent
OutFile "probe.exe"
!include LogicLib.nsh
!include shortcut.nsh
!addplugindir /x86-unicode "${PLUGINS}"
!addincludedir "${TEMPLATES}\include"
!include installer.nsh
!define APP_DESCRIPTION "Vora shortcut test"

Var appExe
Var newStartMenuLink
Var oldStartMenuLink
Var oldMenuDirectory
Var keepShortcuts

Section
  StrCpy $appExe "$EXEDIR\probe.exe"
  StrCpy $newStartMenuLink "$EXEDIR\Vora.lnk"
  StrCpy $oldStartMenuLink "$newStartMenuLink"
  StrCpy $oldMenuDirectory ""
  StrCpy $keepShortcuts "true"
  ${If} ${FileExists} "$EXEDIR\fresh"
    StrCpy $keepShortcuts "false"
  ${EndIf}
  !insertmacro addStartMenuLink $keepShortcuts
  !insertmacro customInstall
SectionEnd
