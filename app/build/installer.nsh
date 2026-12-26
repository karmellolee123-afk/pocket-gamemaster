; One-click reinstall (0.3.43): double-click the Setup .exe and it just reinstalls.
; Closes a running Pocket Gamemaster first, so there is no "close the app" prompt,
; then installs over the existing copy. Character saves live in Documents and are never touched.
!macro customInit
  nsExec::Exec 'taskkill /F /T /IM "Pocket Gamemaster.exe"'
  Sleep 1500
!macroend
