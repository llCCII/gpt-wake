# GPT Wake

DSH 插件和独立 Codex 命令行工具。只在已登录账号的 5 小时额度显示全满、周额度大于零且服务端未禁止使用时发送 `Reply OK`。这是一条会消耗额度的真实请求，不会强制服务端重置。非官方项目，依赖 ChatGPT 的用量及 Codex Responses 接口，接口变更可能影响兼容性。

## DSH

使用插件管理器安装含 package.json 的本地目录。安装后自动开启，入口在左侧 GPT Wake。默认本地时间 05:20 检查一次，07:00 至 23:00（不含结束时刻）启动即查、按重置时间复查，日间另每 15 分钟核对账号变化。错过晨间不补发。关闭宿主或禁用插件即停止。支持标准 Codex 账号、第二账号与 dsh-gpt-accounts 的附加账号；按账号槽位开关。保存设置会重新评估当前时段。「立即检查」只读额度；「唤醒可用账号」忽略时间段，仍遵守排除列表与去重。

无需 npm 安装依赖。使用 Node 22.13+（含 node:sqlite，推荐 24）。不启动 AI 会话、不传项目或对话上下文。默认模型 gpt-6.2-sol，低推理。新周期由发送后的额度回读判断；若返回相同时间和 100%，仅标记待确认。服务端百分比可能取整，满额并不保证从未使用。为避免重复扣费，发送前先占用一次机会，失败、超时、结果未知时默认等 5 小时，不自动重发。登录过期请在原宿主重新登录，插件不刷新凭据。缺失五小时或周窗口时跳过。

## Codex / CLI

```sh
node test.js          # 离线测试 / offline tests
node cli.js check     # 只查询 / inspect only
node cli.js wake      # 立即尝试一次 / try once now
node cli.js watch     # 前台运行 / foreground scheduler, Ctrl+C to stop
```

读取当前 CODEX_HOME（默认 ~/.codex）内 Codex 文件登录的 auth.json，仅支持 tokens.account_id 与 tokens.access_token，不支持仅钥匙串登录或 API Key。可用 GPT_WAKE_MODEL 指定账号可用的低推理模型。CLI 使用 GPT-01 槽位；与 DSH 共享 ~/.gpt-wake 下的 settings.json 和 wake.sqlite，配置启动时读取。独立使用可先创建 settings.json：

```json
{"morning":true,"day":true,"at":"05:20","start":"07:00","end":"23:00","off":[]}
```

## English / other harnesses

Install this directory as a DSH bundle or run the CLI above with a Codex file login. Both schedules default to on. During local daytime the scheduler checks at startup, around resets and every 15 minutes. Outside daytime it only checks at the configured morning minute. Only a full 5-hour window with positive weekly capacity qualifies. A real low-effort request costs quota. The server controls actual window timing. Failed or ambiguous sends are held for five hours, even after restart. Sign in again in the host if the token expires. These unofficial endpoints may change.

For another Node host import `engine` from `./core.js`. Pass a private data directory and an async function returning `[{id,label,quota,send}]`. Use a stable opaque account id and labels like GPT-01. `quota(signal)` returns `{left,week,reset,weekReset,blocked}` (remaining percentages and epoch milliseconds), `send(signal)` resolves on confirmed completion and rejects otherwise. Call `start()` on mount and `close()` on disposal. `run('view'|'check'|'wake')` returns a snapshot; `run('save', config)` updates schedules. The SQLite ledger stores hashed Codex account keys, deadlines and up to 60 events. No login files, tokens or prompts are stored in the distribution. Never publish your data directory.

MIT · Independent project, not affiliated with OpenAI.
