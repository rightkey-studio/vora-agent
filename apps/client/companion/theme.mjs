/** The windows on the desktop follow the light or dark look of the system, as what lies behind them does. */
export function followSystemTheme() {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const apply = () => { document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light' }
  apply()
  dark.addEventListener('change', apply)
}
