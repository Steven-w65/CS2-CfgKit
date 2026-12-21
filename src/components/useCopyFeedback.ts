import { useEffect, useRef, useState } from 'react'

export function useCopyFeedback(copy: () => Promise<boolean>) {
  const [copied, setCopied] = useState(false)
  const feedback = useRef<{ attempt: number; timer?: number }>({ attempt: 0 })

  useEffect(() => {
    const current = feedback.current
    return () => {
      current.attempt++
      window.clearTimeout(current.timer)
    }
  }, [])

  async function handleCopy() {
    const current = feedback.current
    const attempt = ++current.attempt
    if (!(await copy()) || current.attempt !== attempt) return
    window.clearTimeout(current.timer)
    setCopied(true)
    current.timer = window.setTimeout(() => setCopied(false), 1800)
  }

  return { copied, handleCopy }
}
