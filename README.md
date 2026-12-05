# survey-auto

> **多平台问卷自动填写工具** —— 零依赖，CDP 驱动真实浏览器，12 个平台适配器。
>
> Multi-platform survey auto-filler that drives a real browser over the DevTools Protocol. No dependencies, 12 platform adapters, persona rotation built in.

```bash
git clone https://github.com/yishaesd/survey-auto.git
cd survey-auto
node run.mjs --url "<问卷地址>" --dry-run    # 先看解析对不对
```

用真实浏览器自动填写问卷的工具。不逆向接口、不需要账号密码，直接连上你**已经登录**的 Chrome / Edge，像人一样点选、翻页、提交。

支持问卷星、腾讯问卷、金数据、见数、麦客、问卷网、简道云、飞书、超星学习通、Google Forms、微软 Forms 等 12 个平台，遇到不认识的站点还有启发式兜底。

---

## 特点

- **零依赖**：只用 Node 内置模块 + 浏览器自带的 DevTools 协议，不装 puppeteer / selenium。
- **复用登录态**：连的是你平时用的那个浏览器，不用在脚本里存 cookie、账号、密码。
- **多平台**：12 个适配器 + 自动选择器，常见问卷站开箱即用。
- **人设轮换**：`--personas` 每份换一套内部自洽的画像（学生配低生活费、职场配高收入……），不是所有问卷都填同一个答案。
- **反重复**：每份先清 cookie / localStorage，间隔随机，矩阵题金额随机拆分，选项分布不扎堆。
- **可审计**：每份的题数、页数、是否提交、是否成功都写进 CSV。

---

## 环境要求

- Node.js **20 或更高**（用到全局 `fetch` 和 top-level await）
- Chrome 或 Edge（要能以调试端口启动）

---

## 安装

```bash
git clone <你的仓库地址> survey-auto
cd survey-auto
# 没有第三方依赖，不需要 npm install
npm run check      # 语法自检，全部通过就 OK
```

---

## 快速开始

### 1. 开一个带调试端口的浏览器

```bash
# Windows（Chrome）
"C:\Program Files\Google\Chrome\Application\chrome.exe" ^
  --remote-debugging-port=9222 ^
  --user-data-dir="%USERPROFILE%\survey-profile"

# macOS
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/survey-profile"
```

这个实例是独立的（profile 单独一个），第一次打开需要你在里面登录问卷平台。

> 端口被占用时换一个，比如 9223、9224，`--port` 跟着改。
>
> 懒得记参数就用仓库里的脚本：Windows 双击 `scripts\start-browser.cmd`，macOS/Linux 跑 `./scripts/start-browser.sh 9222`。

### 2. 先看一眼解析对不对（不提交）

```bash
node run.mjs --url "https://wj.qq.com/s2/xxxxx/xxxx/" --dry-run
```

输出会列出每道题的编号、类型、标题、选项和工具准备填的答案。**这一步不对，后面全白搭**，一定要先看。

### 3. 正式跑

```bash
node run.mjs --url "https://wj.qq.com/s2/xxxxx/xxxx/" --count 10 --interval 120,300 --out my.csv
```

跑完 `my.csv` 里会有每份的记录，最后一行汇总成功率。

---

## 命令行参数

| 参数 | 说明 | 默认 |
|---|---|---|
| `--url` | 问卷地址（必填） | — |
| `--count` | 交多少份 | `1` |
| `--interval` | 两份之间的间隔秒数，写 `最小,最大` 则区间随机 | `30,90` |
| `--port` | 浏览器调试端口（单出口时用这个） | `9222` |
| `--ports` | 多个调试端口，逗号分隔，如 `9223,9224` → 自动轮换出口 | — |
| `--ip-limit` | 同一个出口交满多少份就换下一个 | `5` |
| `--stop-after-fail` | 连续几份拿不到成功页就停（同时会先尝试换出口） | `2` |
| `--no-ip` | 关掉出口 IP 检测（不想让脚本联网查 IP 时用） | 关 |
| `--adapter` | 强制指定适配器（如 `wjx`、`tencent`），不写则按 URL 自动选 | 自动 |
| `--personas` | 开启人设轮换 | 关 |
| `--config` | 答案配置文件（见 `config.example.json`） | 无 |
| `--out` | CSV 输出路径 | `results.csv` |
| `--pages` | 最多翻多少页（防死循环） | `15` |
| `--dry-run` | 只解析、不填不提交 | 关 |
| `--match` | 复用已打开的某个标签页（URL 片段），默认新开标签页 | 新开 |

---

## 支持的平台

| 适配器 | 平台 | 备注 |
|---|---|---|
| `wjx` | 问卷星 wjx.cn | 单选/多选/填空/评分 |
| `tencent` | 腾讯问卷 wj.qq.com | 含「100 元分配」矩阵题 |
| `wenjuan` | 问卷网 wenjuan.com | |
| `jinshuju` | 金数据 jinshuju.net | |
| `mikecrm` | 麦客 mikecrm.com | |
| `credamo` | 见数 credamo.com | 学术问卷常用 |
| `jiandaoyun` | 简道云 jiandaoyun.com | |
| `feishu` | 飞书问卷 | |
| `chaoxing` | 超星 / 学习通 | |
| `google` | Google Forms | |
| `msforms` | 微软 Forms | |
| `auto` | 任意站点 | 6 套选择器池自动挑最匹配的，命中率不如专用适配器 |

新增平台只要在 `adapters.mjs` 里照着 `mk({...})` 写一个即可，包含六个字段：`match`（URL 匹配）、`extractJS`（提取题目）、`applyJS`（填答案）、`submitJS`（提交）、`doneJS`（判断成功）、`captchaJS`（判断验证码）。

---

## 答案怎么来的

`policy.mjs` 有两个来源：

1. **配置文件**（`config.example.json`）

```json
{
  "persona": { "gender": "女", "age": "18-25", "consume": "1001-2000" },
  "answerMap": {
    "性别": "女",
    "年级": "大二",
    "月生活费": "1001-2000"
  },
  "fillRate": 1.0,
  "multiMax": 2
}
```

`answerMap` 的键是题目关键词，命中就用对应答案；没命中就按 `mode` 走随机或人设。

2. **人设轮换**（`--personas`）

`personas.mjs` 按序号生成一套互相对得上的画像：学生配 1000 以下/1001–2000 的生活费，职场配 2001 以上；性别、年龄段、城市线级、买 IP 的频率都按序号错开。这样连着交 20 份，CSV 里是 20 个不同的人，而不是 20 份一样的问卷。

---

## 会被判「无效问卷」的几种情况

工具能填，但**平台不认**，通常是这四个原因：

1. **同一个 IP 短时间内交太多份** —— 换 IP（见下节）或者把间隔拉长到 3–5 分钟。
2. **cookie 没清** —— 本工具每份都会 `clearState`，手写的脚本容易漏。
3. **答题太快** —— 25 题 3 页只花 4 秒，明显不是人。默认节奏已经加了随机停顿，别把 `--interval` 调到 10 秒以下。
4. **答案分布太假** —— 全选第一个选项、矩阵题 100 元全给一类，一眼机器。`policy.mjs` 里已经做了随机拆分和选项打散。

---

## 换 IP（不一定要买服务器）

按成本从低到高：

1. **手机热点 + 飞行模式**：电脑连热点，交 2–3 份后开关一次飞行模式（约 15 秒），运营商会重分 IP。移动、联通基本每次都换。
2. **代理订阅**：给浏览器加 `--proxy-server=http://...`，不用改代码。
3. **云主机 SSH 隧道**（最干净，需一点 Linux 基础）：

```bash
# 服务器上什么都不用装，只要 SSH 能连
ssh -N -D 127.0.0.1:1080 root@<你的服务器 IP>

# 再起一个绑定这条隧道的浏览器
chrome --user-data-dir=... --proxy-server="socks5://127.0.0.1:1080" --remote-debugging-port=9224
```

于是你同时有两个出口：本机 9222 一个 IP，9224 一个 IP。

检查出口 IP（工具的 `--ports` 模式会自动查，这里只是手动核对用）：

```bash
node tools/exitip.mjs 9224
```

---

## 自动切换出口（v1.1.0）

不用手动分两批跑，把多个端口交给工具，它会自己轮换：

```bash
node run.mjs --url "<问卷地址>" \
  --ports 9223,9224 \
  --ip-limit 5 \
  --stop-after-fail 2 \
  --count 20 --out my.csv
```

行为是这样：

- 启动时把每个端口的出口 IP 查出来打印一遍（`myip.ipip.net` → `ipinfo.io` → `ipify` 依次兜底，取不到不影响跑）；
- 每交完一份，看当前出口交了几份：达到 `--ip-limit` 就切到下一个端口；
- **某一份没拿到成功页 → 立刻换出口重试**；连着 `--stop-after-fail` 份都失败 → 停，并提示「多半是 IP 被限或问卷已停收」；
- 每份提交前清 cookie，CSV 里多记 `ip` 和 `port` 两列；
- 跑完打印每个出口交了多少、成功多少。

实测输出（本地 mock 问卷，两个真出口）：

```
出口 1/2：端口 9224，出口 IP 114.215.188.242（中国浙江杭州…）
出口 2/2：端口 9225，出口 IP 120.227.46.105（中国湖南长沙移动）
#1/3 端口=9224 IP=114.215.188.242 … ✓ 成功
↻ 切换出口：9224 → 9225（该出口已交 1 份）
#2/3 端口=9225 IP=120.227.46.105 … ✓ 成功
```

CSV：

```csv
time,no,adapter,persona,ip,port,questions,pages,submit,ok
2026-12-05T07:17:05.084Z,1,问卷星,-/-,114.215.188.242,9224,4,1,clicked,1
2026-12-05T07:17:12.104Z,2,问卷星,-/-,120.227.46.105,9225,4,1,clicked,1
```

不想让脚本联网查 IP，加 `--no-ip`，`ip` 列就是空的。

---

## 没有服务器的人怎么办

上面那节的例子用了云主机，其实没有服务器也能换出口。按成本从低到高：

### A. 分两批跑（零成本，最省事）

```bash
node run.mjs --url "<问卷>" --count 5 --port 9223      # 第 1 批：家里宽带
# —— 打开手机热点，电脑连热点，关掉浏览器再重新起一个 ——
node run.mjs --url "<问卷>" --count 5 --port 9223      # 第 2 批：手机流量 IP
```

两个 IP，两条命令，不用装任何东西。缺点是中间得手动切一次网络。大多数人的量（5–20 份）这样完全够。

### B. 买代理订阅 + 多端口（十几块/月，能全自动）

Clash / Mihomo 的配置里多开几个本地端口，每个端口映射一个节点：

```yaml
mixed-port: 7890
listeners:
  - { name: p1, type: mixed, port: 7891, proxy: "香港 01" }
  - { name: p2, type: mixed, port: 7892, proxy: "日本 02" }
```

每个浏览器实例绑一个：

```bash
chrome --proxy-server="http://127.0.0.1:7891" --user-data-dir=...\p1 --remote-debugging-port=9223
chrome --proxy-server="http://127.0.0.1:7892" --user-data-dir=...\p2 --remote-debugging-port=9224

node run.mjs --url "<问卷>" --ports 9223,9224 --ip-limit 5
```

这就和云主机那条路效果一样，工具自己查 IP、自己切，不用手动换网络。

### C. 借一台机器

有朋友有 VPS、或者学校机房能 SSH 的机器，一条命令就是一个新出口：

```bash
ssh -N -D 127.0.0.1:1080 user@<那台机器>
chrome --proxy-server="socks5://127.0.0.1:1080" --remote-debugging-port=9224
```

### D. 别用免费代理池和 Tor

能换 IP，但那些 IP 早被问卷平台标记过一轮：验证码多、加载慢、经常直接判无效，跑十份能成功两份就不错，反而更费时间。

### 小结

| 方案 | 成本 | 是否自动切换 | 适合 |
|---|---|---|---|
| A 分两批跑 | 0 | 否（手动切网） | 5–20 份 |
| B 代理多端口 | 十几元/月 | **是** | 20 份以上 |
| C 借机器 | 0 | **是** | 有现成服务器 |
| D 免费池 / Tor | 0 | — | 不建议 |

---

## 目录结构

```
survey-auto/
├── run.mjs              # CLI 主流程：清状态 → 打开问卷 → 逐页填 → 翻页 → 提交 → 记 CSV
├── adapters.mjs         # 12 个平台适配器 + 自动选择
├── policy.mjs           # 答案策略：随机 / 配置 / 人设，含 100 元随机拆分
├── personas.mjs         # 人设生成器（内部自洽）
├── cdp.mjs              # CDP 连接、求值、跳转、清理 cookie
├── config.example.json  # 配置示例
├── test/wjx-mock.html   # 本地模拟问卷星页面，用来验证选择器
└── tools/               # 排错小工具
    ├── probe.mjs        # 打印页面 DOM 结构（接新平台时用）
    ├── exitip.mjs       # 查当前出口 IP 和归属地
    └── capture.mjs      # 截当前页面图
```

验证选择器是否还能用（不动真实问卷）：

```bash
node run.mjs --url "file:///绝对路径/test/wjx-mock.html" --adapter wjx --dry-run
```

---

## 常见问题

**解析到 0 道题**
先用 `tools/probe.mjs --port 9222` 看页面 DOM，把题目容器的 class 填进 `adapters.mjs` 对应适配器的 `extractJS`。前端框架改版就会这样，属于正常维护。

**弹出验证码 / 滑块**
工具会检测到并停下，不会硬闯。人工过掉一次，或者换 IP 再来。

**显示「已提交」但 CSV 里 `ok=0`**
说明提交按钮点了，但没等到成功页文案。检查 `doneJS` 里的成功提示文字是否变了。

**能不能开很多个一起跑**
可以，一个端口一个浏览器实例，`--port` 分开即可。但同一 IP 并发太高更容易被判定异常，一般不建议超过 2–3 个。

---

## 免责声明

这个工具是给**自己做的问卷做压力测试、给小组作业补样本、验证自家问卷埋点**用的。用它去刷别人的商业问卷、影响别人的调研结果，属于违背平台规则的行为，后果自负（问卷方有权作废答卷、封号）。

用之前请确认：你填的问卷允许你这么做。
