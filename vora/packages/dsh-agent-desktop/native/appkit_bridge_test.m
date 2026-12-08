#import <AppKit/AppKit.h>

@interface FixtureApplication : NSObject
@property NSString *localizedName;
@property NSString *bundleIdentifier;
@property NSURL *executableURL;
@property NSDate *launchDate;
@property pid_t processIdentifier;
@property NSApplicationActivationPolicy activationPolicy;
@end
@implementation FixtureApplication
- (BOOL)isKindOfClass:(Class)cls {
    return cls == NSRunningApplication.class || [super isKindOfClass:cls];
}
@end

@interface FixtureWorkspace : NSObject
@property NSArray *runningApplications;
@property NSRunningApplication *frontmostApplication;
+ (instancetype)sharedWorkspace;
@end
@implementation FixtureWorkspace
+ (instancetype)sharedWorkspace {
    static FixtureWorkspace *workspace;
    if (workspace == nil) workspace = [FixtureWorkspace new];
    return workspace;
}
@end

// Exercise the shipped bridge with controlled OS records, including invalid identities.
#define NSWorkspace FixtureWorkspace
#ifndef AGENT_DESKTOP_BRIDGE_SOURCE
#define AGENT_DESKTOP_BRIDGE_SOURCE "appkit_bridge.m"
#endif
#include AGENT_DESKTOP_BRIDGE_SOURCE
#undef NSWorkspace

static void require(BOOL passed, NSString *label) {
    if (!passed) { fprintf(stderr, "%s\n", label.UTF8String); exit(1); }
}

static NSDictionary *snapshot(uint8_t expectedStatus) {
    AgentDesktopBytesResult result = agent_desktop_copy_workspace_snapshot_json();
    require(result.status == expectedStatus, [NSString stringWithFormat:@"bridge status %d; expected %d", result.status, expectedStatus]);
    NSDictionary *value = nil;
    if (expectedStatus == 0) {
        NSData *data = [NSData dataWithBytes:result.bytes length:result.length];
        value = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        require(value != nil, @"bridge must return valid JSON");
    }
    free(result.bytes);
    return value;
}

static void expectName(NSString *name, pid_t pid) {
    NSDictionary *value = snapshot(0);
    NSArray *apps = value[@"applications"];
    require(apps.count == 2, @"unnamed application must not remove any process");
    require([apps[0][@"name"] isEqual:@"正常应用"], @"unrelated application name changed");
    require([apps[1][@"name"] isEqual:name], @"fallback name does not match");
    require([apps[1][@"pid"] intValue] == pid, @"process identity changed");
    require([value[@"frontmost_pid"] intValue] == pid, @"frontmost identity changed");
}

int main(void) { @autoreleasepool {
    FixtureApplication *normal = [FixtureApplication new];
    normal.localizedName = @"正常应用";
    normal.processIdentifier = 1;
    normal.activationPolicy = NSApplicationActivationPolicyRegular;
    FixtureApplication *unnamed = [FixtureApplication new];
    unnamed.processIdentifier = 2;
    unnamed.activationPolicy = NSApplicationActivationPolicyAccessory;
    unnamed.localizedName = @"Original";
    unnamed.bundleIdentifier = @"com.example.unnamed";
    unnamed.executableURL = [NSURL fileURLWithPath:@"/Applications/Example.app/Contents/MacOS/Example"];
    FixtureWorkspace *workspace = FixtureWorkspace.sharedWorkspace;
    workspace.runningApplications = @[normal, unnamed];
    workspace.frontmostApplication = (NSRunningApplication *)unnamed;
    expectName(@"Original", 2);
    for (id name in @[@"", @" \n\t", NSNull.null]) {
        unnamed.localizedName = name == NSNull.null ? nil : name;
        expectName(@"com.example.unnamed", 2);
    }
    unnamed.bundleIdentifier = nil;
    expectName(@"Example", 2);
    unnamed.executableURL = nil;
    expectName(@"Process 2", 2);
    unnamed.processIdentifier = -1;
    snapshot(2);
    unnamed.processIdentifier = 1;
    snapshot(2);
    unnamed.processIdentifier = 2;
    unnamed.localizedName = [@"a" stringByPaddingToLength:16385 withString:@"a" startingAtIndex:0];
    snapshot(2);
    unnamed.localizedName = @"Recovered";
    expectName(@"Recovered", 2);
    unnamed.launchDate = [NSDate dateWithTimeIntervalSince1970:-1];
    snapshot(2);
    unnamed.launchDate = nil;
    unnamed.activationPolicy = NSApplicationActivationPolicyProhibited;
    workspace.frontmostApplication = nil;
    require([snapshot(0)[@"applications"] count] == 1, @"prohibited process became eligible");
    workspace.runningApplications = nil;
    snapshot(1);
    workspace.runningApplications = @[];
    require([snapshot(0)[@"applications"] count] == 0, @"empty desktop must remain valid");
    puts("AppKit bridge: missing names, process identity, invalid records and recovery passed");
} return 0; }
