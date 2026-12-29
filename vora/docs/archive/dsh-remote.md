# Remote：连接手机

更新：2026-10-13。当前源码提供 DSH 配对弹窗、设备授权和主动 WSS 连接。Android 应用位于 `apps/eva-android`。闭源中转服务位于独立 `eva-connect` 项目。三端可以在本地验证，无需先部署公网服务。

## 职责

Remote 管理电脑身份、二维码邀请、设备授权和撤销。DSH 保持唯一 Runtime。Assistant 持有主会话。Call 提供移动语音与 Main 委托。Vora 提供角色清单与资源。Remote 只分发允许的签名操作，详见 [Vora 本地连接](eva-mobile-local.md)。

```text
DSH 连接手机弹窗 → Remote → HTTPS 中转签发 → 一次性二维码
                                  ↑                ↓
本机 Remote ←──── 认证 WSS ──── 中转服务 ←──── Android 扫码
```

详细协议、时限和恢复规则见[当前实现契约](remote-mobile-protocol.md)。产品边界以[系统架构](../Knowledge/architecture/system-architecture.md)为准。

## 使用与状态

1. 在 Vora 设置中填写 `dsh-remote.serviceOrigin`，使用 HTTPS 服务地址。
2. 在侧栏导航的「更多」里点“连接手机”（可在「自定义导航」里放到外面）。DSH 弹窗显示五分钟有效的二维码。
3. 在 Vora Android 内扫码。手机创建设备密钥，并提交认领证明。
4. Remote 保存授权，并核对服务完成回执。手机取得该电脑签名的授权。
5. 双方通过 WSS 完成挑战握手。手机显示“已连接电脑”。
6. 关闭弹窗会取消未完成的邀请。刷新二维码会使旧邀请失效。
7. 点击设备旁的“取消配对”，立即停止本机授权。中转离线时，Remote 保留待同步撤销记录。

Android 配置中可解除配对。应用持久保存解除操作，并在联网后重试。远端撤销后，应用要求重新扫码。

当前默认最多四台有效设备。设备列表展示授权状态和最近有效连接状态。连接断开后自动重试。已撤销设备保留记录，且不能通过重连恢复授权。

## 安全边界

- 本机管理接口使用官方 Connection RPC，并要求本机认证。手机不访问此接口。
- 服务签发的一次性秘密位于 URL fragment。服务保存秘密摘要。
- 手机设备私钥由 Android Keystore 持有。配对记录经过 AES-GCM 加密，并禁止系统备份和设备迁移。
- WSS 只转发当前协议允许的认证消息、签名命令和回执。Host 校验手机及服务的签名证明。
- 连接证明最长三十秒。Host 和手机都从原始挑战时间计算期限。
- 服务公钥通过旧密钥签名的证明轮换。客户端拒绝未知替换和回退。Host 公钥改变需要重新配对。
- 语音和角色资源使用绑定签名协商的 WebRTC 通道。本地联调使用直接 ICE 连接。

## 迁移与验证

Cloudflare 进程管理、Quick Tunnel、旧浏览器 Cookie 配对和通用 Web 代理已从 Remote 运行入口移除。旧配对记录不会转换成移动设备授权。既有主会话和业务数据保持原有所有权。

Remote 声明支持官方 Web DSH `0.1.5-rc.2` 与 Desktop DSH `0.2.0-rc.2`。本地开发及验收步骤见 [Android README](../../apps/eva-android/README.md)。官方服务入口为 `https://eva.bananai.work`。公网配对协议、WSS 指令、重连和设备撤销已通过独立测试。公网 TURN 的 UDP/TCP 双向音频已通过。Android 模拟器随后通过公网 TURN TCP 完成真实 Call、实际 Main 文件任务、结果播放、断线自动恢复及撤销验收，详见[移动连接契约](eva-mobile-local.md#公网真实服务验收)。实体手机摄像头、收音及后台行为仍需验证。私有 `eva-connect` 项目的 `deploy/prod-hk.md` 维护部署配置与运维边界。
