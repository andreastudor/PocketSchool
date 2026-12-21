import process from 'node:process'
import { createServer } from 'vite'

Object.assign(process.env, {
  VITE_DEMO_MODE: 'live',
  LLM_PROVIDER: 'ollama',
  LLM_MODEL: 'qwen3-vl:4b-instruct',
})
const server = await createServer({
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
})
await server.listen()
server.printUrls()
