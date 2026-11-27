// Servidor de Polislas: sirve la web y guarda el progreso en un fichero JSON.
// Sin dependencias: solo Node 22 o superior.
import http from 'node:http'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import zlib from 'node:zlib'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

const env = process.env
const PORT = Number(env.PORT ?? 3000)
const HOST = env.HOST ?? '127.0.0.1'
const DATA_DIR = path.resolve(env.DATA_DIR ?? path.join(here, '..', 'data'))
const DIST = path.resolve(env.DIST_DIR ?? path.join(here, '..', 'dist'))
const PASSWORD = env.APP_PASSWORD ?? ''
const TRUST_PROXY = env.TRUST_PROXY === '1'
const SESSION_DAYS = 60
const MIN_PASSWORD = 14
const MAX_BODY = 4 * 1024 * 1024
const BACKUPS = 14

if (PASSWORD.length < MIN_PASSWORD || PASSWORD.startsWith('pon-aqui')) {
  console.error(`APP_PASSWORD debe ser tuya y tener al menos ${MIN_PASSWORD} caracteres. Ponla en el fichero .env y vuelve a arrancar.`)
  process.exit(1)
}

try {
  fs.mkdirSync(path.join(DATA_DIR, 'backups'), { recursive: true })
  fs.accessSync(DATA_DIR, fs.constants.W_OK)
} catch (e) {
  console.error(`No puedo escribir en ${DATA_DIR}: ${e.message}`)
  console.error('Si usas Docker con una carpeta del servidor: sudo chown -R 1000:1000 data')
  process.exit(1)
}

/* ---------- sesión ---------- */

const secretFile = path.join(DATA_DIR, '.secret')
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, crypto.randomBytes(48).toString('hex'), { mode: 0o600 })
// La clave depende también de la contraseña: si la cambias, se cierran todas las sesiones.
const KEY = crypto.createHash('sha256').update(fs.readFileSync(secretFile, 'utf8')).update('\0').update(PASSWORD).digest()

const sha = s => crypto.createHash('sha256').update(String(s)).digest()
const safeEqual = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b)
const mac = s => crypto.createHmac('sha256', KEY).update(s).digest('base64url')

// Sesiones guardadas en el servidor (solo su huella): cerrarlas las anula de verdad.
const sessionFile = path.join(DATA_DIR, '.sesiones.json')
let sessions = {}
try {
  sessions = JSON.parse(fs.readFileSync(sessionFile, 'utf8'))
} catch {
  /* primera vez */
}
function saveSessions() {
  const now = Date.now()
  sessions = Object.fromEntries(Object.entries(sessions).filter(([, exp]) => exp > now).sort((x, y) => y[1] - x[1]).slice(0, 50))
  fs.writeFileSync(sessionFile + '.tmp', JSON.stringify(sessions), { mode: 0o600 })
  fs.renameSync(sessionFile + '.tmp', sessionFile)
}
function makeToken() {
  const token = crypto.randomBytes(32).toString('base64url')
  sessions[mac(token)] = Date.now() + SESSION_DAYS * 864e5
  saveSessions()
  return token
}
const validToken = token => !!token && Object.hasOwn(sessions, mac(token)) && sessions[mac(token)] > Date.now()
const tokenOf = req => cookies(req)[cookieName(req)]
const authed = req => validToken(tokenOf(req))

function cookies(req) {
  const out = {}
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim()
  }
  return out
}

const isHttps = req => TRUST_PROXY && String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https'

// con HTTPS, __Host- impide que otro subdominio plante o lea la cookie
const cookieName = req => (isHttps(req) ? '__Host-polislas' : 'polislas')

function setCookie(req, res, value, maxAge) {
  const secure = isHttps(req) ? '; Secure' : ''
  res.setHeader('Set-Cookie', `${cookieName(req)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`)
}

/* ---------- límite de intentos ---------- */

const WINDOW = 15 * 60e3
const MAX_FAILS = 8
const fails = new Map()

function clientIp(req) {
  // El proxy añade la IP real al final de la lista; lo anterior lo puede inventar el visitante.
  const fwd = TRUST_PROXY && req.headers['x-forwarded-for']
  return fwd ? String(fwd).split(',').at(-1).trim() : req.socket.remoteAddress ?? '?'
}

function recentFails(key) {
  const list = (fails.get(key) ?? []).filter(t => Date.now() - t < WINDOW)
  if (list.length) fails.set(key, list)
  else fails.delete(key)
  return list
}

function addFail(ip) {
  for (const k of [ip, '*']) fails.set(k, [...recentFails(k), Date.now()])
}

setInterval(() => { for (const k of fails.keys()) recentFails(k) }, WINDOW).unref()

/* ---------- datos ---------- */

const dataFile = path.join(DATA_DIR, 'progreso.json')
let db = { rev: 0, savedAt: 0, state: null }
if (fs.existsSync(dataFile)) {
  try {
    db = JSON.parse(fs.readFileSync(dataFile, 'utf8'))
  } catch (e) {
    // Nunca se pisa un fichero dañado: se aparta para poder rescatarlo.
    const bad = `${dataFile}.danado-${Date.now()}`
    fs.renameSync(dataFile, bad)
    console.error(`progreso.json no se puede leer (${e.message}). Lo he apartado en ${bad}. Hay copias en data/backups.`)
  }
}

async function persist(next) {
  const tmp = `${dataFile}.tmp`
  const fh = await fsp.open(tmp, 'w', 0o600)
  try {
    await fh.writeFile(JSON.stringify(next))
    await fh.sync()
  } finally {
    await fh.close()
  }
  await fsp.rename(tmp, dataFile)
  const day = new Date().toISOString().slice(0, 10)
  await fsp.copyFile(dataFile, path.join(DATA_DIR, 'backups', `progreso-${day}.json`))
  const old = (await fsp.readdir(path.join(DATA_DIR, 'backups'))).filter(f => /^progreso-.*\.json$/.test(f)).sort().slice(0, -BACKUPS)
  for (const f of old) await fsp.unlink(path.join(DATA_DIR, 'backups', f))
}

// Las escrituras van en fila para que dos a la vez no se pisen.
let queue = Promise.resolve()
const enqueue = fn => (queue = queue.then(fn, fn))

/* ---------- web estática (se carga en memoria al arrancar) ---------- */

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8',
}
const files = new Map()
function load(dir, base = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    const url = `${base}/${e.name}`
    if (e.isDirectory()) load(full, url)
    else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase()
      const buf = fs.readFileSync(full)
      const text = ['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt'].includes(ext)
      files.set(url, {
        buf,
        br: text && buf.length > 900 ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }) : null,
        gz: text && buf.length > 900 ? zlib.gzipSync(buf) : null,
        type: TYPES[ext] ?? 'application/octet-stream',
        etag: `"${crypto.createHash('sha1').update(buf).digest('base64url')}"`,
        cache: url.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache',
      })
    }
  }
}
if (fs.existsSync(DIST)) load(DIST)
else console.warn(`No existe ${DIST}: solo funcionará la API. Ejecuta antes «npm run build».`)

// Lo único visible sin contraseña: la pantalla de entrada y los iconos (el móvil los necesita para instalar).
for (const [name, type] of [['login.css', TYPES['.css']], ['login.js', TYPES['.js']], ['login.html', TYPES['.html']]]) {
  const buf = fs.readFileSync(path.join(here, name))
  files.set('/' + name, { buf, br: null, gz: null, type, etag: `"${crypto.createHash('sha1').update(buf).digest('base64url')}"`, cache: 'no-cache' })
}
const PUBLIC = new Set(['/login.css', '/login.js', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/manifest.webmanifest'])

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; " +
    "connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
}

function serveStatic(req, res, url) {
  let pathname
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    return json(res, 400, { error: 'URL no válida' })
  }
  if (pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    return res.end('User-agent: *\nDisallow: /\n')
  }
  if (!authed(req) && !PUBLIC.has(pathname)) {
    const page = pathname === '/' || pathname === '/index.html'
    if (!page) return json(res, 401, { error: 'Hay que entrar' })
    const { buf, type } = files.get('/login.html')
    res.writeHead(401, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Length': buf.length })
    return res.end(req.method === 'HEAD' ? undefined : buf)
  }
  let f = files.get(pathname)
  // rutas sueltas sin punto → la app; cualquier otra cosa (/.env, /x.php…) no existe
  if (!f && !path.basename(pathname).includes('.')) f = files.get('/index.html')
  if (!f) return json(res, 404, { error: 'No existe' })
  res.setHeader('ETag', f.etag)
  res.setHeader('Cache-Control', f.cache)
  res.setHeader('Vary', 'Accept-Encoding, Cookie')
  if (req.headers['if-none-match'] === f.etag) return res.writeHead(304).end()
  const accepts = String(req.headers['accept-encoding'] ?? '')
  let body = f.buf
  if (f.br && /\bbr\b/.test(accepts)) { body = f.br; res.setHeader('Content-Encoding', 'br') }
  else if (f.gz && /\bgzip\b/.test(accepts)) { body = f.gz; res.setHeader('Content-Encoding', 'gzip') }
  res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': body.length })
  res.end(req.method === 'HEAD' ? undefined : body)
}

/* ---------- API ---------- */

function json(res, code, data) {
  const body = JSON.stringify(data)
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) })
  res.end(body)
}

async function readJson(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw Object.assign(new Error('Se esperaba JSON'), { code: 415 })
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > MAX_BODY) throw Object.assign(new Error('Demasiado grande'), { code: 413 })
    chunks.push(c)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('JSON no válido'), { code: 400 })
  }
}

/** Rechaza peticiones que cambian cosas y vienen de otra web. */
function sameOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    return new URL(origin).host === req.headers.host
  } catch {
    return false
  }
}

async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`
  if (req.method !== 'GET' && !sameOrigin(req)) return json(res, 403, { error: 'Origen no permitido' })

  if (route === 'GET /api/health') return json(res, 200, { ok: true })
  if (route === 'GET /api/session') return json(res, 200, { app: 'polislas', ok: authed(req) })

  if (route === 'POST /api/login') {
    if (TRUST_PROXY && !isHttps(req)) return json(res, 403, { error: 'Solo se puede entrar por HTTPS' })
    const ip = clientIp(req)
    if (recentFails(ip).length >= MAX_FAILS || recentFails('*').length >= MAX_FAILS * 10)
      return json(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' })
    const { password } = (await readJson(req)) ?? {}
    if (!safeEqual(sha(password), sha(PASSWORD))) {
      addFail(ip)
      console.warn(`${new Date().toISOString()} contraseña incorrecta desde ${ip}`)
      await new Promise(r => setTimeout(r, 400))
      return json(res, 401, { error: 'Contraseña incorrecta' })
    }
    fails.delete(ip)
    setCookie(req, res, makeToken(), SESSION_DAYS * 86400)
    return json(res, 200, { ok: true })
  }

  if (route === 'POST /api/logout-all') {
    if (!authed(req)) return json(res, 401, { error: 'Hay que entrar' })
    sessions = {}
    saveSessions()
    setCookie(req, res, '', 0)
    return json(res, 200, { ok: true })
  }

  if (route === 'POST /api/logout') {
    if (authed(req)) {
      delete sessions[mac(tokenOf(req))]
      saveSessions()
    }
    setCookie(req, res, '', 0)
    return json(res, 200, { ok: true })
  }

  if (url.pathname === '/api/progress') {
    if (!authed(req)) return json(res, 401, { error: 'Hay que entrar' })
    if (req.method === 'GET') return json(res, 200, { rev: db.rev, state: db.state })
    if (req.method === 'PUT') {
      const body = await readJson(req)
      if (!body || typeof body.state !== 'object' || body.state === null || body.state.v !== 1)
        return json(res, 400, { error: 'Datos no válidos' })
      return enqueue(async () => {
        // Otro dispositivo guardó antes: se devuelve lo suyo para que el cliente lo fusione.
        if (body.baseRev !== db.rev) return json(res, 409, { rev: db.rev, state: db.state })
        const next = { rev: db.rev + 1, savedAt: Date.now(), state: body.state }
        await persist(next)
        db = next
        json(res, 200, { rev: db.rev })
      })
    }
  }
  json(res, 404, { error: 'No existe' })
}

export const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v)
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
  try {
    const url = new URL(req.url, 'http://x')
    if (url.pathname.startsWith('/api/')) await api(req, res, url)
    else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, url)
    else json(res, 405, { error: 'Método no permitido' })
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e)
    // tras un envío demasiado grande no se sigue leyendo: se responde y se cierra la conexión
    if (e.code === 413) {
      res.setHeader('Connection', 'close')
      res.on('finish', () => req.destroy())
    }
    if (!res.headersSent) json(res, typeof e.code === 'number' ? e.code : 500, { error: typeof e.code === 'number' ? e.message : 'Error del servidor' })
    else res.end()
  }
})

server.listen(PORT, HOST, () => console.log(`Polislas en http://${HOST}:${server.address().port} · datos en ${DATA_DIR}`))
for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    server.close()
    queue.finally(() => process.exit(0))
  })
