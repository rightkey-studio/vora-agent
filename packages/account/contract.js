// Shared by the Host and the Client half: the RPC channel and the gate's first-frame handover.
export const RPC_CHANNEL = '/dsh-vora'
// The index.html cover every Web page starts with; the live stage removes it once it mounts.
export const GATE_BOOT_ID = 'vora-gate-boot'
// Set by the live gate. Desktop runs the injected rows about a second after the window opens (KB-144),
// possibly after the live gate mounted, so the boot script checks it before covering anything.
export const GATE_LIVE_FLAG = '__voraGateLive'
// On <html> while the live stage is on screen, so other plugins (the Hub's 「更新了什么」) wait until it has gone.
export const GATE_OPEN_ATTRIBUTE = 'data-vora-gate'
// Above the shell and its portals.
export const GATE_LAYER = 2147483000
