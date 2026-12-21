import { useEffect, useRef, useState } from 'react'
import { Check, CircleAlert, Info, TriangleAlert, X } from 'lucide-react'
import { useLanguage } from '../app/language'
import { useMotionExit } from './useMotionExit'
import { useNotices, closeNotice, removeNotice, type Notice } from '../app/notices'
import { Button, IconButton } from './ui'

const icons = { success: Check, info: Info, error: CircleAlert, warning: TriangleAlert }

function Toast({ item }: { item: Notice }) {
  const { l } = useLanguage()
  const slot = useMotionExit(!!item.closing, () => removeNotice(item))
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const paused = hover || focus
  const remaining = useRef(4800)
  useEffect(() => {
    remaining.current = 4800
  }, [item])
  const Icon = icons[item.kind]
  useEffect(() => {
    if (item.closing || paused) return
    const started = performance.now()
    const timer = window.setTimeout(() => closeNotice(item), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current = Math.max(0, remaining.current - (performance.now() - started))
    }
  }, [item, paused])
  return (
    <div ref={slot} className="motion-row toast-slot" data-visible={!item.closing} inert={item.closing}>
      <div className="motion-row-clip">
        <div
          className="toast"
          data-visible={!item.closing}
          data-kind={item.kind}
          data-scope={item.scope}
          role={item.kind === 'error' ? 'alert' : 'status'}
          aria-atomic="true"
          onPointerEnter={(event) => {
            if (event.pointerType !== 'touch') setHover(true)
          }}
          onPointerLeave={() => setHover(false)}
          onFocus={() => setFocus(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false)
          }}
        >
          <Icon size={15} className="toast-icon" aria-hidden />
          <div className="toast-copy">
            {item.detail ? (
              <>
                <strong>{item.message}</strong>
                <p>{item.detail}</p>
              </>
            ) : (
              item.message
            )}
          </div>
          <IconButton label={l('Dismiss notification', '关闭提示')} onClick={() => closeNotice(item)}>
            <X size={15} />
          </IconButton>
          {item.actions && (
            <div className="toast-actions">
              {item.actions.map((action) => (
                <Button
                  key={action.label}
                  variant="ghost"
                  aria-label={action.accessibleName}
                  onClick={action.run}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function ToastViewport() {
  const items = useNotices()
  return (
    <div className="toast-viewport">
      {items.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </div>
  )
}
