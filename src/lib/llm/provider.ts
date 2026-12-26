import type { ChatContext, ChatMessage } from '../chat.js'
import type { ErrorCode, Language, OutputMode } from '../schema.js'

export interface GenerationInput {
  image?: string
  images?: readonly string[]
  sourceText?: string
  sourceKind?: 'image' | 'pdf' | 'text' | 'wikipedia'
  lessonLang: Language
  outputs?: OutputMode
  repair: boolean
  repairIssues?: readonly string[]
  signal: AbortSignal
}

export interface ChatInput {
  messages: readonly ChatMessage[]
  lang: Language
  context?: ChatContext
  signal: AbortSignal
}

export interface LLMProvider {
  readonly supportsVision?: boolean
  readonly supportsChat?: boolean
  readonly lessonTimeoutMs?: number
  generateLesson(input: GenerationInput): Promise<unknown>
  chat?(input: ChatInput): Promise<string>
}

export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code)
  }
}
