# 模块实现与依赖

## 怎么读这一篇

先看每个模块的 **职责 / 上游 / 下游 / 改动入口**。  
标 `CORE` 的模块先理解；标 `COMPLEX` 的模块只需理解状态和边界；标 `SUPPORT` 的模块按需查。

| 优先级 | 模块 | 为什么重要 |
| --- | --- | --- |
| CORE | 库扫描与入口识别 | 没有它，其他功能都没有数据 |
| CORE | 启动与运行记录 | 决定“管理器”是否真的可用 |
| CORE | 数据与 API 边界 | 所有页面和自动化测试的底座 |
| IMPORTANT | 下载/解压/入库 | 最容易出现“文件系统副作用”的链路 |
| IMPORTANT | AI 补全 / 封面 | 外部网络多、失败面多，但必须只影响自身 |
| IMPORTANT | 收藏夹 | 数据引用关系，不能误删游戏 |
| SUPPORT | 前端壳/列表/详情/设置 | 页面多，靠状态和事件委托连接 |
| SUPPORT | 主题/窗口/宿主 | 影响体验但业务耦合低 |

---

## 1. 宿主进程 `host/Program.cs`

**职责**

- 单实例互斥；已有实例时激活前台窗口。
- 创建 WinForms 窗口 + WebView2，加载本地服务。
- 优先复用 `data/runtime.json` 中已在运行的星见服务；否则拉起 `runtime/node.exe`。
- F11/按钮切换全屏与窗口；把 WebView 消息转发为窗口操作。
- 关闭时释放 WebView、杀自有服务进程树、删除运行时文件。

**依赖**

- `Microsoft.Web.WebView2`
- `runtime/node.exe` / `server.js`
- Windows DWM API（标题栏/边框主题）

**改动入口**：窗口大小、标题栏、启动参数、F11、错误页。

**失败时看**：`data/logs/host.log`；服务未启动时 WebView 会显示错误页而不是白屏。

---

## 2. HTTP / API 层 `server.js`（`handleRequest` / `handleApi`）

**职责**

- 解析 URL 与 query；区分 `/api/*` 和静态资源。
- 统一 JSON 错误格式、Origin 校验、请求体大小限制。
- 静态文件：MIME、缓存头、ETag 条件请求、路径穿越检查。
- 把请求路由到领域函数，不在这里写业务规则。

**关键约束**

- 只监听 `127.0.0.1`。
- POST/PATCH/DELETE 的 Origin 必须是 `127.0.0.1/localhost`。
- `no-cache` + ETag：资源更新后浏览器能重新验证；未变化返回 304。

**改 API 时**：先改领域函数，再加路由；错误用 `AppError`，不要在路由里拼接半截业务状态。

---

## 3. 设置与持久化

**职责**

- `loadSettings` / `saveSettings`、`loadGames` / `saveGames`、收藏夹、下载记录。
- 原子写入：临时文件 + rename；失败时保留可读性。
- `publicSettings` 只返回 `hasKey/fromEnv`，不返回 API Key 明文。
- `HOSHIMI_DATA_DIR` 允许把数据目录指向临时路径，测试不会碰真实库。

**依赖**：`data/*.json`、`covers/`。

**改字段时**：同步 `DEFAULT_SETTINGS` → `load*` 默认合并 → `public*` → 前端设置页/详情页 → API 校验 → 测试。

---

## 4. 库扫描与入口识别 `CORE`

**职责**

- 遍历 `monitoredRoots()` 的一级子文件夹；多应用目录拆为独立单元。
- 收集候选入口（2–3 层），过滤补丁/备份/运行时目录。
- 打分：汉化/中文字样、文件名相似度、README 指向、大小/根目录/64 位、工具降权。
- 冲突检测（同路径、同签名、明显同名）；扫描中新单元冲突则跳过并记录。
- 只对新增且未匹配内置条目的游戏触发自动 AI（配置开启时）。

**上游**：设置中的主文件夹、文件系统、`catalog.json`。  
**下游**：`games.json`、游戏列表/详情、AI、封面、收藏、启动。

**阅读重点**

1. `detectGameUnits`：单元边界。
2. 入口打分与 `chooseEntry`：为什么选这个 exe。
3. `runScan`：异步作业、进度、缺失处理、冲突跳过。
4. `findGameConflicts` / `removeConflictingGames`：覆盖语义（只删索引）。

**失败面**：目录无入口 → “未设入口”；路径消失 → “待修复”，但仍保留索引供用户修复。

---

## 5. 启动与运行记录 `CORE`

**职责**

- 校验入口文件仍然存在。
- `.exe` 直接 spawn；`.bat/.cmd` 隐藏 cmd；`.lnk` Shell；管理员选项触发 UAC。
- 运行中 map 保存 pid/startedAt；前端轮询运行状态。
- 进程退出后计算时长，写入 playCount/playSeconds/lastPlayedAt；短于 3 秒不计入有效游玩。

**依赖**：游戏索引、Windows Shell、进程 API。  
**下游**：运行徽标、最近游玩、详情页记录、首页 banner 选择。

**边界**：不修改游戏文件、不注入；游戏黑屏/乱码由游戏自身区域设置决定。

---

## 6. 下载 / 解压 / 入库 `IMPORTANT`

**职责**

- 接收一组 https 链接，创建一个含 `links[]` 的任务。
- 全局 `pumpDownloads` 最多一个活动任务；任务内链接严格串行；同一链接的多个服务器由 aria2 自适应选择。
- 每个链接可带多个镜像 URL；Node 为当前下载启动一个内置 aria2 进程，通过 JSON-RPC 添加 URI、轮询进度。
- 当前链接完成后推进下一段；全部完成后才进入解压。
- 目标在主文件夹内：7-Zip 解压、冲突检测、加库、压缩包送回收站；外部：只下载。
- 暂停/继续（保留 `.part`）、取消、重试、60 秒无进度自动暂停。

**上游**：设置（目标目录/自动解压/入库）、内置 aria2、内置 7-Zip。  
**下游**：`downloads.json`、游戏索引、回收站、前端任务卡片。

**必须保持的约定**

- 前端只创建任务，不直接操作文件。
- 多链接任务的“完成”是**全部链接完成**，不是单个链接完成。
- 失败/暂停后 `.part` 和分块状态必须保留。
- 解压外层取第一个压缩包名；明显外层目录才扁平化。

**改动入口**：`createDownloadTask`、`startDownloadTask`、`handleDownloadEvent`、`processDownloadedTask`、`extractArchiveBatch`。

---

## 7. AI 资料补全 `IMPORTANT`

**职责**

- 汇总本地线索（文件夹、exe 版本、README、已有资料）。
- 先查 VNDB / Bing（和封面用的 Tavily）再调用 DeepSeek；无证据时允许模型知识兜底，但要求“能确定才写”。
- 只写名称/原名/简介/标签；写缓存 `ai-cache.json`。
- Key 只存本机；设置页不回显。

**依赖**：设置中的 DeepSeek Key/Base URL/Model、可选搜索 Key、网络。  
**下游**：`games.json` 资料字段、详情页、搜索/标签。

**失败面**：无 Key → 按钮禁用/提示；网络/接口失败 → 只显示错误，不改入口和已有资料。

---

## 8. 封面与封面库 `IMPORTANT`

**职责**

- 搜索可信页面，读取页面 `og:image`，做尺寸/相关性/去重/当前封面过滤。
- 下载到 `data/covers/`；候选最多 10 张；支持本地上传/删除/激活。
- 不读取游戏目录图片，避免截图/CG 混入。

**依赖**：搜索 Key、VNDB/Bing/Tavily、网络；本地文件选择器。  
**下游**：`game.coverUrl`/`coverOptions`、首页 banner、详情页。

**边界**：封面搜索失败不阻塞 AI 资料或启动；未配置搜索 Key 时只禁用联网路径。

---

## 9. 收藏夹 `IMPORTANT`

**职责**

- `collections.json` 保存文件夹和 gameIds。
- 默认「我的收藏」固定 id `default`，不可删除/重命名；普通星标与默认收藏夹同步。
- 自定义收藏夹可增删改；移除游戏只删引用，不删游戏索引/文件。
- 收藏夹页面只负责展示和选择器；排序/搜索复用全局游戏列表。

**依赖**：游戏索引。  
**下游**：收藏页、星标、默认收藏计数。

---

## 10. 前端外壳、页面与交互 `SUPPORT`

### 10.1 外壳与状态

- `public/index.html`：侧栏、顶栏、视图容器、弹窗/抽屉根节点、SVG 图标表。
- `app.js` 顶部 `state`：一次性快照 + UI 临时状态。
- `api()`：统一 JSON 请求/错误；`applyState` 接收 `/api/state`。
- 事件委托：`onDocumentClick` 找 `[data-action]` → `handleAction`。
- 页面路由：tab + hash（`#settings/ai`、`#game/:id`、`#collection/:id`）。

### 10.2 页面

| 页面 | 渲染函数 | 说明 |
| --- | --- | --- |
| 全部/最近/待修复 | `renderView` + `renderShelf` | 网格/列表、搜索、排序、banner |
| 游戏详情 | `renderGamePage` | 全宽 hero、简介、资料、游玩记录 |
| 收藏夹总览/内部 | `renderCollectionsOverview` / `renderCollectionView` | 卡片 + 空状态 |
| 获取游戏 | `renderAcquisitionPage` | 主文件夹 → 自由选择 → 下载 |
| 设置 | `renderSettingsModal` | 左侧分类 + 右侧内容 + 固定底栏 |
| 编辑/封面抽屉 | `renderDrawer` / `renderCoverDrawer` | 保存前用 draft，不直接改 state |

### 10.3 样式

- `styles.css` 使用 CSS 变量定义深/浅主题；`html[data-theme="light"]` 做覆盖。
- 日间主题的列表行、设置弹窗、下载卡、标题栏都有独立覆盖；新增组件必须检查浅色对比。
- 设置页/获取页等“已有导航”的页面不再放重复的大标题，避免抢注意力。

**失败面**：全局 `error` / `unhandledrejection` 会记录 console，并在启动后以 toast 提示界面异常，避免白屏无反馈。

---

## 11. 下载工具 `tools/`

### `aria2/aria2c.exe` 与 `7zip/`

- aria2 是随包分发的开源多协议下载器；7-Zip 负责解压。两者都不依赖系统安装。
- Node 用本机 JSON-RPC 启动 aria2，添加一组镜像 URI，轮询 `tellStatus`。
- aria2 使用 `uri-selector=adaptive`，在多镜像/多连接间按实际吞吐自动选择。
- 支持多连接、HTTP Range 和 `.aria2` 控制文件断点续传。
- Node 把 `completedLength/totalLength/downloadSpeed/connections` 映射为任务进度。
- 7-Zip 只作为本地解压器；压缩包仍由 Node 负责回收与入库。

**约定**：Node 与 aria2 之间只通过本机 JSON-RPC 通信；任务层只消费 `tellStatus` 的标准字段，方便以后替换下载器。

---

## 12. 测试与数据隔离

| 层 | 文件 | 目的 |
| --- | --- | --- |
| API | `tests/api.test.js` | 临时数据目录启动服务，测扫描/冲突/收藏/设置/下载校验/安全/ETag |
| UI | `tests/ui-smoke.ps1` | 用无头 Edge 对主要页面截图并检查非空，覆盖浅色/深色/设置分栏/异常 hash |
| 手动 | 见测试报告 | 真实下载、7-Zip、窗口、AI/封面等外部链路 |

**隔离原则**：测试服务使用 `HOSHIMI_DATA_DIR=<temp>`、`--no-open --no-reuse --port=<free>`，不读取/写入真实 `data/`。

---

## 最短改代码路线

| 想改 | 先看 | 再改 | 最后验证 |
| --- | --- | --- | --- |
| 页面样式 | `styles.css` 变量 + 对应页面 render | 浅色/深色覆盖 | UI 截图烟测 |
| 扫描规则 | `detectGameUnits` / `chooseEntry` | 测试 fixture 加入口 | API 扫描测试 |
| 下载行为 | `startDownloadTask` / worker 协议 | 保持串行/断点 | 手动下载 + 任务卡片 |
| 设置字段 | `DEFAULT_SETTINGS` / `loadSettings` / `publicSettings` | 设置页 + API | `npm test` |
| 新 API | `handleApi` + 领域函数 | 错误码/校验 | API 回归 |
| 宿主行为 | `host/Program.cs` | 重新 publish | 实机窗口验证 |
