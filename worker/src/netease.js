// 网易云音乐接口请求层（Cloudflare Workers 版）
// 与原项目 util/request.js 行为保持一致，但把 axios + http.Agent 换成了 fetch，
// 把 node:crypto 的 AES/RSA 换成了 WebCrypto + BigInt（Workers 里没有 Node 的 crypto 实现）。

const PRESET_KEY = '0CoJUm6Qyw8W8jud'
const IV = '0102030405060708'
const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

// 原项目 util/crypto.js 里那串 publicKey 的模数（去掉 DER 头与指数后的 1024 位 n）
const RSA_MODULUS = BigInt(
  '0xe0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b7251' +
    '52b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312e' +
    'cbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424' +
    'd813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7',
)
const RSA_EXPONENT = 65537n

// 游客 token，取自原项目 util/config.json 的 anonymous_token
const ANONYMOUS_TOKEN =
  'bf8bfeabb1aa84f9c8c3906c04a04fb864322804c83f5d607e91a04eae463c9436bd1a17ec' +
  '353cf780b396507a3f7464e8a60f4bbc019437993166e004087dd32d1490298caf655c2353e' +
  '58daa0bc13cc7d5c198250968580b12c1b8817e3f5c807e650dd04abd3fb8130b7ae43fcc5b'

const encoder = new TextEncoder()

const MOBILE_UA = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.',
  'Mozilla/5.0 (Linux; Android 10; YAL-AL00) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/78.0.3904.62 Mobile Safari/537.36',
]
const PC_UA = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.2 Safari/605.1.15',
]

function chooseUserAgent(ua) {
  if (ua === 'mobile') return pick(MOBILE_UA)
  if (ua === 'pc') return pick(PC_UA)
  return pick(MOBILE_UA.concat(PC_UA))
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function bytesToBase64(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function randomBytes(len) {
  return crypto.getRandomValues(new Uint8Array(len))
}

function randomHex(len) {
  return Array.from(randomBytes(len))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
}

// AES-128-CBC + PKCS7，输出 base64。WebCrypto 的 AES-CBC 自带 PKCS7 填充
async function aesCbcBase64(text, keyStr) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(keyStr),
    'AES-CBC',
    false,
    ['encrypt'],
  )
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-CBC', iv: encoder.encode(IV) },
    key,
    encoder.encode(text),
  )
  return bytesToBase64(new Uint8Array(encrypted))
}

function modPow(base, exponent, modulus) {
  let result = 1n
  let b = base % modulus
  let e = exponent
  while (e > 0n) {
    if (e & 1n) result = (result * b) % modulus
    b = (b * b) % modulus
    e >>= 1n
  }
  return result
}

// 对应原项目 crypto.js 的 rsaEncrypt：RSA_NO_PADDING，明文前补零到 128 字节
function rsaEncryptNoPadding(bytes) {
  let message = 0n
  for (const byte of bytes) message = (message << 8n) | BigInt(byte)
  const cipher = modPow(message, RSA_EXPONENT, RSA_MODULUS)
  return cipher.toString(16).padStart(256, '0')
}

// weapi 加密：params 双层 AES-CBC，encSecKey 是对随机密钥做 RSA 加密
async function weapiEncrypt(object) {
  const text = JSON.stringify(object)
  const secretKey = Array.from(randomBytes(16))
    .map((n) => BASE62.charAt(n % 62))
    .join('')

  const once = await aesCbcBase64(text, PRESET_KEY)
  const params = await aesCbcBase64(once, secretKey)

  const secretBytes = encoder.encode(secretKey)
  const encSecKey = rsaEncryptNoPadding(Array.from(secretBytes).reverse())

  return { params, encSecKey }
}

function buildCookieString(cookie) {
  const merged = {
    ...(cookie || {}),
    __remember_me: true,
    NMTID: randomHex(16),
    _ntes_nuid: randomHex(16),
  }
  if (!merged.MUSIC_U && !merged.MUSIC_A) merged.MUSIC_A = ANONYMOUS_TOKEN
  return Object.keys(merged)
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(merged[key])}`)
    .join('; ')
}

/**
 * 发起一次网易云接口请求
 * @param {'GET'|'POST'} method
 * @param {string} url
 * @param {Record<string, any>} data
 * @param {{ crypto?: 'weapi', cookie?: Record<string, any>, ua?: string }} options
 * @returns {Promise<{ status: number, body: any }>}
 */
export async function request(method, url, data = {}, options = {}) {
  const headers = { 'User-Agent': chooseUserAgent(options.ua) }
  if (method.toUpperCase() === 'POST') {
    headers['Content-Type'] = 'application/x-www-form-urlencoded'
  }
  if (url.includes('music.163.com')) headers['Referer'] = 'https://music.163.com'
  headers['Cookie'] = buildCookieString(options.cookie)

  let requestUrl = url
  let payload = data

  if (options.crypto === 'weapi') {
    payload = { ...(await weapiEncrypt(data)), csrf_token: '' }
    requestUrl = url.replace(/\w*api/, 'weapi')
  }

  const response = await fetch(requestUrl, {
    method,
    headers,
    body: new URLSearchParams(payload).toString(),
  })

  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }

  // 与原项目一致的状态码处理
  let status = (body && body.code) || response.status
  if ([201, 302, 400, 502, 800, 801, 802, 803].includes(body && body.code)) {
    status = 200
  }
  if (!(status > 100 && status < 600)) status = 400

  return { status, body }
}
