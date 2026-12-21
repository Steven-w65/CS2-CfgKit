import { useEffect, useState, type ComponentType, type ReactNode } from 'react'

// Keep navigation and independently loaded controls off the same Suspense
// retry schedule. Reuse in-flight intent preloads across route changes.
export function deferredView<P extends object>(
  load: () => Promise<ComponentType<P>>,
  fallback: ReactNode = null,
) {
  let pending: Promise<ComponentType<P>> | undefined
  let ready: ComponentType<P> | undefined
  function preload() {
    pending ??= load().then(
      (component) => {
        ready = component
        return component
      },
      (error) => {
        pending = undefined
        throw error
      },
    )
    return pending
  }
  function View(props: P) {
    const [Component, setComponent] = useState(() => ready)
    const [failure, setFailure] = useState<Error>()
    useEffect(() => {
      if (Component) return
      let active = true
      void preload().then(
        (component) => {
          if (active) setComponent(() => component)
        },
        (error) => {
          if (active) setFailure(new Error('Loading failed', { cause: error }))
        },
      )
      return () => {
        active = false
      }
    }, [Component])
    if (failure) throw failure
    return Component ? <Component {...props} /> : fallback
  }
  return Object.assign(View, { preload })
}
