/** On what terms downloading and signing in work: one line where the act happens, the rest behind its question mark (DESIGN.md §6.6). */
import React from 'react'
import { About } from '../../ui/guide.jsx'

// Only sources that were checked are named (NOTICE).
const CHROMEDP = 'https://github.com/chromedp/chromedp', F2 = 'https://github.com/Johnserf-Seed/f2'
const DOUYIN_TERMS = 'https://www.douyin.com/agreements/?id=6773906068725565448'

/** Under the field where links are pasted. */
export function DownloadTerms({ onOpen }) {
  return <p className="org-terms">仅供个人学习使用，作品版权归原作者，请勿转载或商用
    <About title="下载" label="下载的说明" onOpen={onOpen} paragraphs={[
      '链接在这台电脑上解析，文件直接存到本机，不经过 Vora 服务器。',
      'Vora 与这些平台没有合作关系，平台的协议可能限制用第三方工具下载。请先确认你有权使用作品，使用后果由你承担。',
    ]} facts={['开源组件 chromedp，MIT 许可证']} links={[['源码', CHROMEDP]]} /></p>
}

/** What signing in to Douyin may set off, said before the button is pressed. */
export function LoginTerms({ onOpen }) {
  return <p className="org-terms">登录后，其他设备上的抖音可能掉线，抖音也可能要求安全验证。<br />只贴链接下载不用登录。
    <About title="登录抖音" label="登录抖音的说明" onOpen={onOpen} paragraphs={[
      '登录在抖音官方网页里完成，Vora 不读取密码和验证码。',
      'Vora 与抖音没有合作关系。抖音的用户协议限制用第三方工具读取内容，账号可能因此被限制，请自行决定是否登录。',
    ]} facts={['收藏读取参考开源项目 F2，Apache-2.0 许可证']} links={[['源码', F2], ['抖音用户协议', DOUYIN_TERMS]]} /></p>
}
