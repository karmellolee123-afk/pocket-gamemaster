POCKET GAMEMASTER 0.3.34  |  CUMULATIVE STABILITY UPDATE
Windows 10/11 desktop patch  |  Foundry Link 1.8.8

Use this ZIP on the GM and player PCs with an existing standard install.
Supported versions are 0.3.23 through 0.3.33, both 0.3.26 builds and the
0.3.32+nav.1 Calendar hotfix. An existing 0.3.34 is checked and left alone.
All earlier updates, Calendar, Requests, companions, magic, feats and
class automation from 0.3.33 are included.
Read Whats-New.txt for feature details and a short playtest.

INSTALL ON EACH POCKET PC

1. Extract All to a new folder. Scan the folder and your existing installation.
   If Windows blocks a file or flags a threat, stop and check Protection History.
   Keep security protections on. The previous 0.3.31 alert remains unresolved.
2. Back up characters, campaign data and the Foundry world separately.
   Close Pocket completely. Close Foundry before changing the host module.
3. Double-click Install-Update.bat inside the extracted folder. Leave the payload
   folder beside it. You do not need to open or copy individual files.
4. Check the displayed folder and version. If asked for a location, right-click
   the desktop shortcut, choose Open file location and paste the address of
   the folder containing Pocket Gamemaster.exe.
5. Type UPDATE and press Enter. Leave the window open through verification.
   Wait for SUCCESS and save the backup path. Start Pocket normally.
   Use a copy of a character and open Arts > Spells. Try the quick check
   in Whats-New.txt. Check your Foundry character link on the Field or Path > Sheet.
   Exact unique character names will link automatically; otherwise click Link
   this sheet and confirm the displayed actor. The GM can also confirm that Calendar and Requests open.
   Test one player and the host before updating the rest of the table.

The launcher uses Windows Command Prompt and Windows file, hash and process
utilities. No PowerShell, additional installer executable, network download,
policy change or automatic elevation. The package is unsigned. Hash matching
checks file integrity, not publisher identity or malware safety.

FOUNDRY HOST ONLY

If Link 1.8.8 is already installed, keep it. Otherwise, with Foundry shut down,
back up the existing pocket-gamemaster module outside your modules folder.
Extract pocket-gamemaster-foundry-module-1.8.8.zip. Copy its pocket-gamemaster
folder to your Foundry User Data modules directory. Check that the path ends in
modules\pocket-gamemaster\module.json with only one pocket-gamemaster folder.
Restart Foundry, verify the module is enabled, refresh browser tabs and reconnect.
Players only install the desktop patch.

BACKUP AND RECOVERY

The updater validates 33 application files, the original main entry file and
the matching release data. It backs up those 33 application files before
replacing only changed files. It moves the version marker last. On a detected
replacement failure it attempts to put the original files back and checks them.
If recovery cannot be verified, leave Pocket closed and keep the entire backup.

To undo a completed install, close Pocket and Foundry, double-click
Restore-Original.bat in this extracted package, paste the backup folder printed
when you installed this edition, and type RESTORE. Backups are kept under
%LOCALAPPDATA%\PocketGamemaster-PatchBackups in folders named PGM-UPDATE-...
Use only an unflagged, trusted backup from that installation. The host module
and saved data are separate. Restore them from their own backups if needed.

Do not close the console during a write. A forced shutdown or power loss can
leave an incomplete install and a PGM-Update-Work folder. If this happens or
a hash check fails, leave Pocket closed. Keep your backup and the exact error.
The launcher refuses unknown and modified app files. Do not force replacement.

See Whats-New.txt for the features and known limitations.
See Checks.txt for what was tested.
