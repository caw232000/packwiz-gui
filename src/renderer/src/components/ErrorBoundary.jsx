import { Component } from 'react'
import { AlertTriangle } from 'lucide-react'

/**
 * Keeps one broken view from blanking the whole window.
 *
 * Without a boundary, any render error - for example malformed third-party data
 * in a Modrinth description - unmounts the entire React tree and leaves an
 * empty window.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.reset = this.reset.bind(this)
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('A view failed to render:', error, info?.componentStack)
  }

  reset() {
    this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (this.props.fallback) return this.props.fallback({ error, reset: this.reset })

    return (
      <div className="card" role="alert" style={{ maxWidth: '560px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            marginBottom: '0.75rem',
            color: 'var(--danger)'
          }}
        >
          <AlertTriangle size={20} />
          <h3 style={{ margin: 0 }}>{this.props.title || 'Something went wrong'}</h3>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
          This part of the app hit an error and was stopped, so the rest of it keeps working.
        </p>
        <pre
          style={{
            background: 'rgba(0,0,0,0.3)',
            padding: '0.75rem',
            borderRadius: '0.4rem',
            fontSize: '0.78rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            color: 'var(--danger)',
            marginBottom: '1.25rem'
          }}
        >
          {String(error?.message || error)}
        </pre>
        <button
          className="btn"
          onClick={() => {
            this.reset()
            if (this.props.onReset) this.props.onReset()
          }}
        >
          Try again
        </button>
      </div>
    )
  }
}
