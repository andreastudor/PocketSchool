import { serverProvider } from '../src/server/provider.js'

const provider = serverProvider(process.env)

export default {
  fetch(request: Request) {
    const headers = { 'cache-control': 'no-store' }
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })
    return Response.json({
      generation: Boolean(provider),
      vision: provider?.supportsVision === true,
      chat: provider?.supportsChat === true,
      wikipedia: process.env.WIKIPEDIA_ENABLED === 'true',
    }, { headers })
  },
}
