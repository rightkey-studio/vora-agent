/** The words of the model picker and the effort slider, in the language of the app. */

export const PICKER_WORDS = Object.freeze({
  zh: {
    effort: '思考强度', model: '模型', choose: '选择模型', search: '搜索模型', views: '模型分类', recent: '最近', recentTitle: '最近使用', favorites: '收藏', all: '全部', star: '收藏', unstar: '取消收藏', own: '默认', gone: '暂不可用', colon: '：',
    empty: { recent: '还没有选过模型', favorites: '点模型右侧的星标收藏', search: '没有匹配的模型' },
    absent: { missing: '未安装', 'signed-out': '未登录', disconnected: '已断开' },
  },
  en: {
    effort: 'Reasoning effort', model: 'Model', choose: 'Select model', search: 'Search models', views: 'Model groups', recent: 'Recent', recentTitle: 'Recent', favorites: 'Starred', all: 'All', star: 'Star', unstar: 'Unstar', own: 'Default', gone: 'Unavailable', colon: ': ',
    empty: { recent: 'No models chosen yet', favorites: 'Star a model to keep it here', search: 'No matching models' },
    absent: { missing: 'Not installed', 'signed-out': 'Signed out', disconnected: 'Disconnected' },
  },
})

// Every effort the engines name today, by its ID.
const EFFORTS = {
  zh: { off: '关闭', none: '关闭', minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '超高', max: '最高' },
  en: { off: 'Off', none: 'Off', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' },
}

/**
 * What an effort is called.
 * @param {string} id
 * @param {string | undefined} name The engine's own name, shown for an effort not known here.
 * @param {'zh' | 'en'} lang
 */
export const effortName = (id, name, lang) => (Object.hasOwn(EFFORTS[lang], id) ? EFFORTS[lang][id] : name || id)
