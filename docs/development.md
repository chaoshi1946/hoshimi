# 开发环境

## 需要

- Windows 10/11
- Node.js **20+**
- 可选：.NET 9 SDK（仅重新编译 `host/` 时需要）
- 可选：Microsoft Edge（`tests/ui-smoke.ps1` 截图烟测需要）

## 直接运行

```powershell
cd D:\Game\galgame\hoshimi-next
npm test
npm run dev
```

`npm run dev` 等价于双击项目根目录的 `dev.cmd`，或：

```powershell
node server.js --no-open
```

然后打开终端日志里的本地地址，默认：

```text
http://127.0.0.1:47810/
```

## 仓库包含

源码仓库已经包含运行下载 / 解压功能所需的：

```text
tools/aria2/aria2c.exe
tools/7zip/7z.exe
tools/7zip/7z.dll
```

不包含：

```text
runtime/node.exe     由本机 Node 20+ 代替
data/                首次运行自动创建
dist/                发布包
host/bin, host/obj   C# 构建产物
```

因此克隆后只要有 Node 20+，不安装 aria2 / 7-Zip 也能直接跑完整功能。

## 使用仓库里的 Node

如果本机 PATH 没有 Node，但项目根目录存在 `runtime/node.exe`，可以使用：

```powershell
.\runtime\node.exe server.js --no-open
```

`runtime/` 被 `.gitignore` 排除，发布包的便携版和安装包会自带它。

## 测试

```powershell
npm test
```

UI 烟测需要先启动服务：

```powershell
npm run dev
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\ui-smoke.ps1
```

## 打包

```powershell
npm run package
```

需要生成安装包时，使用 Inno Setup 编译：

```powershell
dist\installers\Hoshimi-0.1.iss
dist\installers\Hoshimi-1.1.iss
```

## 宿主

`host/Program.cs` 是 WebView2 宿主源码。日常开发不需要编译它；只有修改窗口、启动器行为或重新生成 `Hoshimi.exe` 时才需要 .NET 9 SDK。
