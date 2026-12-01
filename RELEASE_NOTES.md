# Hoshimi 发布说明

## 0.1（完全功能）

旧版单文件服务端 + 原版前端。

- 完整功能版本。
- 保留旧版 `server.js` 与 `public/`。
- 便携包包含 `Hoshimi.exe`、`runtime/`、`tools/`。
- 源码包包含服务端、前端、测试与宿主源码。
- 不包含 `data/`，首次启动会生成。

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
