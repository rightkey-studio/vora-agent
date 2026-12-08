// The attributes a skin's palette and the chosen scene put on the scene and on what it floats into the page.
export function sceneTheme(preset, theme) {
  const dark = theme === 'dark', palette = preset.palette
  return {
    'data-theme': dark ? 'dark' : 'light',
    style: {
      '--eva-accent': dark ? palette.night : palette.accent,
      '--eva-environment': palette.environment,
      '--eva-secondary': palette.secondary,
    },
  }
}
