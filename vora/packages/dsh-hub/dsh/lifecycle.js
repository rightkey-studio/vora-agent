// Each runtime manager owns its persisted activation state and Loader changes.
export async function setPluginEnabled(name, enabled, request = fetch) {
  const managed = await request('/dsh-plugins/hub', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'toggle', name, enabled }),
  })
  if (managed.status !== 501) {
    const result = await managed.json()
    if (!managed.ok || !result.ok) throw Error(result.error || '插件启停失败')
    const change = result.management
    if (change.application !== 'applied') throw Error(change.application === 'restart-required' ? '启停状态已保存，请重启 DSH。' : change.error?.message || '插件启停未应用')
    return result
  }
  const response = await request('/dsh-market/toggle', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, enabled }),
  })
  if (response.status === 404) throw new Error('插件市场不可用，请先启用插件市场。')
  const result = await response.json()
  if (!response.ok || result.ok !== true) throw new Error(result.error || result.reason || '插件启停失败')
  if (result.patchWrite?.ok === false || result.bundleSwitch?.ok === false) {
    throw new Error(result.patchWrite?.reason || result.bundleSwitch?.reason || '插件启停状态保存失败')
  }
  if (result.restart) throw new Error('启停状态已保存，但未能即时应用；请重启 DSH。')
  return result
}
