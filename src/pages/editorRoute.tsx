import { LoaderCircle } from 'lucide-react'
import { deferredView } from '../app/deferredView'
import { useLanguage } from '../app/language'
export function Loading() {
  const { l } = useLanguage()
  return (
    <main className="loading">
      <LoaderCircle className="spin" size={20} />
      {l('Loading workspace…', '正在加载工作区…')}
    </main>
  )
}
export const Editor = deferredView(() => import('./Editor').then((m) => m.Editor), <Loading />)
export function warmEditor() {
  void Editor.preload().catch(() => {})
}
