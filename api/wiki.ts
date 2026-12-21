import { createWikiHandler } from '../src/server/wiki.js'

const handle = createWikiHandler({ enabled: process.env.WIKIPEDIA_ENABLED === 'true' })

export default {
  fetch(request: Request) {
    return handle(request, request.headers.get('x-vercel-forwarded-for') ?? 'unknown')
  },
}
