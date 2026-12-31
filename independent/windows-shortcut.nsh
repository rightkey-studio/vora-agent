!include "Win\COM.nsh"

; Explorer can keep the previous taskbar image for index 0. Select the
; executable's icon group by resource ID, preserving the shortcut's AppUserModelID.
!macro customInstall
  ${If} ${FileExists} "$newStartMenuLink"
    System::Store "s"
    StrCpy $1 0
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ".r2"
    StrCmp $2 0 0 iconError
    ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1).r2'
    StrCmp $2 0 0 iconError
    ${IPersistFile::Load} $1 '("$newStartMenuLink",0).r2'
    StrCmp $2 0 0 iconError
    ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,0).r2'
    StrCmp $2 0 0 iconError
    StrCmp $3 "$appExe" 0 iconDone
    ${IShellLink::GetIconLocation} $0 '(.r3,${NSIS_MAX_STRLEN},.r4).r2'
    StrCmp $2 0 0 iconError
    StrCmp $3 "$appExe" 0 iconDone
    StrCmp $4 0 0 iconDone
    ${IShellLink::SetIconLocation} $0 '("$appExe",-1).r2'
    StrCmp $2 0 0 iconError
    ${IPersistFile::Save} $1 '("$newStartMenuLink",1).r2'
    StrCmp $2 0 iconDone
  iconError:
    DetailPrint "Vora Agent: cannot update the Start menu icon ($2)"
  iconDone:
    !insertmacro ComHlpr_SafeRelease $1
    !insertmacro ComHlpr_SafeRelease $0
    System::Store "l"
  ${EndIf}
!macroend
