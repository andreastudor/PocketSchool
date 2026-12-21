import type { ErrorCode, Language } from '../schema.js'

export interface GenerationInput {
  image: string
  lessonLang: Language
  repair: boolean
  repairIssues?: readonly string[]
  signal: AbortSignal
}

export interface LLMProvider {
  generateLesson(input: GenerationInput): Promise<unknown>
}

export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code)
  }
}
