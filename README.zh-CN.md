# HAR Replay Check

**请求返回 200，拿到的却可能是旧数据。** 这个工具在本地检查 Playwright 的 HAR 录制文件，逐条说明回放可能选中哪条记录，以及哪些状态变化会消失。

[下载离线查看器](https://github.com/ingijy/har-replay-check/releases/download/v0.2.0/har-replay-check.html) · [只检查 PR 改动的录制](#只检查-pr-改动的录制) · [English](README.md) · [公开样本与复现方法](study/README.md) · [反馈问题](CONTRIBUTING.md)

## 用自己的录制试一次

用浏览器打开下载的 HTML 文件，拖入一份正文内嵌、大小不超过 32 MiB 的纯 JSON HAR。无需安装 Node.js。选一个在操作前后读取同一接口的测试，对照操作后的预期状态和实际选中的记录。

- 发现旧响应时，先确认测试需要区分这两个状态，再用真实浏览器检查操作后的结果。
- 遇到正文缺失，按 `missingAt` 列出的编号检查原始记录。我们用 v0.2.0 检查[这份公开录制](https://github.com/hasadna/open-bus-map-search/blob/0c0c2ed7603062dce812fc53a1bcd938eb35e65f/tests/HAR/patterns.har)时，3 条缺失正文的记录影响了 6 次匹配。重新录制时要等响应下载完成。仅凭录制无法断言该项目的应用测试会失败。
- 没有告警时也要跑真实测试。自定义匹配、导航和服务工作线程都可能改变结果。

如果某条提示改变了你的决定、造成误判或让你不知如何处理，欢迎[反馈试用结果](https://github.com/ingijy/har-replay-check/issues/new?template=fixture-trial.yml)。请把原始录制和日志留在本地。[CI 示例](README.md#github-actions)默认只提示，试用时请查看步骤日志。

使用 Robot Framework Browser 时，可以在关闭上下文后运行[检查关键字和回放示例](integrations/robotframework/README.md)。

如果完整的轮询响应需要按顺序循环，可以试用 [playwright-advanced-har 适配器](integrations/advanced-har/README.md)。它适用于原版 1.4.1。请先修复缺失正文的录制。遇到必须停留在最终状态的场景，应避免循环。

## 只检查 PR 改动的录制

把 [changed-har.yml](examples/changed-har.yml) 复制到项目的 `.github/workflows/changed-har.yml`。下一次有 PR 时，在 Actions 的运行摘要里查看结果。示例默认只提示，即使任务显示绿色也要看摘要。删除该文件即可停用。示例固定到 v0.2.0 之后的提交，旧版不支持这个模式。

保留 `pull_request` 默认的合并提交和 `fetch-depth: 2`，使用 `scope: pull-request`，省略 `files`。检查器读取 Git 中新增或修改的整份 `.har` 文件，包括大写扩展名和重命名后的文件，跳过删除的文件和工作区改动。没有符合条件的改动会显示 0 份。缺少父提交、遇到符号链接或读到 Git LFS 指针会返回 2。

摘要优先显示需要处理的结果。日志按 Git 的顺序列出文件编号。若要查找 `HAR 2`，在本地同一个合并提交上执行下面的命令，读取第二行，再用查看器或命令行核对提示的记录。请把路径保留在本地。

```sh
git diff --name-only --no-renames --diff-filter=AMT HEAD^1 HEAD -- ':(icase,glob)**/*.har'
```

在[一次历史改动的复算](study/README.md#checking-only-changed-recordings)中，82 份录制有 22 份被修改，按改动检查保留了其中两份非零结果。单个问题可能早于本次修改。要检查其他录制，仍需单独做全量检查。

## 两分钟上手

安装 Node.js 20.12 或更新版本，直接试用 GitHub 发布包。首次下载需要联网，HAR 数据只在本机处理。

```sh
npx --yes https://github.com/ingijy/har-replay-check/archive/v0.2.0.tar.gz --demo
```

将 `--demo` 替换为本地文件路径即可检查自己的录制。换成 `--viewer` 可以生成离线查看器，已有同名文件时会停止。也可以用 [GitHub Actions](README.md#github-actions) 在合并前检查录制，每行填写一个文件路径。

如果希望从源码运行，请按以下步骤操作。检查器不需要额外依赖、浏览器或 API 密钥。

```sh
git clone --depth 1 https://github.com/ingijy/har-replay-check.git
cd har-replay-check
node cli.mjs examples/cart.har
node cli.mjs examples/cart-phased.har
node cli.mjs --viewer
```

第一条检查命令会按预期返回退出码 1，第二条返回 0。最后一条命令生成可直接双击打开的离线页面 `har-replay-check.html`。点击右上角可以切换语言。

| 购物车示例 | 后三次实际选中 | 响应发生变化 |
|---|---|---:|
| 直接回放 | 第 1、2、3 条 | 3 条 |
| 第 3 条后切换阶段 | 第 4、5、6 条 | 0 条 |

购物车、库存和预订状态变了，接口仍然返回 HTTP 200。原生匹配器可以反复选中较早的记录。示例通过给录制和回放都加入同一个测试阶段标记来区分前后状态。

## 检查自己的文件

```sh
node cli.mjs cart.har
node cli.mjs --json cart.har orders.har > report.json
node cli.mjs --last-header X-Test-Phase cart.har
```

- 文件与行号均从 1 开始，编号指 `log.entries` 中的顺序。最后一个命令只改变模拟请求，按大小写不敏感的字段名保留最后一次出现的值。原始候选记录不变。
- `changed` 表示两条响应的状态码、正文或重定向目标有差异。`equivalent` 表示虽选中了另一条记录，但在比较范围内结果一致。
- `pending` 表示选中了状态为 −1 的响应，Playwright 1.62.1 会让请求保持等待。`incomplete` 表示原始记录未完成，回放却选中了已完成响应。
- `first` 表示第一跳，`selected` 表示最终选中的记录。`absentText` 提示有缺失的正文按空字节处理。无法读取的外部附件标成 `external`。
- 退出码 0 表示未发现会触发失败的结果，仍需留意 `incomplete`。退出码 1 表示存在响应变化、悬停或重定向问题。退出码 2 表示输入错误或缺少可检查的数据，在多个文件中优先级最高。从 0.1.2 版本开始，工具还会在响应正文大小未知时，核对未经编码的响应是否声明了正的 Content-Length 或 bodySize。缺少正文时，`missingAt` 会列出对应的原始行号。若 3 条残缺记录遮住了后面的完整响应，可能有 6 次匹配受影响。请先检查录制是否完整，再考虑更改回放顺序。

只支持纯 JSON HAR，建议录制时使用 `updateContent: 'embed'`。命令行上限为每份 64 MiB，页面上限为 32 MiB。检查器不会上传数据、打开附件或访问录制的网址。报告省略网址、文件名、请求头和正文。提交反馈请用虚构例子，不要公开原始 HAR。

## 可选的浏览器测试

在仓库根目录用 Node.js 24 运行 `npm ci --ignore-scripts` 和 `npx playwright install chromium`。然后运行 `npm run check:browser`。测试使用虚构的网店数据，覆盖页面导入导出、旧响应造成的两种误判以及修正后的结果。已安装 Google Chrome 时可设置环境变量 `BROWSER_CHANNEL=chrome`，跳过浏览器下载。

## 判断该怎么改

先对照原文件中的编号，确认测试是否真的需要区分前后状态。如果需要，可以拆分录制，或者在受控测试域名使用阶段标记。录制与回放必须一致，切换点应对应可观察的业务动作。并发请求的顺序可能变化，不能照抄文件行号。

检查器会模拟增加新阶段标记。查看 `remainingCompleted` 中还有哪些已完成请求未解决，以及 `pendingAfter` 是否增加。实际例子中，统一重写阶段标记消除了 4 条差异，却引出了 3 条悬停请求。[完整复现](study/case.mjs)和[结果](study/case-results.json)可供核对。

在 4 个公开仓库的 71 份样本里，634 条请求中有 2 条依赖外部文件，2 次匹配依赖缺失的正文，另有 630 条可直接和 Playwright 1.62.1 匹配引擎对照。两种请求头假设下的可核对结果均一致。样本包含有意构造的边界案例，不能据此推算其他项目的故障率。工具按非导航请求建模，未覆盖浏览器运行时请求头、导航重启、服务工作线程和自定义路由。请在重新录制后运行真实浏览器测试。

[MIT 许可](LICENSE)仅适用于本工具目录。查看[研究说明](study/README.md)可了解计算方法、版本与验证范围。
