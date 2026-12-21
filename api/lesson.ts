import { createLessonHandler } from '../src/server/lesson.js'

// Vercel deployments, including previews, can only serve the sample experience.
const handle = createLessonHandler()

export default {
  fetch(request: Request) {
    return handle(request, 'disabled')
  },
}
