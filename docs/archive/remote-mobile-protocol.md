# Remote 移动认证：当前实现契约

状态：2026-10-13。本文对应 `eva-mobile/1` 的配对及 WSS 连接模块。正式 DSH 入口、Android APP、Call、主会话和 WebRTC 已接入。私有中转已有部署配置、配额、密钥轮换、备份恢复及 TURN 凭据服务。公网环境尚未验收。完整交付范围见[开发任务与验收标准](eva-mobile-delivery-plan.md)。

## 1. 实现与所有权

| 模块 | 当前职责 | 持久数据 |
| --- | --- | --- |
| Remote `mobile/authority.js` | 核验手机证明、签发授权、激活、撤销、短期连接和命令验签 | Host 身份、邀请世代、授权、连接世代 |
| Remote `mobile/store.js` | SQLite 事务和私有文件权限检查 | Host 私钥和授权记录；私钥当前由本机文件权限保护 |
| Remote `mobile/relay-client.js` | HTTPS 请求、服务公钥校验、有界响应和超时 | 无独立状态 |
| Remote `mobile/pairing-controller.js` | 串行配对、取消、回执恢复、撤销补发 | 复用 Authority 的待激活授权及撤销记录 |
| 闭源 `eva-connect` | 链接签发、原子认领、完成回执、资格和撤销 | PostgreSQL 中的公钥、邀请摘要、授权及拒绝记录 |

闭源服务保存在独立项目中。公开插件运行时没有对闭源源码的导入。集成测试通过显式指定公开插件源码目录核对两个项目的协议。

`dsh-remote/dsh/index.js` 装载授权模块，并通过官方 Connection 注册本机管理接口。旧 Cloudflare 管理和 Web 网关已移除。现有 Cookie 不会成为移动设备授权。

## 2. 消息编码

1. 消息使用 UTF-8 JSON 和 ES256 Compact JWS。
2. 受保护头仅接受 `alg: ES256` 和对应的 `typ`。
3. 正文包含 `protocol: eva-mobile/1`。
4. 验证端拒绝重复成员、非规范数字和不同的 JSON 重新编码结果。发送端应使用无空白、无多余转义的 JSON，并保持成员顺序。
5. 公钥只接受 P-256 JWK 的 `kty`、`crv`、`x`、`y`。公钥指纹使用 SHA-256。
6. 授权范围固定为 `assistant-companion`。身份、服务 origin、邀请、授权版本和手机公钥都进入签名。

控制证明使用一次性挑战封装。每次请求重新签名，连接资格每三十秒续签。当前协议无需长期 bearer refresh token；没有实现 OAuth 或标准 DPoP。服务签名身份使用下述可信轮换流程。

每次服务请求先调用 `POST /v1/challenge`，提供调用方公钥。服务返回绑定该公钥的一次性 nonce、服务时间和六十秒期限。调用方使用已配置的服务公钥核对响应中的公钥，再签名 `eva-service+jws`。

封装字段包含 `action`、`serviceOrigin`、`nonce`、`issuedAt` 和操作正文。`issuedAt` 使用挑战返回的服务时间。云端在独立事务中消费 nonce，再执行业务事务。网络重试必须获取新 nonce，并保留原邀请或授权身份。

Remote 从配置的 HTTPS origin 读取 `/.well-known/eva-connect.json`，首次保存服务公钥。Android 只接受构建配置中的 origin。服务发现及挑战响应中的 `rotations` 提供旧密钥签发的 `eva-key-rotation+jws`，正文包含 `serviceOrigin`、`previous` 和 `nextKey`。客户端从已保存公钥验证最多三十二次连续轮换，确认最终公钥后持久保存。未知替换、跨 origin 证明和回退均拒绝。Android 每次有效的新配对生成新的 Keystore 设备身份。正式域名和发行签名待部署时配置。

## 3. 配对状态与恢复

```text
Host 创建邀请 ──> 云端签发 URL ──> DSH 二维码弹窗
                       |
                  手机签名认领
                       |
Host 保存 pending grant ──> 云端 completed ──> Host active
          |                      |
     本机取消/撤销          完成回执丢失
          |                      |
    持久撤销及补发       原 pending grant 再次提交
          |                      |
    拒绝迟到激活          恢复相同 grantId
```

| 服务操作 | 调用方 | 关键输入与结果 |
| --- | --- | --- |
| `register` | Host | 验证 Host 公钥；返回签名身份与云端邀请世代 |
| `invite` | Host | 提交 `eva-invitation+jws`；返回 `/pair#invite=…&secret=…` |
| `describe` | 手机 | 验证邀请及一次性秘密；返回 Host 公钥、挑战和范围 |
| `claim` | 手机 | 提交绑定邀请的 `eva-claim+jws`；首个手机公钥获得认领 |
| `pending` | Host | 查询已认领但尚未完成的邀请 |
| `complete` | Host | 提交 `eva-grant+jws`；返回 `eva-completed+jws` |
| `result` | 手机 | 原手机公钥查询配对结果及 Host 签名授权 |
| `cancel` | Host | 同步邀请世代，使旧未完成邀请失效 |
| `revoke` | Host | 提交 `eva-revoke+jws`；持久拒绝后返回签名回执 |
| `lease` | 手机 | 提交 Host 新挑战；取得 `eva-lease+jws` |
| `leave` | 手机 | 用设备私钥撤销自己的授权 |
| `revoked` | Host | 查询本电脑的签名撤销清单 |
| `socket` | Host / 手机 | 一次性证明通过 `/v1/socket` 完成连接认证 |

一次性秘密来自 32 字节随机值。云端保存 SHA-256 摘要。URL 的秘密位于片段中；GET 引导页不消费邀请。另一个手机公钥无法替换已经认领的公钥。

Host 在创建授权时持久预留设备名额。默认最多四台，达到上限后拒绝新增。`activationDeadline` 表示待激活授权的二十四小时恢复期限。该字段不代表访问令牌期限。Host 清理超期待激活授权时生成持久撤销记录。

本机取消立即增加邀请世代。正在等待网络的签发或完成操作必须重新检查当前世代。取消与撤销的网络发送可失败，本机拒绝状态继续有效。网络恢复后，控制器先补发撤销，再恢复其他配对事务。

云端已经完成时，`pending` 查询可能为空。本机仍会读取自己保存的待激活授权，并使用相同 `grantId` 恢复完成回执。恢复不得生成第二项设备授权。

## 4. 连接、时间与撤销

Host 为有效授权生成新 nonce。手机分别提交自己的 `eva-connect+jws` 和云端签发的资格证明。Host 检查两个证明的目标、版本及 nonce，保存新的 `connectionEpoch`，返回 `eva-connected+jws`。

资格最长三十秒。Host 以挑战创建时的本机时钟和单调计时为起点，使用云端签名的 `expiresAt - issuedAt` 作为期限。迟到响应不能重新开始计时。电脑与云端的绝对时间差不会延长期限。邀请签发允许最多六十秒时钟偏差，Host 始终按本机原截止时间拒绝新授权。

命令验签检查设备公钥、授权版本、连接世代、递增序号、请求身份和期限。返回的受信上下文由 Host 生成。业务分发只允许已实现的 Call 手机操作。主会话任务继续使用 Call 的持久收据和 DSH 原生队列。当前操作及媒体契约见 [Eva 本地连接](eva-mobile-local.md)。

本机撤销在 SQLite 提交后立即停止该设备的本机访问。未发送记录保存在撤销表。云端完成撤销后签发回执，本机验证回执后才标记已同步。SQLite 写入失败使授权模块停止接受远程访问。

启动同步会比较云端和本机邀请世代。发现本机世代较旧时关闭模块。这项检查只覆盖可检测的邀请世代回退；完整备份恢复世代、全部凭据撤销及完整恢复后的资源和媒体授权失效仍需专门验收。手机主动解绑通过 `leave` 和 Host 定期同步生效。

## 5. WSS 与 Android

Host 和手机都主动连接 `/v1/socket`。连接先提交设备签名的一次性服务挑战，服务按已登记身份决定路由。帧中填写其他设备标识不能改变手机所属路由。

PostgreSQL 持有路由世代及短期消息。两个服务实例可以传递同一设备的认证消息。新连接替换旧路由；旧连接关闭时不能注销新连接。消息限于当前目的连接世代，十秒后失效。每个目的最多缓存六十四帧，每帧最多 32 KiB。

Host 每五秒发送心跳，手机每五秒发送心跳，每十秒更新连接资格。十五秒未收到心跳时中止连接。重试采用 0.5–15 秒退避和随机抖动。重连必须重新证明身份。Host 断线立即清除内存会话。手机核对 Host 回执的 nonce 和递增世代，并将世代写入加密记录。

云端撤销使已有手机连接在下一次检查时关闭，检查间隔为 250 毫秒。Host 离线时仍依赖已持久保存的本机撤销。手机离线解除配对会先停止本地连接，再保存待同步解除操作。

## 6. 验证边界

公开检查入口为 `scripts/check-remote-mobile.mjs`，已加入完整检查命令。覆盖并发认领、取消后的迟到回执、重启后撤销、连接替换、重放、时钟回退、迟到租约、设备上限和写盘失败。

闭源项目的单元检查和 `test/host-integration.mjs` 分别在 PGlite、真实 PostgreSQL 运行。集成检查使用真实本地 HTTP 和真实 SQLite，覆盖完成回执丢失、取消竞争、离线撤销补发、跨 Host 隔离、服务公钥变化及正负二十秒时钟偏差。

`test/socket-integration.mjs` 在真实 PostgreSQL 上覆盖手机连接替换、Host 断线自动重连、双向撤销、多实例转发和伪造 Host 帧。私有服务的 `release.test.js` 覆盖共享限流、Host 配额、TURN 授权、密钥证明及旧备份恢复。服务启动执行带事务锁的版本化初始化，后台清理过期临时记录，撤销记录持续保存。恢复命令仅写入空数据库，并将全部恢复授权标记为已撤销。

签名操作 `media` 接受所属 `grantId`；Host 调用时另提供 `hostId`。服务核对公钥与有效授权后返回 `iceServers`、`iceTransportPolicy` 和 `ttlSeconds`。客户端只在当前连接中使用这些凭据。配额按已认证 Host 计量；HTTP 和建连入口另按来源限流。具体部署命令由私有项目 README 维护。Android 本地媒体验收见 [应用 README](../../apps/eva-android/README.md)。公网连接尚未验收。
