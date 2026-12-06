#ifndef SourceDir
  #define SourceDir "..\dist\Hoshimi-4.3.1-Desktop"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist\installers"
#endif

[Setup]
AppId={{C7B4E2A1-6D3F-4A9B-8E5C-2F1D7B6A4C90}
AppName=星见
AppVerName=星见 4.3.1 (Electron 桌面版)
AppVersion=4.3.1
AppPublisher=chaoshi1946
AppPublisherURL=https://github.com/chaoshi1946/hoshimi
AppSupportURL=https://github.com/chaoshi1946/hoshimi/issues
AppUpdatesURL=https://github.com/chaoshi1946/hoshimi/releases
DefaultDirName={code:GetDefaultInstallDir}
UsePreviousAppDir=yes
DisableDirPage=auto
DefaultGroupName=星见
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=Hoshimi-4.3.1-Setup
SetupIconFile={#SourceDir}\hoshimi.ico
UninstallDisplayIcon={app}\Hoshimi.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
VersionInfoVersion=4.3.1.0
VersionInfoDescription=星见 4.3.1 安装程序
VersionInfoCompany=chaoshi1946

[Languages]
Name: "chinesesimp"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "附加任务："; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "data\*,data"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\data"
Type: filesandordirs; Name: "{app}\resources\app\data"
Type: filesandordirs; Name: "{userappdata}\hoshimi-desktop"
Type: filesandordirs; Name: "{userappdata}\星见"
Type: filesandordirs; Name: "{localappdata}\hoshimi-desktop"
Type: filesandordirs; Name: "{localappdata}\星见"

[Icons]
Name: "{group}\星见"; Filename: "{app}\Hoshimi.exe"; WorkingDir: "{app}"
Name: "{group}\卸载星见"; Filename: "{uninstallexe}"
Name: "{autodesktop}\星见"; Filename: "{app}\Hoshimi.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Hoshimi.exe"; Description: "启动星见"; Flags: nowait postinstall skipifsilent

[Code]
function GetDefaultInstallDir(Param: String): String;
begin
  if FileExists('D:\Game\galgame\Hoshimi\Hoshimi.exe') then
    Result := 'D:\Game\galgame\Hoshimi'
  else
    Result := ExpandConstant('{localappdata}\Programs\Hoshimi');
end;
