# 技术栈与复现

## 技术栈总览

| 区域 | 技术 | 版本/说明 |
| --- | --- | --- |
| 本地服务 | Node.js | 20.x；零 npm 运行依赖 |
| 服务 API | Node 内置 `http` | 自写路由、JSON、静态文件、ETag |
| 前端 | 原生 HTML / CSS / JavaScript | 无框架、无构建、无 npm 依赖 |
| 窗口宿主 | .NET | 9.0，WinForms |
| 内嵌浏览器 | Microsoft WebView2 | `1.0.2903.40` NuGet 包；依赖系统 WebView2 Runtime |
| 窗口主题 | Windows DWM API | 深/浅色标题栏与边框 |
| 下载引擎 | aria2c 1.36 | 随包 `tools/aria2/aria2c.exe`；多连接/多镜像/断点续传 |
| 解压/回收 | 7-Zip + PowerShell | 随包 `tools/7zip/` 解压；回收站由 PowerShell Shell API 完成 |
| 数据 | JSON 文件 | `data/`，无数据库 |
| 测试 | `node:test` + Edge Headless | API 回归 + 页面截图烟测 |
| 打包 | .NET Publish Single File | 自包含 `Hoshimi.exe`，内置 Node 运行时 |

**刻意不引入**：React/Vue、Webpack/Vite、TypeScript、数据库、Electron、npm 运行时依赖。目标是“拷过去就能跑、改完刷新就生效”。

## 运行前置条件

### 日常运行

- Windows 10/11 x64。
- 系统已安装 WebView2 Runtime（Win10/11 通常已有）。
- `Hoshimi.exe` 与 `runtime/node.exe`、`public/`、`server.js`、`tools/` 在同一个项目目录。
- 下载/解压无需系统 Python、aria2 或 7-Zip：二进制已在 `tools/` 内。

### 开发/构建

- Node.js 20+
- .NET 9 SDK
- PowerShell 5.1+（测试脚本）
- Microsoft Edge（无头截图测试）

不需要执行 `npm install`。

## 目录准备

```powershell
# 从零克隆/复制项目后，确认以下结构存在
Hoshimi/
  Hoshimi.exe
  runtime/node.exe
  server.js
  public/
  host/
  tools/              # aria2、7-Zip、第三方声明
  data/            # 可空，首次启动自动创建
  package.json
  tests/
```

`data/` 是可重建的运行数据目录；迁移用户数据时至少保留：

```text
data/games.json
data/settings.json
data/collections.json
data/covers/
```

## 启动

```powershell
# 直接跑服务（开发/排错）
npm start
# 或
node server.js

# 不自动打开浏览器，指定端口
node server.js --no-open --no-reuse --port=47810
```

日常使用双击 `Hoshimi.exe`。宿主会：

1. 查找 `runtime/node.exe`；
2. 复用已在运行的服务，或启动 `server.js --no-open --no-reuse`；
3. 等待 `/api/ping`；
4. 在 WebView2 中打开 `http://127.0.0.1:<port>/`。

## 环境变量与 CLI

| 名称 | 作用 |
| --- | --- |
| `HOSHIMI_DATA_DIR` | 覆盖数据目录；测试/多实例隔离，避免碰真实库 |
| `HOSHIMI_QUIET` | 关闭服务标准输出日志（仍写 `data/logs/app.log`） |
| `DEEPSEEK_API_KEY` | 设置未保存 Key 时的环境回退 |
| `TAVILY_API_KEY` | 设置未保存搜索 Key 时的环境回退 |
| `--no-open` | 不自动打开浏览器 |
| `--no-reuse` | 不复用已有服务，强制新实例 |
| `--port=47810` | 指定端口；默认 47810 起自动找空闲 |

示例（隔离数据启动）：

```powershell
$env:HOSHIMI_DATA_DIR = Join-Path $env:TEMP 'hoshimi-dev-data'
node server.js --no-open --no-reuse --port=47910
```

## 构建 Hoshimi.exe

```powershell
dotnet publish host/Hoshimi.csproj `
  -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:IncludeAllContentForSelfExtract=true `
  -p:EnableCompressionInSingleFile=true `
  -o host/publish

Copy-Item host/publish/Hoshimi.exe .\Hoshimi.exe -Force
```

要求 `runtime/node.exe` 已在项目根；发布产物是自包含单文件，不要求用户安装 .NET。

## 测试

```powershell
# API 回归（隔离临时数据目录；不碰真实库）
npm test

# UI 截图烟测（需要本机 Edge；服务需先运行在 47810）
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\ui-smoke.ps1

# 指定服务/Edge
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\ui-smoke.ps1 `
  -BaseUrl http://127.0.0.1:47810 `
  -EdgePath 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
```

测试数据由 `HOSHIMI_DATA_DIR` 指向临时目录，结束后删除；详见 [测试报告](05-test-report.md)。

## 运行目录与写入点

```text
data/
├─ games.json          # 游戏索引
├─ settings.json       # 主文件夹、AI/搜索配置、下载偏好
├─ collections.json    # 默认/自定义收藏夹
├─ downloads.json      # 下载任务与历史
├─ catalog.json        # 内置精选条目
├─ ai-cache.json       # AI 补全缓存
├─ runtime.json        # 当前服务端口/pid（临时）
├─ covers/             # 封面副本
├─ logs/               # app.log / host.log
└─ tmp/                # 下载与解压临时目录
```

所有写入都在本机；网络只用于用户触发的 AI/搜索/封面和下载直链。

## 主要实现约定

- API 使用 JSON，错误格式 `{ error, code, details }`。
- 静态文件带 ETag；条件请求返回 304。
- 扫描/下载是异步作业，前端轮询。
- 入口识别不调用 AI。
- 下载全局最多一个任务，任务内链接串行。
- 存储使用原子写入，避免半截 JSON。
- 深浅主题由 `html[data-theme]` + CSS 变量控制。
