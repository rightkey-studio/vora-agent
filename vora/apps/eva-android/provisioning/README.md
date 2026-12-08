# Espressif provisioning source

This module contains the provisioning library from Espressif's official `esp-idf-provisioning-android` repository, pinned to commit `b83b78543fcd7ae24c9acbefdc17cad3ed4a3607`. Its source and protocol definitions retain their upstream copyright notices. See [LICENSE](LICENSE).

Eva uses BLE transport and Security 2 (SRP6a plus AES-GCM), with the username and temporary proof-of-possession password shown by AI Passport. It rejects devices advertising another security version. The custom `custom-data` endpoint configures the same HTTPS origin compiled into the APK before Wi-Fi credentials are submitted.

Local integration changes: Android library/Protobuf build configuration; all upstream diagnostic logging is routed to `PrivateLog`, which emits no data; exception printing is disabled. Protocol and credential values must never be printed. The application keeps EventBus subscriber annotations and methods in the minified release build.

The official upstream source is https://github.com/espressif/esp-idf-provisioning-android/tree/b83b78543fcd7ae24c9acbefdc17cad3ed4a3607/provisioning . `PassportSetupActivity` owns provisioning, callback generations, permission requests, and lifecycle cleanup. The library does not hold DSH credentials or create Remote grants.
