import { createLessonHandler } from '../src/server/lesson.js'
import { serverProvider } from '../src/server/provider.js'

// Public builds fail closed unless an eligible server-side provider (e.g. GROQ_API_KEY + LLM_PROVIDER=groq) is explicitly configured.
const handle = createLessonHandler(serverProvider(process.env), fetch, process.env.WIKIPEDIA_ENABLED === 'true', process.env.VERCEL_ENV === 'preview')

export default {
  fetch(request: Request) {
    return handle(request, request.headers.get('x-vercel-forwarded-for') ?? 'unknown')
  },
}
