/** The renderer has no filesystem access to the user's wallpaper collection. */
type Wallpaper = { id: string; ext: 'png' | 'jpg' | 'webp' }
type Config = { wallpaper: string; wallpaperBlur: number; wallpaperVisibility: number }
type State = { plugin: { id: 'theme'; enabled: boolean; config: Partial<Config>; revision: string }; uploads: Wallpaper[] }
export interface AppearanceCalls {
  'appearance/state': [Record<string, never>, State]
  'appearance/read': [{ id: string }, { mime: string; base64: string }]
  'appearance/upload': [{ base64: string }, Wallpaper]
  'appearance/remove': [{ id: string }, { removed: boolean }]
  'appearance/configure': [{ revision: string; config: Config }, State]
}
export const appearanceExamples: { [K in keyof AppearanceCalls]: AppearanceCalls[K][0] }
export const appearanceOperations: Record<keyof AppearanceCalls, (value: unknown) => boolean>
