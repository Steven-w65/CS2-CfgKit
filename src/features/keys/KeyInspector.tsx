import { ChevronRight, RotateCcw, TriangleAlert } from 'lucide-react'
import { Button, IconButton } from '../../components/ui'
import { Pressable } from '../../components/Pressable'
import { keyInput } from '../../core/keymap'
import { bindingLine } from '../../core/serialize'
import type { Binding, SourceRecord } from '../../domain'
import { actionFor } from './actions'
import { bindingName, bindingState, checkBindingCommand } from './bindingView'
import { CommandStatus } from '../../components/CommandStatus'
import { KeyMenu, type KeyCommands, type KeyInfo } from './Keycap'
import { keycapLabel, localizedKeyName, translator } from './labels'

export function KeyInspector({
  info,
  commands,
  initial,
  game,
  aliases,
  outside,
  source,
  review,
}: {
  info: KeyInfo
  commands: KeyCommands
  initial?: Binding
  game?: Binding
  aliases: ReadonlySet<string>
  outside: boolean
  source?: SourceRecord
  review: (trigger: HTMLElement) => void
}) {
  const { code, lang, binding, technical, changed, conflict } = info
  const t = translator(lang)
  const name = bindingName(binding, lang, t)
  const local = localizedKeyName(code, lang)
  const scan = keyInput(code)?.original
  const validation =
    binding?.command && !actionFor(binding.command)
      ? checkBindingCommand(binding.command, aliases)
      : undefined
  const status = [t(bindingState(binding)), changed && t('modified')].filter(Boolean).join(' · ')
  const data = [
    [t('physicalKey'), code],
    [t('encoding'), binding?.original],
    ['Scancode', scan?.startsWith('scancode') ? scan : undefined],
    [
      t('source'),
      binding &&
        (binding.sourceFile ??
          t(
            binding.source === 'user'
              ? 'sourceUser'
              : binding.source === 'default'
                ? 'sourceDefault'
                : 'sourceImported',
          )),
    ],
    [t('customName'), binding?.note],
    ['CFG', technical && binding ? bindingLine(binding) : undefined],
  ]
  return (
    <section
      data-key-focus="inspector"
      tabIndex={-1}
      className="key-details"
      data-selected="true"
      aria-label={t('details')}
    >
      <header>
        <div className="key-identity key-detail-value" key={code}>
          <h2 className="key-badge">{keycapLabel(code)}</h2>
          <div className="key-current-binding" aria-live="polite">
            <strong>{name}</strong>
            {binding?.command && name !== binding.command && <code>{binding.command}</code>}
            {validation?.issue && <CommandStatus lang={lang} issue={validation.issue} />}
            <span className="key-status">
              {local && (
                <>
                  <span>{local}</span> ·{' '}
                </>
              )}
              {binding?.command ? status : t(binding ? 'explicit' : 'noRecord')}
              {!binding?.command && changed && ' · ' + t('modified')}
            </span>
          </div>
        </div>
        <div className="key-detail-tools">
          <Button
            variant="default"
            onClick={(event) =>
              conflict ? review(event.currentTarget) : commands.edit(event.currentTarget)
            }
          >
            {t(conflict ? 'conflictReview' : binding?.command ? 'edit' : 'set')}
          </Button>
          <IconButton
            tooltip
            label={t('initial')}
            title={t('restoreHint')}
            disabled={!commands.restoreInitial}
            onClick={commands.restoreInitial}
          >
            <RotateCcw size={15} />
          </IconButton>
          <KeyMenu info={info} commands={commands} />
        </div>
      </header>
      {outside && <p className="key-muted">{t('outsideLayout')}</p>}
      {conflict && (
        <p className="key-warning">
          <TriangleAlert size={15} />
          {t('sourceConflict')}
        </p>
      )}
      <details className="key-technical-details motion-details" open={technical || undefined}>
        <Pressable asChild feedback="subtle">
          <summary>
            <ChevronRight size={14} className="motion-chevron" aria-hidden="true" />
            {t('technicalDetails')}
          </summary>
        </Pressable>
        <div className="key-detail-columns">
          <div>
            <h3>{t('history')}</h3>
            <dl>
              <div>
                <dt>{t('initialShort')}</dt>
                <dd>
                  {bindingName(initial, lang, t)}
                  {source && (
                    <small className="key-muted">
                      {source.fileName} · {source.line}
                    </small>
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('gameShort')}</dt>
                <dd>{game ? bindingName(game, lang, t) : t('unknownDefault')}</dd>
              </div>
            </dl>
          </div>
          <div>
            <h3>{t('technical')}</h3>
            <dl>
              {data.map(
                ([label, value]) =>
                  value && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ),
              )}
            </dl>
          </div>
        </div>
      </details>
    </section>
  )
}
