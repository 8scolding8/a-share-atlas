# A股市场图谱

[打开市场总览](https://8scolding8.github.io/a-share-atlas/#today) · [第 9 格历史样本](https://8scolding8.github.io/a-share-atlas/#grid?cell=9) · [验证与限制](https://8scolding8.github.io/a-share-atlas/#eval) · [数据口径](https://8scolding8.github.io/a-share-atlas/#method)

一个中文只读研究站。先看市场落在哪一格，再查决定这格的分数、连续天数和条件。点选日期可以回放当时的状态。**收盘快照截至 2026-12-11**，低频研究与股债参照另有截止时间。无账号、交易接口、行情轮询或定时任务。

## 从问题进入

| 想核对的内容 | 入口与操作 |
| --- | --- |
| 哪一格、是否确认、哪些风险越线 | [市场总览](https://8scolding8.github.io/a-share-atlas/#today) · 切换九格与 20 日轨迹，可打印收盘简报 |
| 当时的状态和前后变化 | [历史复盘](https://8scolding8.github.io/a-share-atlas/#timeline) · 定位事件、调整范围、导出可见区间 CSV |
| 同一格出现多少次、后来怎么走 | [状态矩阵](https://8scolding8.github.io/a-share-atlas/#grid) · 选择格位，比较分布、切换去向及有效样本 |
| 哪些结果依赖样本划分 | [模型验证](https://8scolding8.github.io/a-share-atlas/#eval) · 展开跨期样本检查，核对前后段、拐点与版本 |
| 趋势和温度怎样形成 | [指标拆解](https://8scolding8.github.io/a-share-atlas/#subitems) · 逐项展开原值、公式、换档与确认规则 |
| 超跌集中在哪一类 | [超跌分级](https://8scolding8.github.io/a-share-atlas/#oversold) · 检查 28 项与历史触发段，隔离试算阈值 |
| 指标来自哪里、读数是否缺失 | [指标库](https://8scolding8.github.io/a-share-atlas/#lib) · 检索名称或编号，选择标的及期限，查看分位、分组和区间 |
| 低频条件何时触发 | [低频研究](https://8scolding8.github.io/a-share-atlas/#lowfreq) · 32 个单项与 13 个组合，有各自的失效条件和跟踪样本 |
| 数据什么时候可得 | [方法与数据](https://8scolding8.github.io/a-share-atlas/#method) · 检查来源、替代口径、时点及分母 |

用 `/` 搜索指标，`?` 打开帮助。聚焦图表后用方向键逐日定位，`+` 和 `-` 缩放。点击或轻触固定日期，`Esc` 取消或关闭。将 `?static=1` 放在网址井号前可阅读静态摘要。

## 数据与解释边界

- 市场状态覆盖 2007-03-07 至 2026-12-11 的 4,807 个交易日。保留公开档位与分数，只有明确跨格才命名为冲顶或出清。原版额外 53 个顶部日、18 个底部日单列观察。普通条件与跨格合计的历史表现不能代替当前规则的表现。
- 趋势有 5 日确认期，温度有 3 日确认期。当前分数和已确认的档位可能不同。候选天数据公开舍入分数计算，阈值附近可能有误差。底部修复保留 20 日对照窗口。
- 九格的全历史占比从 2007 年起算，分段研究从 2015 年开始。原表按收益起点分段，部分前段结果在 2020 年才到期。验证页另算起止都在前段的均值。该项对照使用已舍入的等权全 A 点位，不重估原版参数或秩相关。相邻收益有重叠。
- 超跌覆盖 5,528 日，早期覆盖不全。默认三级要求至少 5 项进入 1% 尾部。试算不改变市场档位。指标库 153 条展示记录按来源去重为 138 项。分位、原值与取值触发分开处理，缺失、未满期都不补零。
- 低频研究截至 2026-12-03，股债参照截至 2026-11-20。期权隐含波动率自 2026-12-08 起采用替代口径。低频、股债和超跌均不反向决定九格。
- 源自 [固定的公开聚合快照](https://github.com/8scolding8/a-share-market-state/tree/57d3b08d2a60e0d3f1f358eaad9da61c1309f25f/docs)。[输入与输出指纹](docs/data/manifest.json) 可验证文件一致性。未逐笔独立验证底层行情的历史可得性。结果仅供研究，不构成投资建议。第三方指数、行情和商标的使用与再分发权利需单独核实。

## 本地运行

网站使用原生 ES 模块、SVG 与同源 JSON，浏览器运行无需安装依赖。预览与打包使用 Python 标准库。下面的命令在仓库根目录执行，已用 Python 3.12 和 Node.js 24 验证。

```sh
python -B scripts/preview.py
```

访问 [本机预览](http://127.0.0.1:7164/a-share-atlas/#today)。使用 HTTP 让模块和 JSON 共享来源。可用 `--port` 更改端口。

```sh
node --test tests/*.test.mjs
python -B tests/test_release.py -v
node scripts/static-chart.mjs --check
```

浏览器验收使用已安装的 Chromium 系浏览器及测试依赖 `playwright-core@1.65.2`、`axe-core@4.14.1`。将 `CHROME_PATH` 指向浏览器主程序，非默认预览地址用 `ATLAS_URL` 指向以斜杠结尾的站点根。需要截图时将 `ATLAS_EVIDENCE` 设为仓库外的已有目录。测试不会启动服务器。

```sh
node tests/browser.cjs
node tests/resilience.cjs
node tests/layout.cjs
```

布局检查默认覆盖 320 至 1920 像素的八种宽度，在 390 和 1440 像素执行自动无障碍检查。可用 `ATLAS_WIDTHS` 传入以逗号分隔的宽度。自动检查不能代替辅助技术实测。

## 复现和发布

当前快照已包含在 `docs/data` 中。只有复现数据时才需要包含上述提交的公开源仓库。以下命令只读指定的 Git 对象，重建本项目中的快照与静态曲线。此转换器固定版本，不负责抓取新行情。

```sh
python -B scripts/snapshot.py ../a-share-market-state
node scripts/static-chart.mjs
```

打包目录须在项目之外且尚不存在。发布前检查完整文件白名单、数据摘要及 HTML 资源路径。

```sh
python -B scripts/release.py build ../atlas-build
python -B scripts/release.py verify ../atlas-build
python -B scripts/preview.py --release ../atlas-build --port 7236
```

复测分发包时，将 `ATLAS_URL` 设为该预览地址，将 `ATLAS_RELEASE_ID` 设为验证命令输出的 `release_id`。三套浏览器脚本会核对清单、根 HTML 与入口脚本，将 SHA-256 写入报告。未指定版本时报告标为 `release: null`，适用于调试源码。

`main` 保存源码，本站 `gh-pages` 分支根目录仅存分发文件。`release.json` 记录版本号、大小与摘要，`r/<版本号>/` 固定所有引用。切换版本时保留仍供旧页面读取的目录。回退时恢复本站历史版本的根入口及对应资源，重新验证，再用新提交发布。构建脚本不写远端。

字体随站点同源提供，详见 [IBM Plex 授权](docs/fonts/OFL.txt) 和 [Noto Sans SC 子集授权](docs/fonts/OFL-SC.txt)。设计与交互参考见 [设计说明](DESIGN.md)。
