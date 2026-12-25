<h1 align="center">⚡ 【2026最新】正方教务系统抢课脚本-V9.0</h1>
<h3 align="center">⚠️已可提交,但未处理成功状态</h3>

## 优势

| 环节 | 手工方式 | 本工具 |
|------|----------|--------|
| 开浏览器 | 打开选课页、找入口 | ❌ 无需开浏览器 |
| 登录 | 输账号密码、等验证码 | 会话复用，自动维持登录态 |

## 技术栈

- **Node.js** (>= 16)
- **Playwright** — 虚拟浏览器登录 + 抓取会话
- **纯 HTTP 请求** — 抢课核心不依赖页面 UI
- **网络层自动识别** — 接口路径变了也不用改源码

## 快速开始

```bash
npm install                      # 安装依赖（含 Playwright 浏览器）
Copy-Item config/config.example.json config/config.json         # 基础配置（PowerShell）
Copy-Item config/accounts.example.json config/accounts.json     # 账号与待选课程（PowerShell）
# 编辑 config/config.json（学校地址/轮询）与 config/accounts.json（账号/待选课程）
node rob.js --prepare                 # 登录并采集会话/模板（自动识别认证方式）
node rob.js --dryrun                  # 干跑：只查询和匹配，不提交
node rob.js                           # 实跑：允许自动提交
```

首次必须先执行 `--prepare`。浏览器完成登录并采集 Cookie/请求模板后会自动关闭、退出准备进程；此后普通运行不会再次打开登录浏览器。若未准备，`node rob.js` 会直接报错。

`--prepare` 会采集当前环境所有可获得的 Cookie、学生上下文和请求模板。查询模板、`xkkz_id`、`do_jxb_id` 等只能在开抢阶段取得的数据由运行时动态补齐，不需要等到那时才完成准备。

配置拆分为两份（均已加入 `.gitignore`，同时向后兼容在 `config/config.json` 中直接写 `accounts[]`）：
- `config/config.json`：学校地址、登录入口、轮询与通知等**基础配置**（配好一次基本不动）；
- `config/accounts.json`：账号与待选课程（单账号放 1 条，多账号放多条，每次抢课只需改这个文件；每个账号独立 `state` / `templates` / 日志）：

```bash
node rob.js --prepare            # 逐账号登录，默认自动识别认证方式并生成各自会话
node rob.js --list-accounts      # 查看账号和文件路径
node rob.js --dryrun             # 使用准备结果并发干跑
node rob.js                      # 使用准备结果并发实跑
```

如果换学校/换系统版本后一直提示“等待模板”，维护者可以用抓包模式诊断；普通用户不需要自己抓包：

```bash
node rob.js --capture           # 浏览器里登录并操作一遍，回终端按 Enter
```

抓包会自动识别查询、详情、提交、已选、退选等接口，并写入对应账号的 `state/<id>.templates.json`。具体要抓哪些请求见 [docs/抓包清单.md](docs/抓包清单.md)。

## 配置说明

编辑 `config/config.json`：

| 键 | 默认 | 说明 |
|---|---|---|
| `base` | 必填 | 正方系统根地址，如 `https://<your-host>/jwglxt`；仓库不写死学校地址 |
| `indexPath` | `/xsxk/zzxkyzb_cxZzxkYzbIndex.html` | 选课首页路径 |
| `loginPath` | 同 `indexPath` | 登录入口；如果登录先经过门户/统一认证页，填这里 |
| `zfsoftLoginPath` | `/xtgl/login_slogin.html` | 使用 `--sso zfsoft` 时的正方原生登录入口 |
| `ssoPath` | 空 | 反代认证后仍需续登时使用的 SSO 接入口，可写完整 URL |
| `selectionPath` | 自动推导 | 登录后要跳转的选课页；留空时使用 `indexPath` 或默认选课路径 |
| `gnmkdm` | `N253512` | 功能模块号，按学校系统填写 |
| `accounts[].targets.kch` | `""` | 课程号（纯数字），如 `207786` |
| `accounts[].targets.jxb` | `""` | 教学班 ID（32 位十六进制） |
| `accounts[].targets.kw` | `""` | 关键词（课程名/教学班名包含） |
| `accounts[].targets.njdm_id` | `2025` | 年级过滤，留空=不过滤 |
| `accounts[].login.username/password` | `""` | 登录账号密码（选填） |
| `intervalSec` | `2.5` | 查询间隔秒数，勿低于 1.5 |
| `fallbackAfterMisses` | `5` | 连续未命中多少次后展示快速候选 |
| `fallbackAfterSelectionFailures` | `5` | 连续选课流程失败多少次后重新选择候选 |
| `fallbackLimit` | `10` | 快速候选最大条数 |
| `kklxdm` | `10` | 课程类别（10=通识选修） |
| `api` | `{}` | 覆盖接口路径，如 `{"query":"/xsxk/xxx.html?gnmkdm=N253512"}`；显式填写优先，留空时用抓包结果 |
| `appendGnmkdm` | `true` | 自动给接口 URL 补 `gnmkdm`；若本校接口不接受可设 `false` |
| `requestTimeoutSec` | `30` | 单次接口请求超时 |
| `useTitleProbe` | `true` | 抓到前置探针模板时是否调用 `cxXkTitleMsg` |
| `authMode` | `auto` | `auto`/`zfsoft`/`wengine`/`manual`；反代认证页用 `auto` 或 `wengine` |
| `rewriteProxyAssets` | `true` | 反代把 js/css 改写成认证页时，自动还原静态资源 URL |
| `bypassProxyCSP` | `true` | 反代改写登录页脚本时放宽浏览器 CSP，避免二段登录表单被拦截 |
| `debug` | `false` | 详细调试日志；也可用命令行 `--debug` 临时开启 |
| `debugFile` | 自动 | 调试日志路径；留空时按 `logFile` 生成 `*.debug.log` |
| `accounts[].stateFile` | `state/<id>.state.json` | 账号 Cookie/会话文件 |
| `accounts[].templatesFile` | `state/<id>.templates.json` | 账号接口模板文件 |
| `accounts[].logFile` | `logs/<id>.log` | 账号日志文件 |
| `notify.webhook` | `""` | 成功/会话过期推送 URL（ServerChan/PushPlus 类） |
| `notify.beep` | `true` | 成功/失败时控制台提示音 |
| `accounts[]` | 必填 | 账号数组；旧顶层单账号配置已弃用 |
| `concurrency` | 账号数 | 同时运行的账号数，默认全部并发 |
| `restartDelaySec` | `15` | 账号异常退出后的重启间隔 |
| `maxRestarts` | `5` | 每个账号最大自动重启次数 |

> 所有账号默认使用 `state/<id>.state.json`、`state/<id>.templates.json`、`logs/<id>.log`，不会互相覆盖。

## 多账号并发

复制 `config/config.example.json` 为 `config/config.json` 填写学校基础配置，复制 `config/accounts.example.json` 为 `config/accounts.json` 增加账号与待选目标：

```json
[
  { "id": "a1", "login": { "username": "u1", "password": "p1" }, "targets": { "kch": "1001" } },
  { "id": "a2", "login": { "username": "u2", "password": "p2" }, "targets": { "kch": "1002" } },
  { "id": "a3", "login": { "username": "u3", "password": "p3" }, "targets": { "kw": "摄影" } }
]
```

- 第一次先运行 `node rob.js --prepare`，逐个账号登录并保存会话（默认自动识别认证方式；仅排查特殊登录链路时再使用可选调试参数 `--sso zfsoft|wengine`）。
- 之后先运行 `node rob.js --dryrun` 核对命中；确认后直接运行 `node rob.js` 实跑。
- 只跑某个账号：`node rob.js --account a1`。
- 只给某个账号抓包：`node rob.js --capture --account a1`。
- 账号异常退出会自动重启；会话过期退出码为 2，不会盲目重启，需要重新 `--prepare` 该账号。
- **全员默认值 + 单账号覆盖**：`config/config.json` 中填写所有账号共用的默认值（如 `base`、`intervalSec`、`kklxdm`）；在 `config/accounts.json` 中平时无需重复写，只有某个账号需要例外（如不同学校 `base`、独立频率 `intervalSec` 或特定课程类别 `kklxdm`）时，在该账号条目里写入同名字段即可只对该账号覆盖生效。

## 会话与无人值守

- 进入正方教务系统后采集 Cookie，并写入对应账号的 `state/<id>.state.json`；准备阶段随后采集模板并退出。
- 普通运行只复用准备结果；会话过期会退出并提示重新执行 `--prepare`，不会自动弹浏览器。
- 多账号模式每个账号写入各自的 `state/<id>.state.json`；首次部署先 `node rob.js --prepare`。
- **服务器部署**：本地 `--prepare` 一次 → 拷贝 `config/config.json`、`state/`、`logs/` → `node rob.js --dryrun` 验证 → `node rob.js` 实跑 → 配好 `notify.webhook` 收通知。

## 清空配置

以下命令会删除默认配置、所有账号 Cookie/模板、日志及旧版根目录运行时文件，但不会删除示例配置和源码：

```bash
node rob.js --delete
```

`--delete` 必须单独使用；与 `--prepare`、`--sso`、`--account`、`--dryrun`、`--capture`、`--config` 等参数组合会直接报错，不执行删除。

## 冲突自动重选

提交返回"冲突"时，自动查询已选课程，解析上课时间找与目标课**时间重叠**的课：

- 重叠课是**可退的选修课**（`kklxdm=10` 且 `rwlx=2`）→ 自动退掉，重新提交目标课。
- 其余情况（必修/不可退/定位不到/退选失败）→ **一律只告警不动手**，冷却后重试。

一句话：**只退可退选修课，绝不误退必修课。** 退选不可逆，实跑前务必先干跑确认。

## 测试

```bash
npm test                         # 运行单元测试（node lib/self_test.js）
```

## 文档

- [docs/使用说明.md](docs/使用说明.md) — 完整使用手册（配置、会话、冲突规则、故障排查）
- [docs/开发文档.md](docs/开发文档.md) — 当前架构、接口、状态机与适配说明
- [docs/接口测试报告.md](docs/接口测试报告.md) — 真实会话、HAR 和提交字段验证结果
- [docs/抓包清单.md](docs/抓包清单.md) — 换学校/换版本时要抓的接口与字段
- [docs/接口分析.md](docs/接口分析.md) — 选课接口逆向分析
- [docs/开发计划2.md](docs/开发计划2.md) — 本独立工具实现方案
- ~~[docs/开发计划.md](docs/开发计划.md) — 油猴脚本版方案（首版，已弃用）~~

> ⚠️ `config/config.json`（含账号密码）、`state/`（含 Cookie 和模板）等敏感/运行时文件已被 `.gitignore` 忽略，请勿提交。

## 接口适配更新

- 接口路径集中到 `lib/api.js`，不再散落在主流程里；`config/config.json` 的 `api` 显式覆盖优先，留空时使用抓包自动学习的结果。
- 新增 `node rob.js --capture`，可从真实页面自动学习路径、请求模板和响应结构。
- 兼容新版页面的 `cxZzxkYzbDisplay.html` 初始加载和 `cxZzxkYzbChoosed.html` HTML 已选列表（旧版 `ChoosedDisplay` JSON 仍可用）。
- 提交前若抓到 `cxXkTitleMsg` 模板，会先走前置探针；退选后会刷新批次并重新获取 `do_jxb_id` 再重试。
- 兼容 `tmpList` / `list` / `rows` / `items` / `data` 等常见响应外壳，以及 `do_jxb_id` / `jxb_ids` 两种加密 ID 字段。

## 赞赏

如果它帮你抢到了课，欢迎请作者喝杯咖啡 ☕

## 二次开发

本项目**允许二次开发**（MIT License）。你可以：

- Fork 后自行修改、增强、打包分发。
- 在此基础上开发自己的抢课工具。
- 提交 PR 贡献回本项目。

二次开发时可参考：

- 核心代码：`rob.js` 与 `lib/`（匹配、冲突、参数解析）
- [docs/接口分析.md](docs/接口分析.md) — 选课接口逆向分析
- [docs/开发计划2.md](docs/开发计划2.md) — 独立工具实现方案

请遵守 MIT License 及下方免责声明。

## 免责声明

本项目**仅供学习研究使用，请勿用于真实环境**。

- 使用本工具可能违反你所在学校的选课系统使用条款，请自行评估风险。
- 因个人操作不当（如误退课、误选课）造成的一切后果，**作者不承担任何责任**。
- 本工具不保证抢课成功率，选课结果以教务系统为准。
- **绿色上网，人人有责。**

---

<p align="center">
  <sub>欢迎提交 Issue 和 Pull Request！</sub>
</p>
