# Server 分层

这是从旧 `server.js` 直接迁移出来的服务端目录。

迁移规则：

- 旧前端 `public/` 不改。
- 旧 API 测试 `tests/api.test.js` 是契约。
- 每次只抽一个边界，抽完立即可回退。
- `server.js` 暂时保留旧实现，逐步变薄。

当前已抽出的模块：

```text
src/server/config/paths.js                         应用路径、数据目录、工具目录常量
src/server/infrastructure/fs/json-store.js        JSON 原子读写
src/server/infrastructure/fs/directories.js       数据目录初始化
src/server/infrastructure/logging/logger.js       文件与控制台日志
src/server/shared/path-utils.js                   路径安全、相对路径、自然排序
src/server/shared/errors.js                       AppError 契约
src/server/domain/text/decoder.js                 编码识别、文本评分、HTML 清洗
src/server/domain/game/identity.js                游戏 ID、目录名清理、配色
src/server/domain/game/entry-scoring.js           入口评分、README 指向、入口名称归一化
src/server/domain/game/entry.js                   启动入口选择与回退
src/server/domain/game/factory.js                 从扫描结果创建游戏
src/server/domain/scanning/folder-scanner.js      目录扫描、README 收集、入口检测、签名
src/server/domain/scanning/scan-job.js           扫描任务模型、摘要、取消
src/server/domain/game/conflicts.js               重复游戏检测
src/server/domain/game/model.js                   游戏对象规范化
src/server/domain/cover/image.js                  封面哈希与图片尺寸
src/server/infrastructure/persistence/json-game-repository.js 游戏 JSON 仓储
src/server/infrastructure/persistence/json-collection-repository.js 收藏夹 JSON 仓储
src/server/infrastructure/persistence/json-download-repository.js 下载任务 JSON 仓储与中断恢复
src/server/domain/settings/defaults.js                  设置默认值与封面源归一化
src/server/domain/launcher/args.js                启动参数解析
src/server/domain/launcher/launch-spec.js         启动目标校验与命令构建
src/server/application/launch/launch-service.js   启动、运行跟踪、游玩时长
src/server/application/game/update-game.js        游戏字段修改与校验
src/server/application/game/delete-game.js        游戏移除与运行保护
src/server/application/game/add-local-games.js    本地目录添加游戏
src/server/application/ai/enrich-games.js         AI 补全用例
src/server/application/ai/ai-prompts.js            AI 提示词 / JSON 解析 / 结果应用
src/server/application/ai/context.js              AI 上下文 / README 提取
src/server/application/ai/vndb-client.js           VNDB 检索与证据模型
src/server/application/ai/web-search.js            Bing / Tavily 检索
src/server/application/ai/evidence.js              网络证据汇总
src/server/application/cover/cover-service.js     封面选择与封面候选
src/server/application/cover/search-planner.js    封面查询 / 站点判定 / 页面图片
src/server/application/cover/cover-search.js      联网封面多阶段搜索
src/server/application/downloads/create-download-task.js 下载任务创建与校验
src/server/application/downloads/download-engine.js      aria2 / 7-Zip / 入库执行引擎
src/server/application/scan/scan-service.js           扫描任务启动与执行
src/server/infrastructure/windows/shell.js            资源管理器 / 文件对话框 / PowerShell
src/server/domain/downloads/model.js             下载进度 / 日志 / 聚合
src/server/infrastructure/downloads/route-probe.js 下载线路探测 / Cloudflare / 代理
src/server/infrastructure/images/image-search.js 图片下载 / Bing 图片搜索
src/server/infrastructure/downloads/tools.js       aria2 / 7-Zip 查找与压缩包判定
src/server/application/scan/discover-entries.js   主文件夹条目发现
src/server/application/scan/detect-scan-entries.js 并发入口检测
src/server/application/scan/rescore-units.js      元数据回填后重新评分
src/server/application/scan/mark-missing.js       失效游戏标记
src/server/application/scan/refresh-game.js       扫描时刷新已有游戏
src/server/application/scan/prepare-new-game.js  扫描时准备新游戏
src/server/http/presenters/game-presenter.js     游戏 API 展示模型
src/server/http/presenters/settings-presenter.js 设置 API 展示模型
src/server/http/presenters/collection-presenter.js 收藏夹 API 展示模型
src/server/http/presenters/download-presenter.js 下载任务 API 展示模型
src/server/http/presenters/state-presenter.js 完整状态组合
src/server/infrastructure/http/body.js             JSON 请求体
src/server/infrastructure/http/response.js         JSON 响应
src/server/infrastructure/http/origin.js           本地来源校验
src/server/infrastructure/http/static-file.js      静态文件与 ETag
src/server/infrastructure/ai/deepseek-client.js   DeepSeek 对话客户端
src/server/http/request-handler.js                总请求入口 / 静态资源 / 错误兜底
src/server/http/routes/collections.js             收藏夹路由
src/server/http/routes/settings.js                设置路由
src/server/http/routes/roots.js                   主文件夹与目录浏览路由
src/server/http/routes/scans.js                   扫描任务路由
src/server/http/routes/games.js                   游戏编辑/删除/启动路由
src/server/http/routes/game-extra.js              封面/图片/AI/重识别路由
src/server/http/routes/downloads.js               下载列表/创建/追加/动作/删除路由
```

计划中的目录：

```text
src/server/domain
src/server/application
src/server/infrastructure
src/server/http
src/server/composition
```

依赖方向：

```text
http -> application -> domain
infrastructure -> domain
composition -> 所有实现
```

禁止：

- domain 依赖 HTTP、文件系统或 `public/`
- 路由直接操作全局 JSON
- 为“更现代”改变旧 API 行为
