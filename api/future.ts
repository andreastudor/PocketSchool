import { createFutureHandler } from '../src/server/gradbuddy/provider.js'

const handle=createFutureHandler({enabled:process.env.GRADBUDDY_ENABLED==='true'})
export default {
  fetch(request:Request) {
    return handle(request,request.headers.get('x-vercel-forwarded-for')??'unknown')
  },
}
