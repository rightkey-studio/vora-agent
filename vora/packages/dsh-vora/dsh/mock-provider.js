// The offline sign-in for working on the UI without a Vora server (DSH_VORA_PROVIDER=mock). It offers every method,
// accepts any code and finishes a browser sign-in after a moment, always as one fixed local account with no
// credentials. Its records never pass for a Vora sign-in: the session binds each record to its provider.
const wait = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason) }, { once: true })
})

export const mockProvider = {
  id: 'mock',
  async options() {
    return { email: true, providers: [{ id: 'google', name: 'Google' }, { id: 'github', name: 'GitHub' }] }
  },
  async sendCode() {},
  async signIn(input = {}, { signal } = {}) {
    if (input.method === 'browser') await wait(1500, signal)
    return { account: { id: 'mock-local', name: 'Vora 测试账号', email: null, avatar: null }, credits: null }
  },
}
