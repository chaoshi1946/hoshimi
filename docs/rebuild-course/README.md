# 星见复现课

> 从当前 Hoshimi 4.2 出发，独立复刻一个本地 Galgame 管理器，并掌握 JavaScript、前端机制、Node.js 后端、Electron 桌面应用与分层架构。

## 这门课适合谁

你已经具备：

- C 语言基础
- Java 基础
- 了解 Spring Boot，但还不熟悉完整 Web 开发
- 能看懂变量、函数、对象、数据库、HTTP 这些基本概念

你暂时不熟悉：

- JavaScript 的模块、异步、事件循环
- 浏览器 DOM、状态驱动渲染、事件委托
- Node.js 的文件系统、子进程、HTTP 服务
- 前端工程和桌面应用
- 大型项目的分层与边界设计

这门课按这个基础设计。

## 先说明：这个项目没有前端框架

Hoshimi 没有使用 React、Vue、Angular，也没有使用 Express、NestJS。

当前技术栈是：

| 层 | 技术 |
| --- | --- |
| 后端 | Node.js 20+、原生 `http`、CommonJS |
| 前端 | 原生 HTML / CSS / JavaScript |
| 前端交互 | `state` 对象、模板字符串、事件委托、hash 路由 |
| 数据 | JSON 文件、临时文件 + rename 原子写入 |
| 桌面 | Electron 44 |
| 测试 | Node 内置 `node:test`、API 烟测 |
| 打包 | 便携目录 + Inno Setup 安装包 |

所以“学习当前项目的前端框架”这句话需要修正：

> 我们学习的是这个项目实际使用的机制——状态、渲染、路由、事件、组件边界。掌握机制之后，再学 Vue/React 或把后端迁移到 Spring Boot，才有意义。

## 最终要交付什么

在独立目录中复刻一个可运行的最小 Hoshimi：

```text
hoshimi-rebuild/
  server.js
  public/
  src/
  data/
```

完成标准：

- 能启动 HTTP 服务并打开界面
- 能显示游戏列表
- 能手动添加、编辑、删除游戏
- 能扫描目录并审核导入
- 能启动游戏
- 能创建下载任务并显示进度
- 能接入 AI 补全，失败不影响主流程
- 能打包成 Electron 桌面应用
- 有一组可重复运行的测试

不是原样抄 14,000 行后端和 11,000 行前端，而是用更小的代码复刻同一条核心链路。

## 课程结构

| 阶段 | 主题 | 建议课时 | 产物 |
| --- | --- | ---: | --- |
| 00 | 认识系统 | 2 | 代码地图 + 请求链路 |
| 01 | Node 最小站 | 4 | HTTP 服务、静态资源、JSON API |
| 02 | 前端壳 | 5 | 页面框架、状态渲染、路由、事件 |
| 03 | 游戏领域 | 5 | 游戏 CRUD、JSON 仓储、数据持久化 |
| 04 | 扫描与启动 | 6 | 目录扫描、入口识别、子进程启动 |
| 05 | 下载与 AI | 5 | 下载任务、解压、AI 补全 |
| 06 | Electron | 3 | 桌面窗口、服务生命周期、安装包 |
| 07 | 测试与迁移 | 3 | 自动化测试、分层重构、Spring Boot 映射 |

按每周 3 次、每次 60–90 分钟计算，约 8–10 周。

## 教学方式

每个小课固定四步：

1. **概念**：先讲清楚要解决的问题和对应机制。
2. **读代码**：只看当前项目的相关文件，不做全量阅读。
3. **动手**：在 `hoshimi-rebuild` 中实现一个很小的垂直切片。
4. **验收**：运行命令、提交结果、代码 review，通过后进入下一课。

约定：

- 不复制整段项目源码。
- 不提前做 Electron、AI、下载这些后面的功能。
- 每阶段必须通过验收，再进入下一阶段。
- 遇到错误先保留完整报错和复现步骤。
- 每个阶段结束写一段复盘：我学到了什么、哪里还模糊。

## 目录

- [00 认识系统](00-系统认识.md)
- [01 Node 最小站](01-Node最小站.md)
- [02 前端壳](02-前端壳.md)
- [03 游戏领域](03-游戏领域.md)
- [04 扫描与启动](04-扫描与启动.md)
- [05 下载与 AI](05-下载与AI.md)
- [06 Electron](06-Electron.md)
- [07 测试与迁移](07-测试与迁移.md)
- [代码地图](reference/代码地图.md)
- [术语表](reference/术语表.md)
- [作业提交模板](reference/作业提交模板.md)
- [学习进度](progress.md)

## 环境要求

- Windows 10/11
- Node.js 20 或更高
- 浏览器：Edge 或 Chrome
- 后续阶段才需要：Electron 依赖、Inno Setup、aria2、7-Zip

先确认：

```powershell
node -v
npm -v
```

当前项目是零运行时 npm 依赖，学习阶段不要急着安装框架。

## 当前项目运行方式

在源码目录：

```powershell
cd D:\Code\Project
node server.js --no-open --port=47860
```

打开：

```text
http://127.0.0.1:47860
```

数据目录默认在项目下的 `data/`；测试时可以用环境变量指向临时目录：

```powershell
$env:HOSHIMI_DATA_DIR='D:\Code\learning\data-test'
node server.js --no-open --port=47861
```

不要把测试数据写进真实游戏库。

## 学习目录

不要修改发布项目。新建：

```text
D:\Code\learning\hoshimi-rebuild
```

每个阶段在独立分支或独立目录中完成。推荐用 Git 记录：

```powershell
cd D:\Code\learning\hoshimi-rebuild
git init
git add .
git commit -m "stage 01: node minimal server"
```

## 毕业标准

完成课程后，你应该能独立回答：

1. 浏览器输入一个 URL 后，请求如何到达后端并返回 JSON？
2. 为什么这个项目选择原生 Node 和原生前端？代价是什么？
3. `state`、`render`、事件委托、hash 路由之间如何配合？
4. 领域模型、应用服务、仓储、presenter 的边界在哪里？
5. 文件系统、子进程、网络请求失败时如何隔离？
6. Electron 主进程为什么要管理 Node 服务生命周期？
7. 如果把后端迁移到 Spring Boot，哪些层可以一一对应？

## 第一件事

打开 [00-系统认识.md](00-系统认识.md)，完成第 0 课作业。

有任何报错，直接发：

```text
操作步骤：
完整报错：
已经尝试过：
```

不要只发“跑不起来”。
