import { Pressable } from '../components/Pressable'
import { Component, type ReactNode } from 'react'
import { useLanguage } from './language'
function LoadFailure() {
  const { l } = useLanguage()
  return (
    <div role="alert" className="loading">
      {l(
        'This view could not load. Check your connection and reload. Unsaved changes may be lost.',
        '此页面加载失败，请检查网络后刷新。刷新可能丢失未保存的修改。',
      )}
      <Pressable type="button" className="button" onClick={() => location.reload()}>
        {l('Reload page', '刷新页面')}
      </Pressable>
    </div>
  )
}
export class LoadBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <LoadFailure /> : this.props.children
  }
}
