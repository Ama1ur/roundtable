# 圆桌 Roundtable

多人聊天 / 会议，每个人带着自己的 AI 助手入座。这是第一版前端可交互样稿（演示数据，无后端）。

## 运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:5183

## 使用本机 Codex

先确认本机能运行 `codex login status`。在「我的 AI → 助手会话」选择圆桌目录里的一条 Codex 会话，然后点击「读设计说明」或自行提问。「试一次授权」会请求执行一个仅打印测试文字的命令，可选择允许、拒绝或停止本次回复。

圆桌从所选会话最后一个已完成的回合创建临时分支。原 Codex 会话可继续使用，圆桌内的追问沿用本页分支，重新加载页面后重新选择。只有本人主动输入的提问或引用的消息会由圆桌附到请求中。回复可「转为草稿」后编辑并确认发送。

本机接入由 `npm run dev` 提供，默认使用 `gpt-6.1-sol`，可通过启动环境变量 `ROUNDTABLE_CODEX_MODEL` 更换。助手默认使用只读沙箱，普通命令的显式授权只适用于本次请求。停止回复后，底层命令是否已停止可能仍需确认。

## 说明

- 项目起始上下文与接入研究范围：[docs/PROJECT-CONTEXT.md](docs/PROJECT-CONTEXT.md)
- 设计背景与取舍：[docs/DESIGN.md](docs/DESIGN.md)
- 截图：[docs/screenshots](docs/screenshots)
- 圆桌聊天数据和会议仍为本页演示。助手选择「演示助手」时使用示例回复，选中个人 Codex 会话才会调用真实 Codex。

## 发布到上海服务器

`npm run deploy:friends` 构建朋友试用版并检查 SSH 与线上页面。检查模式只读取线上状态。

确认要发布时运行 `npm run deploy:friends -- --publish`。命令会把当前工作区以 `friends` 模式构建，先上传带哈希的 JS 和 CSS，再切换 Nginx 入口并检查访问。每次发布保留前一版入口和对应资源。需要恢复时运行 `npm run deploy:friends -- --rollback`。

发布使用这台 Mac 上已有的部署凭据。可以通过 `ROUNDTABLE_DEPLOY_HOST`、`ROUNDTABLE_DEPLOY_KEY` 和 `ROUNDTABLE_DEPLOY_KNOWN_HOSTS` 覆盖本机配置。日常改动可以正常推送到主分支。确认给朋友试用的版本后，从对应提交创建并推送 `friends-v*` 标签，例如 `git tag -a friends-v0.1.0 -m '朋友试用版 0.1.0'`，然后运行 `git push origin friends-v0.1.0`。GitHub Actions 从标签所指的提交构建，自动发到既有试用链接。Actions 页面手动运行同名工作流只检查构建产物和服务器连接。
