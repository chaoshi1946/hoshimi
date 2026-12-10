<div align="center">

# 星见 · Hoshimi

**把散落在硬盘里的 Galgame，收进一个干净的本地库。**

扫描 · 整理 · AI 补全 · 启动 · 下载解压

**现代美观 UI 界面 · CF 下载线路选择 · AI 资料补全 · 本地文件管理**

[![Release](https://img.shields.io/github/v/release/chaoshi1946/hoshimi?style=flat-square)](https://github.com/chaoshi1946/hoshimi/releases)
[![Platform](https://img.shields.io/badge/platform-Windows-5f8df8?style=flat-square)](#)
[![Electron](https://img.shields.io/badge/Electron-44-9b8cff?style=flat-square)](#)
[![Node](https://img.shields.io/badge/Node.js-20%2B-3c873a?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-f4c95d?style=flat-square)](LICENSE)

[下载](#下载) · [三大能力](#三大能力) · [截图](#截图) · [程序启动](#程序启动) · [技术栈](#技术栈)

</div>

星见（Hoshimi）是一个 Windows 本地 Galgame 库管理器。

它不提供游戏，也不修改游戏文件。它有一个**现代美观的 UI 界面**，支持浅色 / 深色主题、封面墙、详情页与原生桌面窗口；下载模块内置 **CF（Cloudflare）下载线路选择**，自动解析多条线路并测速，选择最快的一条。

三大核心能力：

- **AI 资料补全**：自动补全名称、会社、年份、简介、标签与封面
- **本地文件管理**：扫描、审核入库、入口识别、启动与库健康检查
- **下载与解压**：aria2 下载，7-Zip 自动解压，解压后加入游戏库

所有数据都保存在本机，不需要注册账号，不依赖云端服务。

## 截图

![星见主界面](docs/preview.png)

| 游戏详情 | 浅色主题 |
| --- | --- |
| ![游戏详情](docs/preview-detail.png) | ![浅色主题](docs/preview-light.png) |

## 下载

前往 [Releases](https://github.com/chaoshi1946/hoshimi/releases/latest) 下载：

```text
Hoshimi-4.3.4-Setup.exe    安装版（推荐）
Hoshimi-4.3.4-Green.zip    绿色版，解压即用
```

首次启动会引导你设置游戏主目录。没有主目录时，星见会在自己的 `data/library` 下创建一个默认目录。

## 三大能力

### 01 · AI 资料补全

导入游戏后，可以让 AI 自动补全：

- 中文名、原名、会社、发行年
- 简介、标签、封面
- 不确定的字段留空，不覆盖已手填内容

资料来自 DeepSeek 模型、VNDB 和可选的 Tavily 网络搜索。没有 API Key 也能正常扫描、整理和启动；AI 只是增强，不会阻塞主流程。Key 只保存在本机。

![AI 服务配置](docs/preview-ai.png)

### 02 · 本地文件管理

- **扫描导入**：清晰扫描只认一级目录；严格扫描递归识别启动器、Unreal / Unity 安装结构和嵌套入口
- **审核入库**：先给候选，勾选后才写入；重复目录、已在库目录会被标记
- **启动游戏**：从库内直接启动，记录运行状态和游玩时间
- **库健康检查**：刷新库时检查所有已入库游戏的文件夹和入口是否还存在
- **整理**：搜索、标签、收藏、最近游玩、浅色 / 深色主题

| 库目录与下载 | 扫描审核 |
| --- | --- |
| ![获取游戏](docs/preview-acquire.png) | ![扫描审核](docs/preview-import.png) |

### 03 · 下载与解压

- 粘贴下载链接，创建下载任务
- 调用 aria2 下载，支持线路选择
- **CF（Cloudflare）下载选择机制**：解析候选 IP / 线路并测速，自动选择最快线路
- 下载完成后调用 7-Zip 自动解压
- 解压后识别游戏目录并加入库
- 任务进度、失败原因、重试和右下角操作提示

![下载任务](docs/preview-download.png)

## 游戏导入机制

星见不会把目录里的所有文件直接倒进游戏库。导入始终是：

```text
选择主目录 → 扫描 → 候选审核 → 勾选确认 → 写入游戏库
```

### 三种导入方式

| 方式 | 扫描范围 | 适合场景 |
| --- | --- | --- |
| **刷新库（清晰扫描）** | 每个主目录的**直接子目录**，不递归 | 日常整理；只认一级游戏文件夹 |
| **扫描目录（严格）** | 递归查找，但只返回能确认启动入口的游戏 | 目录层级较深、启动器/合集较多时 |
| **添加主库并扫描** | 新主库的清晰扫描 + 严格扫描 | 第一次添加一个游戏盘 |

清晰扫描会把主目录下每个平级目录都列出来，**即使它不像游戏**，方便你手动排除杂物；但它不会自动展开子目录，也不会自动入库。

严格扫描只保留高可信、能找到真实入口的游戏，并会处理：

- 外层是启动器、内部才是游戏的目录
- Unreal / Unity 等安装在子目录里的游戏
- 安装型游戏根目录与嵌套启动器
- 重复目录、已在库目录
- 卸载器、反作弊、依赖、工具等非游戏文件

审核阶段：

- 高可信候选默认勾选
- 无启动器、低可信、疑似重复的候选默认不勾选
- 已在库的目录会被禁用
- 未勾选的内容不会进入游戏库

导入后如果开启了 AI 补全，会在后台补全资料；失败也不会影响游戏本身。

刷新库还会顺便检查**所有已入库游戏**的文件夹和启动入口是否仍然存在，并在扫描结果里显示失效数量。

## 程序启动

### 从源码运行

需要 Node.js 20+。

```powershell
git clone https://github.com/chaoshi1946/hoshimi.git
cd hoshimi
node server.js --no-open --port=47860
```

打开 <http://127.0.0.1:47860>。

### 桌面模式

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
