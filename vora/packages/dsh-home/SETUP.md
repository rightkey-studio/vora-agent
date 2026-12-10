# macOS 家庭控制安装与恢复

本流程由家庭控制插件的 `home_setup` 工具引导。自动检测和恢复属于 Host 代码；SOP 负责首次安装与用户登录，不依赖模型临时编写 shell。已有环境先检查，不能因一次连接失败就重装。

## 日常恢复

直接对 Vora 发出控灯请求。插件依次检查 HA HTTP 服务和 DSH 访问令牌；只有地址不可达且能匹配本机虚拟机时才尝试启动 UTM 中的 HA。确认服务就绪后执行原指令。已发送控制的未知回执只允许读状态，不自动重发。

说“检查家庭控制环境”可以只读诊断；“启动家庭控制”调用 `home_setup start`；“指导安装家庭控制”调用 `home_setup guide`。

| 检测结果 | 下一步 |
| --- | --- |
| `utm_missing` | `install_utm` 打开官方安装页 |
| `vm_missing` / `vm_selection_required` | 已有 VM 填正确 UUID；确实没有才 `install_ha` |
| `macos_authorization_required` | `open_macos_permissions`；用户允许实际启动 DSH 的 App 控制 UTM |
| `ha_token_required` / `ha_authorization_required` | `open_authorization`；用户在 HA 创建令牌并直接填插件设置 |
| `configuration_required` | 通过 home_devices / home_manage_devices 登记目录，或在设置修正无效配置 |
| `remote_unreachable` | 检查远端 HA、网络和地址；不启动本机 VM |
| `ha_error` / `invalid_response` | 检查返回服务、端口及代理；不把错误网页当 HA |
| `start_unconfirmed` / `startup_timeout` | 查 UTM 状态和控制台，核对实际 HTTP 地址；不重复启动或强制重启 |
| HA 正常但 `xiaomiLoaded=false` | `open_xiaomi` 查看集成是否缺失、加载失败或需要重新认证 |
| HA 正常但灯具 unavailable | 检查设备电源、米家在线状态与集成，不直接推断 OAuth 失效 |

## 首次安装

1. **检查已有环境。** `home_setup status` 不要求先有令牌。UTM 内已有虚拟机时优先复用。远程 HA 已可用则完全不需要本机 UTM。
2. **安装 UTM。** 从 [UTM 官方网站](https://mac.getutm.app/) 下载，放入 `/Applications` 或用户 `~/Applications`，首次打开处理 macOS 提示。不要从未知脚本安装。
3. **选择正确 HAOS 镜像。** 参照 [HA macOS 安装指南](https://www.home-assistant.io/installation/macos/) 和 [虚拟机镜像说明](https://www.home-assistant.io/installation/alternative/)。Apple Silicon 用 aarch64，Intel 用 x86-64；遵循对应镜像的 UEFI、虚拟磁盘与启动要求，不能混用架构。
4. **创建 UTM 虚拟机。** 选择虚拟化 Linux，按镜像指南导入已解压的 HAOS 虚拟磁盘作为启动盘，不把空盘作为系统盘。起步分配 2 核、至少 2GB 内存、至少 32GB 虚拟磁盘；启用网络，先使用共享网络验证 Mac 到 HA 的可达性。特殊的局域网发现/网关需求再评估桥接。名称使用 `Home Assistant` 或 `HAOS`，自定义名称可在插件配置 UUID。不得覆盖已有磁盘。
5. **完成 HA 初始化。** `home_setup start` 启动已有虚拟机；`open_ha` 打开当前配置地址。首次需用户创建 HA 本地账号。地址和端口以实际页面/控制台为准，不假定所有版本都使用 8123；在插件设置保存实测地址。
6. **安装 Xiaomi Home。** `install_xiaomi` 打开[小米官方说明](https://github.com/XiaoMi/ha_xiaomi_home/blob/main/doc/README_zh.md)，按其安装方法将集成放入 HA。随后在 HA 设置 → 设备与服务添加 Xiaomi Home；用户登录绑定设备的小米账号，匹配米家地区并选择家庭、设备，直到原配置向导完成。
7. **授权 DSH。** `open_authorization` 打开 HA 用户资料的安全页，用户创建长期访问令牌，直接填入 DSH 设置 → Vora → 家庭控制。令牌不能经聊天、日志或模型传递。保存令牌不需要重复小米授权。
8. **接入设备。** 对原 Main 或语音助手说“把新设备接进来”，按内置 [mihome-manage](skills/mihome-manage/SKILL.md) 完成发现、同步、身份匹配、登记和验证。实体与默认目标由统一设备目录维护，已有灯具、空调映射在首次登记时迁移并保留名称、别名和分类默认目标。

Xiaomi Home v0.4.7 的固定 OAuth 回调地址与 HA 新版默认 HTTP 端口可能不同。遇到回调不可达，按[小米官方回调说明](https://github.com/XiaoMi/ha_xiaomi_home/wiki/OAuth-2.0-login-when-Home-Assistant-URL-is-not-homeassistant.local:8123)处理，保留路径/查询参数及原配置向导；不要把含授权码的 URL 发给模型，不修改 OAuth 客户端或绕过授权。

## 验收边界

首次 macOS 自动化权限归属实际 DSH 启动宿主；在 Codex/终端独立测试 `utmctl` 成功，不证明 DSH 也已获得权限。用同一个主会话从 VM 停止状态发起查询，确认真实启动、HA API 响应和状态回读，再单独验证控灯及恢复原参数。

安装网页打开、虚拟机 `started`、HA 首页可达、DSH 令牌有效、小米导入完成和物理设备执行是不同的检查点。用户扫码、登录和系统授权由用户完成；完成后重新检查，不能用固定等待时间或“已打开”冒充授权成功。
