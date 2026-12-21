import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Pressable } from '../../components/Pressable'
import { SelectionRail } from '../../components/SelectionRail'
import { CopyIcon } from '../../components/StateIcon'
import { useCopyFeedback } from '../../components/useCopyFeedback'
import { DialogActions, Button, IconButton } from '../../components/ui'
import { keyInput, type KeyInput } from '../../core/keymap'
import { copyWithNotice } from '../../app/notices'
import { diagnostic } from '../../app/diagnostics'
import { bindingLine } from '../../core/serialize'
import { actionFor, type Action, type ActionGroup } from './actions'
import type { Bindings, RebindRequest } from './bindingEdits'
import { checkBindingCommand } from './bindingView'
import { CommandInput } from '../../components/command-input/CommandInput'
import { CaptureControl } from './CaptureControl'
import { translator, type Lang, type Translate } from './labels'
import { Keycap } from './Keycap'
import { usePickerScope } from './PickerControls'
import { ActionPicker } from './ActionPicker'

function PreviewCopy({ line, t }: { line: string; t: Translate }) {
  const [failed, setFailed] = useState(false)
  const { copied, handleCopy } = useCopyFeedback(async () => {
    const success = await copyWithNotice(line, t('copied'), t('copyFailed'))
    setFailed(!success)
    return success
  })
  return (
    <>
      <IconButton
        tooltip
        label={t('copy')}
        title={t(copied && !failed ? 'copied' : 'copy')}
        onClick={handleCopy}
      >
        <CopyIcon copied={copied && !failed} />
      </IconButton>
      <span role="status" className="sr-only">
        {failed ? t('copyFailed') : copied && t('copied')}
      </span>
    </>
  )
}

function BindingPreview({ t, line }: { t: Translate; line?: string }) {
  return (
    <details className="binding-preview motion-details">
      <Pressable asChild feedback="subtle">
        <summary>
          <ChevronRight size={14} className="motion-chevron" />
          {t('preview')}
        </summary>
      </Pressable>
      {line ? (
        <div className="binding-code">
          <code className="key-bind-preview">{line}</code>
          <PreviewCopy key={line} line={line} t={t} />
        </div>
      ) : (
        <span className="key-muted">{t('noPreview')}</span>
      )}
    </details>
  )
}

export function BindingEditor({
  fixedKey,
  bindings,
  lang,
  aliases,
  technical,
  open,
  onApply,
  onDismiss,
}: {
  fixedKey?: string
  bindings: Bindings
  lang: Lang
  aliases: ReadonlySet<string>
  technical: boolean
  open: boolean
  onApply: (request: RebindRequest) => void
  onDismiss: () => void
}) {
  const t = translator(lang)
  const labelId = useId()
  const initial = fixedKey ? bindings[fixedKey] : undefined
  const originalAction = actionFor(initial?.command)
  const [target, setTarget] = useState<KeyInput | null>(() => (fixedKey ? keyInput(fixedKey) : null))
  const [capture, setCapture] = useState<object | null>(null)
  const [manual, setManual] = useState(false)
  const [mode, setMode] = useState<'actions' | 'custom'>(
    !fixedKey || (initial?.command && !originalAction) ? 'custom' : 'actions',
  )
  const [command, setCommand] = useState(initial?.command ?? '')
  const [note, setNote] = useState(initial?.note ?? '')
  const [candidate, setCandidate] = useState(originalAction)
  const picker = usePickerScope<ActionGroup>(originalAction?.group ?? 'all')
  const [showCommands, setShowCommands] = useState(technical)
  const actionScroll = useRef<number | undefined>(undefined)
  const record = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const returnToRecord = useRef(false)
  const previousMode = useRef(mode)
  const submitted = useRef(false)
  const current = target ? bindings[target.key] : undefined
  const actual = actionFor(current?.command)
  const currentName = actual?.label[lang] || current?.note || current?.command

  useLayoutEffect(() => {
    if (!open) return
    // Restore focus during the commit. A deferred focus could steal the next keystroke
    // from the command input and dismiss suggestions after capture.
    if (returnToRecord.current && !manual && !capture) {
      returnToRecord.current = false
      record.current?.focus({ preventScroll: true })
    } else if (previousMode.current !== mode) {
      body.current?.querySelector('input')?.focus({ preventScroll: true })
      previousMode.current = mode
    }
  }, [open, manual, mode, capture])

  function finishRecording(input?: KeyInput) {
    setCapture(null)
    setManual(false)
    if (input) setTarget(input)
    returnToRecord.current = true
  }

  function proposal(choice?: Action) {
    // Preserve the original alias and spelling when the current action is retained.
    const value =
      mode === 'custom'
        ? command
        : choice && choice === originalAction
          ? initial?.command
          : choice?.command
    if (!value?.trim()) return
    const check = checkBindingCommand(value, aliases)
    const request = target
      ? {
          key: target.key,
          original: current?.original ?? target.original,
          command: value,
          note: mode === 'actions' || note === initial?.note ? initial?.note : note.trim() || undefined,
          replaceKey: fixedKey,
          confirmOccupied: !fixedKey,
        }
      : undefined
    return { check, request }
  }
  const pending = proposal(candidate)
  const proposed = pending?.request
  function changes(request: RebindRequest) {
    return current?.command !== request.command || current.note !== request.note
  }
  const changed = !!proposed && changes(proposed)
  const invalid = pending?.check.invalid
  const valid = changed && !invalid && !capture && !manual
  const conflict = !fixedKey && current?.command && changed
  const problem = invalid
    ? pending.check.issue
      ? diagnostic(pending.check.issue.reason, lang)
      : t('commandRequired')
    : undefined
  const message =
    problem ??
    (!target
      ? t('pickKey')
      : !proposed
        ? t(mode === 'custom' ? 'enterCommand' : 'pickAction')
        : conflict
          ? t('occupied')
          : undefined)
  const value = mode === 'actions' ? candidate?.label[lang] : command

  function submit(choice = candidate) {
    if (!open || capture || manual || submitted.current) return
    const next = proposal(choice)
    if (!next?.request || next.check.invalid || !changes(next.request)) return
    submitted.current = true
    onApply(next.request)
  }

  return (
    <>
      <div className="binding-scroll" data-menu-boundary data-mode={mode}>
        <div className="binding-target">
          <span className="sr-only" id={labelId}>
            {t('bindingKey')}
          </span>
          {fixedKey ? (
            <div className="binding-identity" role="group" aria-labelledby={labelId}>
              <Keycap code={fixedKey} />
              {current?.command ? (
                <span
                  className="binding-current"
                  title={
                    currentName === current.command
                      ? current.command
                      : currentName + ' · ' + current.command
                  }
                >
                  <span className="key-muted">{t('current')}</span>
                  {currentName === current.command ? <code>{currentName}</code> : currentName}
                  {technical && currentName !== current.command && (
                    <code className="key-muted"> · {current.command}</code>
                  )}
                </span>
              ) : (
                <span className="key-muted">{t(current ? 'unboundTarget' : 'unspecified')}</span>
              )}
            </div>
          ) : (
            <CaptureControl
              session={open ? capture : null}
              current={target?.key}
              editor={{
                labelId,
                record,
                start: () => setCapture({}),
                manual: open && manual,
                setManual,
              }}
              lang={lang}
              technical={technical}
              onInput={finishRecording}
              cancel={() => finishRecording()}
            />
          )}
        </div>
        <div className="mode-strip motion-segmented" role="group" aria-label={t('bindingType')}>
          <SelectionRail value={`${mode}-${lang}`} />
          {(['actions', 'custom'] as const).map((id) => (
            <Pressable
              key={id}
              feedback="subtle"
              disabled={!!capture || manual}
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
            >
              {t(id === 'actions' ? 'gameActions' : 'custom')}
            </Pressable>
          ))}
        </div>
        <div ref={body} className="binding-body form-section" key={mode}>
          {mode === 'actions' ? (
            <ActionPicker
              lang={lang}
              current={actual}
              selected={candidate}
              choose={setCandidate}
              apply={submit}
              picker={picker}
              scroll={actionScroll}
              show={showCommands}
              toggleCommands={() => setShowCommands((show) => !show)}
              disabled={!open || !!capture || manual}
            />
          ) : (
            <div className="key-custom-form">
              <CommandInput
                open={open}
                value={command}
                onChange={setCommand}
                aliases={aliases}
                disabled={!!capture}
                invalid={pending?.check.invalid ?? false}
                issue={!invalid ? pending?.check.issue : undefined}
              />
              <label>
                <span>
                  {t('customName')}
                  <span className="key-muted">{t('optional')}</span>
                </span>
                <input
                  disabled={!!capture}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </div>
          )}
        </div>
        <BindingPreview t={t} line={proposed && !invalid ? bindingLine(proposed) : undefined} />
      </div>
      <DialogActions
        onDismiss={onDismiss}
        summary={
          <div className="pending-summary" aria-live="polite" aria-atomic="true">
            <div key={message ?? target?.key + ':' + (mode === 'custom' ? mode : value)}>
              {message ? (
                <span className={problem || conflict ? 'key-warning' : 'key-muted'} title={message}>
                  {message}
                </span>
              ) : (
                target && (
                  <>
                    <Keycap code={target.key} />
                    {' → '}
                    {mode === 'custom' ? (
                      <code title={value}>{value}</code>
                    ) : (
                      <span title={value}>{value}</span>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        }
      >
        <Button type="button" variant="default" disabled={!valid} onClick={() => submit()}>
          {t('save')}
        </Button>
      </DialogActions>
    </>
  )
}
