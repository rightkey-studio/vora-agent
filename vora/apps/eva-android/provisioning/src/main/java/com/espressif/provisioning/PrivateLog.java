package com.espressif.provisioning;
/** Provisioning credentials and network names must never enter application logs. */
public final class PrivateLog {
    private PrivateLog() {}
    public static int d(String tag, String text) { return 0; }
    public static int d(String tag, String text, Throwable t) { return 0; }
    public static int e(String tag, String text) { return 0; }
    public static int e(String tag, String text, Throwable t) { return 0; }
    public static int w(String tag, String text) { return 0; }
    public static int w(String tag, String text, Throwable t) { return 0; }
    public static int i(String tag, String text) { return 0; }
    public static int v(String tag, String text) { return 0; }
}
