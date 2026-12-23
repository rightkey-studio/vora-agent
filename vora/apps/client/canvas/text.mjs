/** Copy of the 画布 mode. */
export const text = {
  zh: {
    mode: '模式', canvasMode: '画布', workMode: '工作', create: '新建画布', assets: '资产', featured: '精选', projects: '项目', all: '全部项目',
    addProject: '新建项目', addCanvas: '新建画布', projectMenu: '项目操作', canvasMenu: '画布操作', rename: '重命名', copyName: '拷贝名称', copied: '已复制',
    openWeb: '网页打开', renameProject: '重命名项目', renameCanvas: '重命名画布', name: '名称', save: '保存', cancel: '取消',
    unnamed: '未命名项目', canvasName: count => '画布 ' + count, count: count => count + ' 张画布', blank: '空画布',
    none: '还没有项目', failed: '项目没有读到', failedPage: '项目没有读到，检查网络后重试', retry: '重试', canvasesFailed: '画布没有读到',
    guest: { all: '登录后查看项目', home: '登录后新建画布', assets: '登录后查看资产' }, signIn: '登录',
    expired: { all: '重新登录后查看项目', home: '重新登录后新建画布', assets: '重新登录后查看资产' }, signAgain: '重新登录', search: '搜索项目', sort: '排序', updated: '最近更新', byName: '名称', noMatch: query => `没有找到「${query}」`,
    later: '这一页还没做好', error: '操作没有完成，请重试',
  },
  en: {
    mode: 'Mode', canvasMode: 'Canvas', workMode: 'Work', create: 'New canvas', assets: 'Assets', featured: 'Featured', projects: 'Projects', all: 'All projects',
    addProject: 'New project', addCanvas: 'New canvas', projectMenu: 'Project actions', canvasMenu: 'Canvas actions', rename: 'Rename', copyName: 'Copy name', copied: 'Copied',
    openWeb: 'Open on the web', renameProject: 'Rename project', renameCanvas: 'Rename canvas', name: 'Name', save: 'Save', cancel: 'Cancel',
    unnamed: 'Untitled project', canvasName: count => 'Canvas ' + count, count: count => count + (count === 1 ? ' canvas' : ' canvases'), blank: 'Empty canvas',
    none: 'No projects yet', failed: 'Could not read projects', failedPage: 'Could not read projects. Check the network and try again.', retry: 'Retry', canvasesFailed: 'Could not read canvases',
    guest: { all: 'Sign in to see your projects', home: 'Sign in to start a canvas', assets: 'Sign in to see your assets' }, signIn: 'Sign in',
    expired: { all: 'Sign in again to see your projects', home: 'Sign in again to start a canvas', assets: 'Sign in again to see your assets' }, signAgain: 'Sign in again', search: 'Search projects', sort: 'Sort', updated: 'Last updated', byName: 'Name', noMatch: query => `No match for “${query}”`,
    later: 'This page is not ready yet', error: 'That did not finish. Try again.',
  },
}
