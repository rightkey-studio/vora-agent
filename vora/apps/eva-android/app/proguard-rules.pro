# Crypto and JSON code use explicit types; no application reflection rules are needed.

# EventBus dispatches provisioning connection events through annotated methods.
-keepattributes *Annotation*
-keepclassmembers class * {
    @org.greenrobot.eventbus.Subscribe <methods>;
}
