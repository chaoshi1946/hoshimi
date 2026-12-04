<div align="center">

# 星见 · Hoshimi

**把散落在硬盘里的 Galgame，收进一个干净的本地库。**

扫描 · 整理 · AI 补全 · 启动 · 下载解压

[![Release](https://img.shields.io/github/v/release/chaoshi1946/hoshimi?style=flat-square)](https://github.com/chaoshi1946/hoshimi/releases)
[![Platform](https://img.shields.io/badge/platform-Windows-5f8df8?style=flat-square)](#)
[![Electron](https://img.shields.io/badge/Electron-44-9b8cff?style=flat-square)](#)
[![Node](https://img.shields.io/badge/Node.js-20%2B-3c873a?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-f4c95d?style=flat-square)](LICENSE)

[下载安装包](https://github.com/chaoshi1946/hoshimi/releases/latest) · [快速开始](#快速开始) · [文档](docs/README.md) · [复现课程](docs/rebuild-course/README.md)

</div>

![星见主界面](docs/preview.png)

## 它是什么

星见是一个 Windows 本地 Galgame 库管理器。

它不提供游戏，也不修改游戏文件。它只做三件事：**找到你的游戏、整理你的资料、启动你的游戏。**

所有数据都保存在本机，不需要注册账号，不依赖云端服务。

## 功能

- **扫描导入**：扫描主目录，识别游戏文件夹与启动入口，确认后再入库
- **资料整理**：封面、会社、发行年、标签、简介、收藏与最近游玩
- **AI 补全**：接入 DeepSeek，自动补全缺失资料；可选 Tavily 搜索
- **启动游戏**：从库内直接启动，记录运行状态与游玩时间
- **下载解压**：创建下载任务，自动调用 aria2 / 7-Zip，解压后加入游戏库
- **桌面体验**：Electron 原生窗口，支持浅色 / 深色主题与自定义标题栏

## 界面

| 游戏详情 | 浅色主题 |
| --- | --- |
| ![游戏详情](docs/preview-detail.png) | ![浅色主题](docs/preview-light.png) |

## 快速开始

### 下载

前往 [Releases](https://github.com/chaoshi1946/hoshimi/releases/latest) 下载：

```text
Hoshimi-4.2-Setup.exe    安装版（推荐）
Hoshimi-4.2-Green.zip    绿色版，解压即用
```

首次启动会引导你设置游戏主目录。没有主目录时，星见会在自己的 `data/library` 下创建一个默认目录。

### 从源码运行

需要 Node.js 20+。

```powershell
git clone https://github.com/chaoshi1946/hoshimi.git
cd hoshimi
node server.js --no-open
```

打开 <http://127.0.0.1:47860>。

桌面模式：

```powershell
npm install
npm run desktop
```

### 测试

```powershell
npm test
```

## 技术栈

```text
Electron 44 · Node.js · Vanilla JavaScript · CSS
零运行时 npm 依赖 · JSON 本地存储 · node:test
```

没有 React / Vue，也没有 Express。前端使用原生 DOM、状态驱动渲染、事件委托和 hash 路由，后端使用 Node 原生 `http` 与分层结构。

## 文档

- [项目文档](docs/README.md)
- [架构说明](docs/architecture.md)
- [从零复现课程](docs/rebuild-course/README.md)
- [发布说明](RELEASE_NOTES.md)

## 声明

星见只是本地文件管理器与启动器，不包含、不分发任何游戏内容。游戏版权归各自权利方所有，请确保你拥有所启动游戏的合法使用权。

## License

[MIT](LICENSE) © 2026 chaoshi1946
