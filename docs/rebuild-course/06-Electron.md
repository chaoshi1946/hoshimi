# 06 · Electron

> 课时：3 次，每次 60–90 分钟  
> 前置：完成 05，网页版已经可运行  
> 产物：Electron 桌面应用，能启动本地服务、关闭时清理进程、打包成绿色版

## 本阶段目标

把已经完成的 Web 应用装进桌面壳：

```text
Hoshimi.exe
  → Electron 主进程
  → 启动本地 Node 服务
  → BrowserWindow 打开 http://127.0.0.1:<port>
  → 关闭窗口时停止服务
```

## 先理解：Electron 不是前端框架

Electron 提供：

- Chromium 渲染网页
- Node.js 主进程
- 原生窗口
- IPC

它不提供 UI 组件。页面仍然是你的 HTML/CSS/JS。

## 第 1 课：主进程与服务生命周期

### 主进程职责

- 单实例锁
- 选择端口
- 启动 `server.js`
- 等待服务可访问
- 创建窗口
- 退出时杀掉服务进程树
- 写运行时文件，避免重复启动

### 关键代码概念

```js
const { app, BrowserWindow } = require('electron');

app.whenReady().then(async () => {
  await startServer();
  createWindow();
});
```

### 不要在主进程里写业务

主进程只做：

- 窗口
- 进程
- 菜单
- 系统集成

游戏扫描、数据存储仍然在本地 Node 服务里。

### 任务

- 开发模式启动 `server.js`
- 等待 `/api/ping` 成功
- 创建窗口
- 窗口关闭时停止服务

### 验收

- 启动桌面应用后网页可用
- 关闭窗口后 Node 进程退出
- 再次启动不会出现端口冲突

## 第 2 课：窗口、标题栏与 Preload

### 安全设置

必须：

```js
webPreferences: {
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false
}
```

不要让网页直接访问 Node。

### Preload

`preload.js` 只暴露白名单 API：

```js
contextBridge.exposeInMainWorld('hoshimiHost', {
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close')
});
```

页面只能调用这些方法，不能 `require('fs')`。

### 标题栏

当前项目：

- `titleBarStyle: 'hidden'`
- `titleBarOverlay`
- 自定义 46px 标题栏
- 浅色 / 深色同步

第一版可以先用系统标题栏，第二版再做自定义。

### 任务

- 最小化 / 最大化 / 关闭按钮
- 窗口尺寸记忆（可选）
- 外链交给系统浏览器
- 禁止页面内打开新 Electron 窗口

### 验收

- 窗口按钮有效
- `window.require` 是 undefined
- 页面不能读本地文件
- 外链在系统浏览器打开

## 第 3 课：打包

### 两种包

```text
安装版：Hoshimi-x.y-Setup.exe
绿色版：Hoshimi-x.y-Green.zip
```

### 绿色版结构

```text
Hoshimi/
  Hoshimi.exe
  resources/
    app/
      electron/
      server.js
      src/
      public/
      tools/
  data/  ← 首次启动生成，不随包发布
```

### 安装版

Inno Setup：

- 同一 AppId 识别旧版本
- `UsePreviousAppDir=yes`
- 升级保留 data
- 卸载时可清理 data
- 创建开始菜单和卸载入口

### 任务

- 用 Electron 打包出绿色目录
- 删除 `data/` 后能首次启动
- 安装版能覆盖升级
- 卸载规则明确

### 验收

- 绿色包解压即用
- 安装包安装后能启动
- 旧版本能被识别和覆盖
- data 不进入发布包
- 卸载行为符合预期

## 阶段验收

- [ ] Electron 能启动本地服务
- [ ] 窗口能加载页面
- [ ] `contextIsolation: true`
- [ ] `nodeIntegration: false`
- [ ] preload 只暴露白名单
- [ ] 关闭窗口后服务退出
- [ ] 外链走系统浏览器
- [ ] 能生成绿色包
- [ ] 能生成安装包
- [ ] 发布包不含 data 和 API Key

## 对照当前项目

| 你的实现 | 当前项目参考 |
| --- | --- |
| 主进程 | `electron/main.js` |
| preload | `electron/preload.js` |
| 页面通信 | `window.hoshimiHost` / IPC |
| 打包 | `scripts/package-desktop.ps1` |
| 安装包 | `installers/Hoshimi-4.2.iss` |
| 发布 | `.github` / 手动 Release |

当前项目还做了单实例、运行时文件、端口复用、原生主题、菜单和快捷键。第一版只做生命周期。

## 常见错误

### 页面里直接 `require('fs')`

`nodeIntegration: false` 会阻止。不要为了省事打开它。

### 关闭窗口后服务还在

监听 `window-all-closed`、`before-quit`，杀掉子进程树。

### 打包后路径错

`app.isPackaged` 下资源路径和开发模式不同。不要用 `__dirname` 猜。

### data 被打进发布包

打包脚本必须排除 `data/`。

### 外链在应用内打开

用 `setWindowOpenHandler` 交给 `shell.openExternal`。

下一课：[07 测试与迁移](07-测试与迁移.md)
