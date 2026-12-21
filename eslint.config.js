import js from '@eslint/js'
import ts from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'dist-e2e/**', '.vercel/**', 'coverage/**', 'test-results/**', 'playwright-report/**', '.playwright-mcp/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
]
