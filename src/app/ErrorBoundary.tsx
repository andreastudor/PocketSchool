import { Component, type ErrorInfo, type ReactNode } from 'react'
import i18n from '../i18n'

interface Props {
  children: ReactNode
  fallback?: ReactNode
  onReset?: () => void
}

interface State {
  hasError: boolean
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    void _error
    void _info
  }

  render() {
    if (!this.state.hasError) return this.props.children
    if (this.props.fallback) return this.props.fallback
    return (
      <section className="panel" role="alert">
        <h1>{i18n.t('errors.boundaryTitle')}</h1>
        <p>{i18n.t('errors.boundaryBody')}</p>
        <button
          className="primary"
          onClick={() => {
            this.setState({ hasError: false })
            this.props.onReset?.()
          }}
        >
          {i18n.t('errors.boundaryRetry')}
        </button>
        <button className="link" onClick={() => window.location.reload()}>
          {i18n.t('errors.boundaryReload')}
        </button>
      </section>
    )
  }
}
