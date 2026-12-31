// Which platforms the connector serves, shared by Host and Client. A closed platform keeps its saved
// login data so it can still be cleared, but nothing signs in, restores or reads it: Xiaohongshu
// restricts automated access and risks rate limits or account penalties.
export const PLATFORM_CATALOG = Object.freeze({
  douyin: Object.freeze({ name: '抖音', host: 'www.douyin.com', open: true }),
  xiaohongshu: Object.freeze({ name: '小红书', host: 'www.xiaohongshu.com', open: false }),
})

export const isPlatformOpen = platform => PLATFORM_CATALOG[platform]?.open === true
export const closedMessage = platform => PLATFORM_CATALOG[platform].name + '暂未开放'
