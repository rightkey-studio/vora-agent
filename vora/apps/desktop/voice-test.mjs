/** Verify both released voice notices with device access intercepted before any user gesture. */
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
      const notice = async (id, text) => {
        await waitFor(`!!document.getElementById('${id}')`)
        await run(`document.getElementById('${id}').click()`)
        await waitFor(`!!document.querySelector('.vora-toast')?.textContent.includes('${text}')`)
        assert(await run("document.activeElement === document.getElementById('draft')"))
      }
      const ordinary = await run('localStorage.activeChat')
      const draft = await run("document.getElementById('draft').value")
      await notice('voice-input', '语音输入还在接入中')
      assert.equal(await run("document.getElementById('draft').value"), draft)
      await type('任务仍可输入', false)
      assert.equal(await run("document.getElementById('draft').value"), '任务仍可输入')
      await type(draft, false)
      await waitFor("!!document.querySelector('.partner-item #nav-partners')")
      await run("document.getElementById('nav-partners').click()")
      await waitFor(`localStorage.activeChat !== ${JSON.stringify(ordinary)} && !!document.getElementById('voice-call')`)
      await notice('voice-call', '语音通话还在接入中')
      await notice('voice-input', '语音输入还在接入中')
      await type('伙伴仍可输入', false)
      assert(await run("document.getElementById('draft').value === '伙伴仍可输入' && !!document.getElementById('send')"))
      await type('', false)
      assert.equal(await run('window.voiceRequests'), 0)
    } finally {
      await run('if (navigator.mediaDevices) delete navigator.mediaDevices.getUserMedia; delete window.voiceRequests')
    }
  })
}
