import { useRef, useState, type RefObject } from 'react'
import { ArrowRight, Keyboard, List, X } from 'lucide-react'
import { IconButton } from '../../components/ui'
import { Pressable } from '../../components/Pressable'
import type { KeyInput } from '../../core/keymap'
import { useKeyCapture } from './useKeyCapture'
import { ManualKeyPicker } from './ManualKeyPicker'
import { Keycap } from './Keycap'
import { translator, type Lang } from './labels'

export function CaptureControl({
  lang,
  technical,
  current,
  manualOnly = false,
  editor,
  session,
  onInput,
  cancel,
}: {
  lang: Lang
  technical: boolean
  current?: string
  manualOnly?: boolean
  editor?: {
    labelId: string
    record: RefObject<HTMLButtonElement | null>
    start: () => void
    manual: boolean
    setManual: (next: boolean) => void
  }
  session: object | null
  onInput: (input: KeyInput) => void
  cancel: () => void
}) {
  const t = translator(lang)
  const [inlineManual, setInlineManual] = useState(manualOnly)
  const manual = editor?.manual ?? inlineManual
  const setManual = editor?.setManual ?? setInlineManual
  const recording = !editor || !!session
  const area = useRef<HTMLButtonElement>(null)
  const captured = useKeyCapture(manual ? null : session, area, onInput, cancel, () => setManual(true))
  const status = manual ? 'selecting' : captured.armed ? 'waiting' : 'arming'
  return (
    <span className={editor ? 'binding-capture' : 'key-capture-wrap'}>
      {current && !editor && <ArrowRight className="capture-replace" size={14} aria-hidden />}
      <span
        className={editor ? 'recording-group split-action' : 'recording-group'}
        role="group"
        aria-labelledby={editor?.labelId}
        aria-label={!editor ? t('recording') : undefined}
      >
        {editor && current && <Keycap key={current} code={current} />}
        {editor && !recording && current ? (
          <IconButton
            ref={editor.record}
            feedback="static"
            label={t('recordAgain')}
            tooltip="top"
            onClick={editor.start}
          >
            <Keyboard size={16} />
          </IconButton>
        ) : editor && !recording ? (
          <Pressable
            ref={editor.record}
            data-initial-focus
            type="button"
            feedback="static"
            className="record-trigger"
            onClick={editor.start}
          >
            <Keyboard size={16} aria-hidden />
            {t('recordKey')}
          </Pressable>
        ) : (
          <Pressable
            ref={area}
            type="button"
            feedback="static"
            className="key-capture"
            aria-describedby="key-capture-hint"
            aria-label={t(status)}
            disabled={manual}
          >
            <span aria-hidden="true" data-armed={captured.armed} />
            <span className="capture-label">
              {(['arming', 'waiting', 'selecting'] as const).map((id) => (
                <span key={id} data-shown={status === id}>
                  {t(id)}
                  {id === 'waiting' && '…'}
                </span>
              ))}
            </span>
          </Pressable>
        )}
        <ManualKeyPicker
          open={manual && (!!editor || !!session)}
          onOpenChange={(next) => {
            if (!next && manualOnly) cancel()
            else setManual(next)
          }}
          lang={lang}
          technical={technical}
          current={current}
          onChoose={onInput}
          resumeCapture={recording}
        >
          <IconButton
            feedback="static"
            label={t(editor ? 'manualKey' : 'manual')}
            tooltip={editor ? 'top' : true}
          >
            {editor ? <List key={recording ? 'recording' : 'idle'} size={16} /> : <Keyboard size={16} />}
            {editor && !recording && <span className="split-caption">{t('pickByHand')}</span>}
          </IconButton>
        </ManualKeyPicker>
        {recording && (
          <IconButton
            feedback="static"
            label={t(editor ? 'stopRecording' : 'cancelRecording')}
            tooltip={editor ? 'top' : true}
            onClick={cancel}
          >
            <X size={16} />
          </IconButton>
        )}
      </span>
      {recording && (
        <span
          className={captured.unsupported ? 'key-capture-hint' : 'sr-only'}
          id="key-capture-hint"
          role="status"
        >
          {t(captured.unsupported ? 'unsupported' : 'cancelHint')}
        </span>
      )}
    </span>
  )
}
