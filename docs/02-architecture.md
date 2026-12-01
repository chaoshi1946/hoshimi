# 架构说明

## 先看这张图

```mermaid
flowchart TB
  User[用户] --> Host[Hoshimi.exe<br/>.NET 9 WinForms]
  Host --> WebView[WebView2<br/>内嵌 Edge]
  WebView --> UI[public/<br/>原生 HTML/CSS/JS]
  Host -->|启动子进程| Node[runtime/node.exe<br/>server.js]
  UI -->|fetch /api/*| Node
  Node --> Store[(data/*.json<br/>covers/ 本地封面)]
  Node --> FS[游戏文件系统]
  Node --> Child[游戏 / 浏览器 / 资源管理器]
  Node --> Net[DeepSeek / VNDB / Bing / Tavily]
  Node -->|JSON-RPC| Aria2[tools/aria2/aria2c.exe]
  Aria2 --> NetDL[镜像 / 下载源]
  Node --> SevenZip[7-Zip]
```

**一句话分层**：宿主只负责窗口和生命周期；Node 负责业务与数据；浏览器端只负责状态快照和渲染；aria2/7-Zip 是下载链路上的可替换工具。

## 理解架构的三个关键词

1. **单机、单用户、单实例**：服务只绑定 `127.0.0.1`，没有账号、数据库或云同步。
2. **内存为运行态、JSON 为持久态**：服务启动时把数据读入内存；写入时原子替换 JSON。前端不拥有真实数据，只有 `/api/state` 快照。
3. **AI 与入口解耦**：AI 只写资料字段；入口由本地扫描规则决定。这是刻意的可靠性边界。

## 仓库分层

| 层 | 位置 | 责任 | 修改时先看 |
| --- | --- | --- | --- |
| 窗口宿主 | `host/Program.cs` | 窗口、WebView2、拉起 Node、F11、DWM 主题、关闭时清理 | 窗口行为/启动失败 |
| 本地服务 | `server.js` | HTTP API、扫描、启动、AI、封面、收藏、下载、持久化 | 业务规则/接口 |
| 前端 | `public/` | 页面、状态、交互、主题、轮询 | 页面/交互 |
| 下载引擎 | `tools/aria2/` | 开源 aria2 多连接/镜像下载；Node 通过 JSON-RPC 驱动 | 下载协议/进度 |
| 数据 | `data/` | 游戏索引、设置、收藏、下载、封面、日志 | 迁移/备份 |
| 测试 | `tests/` | 隔离 API 回归、无头 UI 烟测 | 改动后的回归 |

## 运行时边界

### Hoshimi.exe（宿主）

- 创建无边框/可缩放窗口与 WebView2，加载 `http://127.0.0.1:<port>/`。
- 优先复用已有本地服务；没有则用 `runtime/node.exe` 启动 `server.js --no-open --no-reuse`。
- 处理窗口控制消息（最小化/关闭/全屏/主题）和 F11。
- 关闭时先释放 WebView2，再杀子进程树，最后删除 `data/runtime.json`（仅在自有服务时）。

**不承担**业务逻辑、文件扫描或数据写入。

### Node 本地服务

`server.js` 是一个**按领域分节组织的单体服务**，不是微服务。它承担：

- HTTP 路由与静态文件；
- 领域服务：扫描、入口识别、启动/停止、AI、封面、收藏、下载；
- 持久化：JSON 读写与原子替换；
- 子进程：游戏、资源管理器、aria2 下载进程；
- 外部网络：DeepSeek / VNDB / Bing / Tavily / 封面下载。

选择单体是因为部署简单、数据一致性好、没有构建步骤；代价是文件较大，需要靠清晰的函数边界和测试来控制复杂度。

### 前端

`public/app.js` 是原生单页应用：

- `state`：当前 tab、游戏、收藏、下载、扫描、弹窗、主题等快照；
- `api()`：统一 fetch / 错误解析；
- `renderChrome()` / `renderView()`：顶栏、导航、页面；
- 事件委托：`data-action` → `handleAction()`；
- 轮询：扫描进度、下载进度、运行中游戏（低频）。

没有 React/Vue，也没有打包器；页面通过服务端静态文件直接更新。

## 模块依赖关系

```mermaid
flowchart LR
  Host[Host Program.cs] --> Node[server.js]
  Host --> Web[WebView2]
  Web --> Front[public/app.js]
  Front --> API[HTTP API]
  API --> Settings[settings]
  API --> Library[games/scan]
  API --> Collections[collections]
  API --> Downloads[downloads]
  API --> AI[AI/cover]
  Library --> Entry[entry detection]
  Library --> Catalog[catalog.json]
  Downloads --> Aria2[aria2c.exe]
  Aria2 --> NetDL[多镜像 / 下载源]
  AI --> Net[外部 API]
  Settings --> Store[(data)]
  Library --> Store
  Collections --> Store
  Downloads --> Store
```

**依赖方向**：前端只依赖 API；API 依赖领域服务、文件系统、子进程和网络；宿主只依赖 Node 与 WebView2；aria2 不知道前端存在，只通过本机 JSON-RPC 接受任务并被轮询。

## 请求与数据流

### 一般 API

```text
UI action → fetch /api/* → handleRequest → handleApi → 领域函数
→ 更新内存 → save*.json → sendJson → UI 更新 state/render
```

统一错误格式：`{ error, code, details }`。`AppError` 决定 4xx；非预期错误返回 500 并记录日志。

### 扫描

```text
POST /api/scan → startScan → runScan（后台异步）
→ 遍历主文件夹一级目录 → detectGameUnits → 入口打分
→ 冲突检测 → 更新 games → saveGames
→ UI 轮询 /api/scan/:id → 完成刷新 /api/state
```

扫描的“入口识别”是核心复杂度所在；它只读文件系统，不调用 AI。

### 启动

```text
POST /api/games/:id/launch
→ 校验 folder/entry → spawn（exe/bat/lnk，可选 UAC）
→ running Map 记录 pid → 前端显示运行状态
→ 进程退出 → 累计 playSeconds/playCount → saveGames
```

启动不阻塞 HTTP 请求；运行状态进入 `publicState()`。

### 下载

```text
POST /api/downloads
→ 链接校验 → task(links[]) → pumpDownloads
→ 全局最多 1 个任务；任务内链接串行
→ 启动内置 aria2 RPC → 轮询 tellStatus → 更新进度
→ 当前链接完成 → 下一链接
→ 全部完成 → 目标在主文件夹内？→ 7-Zip 解压 → 冲突/入库/回收
```

失败或 60 秒无进度时任务进入 `paused/error`，可继续或重试；aria2 的 `.aria2` 控制文件保留断点。

### AI / 封面

```text
UI enrich → API → 读设置中的 Key → 检索证据（VNDB/Bing/Tavily）
→ DeepSeek OpenAI 兼容接口 → 仅更新名称/原名/简介/标签/缓存
```

失败只影响资料字段，不影响游戏条目和启动。

## 数据模型

| 文件 | 内容 | 关键字段 |
| --- | --- | --- |
| `data/games.json` | 游戏索引 | id、folderPath、entry、candidates、name、description、tags、cover、playSeconds |
| `data/settings.json` | 用户配置 | root、monitorRoots、deepseek、autoEnrich、coverSources、download* |
| `data/collections.json` | 收藏夹 | folders[].id/name/system/gameIds |
| `data/downloads.json` | 下载历史/任务 | title、links[]、currentIndex、status、targetDir、createdGameIds |
| `data/catalog.json` | 内置精选/已知条目 | 按文件夹名匹配的名称、标签、封面 |
| `data/ai-cache.json` | AI 结果缓存 | 键值缓存，减少重复请求 |
| `data/covers/` | 封面副本 | 本地上传/联网下载的图片 |
| `data/logs/app.log` | 运行日志 | 错误、扫描、下载、宿主事件 |

写入采用临时文件 + rename，避免进程中断留下半截 JSON。`HOSHIMI_DATA_DIR` 可把整个数据目录指向临时路径，便于测试/迁移。

## 可靠性与安全

- **本地边界**：HTTP 只监听 `127.0.0.1`；写请求校验 Origin 为 `127.0.0.1/localhost`。
- **路径安全**：静态资源和图片路径做 `isInside` 校验；API 只接受明确目录/路径。
- **输入限制**：JSON 请求体上限 4 MB；下载只接受 https。
- **进程边界**：游戏通过 `spawn` 启动，不注入；aria2 通过本机 JSON-RPC 与 Node 通信。
- **失败隔离**：AI/封面/搜索失败不影响扫描、启动和本地数据；下载失败保留断点。
- **静态缓存**：静态文件/图片提供 ETag，条件请求返回 304；HTML/CSS/JS 使用 `no-cache` 重新验证，避免旧资源。
- **关闭清理**：服务关闭时终止下载子进程；宿主关闭时杀子进程树。

## 性能策略

- 扫描/下载/运行状态异步化，HTTP 请求不等待长任务。
- 游戏封面图 `loading="lazy"`；运行中游戏才低频轮询。
- 列表/网格是内存渲染，25–数百条规模不需要虚拟列表。
- 本地封面/API 图片缓存 1 小时，静态资源 ETag 重验证。
- 不引入数据库/打包器，减少启动和部署成本；大型库若达到数千条，下一步应做列表虚拟化与分页 API，而不是先换框架。

## 扩展点

| 想扩展 | 首选修改点 |
| --- | --- |
| 新游戏识别规则 | `server.js` 的入口扫描/打分函数与 `detectGameUnits` |
| 新数据字段 | `normalizeGame` + `publicGame` + 详情/编辑 UI + API 校验 |
| 新页面 | `public/app.js` 的 `TABS`、`renderChrome`、`renderView` |
| 新设置 | `openSettings` 数据模型、设置弹窗分栏、`POST /api/settings`、`publicSettings` |
| 新下载源 | `tools/aria2/` 与 Node 的 RPC 驱动；前端/API 不变 |
| 新主题 | `styles.css` 的 CSS 变量 + `html[data-theme]` 覆盖 |
| 新宿主行为 | `host/Program.cs` 的窗口/WebView 消息处理 |

## 已知架构取舍

- **单体 server.js**：部署简单、跨模块事务直接；代价是文件大，靠分节注释、函数命名和测试约束。
- **原生前端**：无构建、可直接改；代价是大型 UI 需要手动维护渲染和状态。
- **JSON 持久化**：透明、易备份；不适合高并发或多进程写入。星见是单实例本地应用，当前规模足够。
- **aria2 下载引擎**：使用成熟开源引擎的多连接/镜像能力；二进制随 `tools/` 分发，代价是包体增加约 8 MB。
