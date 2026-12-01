#ifndef SourceDir
  #define SourceDir "..\build\legacy-0.1"
#endif
#ifndef OutputDir
  #define OutputDir "..\dist\installers"
#endif

[Setup]
AppId={{8E1D9A0F-3B7A-4E6B-9F2C-1A5D7C3E9B10}
AppName=星见
AppVerName=星见 0.1 (完全功能)
AppVersion=0.1.0
AppPublisher=chaoshi1946
AppPublisherURL=https://github.com/chaoshi1946/hoshimi
AppSupportURL=https://github.com/chaoshi1946/hoshimi/issues
AppUpdatesURL=https://github.com/chaoshi1946/hoshimi/releases
DefaultDirName={localappdata}\Programs\Hoshimi 0.1
DefaultGroupName=星见 0.1
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=Hoshimi-0.1-Setup
SetupIconFile={#SourceDir}\hoshimi.ico
UninstallDisplayIcon={app}\Hoshimi.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no
VersionInfoVersion=0.1.0.0
VersionInfoDescription=星见 0.1 (完全功能) 安装程序
VersionInfoCompany=chaoshi1946

[Languages]
Name: "chinesesimp"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[Tasks]
Name: "desktopicon"; Description: "创建桌面快捷方式"; GroupDescription: "附加任务："; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "data\*,data"

[Icons]
Name: "{group}\星见"; Filename: "{app}\Hoshimi.exe"; WorkingDir: "{app}"
Name: "{group}\卸载星见"; Filename: "{uninstallexe}"
Name: "{autodesktop}\星见"; Filename: "{app}\Hoshimi.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Hoshimi.exe"; Description: "启动星见"; Flags: nowait postinstall skipifsilent
