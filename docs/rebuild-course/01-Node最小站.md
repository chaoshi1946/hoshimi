# 01 · Node 最小站

> 课时：4 次，每次 60–90 分钟  
> 前置：完成 00，能运行当前项目  
> 产物：零依赖 Node 网站，提供静态页面和 `/api/ping`

## 本阶段目标

从空目录实现一个可运行的 Node HTTP 服务：

```text
GET /                → public/index.html
GET /styles.css      → 静态 CSS
GET /app.js          → 静态 JS
GET /api/ping        → {"ok":true}
GET /api/state       → 最小应用状态
其他 /api/*           → JSON 404
其他静态路径          → 404 或 403
```

只使用 Node 内置模块。

禁止安装：

- Express
- Koa
- NestJS
- React / Vue
- 任何模板引擎

## 为什么要先写原生 HTTP

因为当前 Hoshimi 就是这样做的。

框架会帮你隐藏：

- 请求体读取
- 路由匹配
- MIME 类型
- 错误响应
- 静态文件安全

如果你先学框架，你会以为这些是“框架魔法”。先写一遍，你才知道框架替你做了什么。

## 第 1 课：JavaScript 最小复习

你已会 C 和 Java，用对比的方式学。

### 变量与类型

```js
const name = 'Hoshimi';
let count = 0;
```

- `const` 不是“常量对象”，而是不能重新绑定变量
- 对象内容仍然可以改
- JS 是动态类型，但不要因此不设计数据结构

### 对象和数组

```js
const game = {
  id: 'g_1',
  name: '示例游戏',
  tags: ['galgame']
};
```

对应 Java：

```java
class Game {
  String id;
  String name;
  List<String> tags;
}
```

区别是 JS 对象不需要先声明类。代价是字段没有编译期约束，所以后面要靠测试和 presenter 约束。

### 函数与模块

CommonJS：

```js
// math.js
function add(a, b) {
  return a + b;
}

module.exports = { add };
```

```js
// app.js
const { add } = require('./math');
```

### 异步

这是本课重点。

Java 中读取文件是阻塞调用。Node 中推荐异步：

```js
const fs = require('node:fs/promises');

async function main() {
  const text = await fs.readFile('a.txt', 'utf8');
  console.log(text);
}
```

理解：

- `async` 函数返回 Promise
- `await` 等待结果，但不阻塞整个进程
- 异常用 `try/catch`

### 练习

写一个脚本，读取目录下所有 `.txt` 文件并打印文件名。先用同步版本，再改成异步版本。

## 第 2 课：HTTP 服务器

### 最小服务器

你需要达到类似结构，但自己敲：

```js
const http = require('node:http');

const server = http.createServer((req, res) => {
  // 路由和响应
});

server.listen(47861, '127.0.0.1');
```

### 必须理解

- `req.url` 包含 path + query
- `req.method` 是 HTTP 方法
- `res.statusCode`
- `res.setHeader`
- `res.end`

### 任务

实现：

```text
GET /api/ping → 200 application/json {"ok":true}
```

验收：

```powershell
curl.exe -i http://127.0.0.1:47861/api/ping
```

要求响应头包含：

```text
Content-Type: application/json; charset=utf-8
```

不要在 JSON 手拼时漏掉转义。先用 `JSON.stringify`。

### 练习：404

未知 API 返回：

```json
{"error":"NOT_FOUND","message":"接口不存在"}
```

状态码 404。

## 第 3 课：静态文件与路径安全

### 目标

浏览器访问：

```text
/
 /styles.css
 /app.js
```

能拿到文件。

### 必须处理

```text
GET /../server.js
GET /..%2fserver.js
GET /a/../../server.js
```

不能读到项目目录外的文件。

### 关键概念

- `decodeURIComponent`
- `path.resolve`
- `path.relative`
- 检查结果是否以 `..` 开头
- MIME 映射
- 只允许公开目录

示意逻辑：

```js
const root = path.join(__dirname, 'public');
const filePath = path.resolve(root, '.' + pathname);
const relative = path.relative(root, filePath);

if (relative.startsWith('..') || path.isAbsolute(relative)) {
  // 拒绝
}
```

### 任务

实现静态文件服务，支持：

```text
.html .css .js .json .svg .png .ico
```

未知扩展名返回 404 或 `application/octet-stream`，不要乱猜。

### 验收

- `/` 返回 HTML
- `/styles.css` 返回 CSS
- `/app.js` 返回 JS
- `/../server.js` 返回 403/404，不能返回源码
- 不存在的文件返回 404

## 第 4 课：最小 `/api/state`

### 为什么需要 state

前端打开页面后，需要一次性知道：

- 设置
- 游戏列表
- 统计
- 当前扫描状态

当前 Hoshimi 用 `/api/state` 做这件事。

### 第一版 state

先写死也可以：

```json
{
  "settings": {
    "root": "",
    "autoEnrich": false
  },
  "games": [],
  "stats": {
    "total": 0,
    "missing": 0
  }
}
```

但要求：

- 通过 `JSON.stringify` 输出
- 有统一错误格式
- 有 `Content-Type`
- 有 `Cache-Control: no-store`
- 请求方法不是 GET 时返回 405

### 任务

把 `state` 拆到一个函数中：

```js
function buildState() {
  return { ... };
}
```

不要在 HTTP 回调里直接写一大坨数据。

### 错误边界

HTTP 处理函数外层统一 `try/catch`：

```js
try {
  // 路由
} catch (error) {
  // 记录日志
  // 返回 JSON 500
}
```

不要让一个异常把整个 Node 进程打崩。

## 阶段项目：最小站

目录建议：

```text
hoshimi-rebuild/
  server.js
  public/
    index.html
    styles.css
    app.js
  src/
    http/
      server.js
      static.js
      routes.js
    state.js
```

不要求一次拆这么细。先能跑，再拆文件。

### 页面要求

`public/index.html` 至少包含：

```html
<h1>Hoshimi Rebuild</h1>
<div id="app"></div>
<script src="/app.js"></script>
```

`app.js` 请求 `/api/state`，在页面上显示：

```text
游戏数量：0
```

### 验收清单

- [ ] `node server.js --port=47861` 可启动
- [ ] 绑定 `127.0.0.1`
- [ ] `/api/ping` 返回 JSON
- [ ] `/api/state` 返回 JSON
- [ ] 静态页面可打开
- [ ] CSS/JS 的 MIME 正确
- [ ] 路径穿越被拒绝
- [ ] 未知 API 返回 JSON 404
- [ ] 未捕获异常不会导致进程退出
- [ ] 没有安装任何 npm 依赖

### 验收命令

```powershell
curl.exe -i http://127.0.0.1:47861/api/ping
curl.exe -i http://127.0.0.1:47861/api/state
curl.exe -i http://127.0.0.1:47861/../server.js
```

## 对照当前项目

| 你要写的 | 当前项目参考 |
| --- | --- |
| HTTP 创建 | `server.js` 启动部分 |
| 请求分流 | `src/server/http/request-handler.js` |
| 静态文件 | `src/server/infrastructure/http/static-file.js` |
| 错误类型 | `src/server/shared/errors.js` |
| state 响应 | `src/server/http/presenters/state-presenter.js` |

只读参考，不要复制。

## 常见错误

### 1. `require` 路径错

CommonJS 的相对路径是相对当前文件，不是相对项目根。

### 2. `res.end` 之后又写

会导致 `ERR_STREAM_WRITE_AFTER_END`。一个请求只结束一次。

### 3. 忘记 `return`

路由匹配后没有 `return`，后面又执行一次响应。

### 4. 用 `path.join` 却忘记检查逃逸

`path.join(root, '../../secret')` 仍然会逃出 root。

### 5. 所有东西都塞进 `server.js`

第一版可以；第二版必须按职责拆文件。

## 提交格式

```text
1. 目录树
2. server.js 关键代码
3. 三条 curl 的输出
4. 路径穿越测试结果
5. 遇到的问题
```

下一课：[02 前端壳](02-前端壳.md)
