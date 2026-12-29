/** Verify that voice input without its model offers the download and a call without a MOSS key asks for one, with device access intercepted before any user gesture. */
import assert from 'node:assert/strict'

/**
 * @param {object} helpers Isolated desktop fixtures and a trusted renderer runner.
 * @returns {Promise<void>} Resolves after keyboard input remains available in both conversations.
 */
export async function runVoice({ check, run, waitFor, type }) {
  await check('voice-notices', async () => {
    await run(`(() => {
      window.voiceRequests = 0
      const media = navigator.mediaDevices
      if (!media) return
      Object.defineProperty(media, 'getUserMedia', { configurable: true, value: async () => {
        window.voiceRequests++
        throw new DOMException('Denied', 'NotAllowedError')
      } })
    })()`)
    try {
      const offersModel = async () => {
        await waitFor("!!document.getElementById('voice-input')")
        await run("document.getElementById('voice-input').click()")
        await waitFor("document.activeElement?.id === 'voice-model-download'")
        await run("document.querySelector('.voice-model header button').click()")
        await waitFor("!document.querySelector('.voice-model') && document.activeElement === document.getElementById('draft')")
      }
      const ordinary = await run('localStorage.activeChat')
      const draft = await run("document.getElementById('draft').value")
      await offersModel()
      assert.equal(await run("document.getElementById('draft').value"), draft)
      await type('任务仍可输入', false)
      assert.equal(await run("document.getElementById('draft').value"), '任务仍可输入')
      await type(draft, false)
      await waitFor("!!document.querySelector('.partner-item #nav-partners')")
      await run("document.getElementById('nav-partners').click()")
      await waitFor(`localStorage.activeChat !== ${JSON.stringify(ordinary)} && !!document.getElementById('voice-call')`)
      await run("document.getElementById('voice-call').click()")
      // A new installation speaks the system's language.
      await waitFor("/还没有填写 MOSS 密钥|Add your MOSS key first/u.test(document.querySelector('.call-card [role=status]')?.textContent ?? '')")
      await run("document.querySelector('.call-card button').click()")
      await waitFor("!document.querySelector('.call-card')")
      await offersModel()
      await type('伙伴仍可输入', false)
      assert(await run("document.getElementById('draft').value === '伙伴仍可输入' && !!document.getElementById('send')"))
      await type('', false)
      assert.equal(await run('window.voiceRequests'), 0)
    } finally {
      await run('if (navigator.mediaDevices) delete navigator.mediaDevices.getUserMedia; delete window.voiceRequests')
    }
  })
}
