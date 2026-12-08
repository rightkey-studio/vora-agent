export function stateEvidence(state) {
  return {
    rawState: state?.state ?? null,
    available: !!state && !['unavailable', 'unknown'].includes(state.state),
    changedAt: state?.last_changed ?? null,
    updatedAt: state?.last_updated ?? null,
    reportedAt: state?.last_reported ?? null,
    verification: 'home_assistant_state',
  }
}

export function haError(code, message) { return Object.assign(new Error(message), { code }) }

export function diagnosticFailure(error) {
  const reason = error.code ?? 'diagnostic_unavailable'
  return {
    status: reason === 'ha_unauthorized' ? 'authorization_required' : 'diagnostic_unavailable', reason,
    message: reason === 'ha_unauthorized' ? 'HA 拒绝访问，请检查插件现有授权；不能据此判断实物离线。' : '未取得完整 HA 诊断证据，不能判断实物离线。',
    nextAction: { tool: 'home_setup', action: 'status' },
  }
}
