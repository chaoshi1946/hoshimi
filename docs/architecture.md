# 分层说明

## 目标

旧版是单文件 `server.js`。迁移采用“行为不变、逐层抽出”的方式：

- `public/` 不重写，直接复用旧前端。
- 旧 API 由 `tests/api.test.js` 约束。
- 每抽出一层，先补单元测试，再替换调用。
- 旧项目 `D:\Game\galgame\Hoshimi` 及其 `data/` 只读。

## 目录

```text
server.js                         组装依赖、启动 HTTP、保留少量兼容适配器
src/server/
  config/                         路径、端口、工具位置
  shared/                         路径安全、错误类型、通用工具
  domain/                         纯模型与规则
    game/                         身份、入口评分、入口选择、工厂、冲突、修改/删除
    scanning/                     目录扫描、任务模型、扫描阶段
    cover/                        图片尺寸、封面服务
    downloads/                    下载任务模型与进度聚合
    settings/                     设置默认值与封面源归一化
    text/                         编码识别、HTML 清洗
    launcher/                     参数、启动目标与命令
  application/                    用例编排
    game/                         添加、修改、删除
    launch/                       启动与游玩时长
    scan/                         发现、检测、评分、合并、失效标记
    ai/                           上下文、提示词、补全、VNDB/Web、证据
    cover/                        封面选择与搜索规划
    downloads/                    下载任务创建
  infrastructure/                 外部依赖
    fs/                           JSON 原子读写、目录
    http/                         请求体、JSON 响应、Origin、静态文件
    ai/                           DeepSeek 客户端
    downloads/                    线路探测、工具查找
    images/                       图片下载、Bing 图片搜索
    persistence/                  游戏 / 收藏夹 / 下载仓储
    logging/                      日志
  http/                            HTTP 适配
    presenters/                   公开响应模型
    routes/                       路由模块
    request-handler.js            总入口、静态资源、错误兜底
```

## 请求链路

```text
HTTP 请求
  → http/request-handler
  → http/routes/*
  → application/*
  → domain/*
  → infrastructure/*（文件、JSON、ai、网络）
```

## 展示模型

API 字段集中在：

```text
http/presenters/
  game-presenter.js
  settings-presenter.js
  collection-presenter.js
  download-presenter.js
  state-presenter.js
```

路由不直接拼装公开字段，避免 API 形状散落。

## 仍在 server.js 的部分

以下逻辑仍保留在 `server.js`，但已经是“兼容适配器 / 长流程编排”，不是领域实现：

- 设置、游戏、收藏夹、下载任务的内存状态装载与保存。
- `handleApi` 的剩余端点分发（ping、state、设置测试、本地添加、对话框、打开数据目录、退出）。
- DeepSeek 连接测试。
- 游戏图片列表。
- WebView2 宿主的启动、浏览器/Edge 探测、窗口打开。
- HTTP 服务启动、端口探测、运行时文件、退出清理。

下载执行引擎、联网封面搜索、扫描执行、AI 补全、路由、展示模型、仓储和工具查找均已迁出。

这些剩余部分依赖 Windows 进程、本机工具和启动顺序，属于最后的组装层；`server.js` 已从约 4000 行降到约 1300 行。

## 测试

```bash
npm test
```

- 旧 API 契约：`tests/api.test.js` 8 项。
- 单元测试：170+ 项。
- 无第三方测试框架，使用 Node 内置 `node:test`。

## 打包

```bash
npm run package
```

输出：

```text
dist/Hoshimi/
dist/Hoshimi-portable.zip
```

详见 `docs/packaging.md`。
