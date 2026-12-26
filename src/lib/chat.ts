import { z } from 'zod'
import { language } from './schema.js'

export const MAX_CHAT_MESSAGES = 12
export const MAX_CHAT_MESSAGE_LENGTH = 2_000
export const MAX_CHAT_CONTEXT_LENGTH = 6_000

export const chatMessageSchema = z.strictObject({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_LENGTH),
})
export type ChatMessage = z.infer<typeof chatMessageSchema>

export const chatContextSchema = z.strictObject({
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().max(3_200),
  glossary: z.array(z.strictObject({
    term: z.string().trim().min(1).max(120),
    definition: z.string().trim().min(1).max(600),
  })).max(8),
  activeQuiz: z.boolean().optional(),
  selectedPrompt: z.string().trim().max(500).optional(),
  sourceKind: z.enum(['image', 'pdf', 'text', 'sample', 'wikipedia']).optional(),
})
export type ChatContext = z.infer<typeof chatContextSchema>

export const chatRequestSchema = z.strictObject({
  messages: z.array(chatMessageSchema).min(1).max(MAX_CHAT_MESSAGES),
  lang: language,
  context: chatContextSchema.optional(),
})
export type ChatRequest = z.infer<typeof chatRequestSchema>

export const chatResponseSchema = z.union([
  z.strictObject({ reply: z.string().min(1).max(6_000) }),
  z.strictObject({ error: z.enum(['bad_request', 'rate_limited', 'upstream_timeout', 'service_unavailable']) }),
])
