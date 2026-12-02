# Hoshimi 发布说明

## 0.1（完全功能）

旧版单文件服务端 + 原版前端。

- 完整功能版本。
- 保留旧版 `server.js` 与 `public/`。
- 便携包包含 `Hoshimi.exe`、`runtime/`、`tools/`。
- 源码包包含服务端、前端、测试与宿主源码。
- 不包含 `data/`，首次启动会生成。

## 2.1（Electron 桌面版）

- 窗口宿主改为 Electron 44.7 原生窗口壳，使用 titleBarStyle: hidden + titleBarOverlay。
- 支持 Windows 11 原生 Snap Layouts、区域预览、Snap Assist 与原生窗口按钮。
- 修复副屏最大化、拖拽最大化、最小化后窗口消失和任务栏覆盖问题。
- 标题栏恢复 46px DSH 风格渐变，支持浅色 / 深色主题和标题栏应用菜单。
- 侧边栏宽度不足 1100px 时自动收起；展开时恢复用户偏好。
- 收起状态显示 LIB 与紧凑版本号 v2.1.0。
- 修复侧栏收起时导航、logo、分割线的高度跳变。
- 收藏改为局部更新，不再刷新整个游戏列表或丢失滚动位置。
- 点击侧栏 logo 返回全部游戏；已在全部游戏页时刷新当前列表。
- 开发者工具移至「应用」菜单，快捷键 Ctrl + Shift + I；F12 已屏蔽。
- 获取游戏页移除不直观的批量选择，保留单个本地目录添加。
- 浅色主题启动加载动画与原生标题栏同步配色。
- 新增 Inno Setup 安装包，内置 Electron 运行时，无需单独安装 Node / Electron；保留 data 目录，提供开始菜单和卸载入口。
## 1.1（重构版）

在不改变前端 DOM / CSS / 交互和旧 API 行为的前提下，完成服务端分层迁移。

- `public/` 与旧版逐文件哈希一致。
- 服务端拆为 67 个模块：config / domain / application / infrastructure / http / shared。
- 下载执行、联网封面、扫描执行、AI 补全、路由、展示模型、仓储已迁出 `server.js`。
- 旧 API 回归 8/8 通过。
- 整体测试 185/185 通过。
- 便携包包含 `Hoshimi.exe`、`runtime/`、`tools/`。
- 源码包包含服务端、前端、测试、文档、打包脚本与宿主源码。
- 不包含 `data/`，首次启动会生成。
- 打包命令：`npm run package`。

## 数据

两个发布包都不包含个人数据、游戏库、封面缓存、API Key 或运行日志。旧数据需要单独导入。
