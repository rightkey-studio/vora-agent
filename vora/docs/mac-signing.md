# Mac 签名与公证

目标：任何人从官网下载 Mac 安装包，双击就能打开，不用去「系统设置」里放行。做法是用 Apple 的 Developer ID 证书签名，再把安装包交给 Apple 自动扫描（公证）。这条路不经过 App Store，也没有人工审核。

代码已经接好，证书还没有申请，所以还没有打出过真正签名的包。

## 你来做：申请和保存（只做一次）

这些步骤涉及身份、付款和密钥，只能由账号持有人本人完成。

1. **注册 Apple Developer Program**。在 iPhone 或 Mac 的「Apple Developer」App 里注册，见[官方步骤](https://developer.apple.com/cn/help/account/membership/enrolling-in-the-app/)。签名里会公开注册人的名字：个人注册是真实姓名，公司注册是公司名。
2. **生成证书申请文件**。打开「钥匙串访问」，菜单「证书助理 → 从证书颁发机构请求证书」，填邮箱和名称，CA 邮箱留空，选「存储到磁盘」。
3. **创建证书**。在 [Certificates](https://developer.apple.com/account/resources/certificates/list) 点加号，选 **Developer ID Application**（不是 Installer，也不是 Mac App Distribution），上传上一步的文件，下载 `.cer` 后双击装进钥匙串。
4. **导出证书**。在「钥匙串访问」的「我的证书」里找到 `Developer ID Application: …`，展开能看到私钥，右键导出为 `.p12`，设一个密码。
5. **创建公证密钥**。在 [App Store Connect](https://appstoreconnect.apple.com/access/integrations/api) 的「用户和访问 → 集成」里新建一个**团队密钥**，角色选「开发者」，记下密钥 ID 和 Issuer ID。个人密钥不能用于公证。`.p8` 文件只能下载一次。
6. **把五项内容存进仓库密钥**。在终端逐条运行，把路径换成自己的；没有带文件的三条会提示粘贴内容：

```sh
base64 -i ~/Downloads/证书.p12 | gh secret set VORA_MACOS_CERTIFICATE -R rightkey-studio/vora-agent
gh secret set VORA_MACOS_CERTIFICATE_PASSWORD -R rightkey-studio/vora-agent
gh secret set VORA_MACOS_NOTARY_KEY -R rightkey-studio/vora-agent < ~/Downloads/AuthKey_XXXX.p8
gh secret set VORA_MACOS_NOTARY_KEY_ID -R rightkey-studio/vora-agent
gh secret set VORA_MACOS_NOTARY_ISSUER_ID -R rightkey-studio/vora-agent
```

`.p12`、它的密码和 `.p8` 再存一份到密码管理器，然后删掉下载目录里的文件。不要提交到仓库，也不要发到聊天里。

## 第一次签名：先试打，再发布

1. 试打一次，只打包和检查，不发布：

```sh
gh workflow run vora-release.yml -R rightkey-studio/vora-agent -f signing=signed -f publish=false
```

2. 成功后打开开关，以后推送 tag 都会签名：

```sh
gh variable set VORA_SIGNED_RELEASES -R rightkey-studio/vora-agent -b true
```

3. 按[发布手册](release.md)发一版，然后在**一台 Gatekeeper 开着、没装过 Vora Agent 的 Mac** 上验收。`spctl --status` 显示 `assessments enabled` 才算开着。
   - 用浏览器从官网下载、拖进「应用程序」、双击。系统只应询问一次是否打开从互联网下载的应用，不应出现「无法验证开发者」或「已损坏」。
   - 断网再装一次，仍能打开。
   - 从上一个未签名版本应用内更新到签名版，再从签名版更新到下一版。
4. 官网 `/agent` 的安装步骤（`vora-frontend/src/agent-site/words.js`）去掉「第一次打开被拦下」的说明。

## 打包时发生什么

- `vora/scripts/mac-signing-setup.sh` 把证书导入临时钥匙串，读出签名身份，交给后面的步骤。少一项密钥就停下。
- `vora/independent/package.mjs --signed` 先检查签名身份和公证凭据，再开始打包。electron-builder 找不到公证凭据时只警告、照样出包，所以由我们自己拦。
- 应用和里面的原生程序都用同一张证书签名，启用强化运行时。应用先公证，再装进 DMG；DMG 自己也公证一次（`vora/independent/notarize.mjs`）。
- 打包结束时检查应用和 DMG 都带公证凭证，而且系统把来源认作 `Notarized Developer ID`，否则整次发布失败。

## 边界

- 只支持 Apple 芯片、macOS 13 及以上，签名不改变这一点。Intel Mac 见[发布手册的已知缺口](release.md#已知缺口)。
- 证书到期后，已经签好的版本仍能安装和使用，发新版要换新证书。
- 证书泄露时，在 Apple 开发者后台撤销它，再换新证书重新发布。
