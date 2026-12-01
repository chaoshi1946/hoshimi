# 手动打包说明

本文档描述如何从源码生成：

```text
dist/Hoshimi/                 便携目录
dist/Hoshimi-portable.zip     便携压缩包
dist/installers/Hoshimi-1.1-Setup.exe
```

不包含用户数据、API Key、封面缓存或日志。

## 1. 准备环境

必需：

- Windows 10 / 11
- Node.js **20+**
- Inno Setup 7（只制作安装包时需要）

可选：

- .NET 9 SDK（只重新编译 `Hoshimi.exe` 时需要）
- Microsoft Edge / WebView2 Runtime（运行桌面宿主时需要）

检查 Node：

```powershell
node --version
```

应输出 `v20.x` 或更高。

安装 Inno Setup 7 后，默认路径通常是：

```text
%LOCALAPPDATA%\Programs\Inno Setup 7\ISCC.exe
```

`build-installer.ps1` 会自动查找这个位置，也支持 `-Iscc` 指定。

## 2. 获取源码

```powershell
git clone https://github.com/chaoshi1946/hoshimi.git
cd hoshimi
npm test
```

本项目是零 npm 依赖，不需要 `npm install`。

如果直接使用发布源码包，解压后进入目录即可。

## 3. 首次打包准备

源码仓库不提交构建产物：

```text
Hoshimi.exe        宿主二进制
runtime/node.exe   Node 运行时
```

首次打包前先生成它们：

```powershell
npm run prepare
```

它等价于：

```powershell
npm run build:host
npm run prepare:runtime
```

要求：

- `.NET 9 SDK` 用于编译宿主
- Node.js 20+ 用于复制运行时

如果本机没有 .NET SDK，也可以从已安装的应用目录复制：

```powershell
Copy-Item "D:\Game\galgame\Hoshimi\Hoshimi.exe" . -Force
Copy-Item "D:\Game\galgame\Hoshimi\hoshimi.ico" . -Force
Copy-Item "D:\Game\galgame\Hoshimi\runtime" . -Recurse -Force
```

## 4. 生成便携目录

根目录执行：

```powershell
npm run package
```

或：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\package.ps1
```

输出：

```text
dist/Hoshimi/
  Hoshimi.exe
  hoshimi.ico
  package.json
  server.js
  public/
  src/
  runtime/node.exe
  tools/aria2/
  tools/7zip/
  README.md
  启动星见.vbs
  停止星见.bat
  start-debug.bat
dist/Hoshimi-portable.zip
```

`package.ps1` 会检查 `Hoshimi.exe`、`hoshimi.ico` 和 `runtime/node.exe`，缺任何一个都会直接报错，避免产出不能运行的包。

`package.ps1` 只从当前项目复制，不读取 `data/`，不会把个人数据打进包。

## 5. 重新编译宿主（可选）

仓库里的 `host/` 是 C# WinForms + WebView2 源码。

以下命令会编译宿主并复制到项目根目录：

```powershell
npm run build:host
```

它等价于：

```powershell
dotnet publish .\host\Hoshimi.csproj `
  -c Release `
  -r win-x64 `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:EnableCompressionInSingleFile=true `
  -o .\host\publish

Copy-Item .\host\publish\Hoshimi.exe .\Hoshimi.exe -Force
```

再重新执行：

```powershell
npm run package
```

平时的前端 / 后端开发不需要重新编译宿主。

## 6. 制作 EXE 安装包

### 一键脚本

先确保已经执行过 `npm run package`：

```powershell
npm run build:installer
```

或：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File .\scripts\build-installer.ps1 -Version 1.1
```

输出：

```text
dist/installers/Hoshimi-1.1-Setup.exe
```

### 手动调用 Inno Setup

```powershell
$iscc = "$env:LOCALAPPDATA\Programs\Inno Setup 7\ISCC.exe"

& $iscc `
  "/DSourceDir=$PWD\dist\Hoshimi" `
  "/DOutputDir=$PWD\dist\installers" `
  ".\installers\Hoshimi-1.1.iss"
```

安装包行为：

- 当前用户安装，不需要管理员权限
- 默认目录：

  ```text
  %LOCALAPPDATA%\Programs\Hoshimi 1.1
  ```

- 开始菜单快捷方式
- 可选桌面快捷方式
- 卸载程序
- 不包含 `data/`
- 安装包本身不会删除或覆盖已有用户数据

### 指定安装目录

安装时可以：

```powershell
.\Hoshimi-1.1-Setup.exe /DIR="D:\Game\galgame\Hoshimi"
```

静默安装：

```powershell
.\Hoshimi-1.1-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR="D:\Game\galgame\Hoshimi"
```

## 7. 制作 0.1 旧版安装包

旧版源码不包含在新版目录中，但可以从 GitHub 的 `v0.1` tag 获取。

先准备旧版便携目录，例如解压：

```text
dist/releases/Hoshimi-0.1-portable.zip
```

到：

```text
build/legacy-0.1/
```

然后：

```powershell
npm run build:installer -- -Version 0.1 -SourceDir .\build\legacy-0.1
```

输出：

```text
dist/installers/Hoshimi-0.1-Setup.exe
```

也可以手动调用：

```powershell
$iscc = "$env:LOCALAPPDATA\Programs\Inno Setup 7\ISCC.exe"
& $iscc `
  "/DSourceDir=$PWD\build\legacy-0.1" `
  "/DOutputDir=$PWD\dist\installers" `
  ".\installers\Hoshimi-0.1.iss"
```

## 8. 验证安装包

```powershell
$setup = ".\dist\installers\Hoshimi-1.1-Setup.exe"
$dir = "$env:LOCALAPPDATA\Programs\Hoshimi Test 1.1"

Start-Process $setup -ArgumentList @(
  "/VERYSILENT",
  "/SUPPRESSMSGBOXES",
  "/NORESTART",
  "/NOICONS",
  "/DIR=`"$dir`""
) -Wait

Test-Path "$dir\Hoshimi.exe"
Get-Content "$dir\package.json" -Raw | ConvertFrom-Json

$node = "$dir\runtime\node.exe"
$p = Start-Process $node -ArgumentList @("server.js", "--no-open", "--port=47819") `
  -WorkingDirectory $dir -PassThru
Invoke-RestMethod http://127.0.0.1:47819/api/ping
Stop-Process -Id $p.Id -Force

Start-Process "$dir\unins000.exe" -ArgumentList @(
  "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART"
) -Wait
```

## 9. 发布到 GitHub

发布包不要带：

```text
data/
dist/
runtime/ 以外的个人配置
*.log
```

推荐上传：

```text
Hoshimi-1.1-Setup.exe
Hoshimi-1.1-portable.zip
Hoshimi-1.1-source.zip
SHA256SUMS.txt
```

源码通过 tag 发布：

```powershell
git tag -a v1.1 -m "Hoshimi 1.1 (重构版)"
git push origin main v1.1
```

GitHub 会自动生成 `Source code (zip/tar.gz)`。

## 10. 常见问题

### 安装后双击没反应

确认：

```text
安装目录\runtime\node.exe 存在
安装目录\server.js 存在
安装目录\public\index.html 存在
```

查看：

```text
安装目录\data\logs\app.log
安装目录\data\logs\host.log
```

### 提示安装包版本和 APP_VERSION 不一致

新版：

```text
package.json version = 1.1.0
src/server/config/paths.js APP_VERSION = 1.1.0
```

旧版：

```text
package.json version = 0.1.0
server.js APP_VERSION = 0.1.0
```

### 用旧版 EXE 测试时打开了旧窗口

`Hoshimi.exe` 有单实例互斥锁。先退出正在运行的旧版，再启动新安装包。

### 安装包被 SmartScreen 拦截

当前安装包没有代码签名，Windows 可能提示“未知发布者”。这不影响安装；正式分发可购买代码签名证书，用 `signtool` 签名后再上传。
