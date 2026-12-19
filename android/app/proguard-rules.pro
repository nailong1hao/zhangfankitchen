# Add project specific ProGuard rules here.
# Keep Capacitor plugins and plugin methods from obfuscation/shrinking.
-keep class com.zhangfan.kitchen.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
