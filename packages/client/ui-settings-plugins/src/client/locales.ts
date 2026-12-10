/** Locale bundles for the built-in plugins settings section. */

/** Locale keys the section renders. */
export type PluginsSettingsLocaleKey = 'nav' | 'title' | 'intro' | 'tabs' | 'empty'

/** English copy. */
export const en: Record<PluginsSettingsLocaleKey, string> = {
  nav: 'Plugins',
  title: 'Plugins',
  intro: 'Turn Vora plugins on or off and inspect the plugins DSH ships.',
  tabs: 'Plugin views',
  empty: 'This deployment exposes no plugin views.',
}

/** Simplified Chinese copy. */
export const zh: Record<PluginsSettingsLocaleKey, string> = {
  nav: '插件', // VORA-PATCH(settings-layout): one page for Vora plugins and the DSH built-ins
  title: '插件',
  intro: '开关 Vora 插件，查看 DSH 自带的插件',
  tabs: '插件视图',
  empty: '本部署没有开放任何插件视图。',
}

/** Japanese copy, checked against the English keys. */
export const ja = {
  'nav': 'プラグイン',
  'title': 'プラグイン',
  'intro': 'Vora プラグインのオン・オフと、DSH に含まれるプラグインの確認。',
  'tabs': 'プラグインビュー',
  'empty': 'このデプロイメントにはプラグインビューがありません。',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  nav: 'Complementos',
  title: 'Complementos',
  intro: 'Active o desactive los complementos de Vora y revise los que incluye DSH.',
  tabs: 'Vistas de complementos',
  empty: 'Esta implementación no expone vistas de complementos.',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  nav: 'Plugins',
  title: 'Plugins',
  intro: 'Activez ou désactivez les plugins Vora et consultez ceux fournis par DSH.',
  tabs: 'Vues des plugins',
  empty: "Ce déploiement n'expose aucune vue de plugin.",
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  nav: 'Plugins',
  title: 'Plugins',
  intro: 'Vora-Plugins ein- oder ausschalten und die mit DSH gelieferten Plugins ansehen.',
  tabs: 'Plugin-Ansichten',
  empty: 'Diese Bereitstellung stellt keine Plugin-Ansichten bereit.',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  nav: 'Плагины',
  title: 'Плагины',
  intro: 'Включайте и отключайте плагины Vora и просматривайте плагины DSH.',
  tabs: 'Просмотры плагинов',
  empty: 'Это развертывание не предоставляет никаких представлений плагинов.',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  nav: 'Plug-ins',
  title: 'Plug-ins',
  intro: 'Ative ou desative os plug-ins da Vora e veja os que acompanham o DSH.',
  tabs: 'Visualizações de plug-in',
  empty: 'Esta implantação não expõe visualizações de plug-ins.',
} satisfies Record<keyof typeof en, string>
