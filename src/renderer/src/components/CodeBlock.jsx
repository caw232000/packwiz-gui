import { useState } from 'react'
import { Copy, Check } from 'lucide-react'

/** A block of code with a Copy button, for commands in Help articles. */
export default function CodeBlock({ code }) {
  // 'idle', 'copied' or 'failed'
  const [status, setStatus] = useState('idle')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
    setTimeout(() => setStatus('idle'), 2000)
  }

  return (
    <div className="code-block">
      <pre>{code}</pre>
      <button type="button" className="code-copy" onClick={copy}>
        {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}
        {status === 'copied' ? 'Copied' : status === 'failed' ? 'Select and copy' : 'Copy'}
      </button>
    </div>
  )
}
