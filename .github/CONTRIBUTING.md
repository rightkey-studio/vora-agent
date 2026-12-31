# 参与贡献

中文 | [English](CONTRIBUTING.en.md)

Vora Agent 是 MIT 许可的开源项目，欢迎反馈问题、提建议和提交代码。

## 反馈问题和提建议

[新建 Issue](https://github.com/rightkey-studio/vora-agent/issues/new/choose)，按模板填写。报告问题时写上应用版本、系统版本和重现步骤。

Issue 是公开的。发截图和日志前，先去掉密钥、账号和聊天内容。

安全问题不要写在 Issue 里，请从应用的账户菜单打开「帮助 → 联系我们」告诉我们。

## 提交代码

1. **先开 Issue**，说明想解决什么、打算怎么改。我们回复同意后再动手，免得做完才发现方向不合适。改错别字和很小的修复可以直接提交。
2. Fork 仓库，从 `main` 建分支。怎么在本机运行见[仓库首页](README.md)，开发规则见 [AGENTS.md](../AGENTS.md)，界面规则见 [DESIGN.md](../vora/DESIGN.md)。
3. 改了行为就改对应的测试，修问题时加一条能重现它的测试。
4. 提 Pull Request，标题用约定式格式加中文说明，例如 `fix(vora): 画布里触控板双指滑动始终是移动`。说明里写清为什么改、改了什么、在 macOS 和 Windows 上怎么验证的，没验证的也写明；界面改动附截图。

一个 Pull Request 只做一件事。团队很小，回复可能要等几天，也不是每个改动都会合并。

## 用 AI 写的代码

可以用，但你要读懂并实际跑过，对提交的内容负责。

## 许可

- 你提交的内容按本仓库的 [MIT 许可证](../LICENSE)发布，你要有权这样提交。
- 用了别人的代码、图片、字体、声音或模型，在 Pull Request 里写明来源和许可证。来源不明或许可证不允许的，我们不能合并。

DeepSeek Harness 引擎本身的问题，请到[它的仓库](https://github.com/deepseek-ai/deepseek-harness)反馈。
