# Third-party notices

## agent-desktop 0.9.4

- Source: <https://github.com/lahfir/agent-desktop/tree/v0.9.4>
- License: Apache-2.0. Full text: [native/LICENSE](native/LICENSE).
- The native executables and helper are built directly from the fixed upstream source archive and its Cargo lockfile.
- DSH modifies `crates/macos/src/system/appkit_bridge.m` to supply display labels for applications without a localized name. Process identity checks and all other upstream code remain intact.
- The modified source is [native/appkit_bridge.m](native/appkit_bridge.m). [native/upstream.json](native/upstream.json) records the archive and original source hashes. Each architecture's build manifest records the modified source and executable hashes.
