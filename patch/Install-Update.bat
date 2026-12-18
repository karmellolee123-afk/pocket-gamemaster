@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "BASE=%~dp0"
set "ACTION=UPDATE"
if /i "%~1"=="restore" set "ACTION=RESTORE"
setlocal EnableDelayedExpansion
set "SYS=!SystemRoot!\System32"
set "SCRATCH="
set "LOCK="
set "BACKUP="
set "ERRORLEVEL="
set "RANDOM="
set "COUNT=33"
echo.
echo    POCKET GAMEMASTER    0.3.34    /    !ACTION!
echo    Magic, Feats and Character Management
echo.
call :Run
set "RESULT=!errorlevel!"
call :Clean
if not "!RESULT!"=="0" echo Operation stopped. Read the message above before retrying.
echo.
pause
exit /b !RESULT!

:Run
if not defined LOCALAPPDATA goto NoSystem
if not defined TEMP goto NoSystem
for %%T in (certutil.exe fc.exe findstr.exe tasklist.exe) do if not exist "!SYS!\%%T" goto NoSystem
if /i "!ACTION!"=="UPDATE" if not exist "!BASE!payload\package.json" goto Extract
set "ID=!RANDOM!-!RANDOM!-!RANDOM!"
set "TMPDIR=!TEMP!\PGM-check-!ID!"
md "!TMPDIR!" 2>nul
if errorlevel 1 goto NoScratch
set "SCRATCH=!TMPDIR!"
call :Closed
if errorlevel 1 exit /b 1
call :Locate
if errorlevel 1 exit /b 1
echo Installation: !APP!
call :CheckLayout
if errorlevel 1 exit /b 1
call :Table
set "ORIGIN=!APP!"
set "SOURCE=!BASE!payload"
if /i "!ACTION!"=="RESTORE" (
  call :ReadBackup
  if errorlevel 1 exit /b 1
)
call :Identify
if errorlevel 1 exit /b 1
echo Checking files against the release hashes. Please wait...
set /a CHANGES=0 >nul
for /l %%N in (1,1,!COUNT!) do (
  call :Preflight %%N
  if errorlevel 1 exit /b 1
)
if "!CHANGES!"=="0" (
  echo Verified. This installation already matches the requested version.
  exit /b 0
)
if /i "!ACTION!"=="UPDATE" (
  echo Matched !VERSION!. Ready to update !CHANGES! files to 0.3.34.
) else (
  echo Ready to restore !CHANGES! files from !VERSION!.
  echo Do not restore files flagged by your security software.
)
echo.
echo Back up characters and campaign data separately before continuing.
echo Keep Pocket and Foundry closed until this window reports completion.
echo This tool backs up application files only.
set "ANSWER="
set /p "ANSWER=Type !ACTION! and press Enter to continue: "
if /i not "!ANSWER!"=="!ACTION!" (
  echo Cancelled. No application files changed.
  exit /b 0
)
call :Closed
if errorlevel 1 exit /b 1
md "!APP!\PGM-Update-Work" 2>nul
if errorlevel 1 goto CannotLock
set "LOCK=!APP!\PGM-Update-Work"
set "DEST=!LOCALAPPDATA!\PocketGamemaster-PatchBackups\PGM-!ACTION!-!VERSION!-!ID!"
md "!DEST!" 2>nul
if errorlevel 1 goto BackupError
set "BACKUP=!DEST!"
echo Preparing and verifying backup and replacement files...
for %%D in (main foundry-module\pocket-gamemaster\scripts renderer\data\srd renderer\js) do (
  md "!BACKUP!\original\%%D"
  if errorlevel 1 goto BackupError
  md "!LOCK!\%%D"
  if errorlevel 1 goto BackupError
)
for /l %%N in (1,1,!COUNT!) do (
  call :Prepare %%N
  if errorlevel 1 goto PreparationError
)
> "!BACKUP!\installed-path.txt" echo(!APP!
if errorlevel 1 goto BackupError
if not exist "!BACKUP!\installed-path.txt" goto BackupError
echo Verified application backup:
echo !BACKUP!
call :Closed
if errorlevel 1 exit /b 1
echo Applying changes...
set "LAST=0"
for /l %%N in (1,1,!COUNT!) do (
  if /i not "!BEFORE%%N!"=="!AFTER%%N!" (
    call :Commit %%N
    if errorlevel 1 goto CommitError
  )
)
echo Verifying the complete result...
for /l %%N in (1,1,!COUNT!) do (
  set "FILE=!APP!\!REL%%N!"
  set "EXPECTED=!AFTER%%N!"
  call :Verify
  if errorlevel 1 goto CommitError
)
echo.
if /i "!ACTION!"=="UPDATE" (
  echo SUCCESS - Pocket Gamemaster 0.3.34 installed and verified.
  echo Foundry host only: keep Link 1.8.8 if already installed.
) else (
  echo SUCCESS - Application files restored to !VERSION! and verified.
  echo Character saves and the Foundry server module were not changed.
)
echo Backup: !BACKUP!
exit /b 0

:Locate
set "APP="
set "MULTIPLE="
for %%P in ("!LOCALAPPDATA!\Programs" "!ProgramFiles!" "!ProgramFiles(x86)!" "!ProgramW6432!") do (
  for %%G in ("Pocket Gamemaster" "Pocket-Gamemaster" "PocketGamemaster") do (
    if not "%%~P"=="" (
      set "CANDIDATE=%%~P\%%~G\resources\app"
      call :Consider
    )
  )
)
if defined APP if not defined MULTIPLE exit /b 0
if defined MULTIPLE echo More than one installation found. Select the one to change.
echo Right-click your Pocket shortcut and choose Open file location.
echo Copy the address of the folder containing Pocket Gamemaster.exe.
set "APP="
set "CHOSEN="
set /p "CHOSEN=Paste the installation folder or resources\app folder: "
if not defined CHOSEN goto NoApp
set "CHOSEN=!CHOSEN:"=!"
if not "!CHOSEN:~1,2!"==":\" goto NoApp
if "!CHOSEN:~-1!"=="\" set "CHOSEN=!CHOSEN:~0,-1!"
if /i "!CHOSEN:~-14!"=="\resources\app" (
  set "CANDIDATE=!CHOSEN!"
) else (
  set "CANDIDATE=!CHOSEN!\resources\app"
)
call :Consider
if not defined APP goto NoApp
exit /b 0

:Consider
if not exist "!CANDIDATE!\main\main.js" exit /b 0
if not exist "!CANDIDATE!\package.json" exit /b 0
if not exist "!CANDIDATE!\..\..\Pocket Gamemaster.exe" exit /b 0
if defined APP if /i not "!APP!"=="!CANDIDATE!" set "MULTIPLE=1"
set "APP=!CANDIDATE!"
exit /b 0

:CheckLayout
for %%D in (. .. ..\.. main renderer renderer\data renderer\data\srd renderer\js foundry-module foundry-module\pocket-gamemaster foundry-module\pocket-gamemaster\scripts) do (
  set "FILE=!APP!\%%D"
  call :Ordinary
  if errorlevel 1 exit /b 1
)
set "FILE=!APP!\main\main.js"
set "EXPECTED=3743a289f9f52d65d9790d4e423e5a6cdf13cfeae7f7f159f7798adc8edeab0f"
call :Verify
if errorlevel 1 exit /b 1
exit /b 0

:Ordinary
set "ATTR="
for %%Z in ("!FILE!") do set "ATTR=%%~aZ"
if not defined ATTR goto PathError
if /i not "!ATTR:l=!"=="!ATTR!" goto PathError
exit /b 0

:ReadBackup
set "SAVED="
set /p "SAVED=Paste the verified application backup folder printed by this updater: "
if not defined SAVED goto InvalidBackup
set "SAVED=!SAVED:"=!"
if not "!SAVED:~1,2!"==":\" goto InvalidBackup
if not exist "!SAVED!\installed-path.txt" goto InvalidBackup
> "!SCRATCH!\installed-path.txt" echo(!APP!
if errorlevel 1 goto InvalidBackup
"!SYS!\fc.exe" /b "!SCRATCH!\installed-path.txt" "!SAVED!\installed-path.txt" >nul
if errorlevel 1 goto InvalidBackup
set "ORIGIN=!SAVED!\original"
set "SOURCE=!ORIGIN!"
exit /b 0

:Closed
"!SYS!\tasklist.exe" /fo csv /nh /fi "IMAGENAME eq Pocket Gamemaster.exe" >"!SCRATCH!\tasks.txt"
if errorlevel 1 goto TaskError
"!SYS!\findstr.exe" /i /l /c:"Pocket Gamemaster.exe" "!SCRATCH!\tasks.txt" >nul
if errorlevel 2 goto TaskError
if not errorlevel 1 goto Running
exit /b 0

:Hash
call :Ordinary
if errorlevel 1 exit /b 1
set "DIGEST="
"!SYS!\certutil.exe" -hashfile "!FILE!" SHA256 >"!SCRATCH!\hash.txt"
if errorlevel 1 goto HashError
for /f "usebackq skip=1 delims=" %%H in ("!SCRATCH!\hash.txt") do if not defined DIGEST set "DIGEST=%%H"
if not defined DIGEST goto HashError
set "DIGEST=!DIGEST: =!"
if "!DIGEST:~63,1!"=="" goto HashError
if not "!DIGEST:~64!"=="" goto HashError
exit /b 0

:Verify
call :Hash
if errorlevel 1 exit /b 1
if /i not "!DIGEST!"=="!EXPECTED!" goto Mismatch
exit /b 0

:Preflight
set "REL=!REL%1!"
set "BEFORE%1=!OLD%1!"
set "AFTER%1=!NEW%1!"
if /i "!ACTION!"=="RESTORE" (
  set "BEFORE%1=!NEW%1!"
  set "AFTER%1=!OLD%1!"
)
set "FILE=!APP!\!REL!"
call :Hash
if errorlevel 1 exit /b 1
if /i "!ACTION!"=="RESTORE" if /i "!DIGEST!"=="!AFTER%1!" set "BEFORE%1=!AFTER%1!"
if /i not "!DIGEST!"=="!BEFORE%1!" goto Mismatch
set "FILE=!SOURCE!\!REL!"
set "EXPECTED=!AFTER%1!"
call :Verify
if errorlevel 1 exit /b 1
if /i not "!BEFORE%1!"=="!AFTER%1!" set /a CHANGES+=1 >nul
exit /b 0

:Prepare
set "REL=!REL%1!"
set "FILE=!BACKUP!\original\!REL!"
copy /b /y "!APP!\!REL!" "!FILE!" >nul
if errorlevel 1 exit /b 1
set "EXPECTED=!BEFORE%1!"
call :Verify
if errorlevel 1 exit /b 1
if /i "!BEFORE%1!"=="!AFTER%1!" exit /b 0
set "FILE=!LOCK!\!REL!"
copy /b /y "!SOURCE!\!REL!" "!FILE!" >nul
if errorlevel 1 exit /b 1
set "EXPECTED=!AFTER%1!"
call :Verify
if errorlevel 1 exit /b 1
exit /b 0

:Commit
set "REL=!REL%1!"
set "FILE=!APP!\!REL!"
set "EXPECTED=!BEFORE%1!"
call :Verify
if errorlevel 1 exit /b 1
set "FILE=!LOCK!\!REL!"
set "EXPECTED=!AFTER%1!"
call :Verify
if errorlevel 1 exit /b 1
move /y "!FILE!" "!APP!\!REL!" >nul
if errorlevel 1 exit /b 1
set "LAST=%1"
exit /b 0

:CommitError
echo ERROR - Could not finish at !FILE!
echo Checking changes and attempting to restore the previous application files...
set "INCOMPLETE="
for /l %%N in (!LAST!,-1,1) do (
  if /i not "!BEFORE%%N!"=="!AFTER%%N!" (
    call :Undo %%N
    if errorlevel 1 set "INCOMPLETE=1"
  )
)
for /l %%N in (1,1,!COUNT!) do (
  set "FILE=!APP!\!REL%%N!"
  set "EXPECTED=!BEFORE%%N!"
  call :Verify
  if errorlevel 1 set "INCOMPLETE=1"
)
if defined INCOMPLETE (
  echo WARNING - Recovery could not be verified. Leave Pocket closed.
  echo Keep the backup and check Windows Security for any alerts.
) else (
  echo The original application files are back in place and verified.
)
echo Backup: !BACKUP!
exit /b 1

:Undo
set "REL=!REL%1!"
set "FILE=!APP!\!REL!"
call :Hash
if errorlevel 1 exit /b 1
if /i "!DIGEST!"=="!BEFORE%1!" exit /b 0
if /i not "!DIGEST!"=="!AFTER%1!" goto Mismatch
set "FILE=!LOCK!\!REL!"
copy /b /y "!BACKUP!\original\!REL!" "!FILE!" >nul
if errorlevel 1 exit /b 1
set "EXPECTED=!BEFORE%1!"
call :Verify
if errorlevel 1 exit /b 1
move /y "!FILE!" "!APP!\!REL!" >nul
if errorlevel 1 exit /b 1
exit /b 0

:Clean
if defined LOCK (
  for /l %%N in (1,1,!COUNT!) do if exist "!LOCK!\!REL%%N!" del /q "!LOCK!\!REL%%N!" >nul 2>nul
  for %%D in (main foundry-module\pocket-gamemaster\scripts foundry-module\pocket-gamemaster foundry-module renderer\data\srd renderer\data renderer\js renderer) do rd "!LOCK!\%%D" 2>nul
  rd "!LOCK!" 2>nul
  if exist "!LOCK!\" echo Could not remove temporary work folder !LOCK!
)
if defined SCRATCH (
  for %%F in (tasks.txt hash.txt installed-path.txt) do if exist "!SCRATCH!\%%F" del /q "!SCRATCH!\%%F" >nul 2>nul
  rd "!SCRATCH!" 2>nul
)
exit /b 0

:NoSystem
echo Windows tools or profile folders are unavailable. Leave security settings in place.
exit /b 1
:Extract
echo Use Extract All on the complete ZIP first. Launch Install-Update.bat in the extracted folder.
exit /b 1
:NoScratch
echo Unable to create a temporary check folder. Check free space and permissions.
exit /b 1
:NoApp
echo Could not find a complete Pocket installation. Use the folder containing Pocket Gamemaster.exe.
exit /b 1
:PathError
echo Missing file or unsupported link: !FILE!
echo Check the extracted ZIP, installation and Windows Security Protection History.
exit /b 1
:TaskError
echo Could not check whether Pocket is closed. No installation attempted.
exit /b 1
:Running
echo Close Pocket Gamemaster completely, including background processes, then retry.
exit /b 1
:HashError
echo Could not read a SHA-256 hash for !FILE!
echo Check Windows Security and file permissions. Do not force an update.
exit /b 1
:Mismatch
echo Unexpected file contents: !FILE!
echo This tool only updates recognized release files. Do not overwrite a modified installation.
exit /b 1
:Unknown
echo Unrecognized Pocket version. This patch needs 0.3.23 through 0.3.32+nav.1.
echo If the app is already 0.3.34 the installer will verify it and stop.
exit /b 1
:InvalidBackup
echo Use the original backup folder made for this installation by the 0.3.34 updater.
exit /b 1
:CannotLock
echo Cannot create the app's PGM-Update-Work folder. Check write permissions.
echo If a previous update was interrupted, leave Pocket closed and keep the backup.
echo Do not start two updates at once.
exit /b 1
:BackupError
echo Cannot prepare the backup. Check disk space and permissions. Application files unchanged.
exit /b 1
:PreparationError
echo Stopped while preparing !REL!. Application files unchanged.
echo Check available space, permissions and Windows Security.
exit /b 1

:Identify
set "FILE=!ORIGIN!\package.json"
call :Hash
if errorlevel 1 exit /b 1
if /i "!DIGEST!"=="49b8fe31ed35633dfe22c0c16ed85256118620e11270a300a3cec4eb01ad2964" goto V23
if /i "!DIGEST!"=="283b05f7e41ec51897aabbaceeafac080b9a331b8293d26e485b55bc808425d2" goto V24
if /i "!DIGEST!"=="826c45e6a345db6e87e0dc74b76f0b231be40f96a99ff27757e9b4a3e8c9c3b0" goto V25
if /i "!DIGEST!"=="bd864ca4a2c31ec5cfadc810d1fec32b883e91730296d7a9dcd0d96dd6ce5bfd" goto V26
if /i "!DIGEST!"=="a47215a5875091d97c9a3e6232f396f52ec9af5fa193ffa6f7bb3ac94d9d8751" goto V27
if /i "!DIGEST!"=="61cd6ca3d4f40e82755964f143c70b697f9e44c78ed53b15c3bffc3944f99976" goto V28
if /i "!DIGEST!"=="e5b09718727b46f1c9fa48e9a9694fb9b787d0d8a4889137e07533bd66021118" goto V29
if /i "!DIGEST!"=="6c337edd627c5f969303d0a2486c2242a9c3e61d880656faa4b3cf6f0b569e0f" goto V30
if /i "!DIGEST!"=="dadec4d6de2a194c873ef5b82eec42d51bba8c72666c80243a30d122557c1437" goto V31
if /i "!DIGEST!"=="31f705c24094d9ecbb98efd47a0c5cf105778d352142287c882ad2e91bd26504" goto V32
if /i "!DIGEST!"=="96baced9d765b60696b82b7da547c390d226ebb35982271508550cbf3b096804" goto V32_nav1
if /i "!DIGEST!"=="824c5374fe107f1fcebb4af95c71209766a3f3b49755215a47afcc70db9d9609" goto V33
if /i "!DIGEST!"=="49ac0998ffcc1288753b0bfabea41a5fdf6bffe9979cebbf38dac03c318f0f46" goto V34
goto Unknown

:V23
set "VERSION=0.3.23"
set "OLD1=951b44aab0b77ce6e7eeccc8856e828a2ff091003ff9dc4c7dd25816f0a370df"
set "OLD2=1d298e71c6e3edc7bd918b2f695150f9ce911876f00d406ba89fda930ce13a76"
set "OLD3=227d6babaa001085451316b9d398593a69a48814529c1c24c7ebfee88f13b182"
set "OLD4=b7b056127e1b085c8f5017138fa7001a03195285e6e5c1f99cf17718ccf4f440"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=432589786a19e4e24f2dbf1b8239644cffce8123d89f5e9f52d0fa5a9209bca3"
set "OLD7=63a685927b8033f9d779fdeb95c8b57d11af7f4929512851cb7ce9ecdd7a73be"
set "OLD8=3558f192e49d8a5e76509d669eaa88985b9ff100c8b4cdd8dddf6a72f7dc3f08"
set "OLD9=0e33d947d4d2da4033b30c414289058547260fac96e7c374f03d203481edbaa7"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD12=a4b01e9fdd56e2293f9bc5431710815cc7c6cb7f4aa1a6f342a9926039693c90"
set "OLD13=2caabddbd2313bd058d9cc2c45ea1467d4e2c96cf8902fededa0277b104b66c1"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD15=87062c57c9eda44cfa6fe2088f364082c96425a1db5f70ffdb4d4b8f20282c4d"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD17=8bc3f71e2116ff81ac5794fd55e8c7dc837315e98d5fcf4ed1b14d24cbe7aaa6"
set "OLD18=71f85cfe5576a9ae0861bfa35730c668168192a4e584351c27cd40e17be82944"
set "OLD19=a0af208e56148d101feb339a1296f53fab3a585353160ab147a88b5e20da7d6a"
set "OLD20=203b236411b67b54d0899a1dd1fe054d6395f2c0cf675b4697132bc78dbe9877"
set "OLD21=ff9f7f1043adf88c27d8864b786bcb120571d4c129bc0acda824b8a05b47ad4e"
set "OLD22=d00e564fe6ad9d0e0410132892dc91117727d336edf689dcbfaaab70867e0685"
set "OLD23=acc6502b48a5ca8b95c9e1d48aabae616a6c53efe4b276ba6220909011f73188"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD25=bcf9aa64009bdcc7facbf454116d879b573b30a380de2f2ade8fdc727543ceeb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=1e514c12da9a04d00b18c427a04e89ca4d5edd792e0140b3301112b645af6991"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=a47a1787fff874c878f2f6f0f790bf2da8dd3cd8653ff0702e67d1389a4369f7"
set "OLD31=5f723e271a0fcc8d3c90440d5438b8fa8b1e44dc6c06475a251140f656003ad9"
set "OLD32=daab2d09308158478336205bbab711231462bf3d8cdd85a3ea0aaae0b5ce0811"
set "OLD33=49b8fe31ed35633dfe22c0c16ed85256118620e11270a300a3cec4eb01ad2964"
exit /b 0

:V24
set "VERSION=0.3.24"
set "OLD1=07bee7eebd34ae2e45b04bdd946c081fde17836a51067267c62e1e180b9c8b54"
set "OLD2=a74b6b77375887b9a9d2c956b729fcc2867de57973f5f044e64034eff6d628c8"
set "OLD3=07bee7eebd34ae2e45b04bdd946c081fde17836a51067267c62e1e180b9c8b54"
set "OLD4=efc2a97311e336790995ea5c887d1d52edbe0c5dcfd7171bd48bb00e055ffc67"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=0e1e50a0c0e22a21eb07309c7a76b8207c7a114092fbcc29d936cd45f2ffa2b8"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD17=a603f0823f7441b492e537fa8ee82daed1293954a0c4a33260d18695bac11a1d"
set "OLD18=10d04bd975ba0cee9f7b05930d5b17e1671f9962dfcd5ba54322a199cd04dfab"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=50acd316acac5c8159265e279c790c910804b5700c35cd28f5cff90502001498"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=d9d0230326eb96859658c7fb0a8300e6cc6010a4af070561522d551e15a8a5b2"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=f83817962e98df107dc57078efa1c06d378e186804e4dd8e861657f9520757b8"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=095a870d556d61051aefef442ea3f056b7e2cb4d23e3999809b867877f8e81ea"
set "OLD32=daab2d09308158478336205bbab711231462bf3d8cdd85a3ea0aaae0b5ce0811"
set "OLD33=283b05f7e41ec51897aabbaceeafac080b9a331b8293d26e485b55bc808425d2"
exit /b 0

:V25
set "VERSION=0.3.25"
set "OLD1=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD2=d28eb1dafc352a71dc641d1d75a347e59fba41604e260da7a3a45eec6ad18d33"
set "OLD3=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD4=eb8a585e5a0575a28ef073af96c3b36f34fe74c7305aa0b122f875e862507807"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=31a88d433782e3aa372187841235063722cb2dece3cc2073846ff2d550177e60"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD17=45fdc7845557ae0642d2aa19afd4253fbabc45fd79195f3aa262be276f75159d"
set "OLD18=01a44b02a45ef32f96a6e5657e2cba2bf5c5e2ed3d2affaa1dd11452ad31c20d"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=058f4d55b65c815e92740f9d2dd5c1f96fe8fea4c833e5b5ad4b4d0fd7594c14"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=095a870d556d61051aefef442ea3f056b7e2cb4d23e3999809b867877f8e81ea"
set "OLD32=daab2d09308158478336205bbab711231462bf3d8cdd85a3ea0aaae0b5ce0811"
set "OLD33=826c45e6a345db6e87e0dc74b76f0b231be40f96a99ff27757e9b4a3e8c9c3b0"
exit /b 0

:V26-folder
set "VERSION=0.3.26-folder"
set "OLD1=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD2=d28eb1dafc352a71dc641d1d75a347e59fba41604e260da7a3a45eec6ad18d33"
set "OLD3=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD4=eb8a585e5a0575a28ef073af96c3b36f34fe74c7305aa0b122f875e862507807"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=31a88d433782e3aa372187841235063722cb2dece3cc2073846ff2d550177e60"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD17=45fdc7845557ae0642d2aa19afd4253fbabc45fd79195f3aa262be276f75159d"
set "OLD18=01a44b02a45ef32f96a6e5657e2cba2bf5c5e2ed3d2affaa1dd11452ad31c20d"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=058f4d55b65c815e92740f9d2dd5c1f96fe8fea4c833e5b5ad4b4d0fd7594c14"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=095a870d556d61051aefef442ea3f056b7e2cb4d23e3999809b867877f8e81ea"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=bd864ca4a2c31ec5cfadc810d1fec32b883e91730296d7a9dcd0d96dd6ce5bfd"
exit /b 0

:V26
set "FILE=!ORIGIN!\renderer\js\dm35.js"
call :Hash
if errorlevel 1 exit /b 1
if /i "!DIGEST!"=="01a44b02a45ef32f96a6e5657e2cba2bf5c5e2ed3d2affaa1dd11452ad31c20d" goto V26-folder
set "VERSION=0.3.26"
set "OLD1=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD2=d28eb1dafc352a71dc641d1d75a347e59fba41604e260da7a3a45eec6ad18d33"
set "OLD3=67838268a1a54c7c5819d81b0f2004ce3ab5ee3fefbffb15926666b6e5869e66"
set "OLD4=eb8a585e5a0575a28ef073af96c3b36f34fe74c7305aa0b122f875e862507807"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=31a88d433782e3aa372187841235063722cb2dece3cc2073846ff2d550177e60"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD17=45fdc7845557ae0642d2aa19afd4253fbabc45fd79195f3aa262be276f75159d"
set "OLD18=4946ed1a8b87de284dcebfdd81edd3058eaf477f31bb59112c03b985806b7f10"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=058f4d55b65c815e92740f9d2dd5c1f96fe8fea4c833e5b5ad4b4d0fd7594c14"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=095a870d556d61051aefef442ea3f056b7e2cb4d23e3999809b867877f8e81ea"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=bd864ca4a2c31ec5cfadc810d1fec32b883e91730296d7a9dcd0d96dd6ce5bfd"
exit /b 0

:V27
set "VERSION=0.3.27"
set "OLD1=882295da12d47570936999a772026b42a0c78af65e00fb1f317473f6fb17d3b7"
set "OLD2=02c3667f29204382a3328d6ab6f838e7a39bfb4dd9cb9d28c8aeaaa3be221c26"
set "OLD3=882295da12d47570936999a772026b42a0c78af65e00fb1f317473f6fb17d3b7"
set "OLD4=c1d4b23d66e1f0814a283895f0ed94dc192135f71c9bf6aaa62868a029ce08a7"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD6=1883f32d507eb377377a53db8c1254c83b22d6b90d439f79eb542a71e3f53274"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD18=92e885d9010b7868fcaf4cfe7847aea987098e2f234a153e5fb1caf7a2addea0"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=9ba71b9d268df10a979c024788290898bd0631ef3320a7f4da46f011e640f5a8"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=33f3cf8e66e35b46f9cb360258e169523980e5839c921c2b3c9492032718fac4"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=a47215a5875091d97c9a3e6232f396f52ec9af5fa193ffa6f7bb3ac94d9d8751"
exit /b 0

:V28
set "VERSION=0.3.28"
set "OLD1=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD2=994a4fa24e7fb22c7f10264126a59f82316330b0fc3274a6a6d11600c4fdd5e6"
set "OLD3=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD4=c1d4b23d66e1f0814a283895f0ed94dc192135f71c9bf6aaa62868a029ce08a7"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD18=5f626ef08b2f441f91ccf7fb7bf4fa63975d2e81b82c62e1deece6adfb46ac0f"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=2294aea429cc34d0d4bd3d274b4e9184e50b5d8bd1c7481a1c0a476aa2517b75"
set "OLD23=9ba71b9d268df10a979c024788290898bd0631ef3320a7f4da46f011e640f5a8"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=33f3cf8e66e35b46f9cb360258e169523980e5839c921c2b3c9492032718fac4"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=61cd6ca3d4f40e82755964f143c70b697f9e44c78ed53b15c3bffc3944f99976"
exit /b 0

:V29
set "VERSION=0.3.29"
set "OLD1=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD2=994a4fa24e7fb22c7f10264126a59f82316330b0fc3274a6a6d11600c4fdd5e6"
set "OLD3=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD4=c1d4b23d66e1f0814a283895f0ed94dc192135f71c9bf6aaa62868a029ce08a7"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD18=5f626ef08b2f441f91ccf7fb7bf4fa63975d2e81b82c62e1deece6adfb46ac0f"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=d555a754df8e8abc0857e51d9992d794778a3eac3c909ffb376d2692136ee253"
set "OLD22=50be3af77410a9a2ef18c5098e792066b78edbdd00758682b2e173935791fdba"
set "OLD23=9ba71b9d268df10a979c024788290898bd0631ef3320a7f4da46f011e640f5a8"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=33f3cf8e66e35b46f9cb360258e169523980e5839c921c2b3c9492032718fac4"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=e5b09718727b46f1c9fa48e9a9694fb9b787d0d8a4889137e07533bd66021118"
exit /b 0

:V30
set "VERSION=0.3.30"
set "OLD1=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD2=994a4fa24e7fb22c7f10264126a59f82316330b0fc3274a6a6d11600c4fdd5e6"
set "OLD3=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD4=c1d4b23d66e1f0814a283895f0ed94dc192135f71c9bf6aaa62868a029ce08a7"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=553da74d63dd145a6981ce570e2a0c99df01e89070727a2e79a029a323c587a3"
set "OLD9=4b2fae818bb2d30858f308da6a396c01576bf604f72c9962aa24d40ae7c484e2"
set "OLD10=e0ed69538a3d55be0d33a9c3c55704c30db4974f4cf8ae880b011f2f8c0e7e82"
set "OLD11=5fc96593e70e7a3c104dedf24a4b771fc47de7cfa1666dedf156838e99a75c0c"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD18=7447cc135423945492f927e4c3a9fd3bf790ec286687d059aec1401f4ae2492f"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=f563107101af63e02898215ec3bd839b45e51d8c9be4f01581930ed5239b347e"
set "OLD23=9ba71b9d268df10a979c024788290898bd0631ef3320a7f4da46f011e640f5a8"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=07962c96b4a1f4d8bf7a537d7836d687ea57d3d7e93dab1056b7bcb3d75c4ddf"
set "OLD31=1614a2fd753ac9ebc348e340c164a3d05609d0110cbfc6f46aa794dde401d516"
set "OLD32=9bb28eba61c03365f86c485c790a8f6d6ea2a32c900380249410055701d67130"
set "OLD33=6c337edd627c5f969303d0a2486c2242a9c3e61d880656faa4b3cf6f0b569e0f"
exit /b 0

:V31
set "VERSION=0.3.31"
set "OLD1=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD2=994a4fa24e7fb22c7f10264126a59f82316330b0fc3274a6a6d11600c4fdd5e6"
set "OLD3=24ebfdb442fb291723bea99d68e56db28e5932fd4085fc366517d20a0c69f5cb"
set "OLD4=c1d4b23d66e1f0814a283895f0ed94dc192135f71c9bf6aaa62868a029ce08a7"
set "OLD5=7512885e3b8b16a8bec7d60661445077650f88b99edfab410495da08028699f8"
set "OLD7=6d0da1ace961b73764f034fc17f0e21a16c94be8624a806d1bc7bf74a5a8021e"
set "OLD8=abb6ca1ee0c2471b2087f15b50558abe08edfb2cc38570392f084b4bf9687d90"
set "OLD9=4ad6d91f729b4c5f795ba6323984f288aff22db489b300f83372adb649bde224"
set "OLD10=b1db58647cfe60875e8def227aa74cd92573ede1d30598a6a435675f5f46fa1e"
set "OLD11=3f04af2edbb68dd4342011703dc3ad96f36915b62fb5619146da0f6679011df0"
set "OLD14=f6b5b114f0feb438efe8601d54e559240b3ec633ca777a517d1ae8fabe6a2a68"
set "OLD16=8d3b21b6f1b8741a4ca744c485ea276c6d5005a1261304006b2097d1a65c1991"
set "OLD18=7447cc135423945492f927e4c3a9fd3bf790ec286687d059aec1401f4ae2492f"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD21=f563107101af63e02898215ec3bd839b45e51d8c9be4f01581930ed5239b347e"
set "OLD23=9ba71b9d268df10a979c024788290898bd0631ef3320a7f4da46f011e640f5a8"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=21fdb5eae17f6cb3ba7384b27756497d9fabe36f9331b81122e50c9a5cff10ea"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=e16e09cc4eeb08c5d7aeb6bf7aa6b5a849015f773ebb6bdd39784d42e64708c2"
set "OLD31=eada03bf3a03487f2f0326c05aa86350ee12daea9a672e48aebab3fc555c1aa4"
set "OLD33=dadec4d6de2a194c873ef5b82eec42d51bba8c72666c80243a30d122557c1437"
exit /b 0

:V32
set "VERSION=0.3.32"
set "OLD7=3fbad41f2bb49abfd38d594b4cfbc87ae597d34152d1b251bfd073c82439dbc1"
set "OLD8=abb6ca1ee0c2471b2087f15b50558abe08edfb2cc38570392f084b4bf9687d90"
set "OLD9=4ad6d91f729b4c5f795ba6323984f288aff22db489b300f83372adb649bde224"
set "OLD10=b1db58647cfe60875e8def227aa74cd92573ede1d30598a6a435675f5f46fa1e"
set "OLD11=3f04af2edbb68dd4342011703dc3ad96f36915b62fb5619146da0f6679011df0"
set "OLD14=9a907113ceead7e68ea146cf2a0e9f4d1344de332ead29719ad4414b78317a60"
set "OLD16=3edcc0d2a8da8130e2204b6a19d3c385aef4c6dc1cdbef645e934f31a67f857a"
set "OLD18=37af7b4a45635d945e0b5a5eaaa3d4c8e8d917314b92a15734d3d36e751c5cf5"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD23=1b4b2ba2ea5ae3b8babf36533000508a772305c8316c19e0ca43d11af834e21a"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=818c8801f21c6846d71540f9a92e4b275abbc862078fcb4241a8c7c390c434a7"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD29=b0442fd5700f88beb4ce521fdc36aef2e04c290cbae182c61306d9086ea35476"
set "OLD30=462c870aebc1734ed70f8947988512dac5cd4c10229f6e9bfdb2e14df2afde5a"
set "OLD31=eada03bf3a03487f2f0326c05aa86350ee12daea9a672e48aebab3fc555c1aa4"
set "OLD33=31f705c24094d9ecbb98efd47a0c5cf105778d352142287c882ad2e91bd26504"
exit /b 0

:V32_nav1
set "VERSION=0.3.32+nav.1"
set "OLD7=3fbad41f2bb49abfd38d594b4cfbc87ae597d34152d1b251bfd073c82439dbc1"
set "OLD8=abb6ca1ee0c2471b2087f15b50558abe08edfb2cc38570392f084b4bf9687d90"
set "OLD9=4ad6d91f729b4c5f795ba6323984f288aff22db489b300f83372adb649bde224"
set "OLD10=b1db58647cfe60875e8def227aa74cd92573ede1d30598a6a435675f5f46fa1e"
set "OLD11=3f04af2edbb68dd4342011703dc3ad96f36915b62fb5619146da0f6679011df0"
set "OLD14=9a907113ceead7e68ea146cf2a0e9f4d1344de332ead29719ad4414b78317a60"
set "OLD16=3edcc0d2a8da8130e2204b6a19d3c385aef4c6dc1cdbef645e934f31a67f857a"
set "OLD18=37af7b4a45635d945e0b5a5eaaa3d4c8e8d917314b92a15734d3d36e751c5cf5"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD20=cdb93b199ddea1b67737dafd3557bbae07e22f07818e3615442590f1b02aaf67"
set "OLD23=1b4b2ba2ea5ae3b8babf36533000508a772305c8316c19e0ca43d11af834e21a"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD26=82967b07a3d785729c8f0008a64090a6d366f80a572d192d46a51d3393c24906"
set "OLD27=818c8801f21c6846d71540f9a92e4b275abbc862078fcb4241a8c7c390c434a7"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD30=462c870aebc1734ed70f8947988512dac5cd4c10229f6e9bfdb2e14df2afde5a"
set "OLD31=eada03bf3a03487f2f0326c05aa86350ee12daea9a672e48aebab3fc555c1aa4"
set "OLD33=96baced9d765b60696b82b7da547c390d226ebb35982271508550cbf3b096804"
exit /b 0

:V33
set "VERSION=0.3.33"
set "OLD7=3fbad41f2bb49abfd38d594b4cfbc87ae597d34152d1b251bfd073c82439dbc1"
set "OLD14=9a907113ceead7e68ea146cf2a0e9f4d1344de332ead29719ad4414b78317a60"
set "OLD18=37af7b4a45635d945e0b5a5eaaa3d4c8e8d917314b92a15734d3d36e751c5cf5"
set "OLD19=f61d54d3da71c9390ea43831e2f5c23af19dca8bf8f11bf1f7ce241e6743aa5a"
set "OLD23=1b4b2ba2ea5ae3b8babf36533000508a772305c8316c19e0ca43d11af834e21a"
set "OLD24=1a841baa812751371dab647d18623c64e14cf2c579fddc0783879e01ac814abb"
set "OLD27=818c8801f21c6846d71540f9a92e4b275abbc862078fcb4241a8c7c390c434a7"
set "OLD28=400d7076f5d9688099d14cc3f5970549ba22a28cfe91a9279ef56828f2a99ba0"
set "OLD30=3eaa553c140583b6e117fcf0634bafdad616bae0f5b1f4fa6679242676486281"
set "OLD33=824c5374fe107f1fcebb4af95c71209766a3f3b49755215a47afcc70db9d9609"
exit /b 0

:V34
if /i "!ACTION!"=="RESTORE" goto InvalidBackup
set "VERSION=0.3.34"
exit /b 0

:Table
rem Controlled paths and target SHA-256 hashes. The version marker is committed last.
set "REL1=foundry-module\module.json"
set "NEW1=7e1ff2bec5b672bf00f46af4bc41a2b7eb6d3ce2e28dad50df10b8c05e65dfbd"
set "OLD1=!NEW1!"
set "REL2=foundry-module\pocket-gamemaster.zip"
set "NEW2=1fab643d6c2091eebb4985c1d905e273664097c15f911586acebbf9bf6dcba5a"
set "OLD2=!NEW2!"
set "REL3=foundry-module\pocket-gamemaster\module.json"
set "NEW3=7e1ff2bec5b672bf00f46af4bc41a2b7eb6d3ce2e28dad50df10b8c05e65dfbd"
set "OLD3=!NEW3!"
set "REL4=foundry-module\pocket-gamemaster\scripts\link.mjs"
set "NEW4=d7a4c8241955c029bf5c8989aa2e64caf94ca1b805a6dd59d4cdad1517820ef8"
set "OLD4=!NEW4!"
set "REL5=foundry-module\pocket-gamemaster\scripts\permissions.mjs"
set "NEW5=9b90adb0417bef81a6290e7f240b6365508e22771ed0bde9a9c0ec9768dc4d11"
set "OLD5=!NEW5!"
set "REL6=foundry-module\pocket-gamemaster\scripts\scene-link.mjs"
set "NEW6=80a660fbae5e8c4f1321c10b5e960a2a6e8156f1066908089f4338b2277c840b"
set "OLD6=!NEW6!"
set "REL7=main\bridge.js"
set "NEW7=600562d469c86a1867336577c6d3a932e1646af02871d055ee13121a55377330"
set "OLD7=!NEW7!"
set "REL8=renderer\data\srd\feats.js"
set "NEW8=4f6b043ecd2919f73a7f7e749536baa7e4b57bb4097b18b467a1c84b4475ffe4"
set "OLD8=!NEW8!"
set "REL9=renderer\data\srd\feats.json"
set "NEW9=837c7ab0e5aa79aeda064fb428788352acff79e531009701ed7c3b6ea1d6f992"
set "OLD9=!NEW9!"
set "REL10=renderer\data\srd\powers.js"
set "NEW10=982702cc041b5138c847e0e47516438283170e070035cef105851ce51f3d16ec"
set "OLD10=!NEW10!"
set "REL11=renderer\data\srd\powers.json"
set "NEW11=8ada2f93e09b8b819575f8bd7e135e29a57bd8a62d72facab6f9143a08b74c96"
set "OLD11=!NEW11!"
set "REL12=renderer\data\srd\weapons.js"
set "NEW12=fb669fbde9ccd82ab85961d072ff51a2edde45a6882e18a9a1ca977eb6d19722"
set "OLD12=!NEW12!"
set "REL13=renderer\data\srd\weapons.json"
set "NEW13=9a087b2225f8c6a6e461b562a50a131f31c0ed4fcce1f4257ca6f47e36ed02d4"
set "OLD13=!NEW13!"
set "REL14=renderer\js\app.js"
set "NEW14=e7c6889adbd519e5e3fed85192b94ccff5c334abe7c3fae221f27e4a9ceeccd0"
set "OLD14=!NEW14!"
set "REL15=renderer\js\combat-tools35.js"
set "NEW15=b24d6a9ab3c331c9a66fac0e6358b002b433ccd18d0785cdfc9fafe90e8e6c88"
set "OLD15=!NEW15!"
set "REL16=renderer\js\companions35.js"
set "NEW16=c25026a0a4d3eb315ca0e26f0416ef9c11f27a6d508b08ce227e43a2e7118360"
set "OLD16=!NEW16!"
set "REL17=renderer\js\dice.js"
set "NEW17=092aea66700b37d5aec29ad8c201028d9c358ac698f6f3fef911e9615c719022"
set "OLD17=!NEW17!"
set "REL18=renderer\js\dm35.js"
set "NEW18=ff966a69bb4057166c773714b6fe7f2d0b25fdc1ec63936b5e9bce75e7412b83"
set "OLD18=!NEW18!"
set "REL19=renderer\js\editors.js"
set "NEW19=703f60c8cdb3a0d39ca770df9c83b5045f65d62f22af3eab64c92db19a440cca"
set "OLD19=!NEW19!"
set "REL20=renderer\js\effects35.js"
set "NEW20=766d9250c68960e5727be33e5d631a9bd482db77d45c4a7451f98e82354008f7"
set "OLD20=!NEW20!"
set "REL21=renderer\js\engine.js"
set "NEW21=d2ce5703aa77bb5ab43f8c86ab2279cc3151e285c3225c606c3c5fa03e6de422"
set "OLD21=!NEW21!"
set "REL22=renderer\js\fixes35.js"
set "NEW22=fa2e055b781a8cb0755dcc8419b62b381f262e91645196067340d2017f0bf472"
set "OLD22=!NEW22!"
set "REL23=renderer\js\foundry35.js"
set "NEW23=a24a209a776dfb6a744f62d6ea7ade979800d451cda7c3888a96f8371a34cba2"
set "OLD23=!NEW23!"
set "REL24=renderer\js\glance.js"
set "NEW24=0ea0720776acdb32f37df436050b9440b6a4e8b2dc099a3b4845b3bc7930dcbf"
set "OLD24=!NEW24!"
set "REL25=renderer\js\items35.js"
set "NEW25=ed8bfd6e0915864455288823821801f95d9180010c302743cace8fdfc3b95277"
set "OLD25=!NEW25!"
set "REL26=renderer\js\levelup35.js"
set "NEW26=38c1f5e1df9e1fe84227c36ec4c8dc6a98dc3fadea759f572bc57e31d4a32ae8"
set "OLD26=!NEW26!"
set "REL27=renderer\js\maplist.js"
set "NEW27=4ca6879bb98792e8eaf6ff6319669f0385ee526fa98f90678603463d73cbb103"
set "OLD27=!NEW27!"
set "REL28=renderer\js\menus.js"
set "NEW28=f84c72715d66dc7194b3c487c6359bec3cfdf93dd47363d8613954b8f5668b79"
set "OLD28=!NEW28!"
set "REL29=renderer\js\rpg-interface.js"
set "NEW29=b8ca71af47aa063a15b6e322a577bb6a3d226db2462e71c363f97ee4fdbb6510"
set "OLD29=!NEW29!"
set "REL30=renderer\js\sheet35.js"
set "NEW30=76a00b908755d3969717a254a4d874b8076a675a01ce0e1c612824ce00e4b001"
set "OLD30=!NEW30!"
set "REL31=renderer\js\spells35.js"
set "NEW31=6cbb3ba9fec772546bbedb68826840e99afda2984ffe6112048bbea003a4ca5f"
set "OLD31=!NEW31!"
set "REL32=renderer\js\token-library.js"
set "NEW32=fe4a91aa1f603c77b3900063e2ed1652d1b3b94626a388a7c9686d1183bff638"
set "OLD32=!NEW32!"
set "REL33=package.json"
set "NEW33=49ac0998ffcc1288753b0bfabea41a5fdf6bffe9979cebbf38dac03c318f0f46"
set "OLD33=!NEW33!"
exit /b 0
