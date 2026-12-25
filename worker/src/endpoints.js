// 前端实际用到的 14 个网易云接口，参数与逻辑对齐原项目 module/ 下的实现
import { request } from './netease.js'

const MUSIC = 'https://music.163.com'

export const endpoints = {
  // 歌单详情（明文 api 接口）
  '/playlist/detail': (query) =>
    request(
      'POST',
      `${MUSIC}/api/v6/playlist/detail`,
      { id: query.id, n: 100000, s: query.s || 8 },
      { crypto: 'api', cookie: query.cookie },
    ),

  // 歌单全部歌曲：先取 trackIds，再批量取歌曲详情
  '/playlist/track/all': async (query) => {
    const detail = await request(
      'POST',
      `${MUSIC}/api/v6/playlist/detail`,
      { id: query.id, n: 100000, s: query.s || 8 },
      { crypto: 'api', cookie: query.cookie },
    )
    const limit = parseInt(query.limit) || Infinity
    const offset = parseInt(query.offset) || 0
    const trackIds = detail.body.playlist.trackIds.slice(offset, offset + limit)
    const c = '[' + trackIds.map((item) => `{"id":${item.id}}`).join(',') + ']'
    return request('POST', `${MUSIC}/api/v3/song/detail`, { c }, {
      crypto: 'weapi',
      cookie: query.cookie,
    })
  },

  // 搜索（type=2000 为语音搜索）
  '/search': (query) => {
    if (query.type == '2000') {
      return request(
        'POST',
        `${MUSIC}/api/search/voice/get`,
        {
          keyword: query.keywords,
          scene: 'normal',
          limit: query.limit || 30,
          offset: query.offset || 0,
        },
        { crypto: 'weapi', cookie: query.cookie },
      )
    }
    return request(
      'POST',
      `${MUSIC}/weapi/search/get`,
      {
        s: query.keywords,
        type: query.type || 1,
        limit: query.limit || 30,
        offset: query.offset || 0,
      },
      { crypto: 'weapi', cookie: query.cookie },
    )
  },

  // 歌曲详情
  '/song/detail': (query) => {
    const ids = String(query.ids).split(/\s*,\s*/)
    const c = '[' + ids.map((id) => `{"id":${id}}`).join(',') + ']'
    return request('POST', `${MUSIC}/api/v3/song/detail`, { c }, {
      crypto: 'weapi',
      cookie: query.cookie,
    })
  },

  // 歌词
  '/lyric': (query) =>
    request(
      'POST',
      `${MUSIC}/api/song/lyric?_nmclfl=1`,
      { id: query.id, tv: -1, lv: -1, rv: -1, kv: -1 },
      { crypto: 'api', cookie: { ...query.cookie, os: 'ios' } },
    ),

  // 歌曲评论
  '/comment/music': (query) =>
    request(
      'POST',
      `${MUSIC}/api/v1/resource/comments/R_SO_4_${query.id}`,
      {
        rid: query.id,
        limit: query.limit || 20,
        offset: query.offset || 0,
        beforeTime: query.before || 0,
      },
      { crypto: 'weapi', cookie: { ...query.cookie, os: 'pc' } },
    ),

  // 热门搜索
  '/search/hot': (query) =>
    request('POST', `${MUSIC}/weapi/search/hot`, { type: 1111 }, {
      crypto: 'weapi',
      ua: 'mobile',
      cookie: query.cookie,
    }),

  // 用户详情
  '/user/detail': (query) =>
    request('POST', `${MUSIC}/weapi/v1/user/detail/${query.uid}`, {}, {
      crypto: 'weapi',
      cookie: query.cookie,
    }),

  // 用户歌单
  '/user/playlist': (query) =>
    request(
      'POST',
      `${MUSIC}/api/user/playlist`,
      {
        uid: query.uid,
        limit: query.limit || 30,
        offset: query.offset || 0,
        includeVideo: true,
      },
      { crypto: 'weapi', cookie: query.cookie },
    ),

  // 分类歌单
  '/top/playlist': (query) =>
    request(
      'POST',
      `${MUSIC}/weapi/playlist/list`,
      {
        cat: query.cat || '全部',
        order: query.order || 'hot',
        limit: query.limit || 50,
        offset: query.offset || 0,
        total: true,
      },
      { crypto: 'weapi', cookie: query.cookie },
    ),

  // 新歌速递
  '/top/song': (query) =>
    request(
      'POST',
      `${MUSIC}/weapi/v1/discovery/new/songs`,
      { areaId: query.type || 0, total: true },
      { crypto: 'weapi', cookie: query.cookie },
    ),

  // 首页-发现（移动端接口）
  '/homepage/block/page': (query) =>
    request(
      'POST',
      `${MUSIC}/api/homepage/block/page`,
      { refresh: query.refresh || false, cursor: query.cursor },
      {
        crypto: 'weapi',
        cookie: { ...query.cookie, os: 'ios', appver: '8.7.01' },
      },
    ),

  // 推荐歌单
  '/personalized': (query) =>
    request(
      'POST',
      `${MUSIC}/weapi/personalized/playlist`,
      { limit: query.limit || 30, total: true, n: 1000 },
      { crypto: 'weapi', cookie: query.cookie },
    ),

  // 推荐新歌
  '/personalized/newsong': (query) =>
    request(
      'POST',
      `${MUSIC}/api/personalized/newsong`,
      {
        type: 'recommend',
        limit: query.limit || 10,
        areaId: query.areaId || 0,
      },
      { crypto: 'weapi', cookie: { ...query.cookie, os: 'pc' } },
    ),
}
