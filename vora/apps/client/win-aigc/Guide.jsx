/** One introduction per desktop profile, once generation becomes available. */
import { useEffect, useState } from 'react'
import { Dark, Tour } from '../tour/Tour.jsx'

const step = (id, title, line, at, side, moods, more) => ({ id, title, line, at, pad: 6, round: 20, side, moods, next: '下一步', ...more })
const STEPS = [
  step('write', '写一句就能生成', '想要什么画面，写下来按==回车==。图片和视频在==左下角==换。', ['.wn-box'], 'above', ['happy', 'acknowledge'], { round: 26 }),
  step('flow', '换个做法', '图生图、放大都是==工作流==。换一个，==要填的==也跟着变。', ['.wn-flow-chip'], 'above', ['question', 'smile'], { round: 99 }),
  step('state', '这台电脑忙不忙', '显存、模型、队列都在==这里==。需要你处理时，它会==变色==。', ['.wn-state'], 'below', ['acknowledge', 'smile'], { round: 99 }),
  step('works', '做好的都在作品里', '按==工作流、LoRA、比例==找，也能拿来再改一版。', ['.wn-views [role=radio]:last-child'], 'below', ['happy', 'smile'], { round: 12, next: '开始使用' }),
]

export function Guide() {
  const [steps, setSteps] = useState(null), [spot, light] = useState(null)
  useEffect(() => {
    if (localStorage.winAigcTour) return
    localStorage.winAigcTour = '1'
    setSteps(STEPS.map(step => step.side === 'above' && document.querySelector(step.at[0]).getBoundingClientRect().top < 200
      ? { ...step, side: 'below' } : step))
  }, [])
  return steps ? <><Dark {...spot} /><Tour steps={steps} lang="zh" light={light} end={() => setSteps(null)} /></> : null
}
