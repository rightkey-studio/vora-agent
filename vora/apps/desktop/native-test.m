// Packaged acceptance only. AppKit delivery stays inside this application.
#import <AppKit/AppKit.h>
#include <node_api.h>

static napi_value result(napi_env env, bool ok) {
  napi_value value;
  napi_get_boolean(env, ok, &value);
  return value;
}

static napi_value shortcut(napi_env env, napi_callback_info info) {
  if (![NSThread isMainThread] || !NSApp.mainWindow.isKeyWindow) return result(env, false);
  NSEvent *key = [NSEvent keyEventWithType:NSEventTypeKeyDown
    location:NSZeroPoint modifierFlags:NSEventModifierFlagCommand
    timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:NSApp.mainWindow.windowNumber
    context:nil characters:@"," charactersIgnoringModifiers:@"," isARepeat:NO keyCode:43];
  return result(env, [NSApp.mainMenu performKeyEquivalent:key]);
}

static napi_value cancelPanel(napi_env env, napi_callback_info info) {
  if (![NSThread isMainThread]) return result(env, false);
  NSWindow *sheet = NSApp.mainWindow.attachedSheet;
  if (!sheet.isVisible || ![sheet isKindOfClass:NSOpenPanel.class]) return result(env, false);
  NSOpenPanel *panel = (NSOpenPanel *)sheet;
  @try {
    [panel cancel:nil];
    return result(env, true);
  } @catch (NSException *error) {
    napi_throw_error(env, "unsupported-panel", error.name.UTF8String);
    return NULL;
  }
}

NAPI_MODULE_INIT() {
  napi_property_descriptor methods[] = {
    { "shortcut", NULL, shortcut, NULL, NULL, NULL, napi_default, NULL },
    { "cancelPanel", NULL, cancelPanel, NULL, NULL, NULL, napi_default, NULL },
  };
  napi_define_properties(env, exports, 2, methods);
  return exports;
}
