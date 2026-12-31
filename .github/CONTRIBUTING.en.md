# Contributing

[中文](CONTRIBUTING.md) | English

Vora Agent is open source under the MIT license. Bug reports, ideas and code are welcome.

## Report a problem or suggest an idea

[Open an issue](https://github.com/rightkey-studio/vora-agent/issues/new/choose) and fill in the template, in Chinese or English. For a problem, include the app version, system version and steps to reproduce.

Issues are public. Remove keys, account details and chat content from screenshots and logs before posting them.

Do not report security problems in an issue. Open the account menu in the app and choose "Help → Contact us".

## Send code

1. **Open an issue first** to say what you want to solve and how. Start once we have agreed, so you do not finish work that does not fit. Typos and very small fixes can go straight to a pull request.
2. Fork the repository and branch from `main`. The [front page](README.en.md) explains how to run the app. Development rules are in [AGENTS.md](../AGENTS.md) and interface rules in [DESIGN.md](../vora/DESIGN.md), both in Chinese.
3. Update the tests when behavior changes, and add a test that reproduces the problem when you fix one.
4. Open a pull request. Use a conventional title, such as `fix(vora): keep two-finger scrolling as panning on the canvas`. Say why you changed it, what changed and how you checked it on macOS and Windows, including anything you did not check. Add screenshots for interface changes.

Keep each pull request to one change. We are a small team, so a reply may take a few days, and not every change will be merged.

## Code written with AI

This is fine, as long as you understand it, have run it and take responsibility for it.

## License

- What you submit is released under this repository's [MIT license](../LICENSE). You must have the right to submit it that way.
- If you use someone else's code, images, fonts, sounds or models, name the source and its license in the pull request. We cannot merge material whose source is unknown or whose license does not allow it.

For problems in the DeepSeek Harness engine itself, use [its repository](https://github.com/deepseek-ai/deepseek-harness).
