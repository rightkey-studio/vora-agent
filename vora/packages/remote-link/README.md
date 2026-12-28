# remote-link

手机和电脑之间的加密连接：握手、加密、分块、断线重连和续接。源头是私有仓库 `vora-mobile` 的 `packages/remote-link`，这里是副本，因为安装包在读不到那个仓库的环境里构建。

`test/fake-relay.mjs` 一起复制过来，电脑端的测试用它代替远程服务。不要直接改这些文件。先改源头并提交，再复制过来：

```sh
node vora/scripts/sync-remote-link.mjs <vora-mobile 目录>
node vora/scripts/sync-remote-link.mjs --check
```

`source.json` 记录来源提交和每个文件的摘要，`npm run check` 会核对。协议变化时，手机和 `micro-service` 的 `services/remote` 要一起改。电脑端的使用见[Vora 移动端](../../apps/desktop/remote/README.md)。
