import { Readable } from 'node:stream'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from 'tailwindcss'
import { loadEnv, type Connect } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import { brand } from './src/config/brand.js'
import type { LLMProvider } from './src/lib/llm/provider.js'
import { createLessonHandler } from './src/server/lesson.js'
import { createChatHandler } from './src/server/chat.js'
import { developmentProvider, isPrivateGetRequest, isPrivateRequest } from './src/server/provider.js'
import { createFutureHandler } from './src/server/gradbuddy/provider.js'
import { createWikiHandler } from './src/server/wiki.js'

function futureApi(enabled: boolean): Connect.NextHandleFunction {
  const handle = createFutureHandler({ enabled })
  return async (req, res) => {
    const controller = new AbortController()
    const abort = () => controller.abort()
    res.once('close', abort)
    try {
      const request = new Request('http://localhost/api/future' + (req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''), {
        method: req.method === 'GET' ? 'GET' : 'POST',
        signal: controller.signal,
      })
      const response = await handle(request, req.socket.remoteAddress ?? 'unknown')
      if (!res.destroyed) {
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      }
    } finally { res.off('close', abort) }
  }
}

function wikiApi(enabled: boolean, requirePrivate = false): Connect.NextHandleFunction {
  const disabled = createWikiHandler({ enabled: false })
  const handle = createWikiHandler({ enabled })
  return async (req, res) => {
    const ip = req.socket.remoteAddress
    const tls = 'encrypted' in req.socket && req.socket.encrypted === true
    const allowed = enabled && (!requirePrivate || isPrivateGetRequest(ip, req.headers, tls))
    const controller = new AbortController()
    const abort = () => controller.abort()
    res.once('close', abort)
    try {
      const request = new Request('http://localhost/api/wiki' + (req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''), {
        method: req.method === 'GET' ? 'GET' : 'POST',
        signal: controller.signal,
      })
      const response = await (allowed ? handle : disabled)(request, ip ?? 'unknown')
      if (!res.destroyed) {
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      }
    } finally { res.off('close', abort) }
  }
}

function postProxy(path: string, provider: LLMProvider | undefined, make: (p?: LLMProvider) => (req: Request, ip: string) => Promise<Response>): Connect.NextHandleFunction {
  const disabled = make()
  const handle = make(provider)
  return async (req, res) => {
    const ip = req.socket.remoteAddress
    const tls = 'encrypted' in req.socket && req.socket.encrypted === true
    const allowed = provider && isPrivateRequest(ip, req.headers, tls)
    const controller = new AbortController()
    const abort = () => controller.abort()
    res.once('close', abort)
    const init: RequestInit & { duplex?: 'half' } = {
      method: req.method === 'POST' ? 'POST' : 'GET',
      signal: controller.signal,
    }
    if (allowed && req.method === 'POST') {
      const headers = new Headers()
      for (const key of ['content-length', 'content-type']) {
        const value = req.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      init.headers = headers
      init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>
      init.duplex = 'half'
    }
    try {
      const request = new Request('http://localhost' + path, init)
      const response = await (allowed ? handle : disabled)(request, ip ?? 'unknown')
      if (!res.destroyed) {
        res.writeHead(response.status, Object.fromEntries(response.headers))
        res.end(await response.text())
      }
    } finally {
      res.off('close', abort)
    }
  }
}

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), [
    'VITE_DEMO_MODE', 'LLM_PROVIDER', 'LLM_MODEL', 'GROQ_API_KEY', 'GRADBUDDY_ENABLED', 'WIKIPEDIA_ENABLED',
  ])
  const provider = command === 'serve' && !isPreview ? developmentProvider(mode, env) : undefined
  const mock = command === 'build' && mode === 'e2e' && env.VITE_DEMO_MODE === 'live'
  const wikiEnabled = env.WIKIPEDIA_ENABLED === 'true' || (command === 'serve' && !isPreview && env.WIKIPEDIA_ENABLED !== 'false')
  const deployment = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
    headers: { headers: { key: string, value: string }[] }[]
  }
  const securityHeaders = Object.fromEntries(deployment.headers[0].headers.map(({ key, value }) => [key, value]))
  return {
    preview: { headers: securityHeaders },
    define: {
      __LOCAL_GENERATION__: JSON.stringify(!!provider || mock),
      __WIKIPEDIA_ENABLED__: JSON.stringify(wikiEnabled || mode === 'e2e'),
      __CHAT_ENABLED__: JSON.stringify(!!provider?.supportsChat || mock),
    },
    test: { include: ['tests/unit/**/*.test.ts'] },
    css: {
      postcss: { plugins: [tailwindcss({ content: ['./index.html', './src/**/*.{ts,tsx}'] })] },
    },
    plugins: [
      react(),
      VitePWA({
        strategies: 'generateSW',
        registerType: 'prompt',
        injectRegister: false,
        manifest: {
          id: '/',
          name: brand,
          short_name: brand,
          description: 'Study lessons, quizzes and flashcards anywhere.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          theme_color: '#ffffff',
          background_color: '#f7f9fc',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{html,js,css,svg,png,jpg,jpeg,webp,woff,woff2,webmanifest,wasm,mjs}'],
          globIgnores: ['**/api/**'],
          navigateFallbackDenylist: [/^\/api(?:\/|$)/],
          skipWaiting: false,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          runtimeCaching: [{
            urlPattern: ({ url, sameOrigin }) => sameOrigin && !url.pathname.startsWith('/api/')
              && /\.(?:png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'pocketdrop-static-assets',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 30, maxAgeSeconds: 86400 * 30 },
            },
          }],
        },
      }),
      {
        name: 'lesson-api-local',
        transformIndexHtml: html => html.replace('%BRAND%', brand),
        configureServer(server) {
          server.middlewares.use('/api/lesson', postProxy('/api/lesson', provider, selected => createLessonHandler(selected, fetch, wikiEnabled)))
          server.middlewares.use('/api/chat', postProxy('/api/chat', provider, createChatHandler))
          server.middlewares.use('/api/future', futureApi(env.GRADBUDDY_ENABLED === 'true'))
          server.middlewares.use('/api/wiki', wikiApi(wikiEnabled, true))
        },
        configurePreviewServer(server) {
          server.middlewares.use('/api/lesson', postProxy('/api/lesson', undefined, createLessonHandler))
          server.middlewares.use('/api/chat', postProxy('/api/chat', undefined, createChatHandler))
          server.middlewares.use('/api/future', futureApi(env.GRADBUDDY_ENABLED === 'true'))
          server.middlewares.use('/api/wiki', wikiApi(env.WIKIPEDIA_ENABLED === 'true', false))
        },
      },
    ],
  }
})
