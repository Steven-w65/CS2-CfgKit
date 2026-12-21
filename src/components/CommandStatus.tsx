import { diagnostic } from '../app/diagnostics'
import type { Language } from '../app/language'
import type { Issue } from '../core/policy'

export function CommandStatus({ issue, lang, id }: { issue: Issue; lang: Language; id?: string }) {
  return (
    <small className="command-status" id={id}>
      {diagnostic(issue.reason, lang)}
    </small>
  )
}
