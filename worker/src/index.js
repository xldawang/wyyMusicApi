// Cloudflare Worker 入口：用原生 fetch 路由替换 Express，只暴露前端用到的接口
import { endpoints } from './endpoints.js'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

// 支持两种传 cookie 的方式：请求头 Cookie，以及原项目的 ?cookie=xxx 参数
function parseCookies(headerCookie, queryCookie) {
  const cookies = {}
  const parse = (text) => {
    if (!text) return
    for (const pair of text.split(';')) {
      const index = pair.indexOf('=')
      if (index < 1) continue
      cookies[pair.slice(0, index).trim()] = pair.slice(index + 1).trim()
    }
  }
  parse(headerCookie)
  if (typeof queryCookie === 'string') parse(decodeURIComponent(queryCookie))
  return cookies
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (path === '/') {
      return json({
        code: 200,
        msg: 'wyyMusic API (Cloudflare Workers)',
        endpoints: Object.keys(endpoints),
      })
    }

    const handler = endpoints[path]
    if (!handler) return json({ code: 404, data: null, msg: 'Not Found' }, 404)

    const query = Object.fromEntries(url.searchParams.entries())
    query.cookie = parseCookies(request.headers.get('cookie'), query.cookie)

    try {
      const { status, body } = await handler(query)
      return json(body, status)
    } catch (error) {
      return json(
        { code: 502, data: null, msg: (error && error.message) || '上游请求失败' },
        502,
      )
    }
  },
}
