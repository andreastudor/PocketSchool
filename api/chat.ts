import { createChatHandler } from '../src/server/chat.js'
import { serverProvider } from '../src/server/provider.js'

const handle = createChatHandler(serverProvider(process.env))

export default {
  fetch(request: Request) {
    return handle(request, request.headers.get('x-vercel-forwarded-for') ?? 'unknown')
  },
}
