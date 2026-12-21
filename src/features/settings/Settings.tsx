import { notify } from '../../app/notices'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Monitor, Moon, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { version } from '../../../package.json'
import { useLanguage } from '../../app/language'
import { motionTiming, useEffectiveMotion } from '../../app/motion'
import { useApp } from '../../app/store'
import { ChoiceSelect } from '../../components/ChoiceSelect'
import { MotionDisclosure } from '../../components/MotionDisclosure'
import { SelectionRail } from '../../components/SelectionRail'
import { DialogActions, Button, IconButton, Modal, Toggle } from '../../components/ui'
import { Pressable, PressPart } from '../../components/Pressable'
import { build as consoleBuild } from '../../data/generated/console-meta.json'
import { settingsCopy as copy } from './copy'
import { MotionHelp, motionModes } from './MotionHelp'
import { SettingsRow } from './SettingsControls'
import { SettingsSources } from './SettingsSources'
import './settings.css'

const themes = [
  ['light', Sun],
  ['dark', Moon],
  ['system', Monitor],
] as const
const languages = [
  { value: 'en', label: 'English' },
  { value: 'zh', label: '简体中文' },
] as const

export function Settings({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { label, t } = useLanguage()
  const navigate = useNavigate()
  const preferences = useApp((state) => state.preferences)
  const setPreferences = useApp((state) => state.setPreferences)
  const activeWorkspace = useApp((state) => state.workspace !== null)
  const canDiscard = useApp((state) => state.workspace !== null || state.hasSavedDraft)
  const motion = useEffectiveMotion()
  const [previousOpen, setPreviousOpen] = useState(open)
  const [sources, setSources] = useState(false)
  const [confirmation, setConfirmation] = useState<'discard' | 'clear' | null>(null)
  const headingBack = useRef<HTMLButtonElement>(null)
  const sourcesButton = useRef<HTMLButtonElement>(null)
  const cancelledFrom = useRef<HTMLButtonElement | null>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const mainScroll = useRef(0)
  const previousView = useRef(false)
  if (open !== previousOpen) {
    setPreviousOpen(open)
    if (open) {
      setSources(false)
      setConfirmation(null)
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      previousView.current = false
      mainScroll.current = 0
      return
    }
    if (previousView.current === sources) return
    previousView.current = sources
    if (body.current) body.current.scrollTop = sources ? 0 : mainScroll.current
    const focus = sources ? headingBack : sourcesButton
    focus.current?.focus({ preventScroll: true })
    if (!view.current || motion === 'off' || document.hidden) return
    const animation = view.current.animate([{ opacity: 0 }, { opacity: 1 }], motionTiming('normal'))
    return () => animation.cancel()
  }, [open, sources, motion])

  useLayoutEffect(() => {
    if (confirmation) cancelButton.current?.focus({ preventScroll: true })
  }, [confirmation])

  function cancelConfirmation() {
    setConfirmation(null)
    cancelledFrom.current?.focus({ preventScroll: true })
    cancelledFrom.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }

  async function confirmDeletion() {
    const clear = confirmation === 'clear'
    const { discard } = useApp.getState()
    onOpenChange(false)
    const success = await discard(clear)
    if (success) navigate('/')
    notify(
      label(success ? (clear ? copy.cleared : copy.discarded) : copy.clearFailed),
      success ? 'success' : 'error',
    )
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={sources ? label(copy.sources) : t('settings')}
      description={sources ? undefined : label(copy.description)}
      beforeTitle={
        sources && (
          <IconButton ref={headingBack} label={label(copy.back)} onClick={() => setSources(false)}>
            <ArrowLeft size={16} aria-hidden="true" />
          </IconButton>
        )
      }
      contentProps={{
        className: 'settings-dialog',
        onEscapeKeyDown: (event) => {
          if (!confirmation) return
          event.preventDefault()
          cancelConfirmation()
        },
      }}
    >
      <div className="settings-body" data-menu-boundary ref={body}>
        <div className="settings-view" ref={view}>
          {sources ? (
            <SettingsSources />
          ) : (
            <>
              <section className="settings-group">
                <h3>{label(copy.appearance)}</h3>
                <SettingsRow label={label(copy.theme)} id="settings-theme-label">
                  <div
                    className="segmented settings-theme"
                    role="group"
                    aria-labelledby="settings-theme-label"
                  >
                    <SelectionRail value={preferences.theme} centerVertically />
                    {themes.map(([value, Icon]) => (
                      <IconButton
                        key={value}
                        feedback="subtle"
                        label={label(copy[value])}
                        tooltip
                        aria-pressed={preferences.theme === value}
                        onClick={() => setPreferences({ theme: value })}
                      >
                        <Icon size={17} aria-hidden="true" />
                      </IconButton>
                    ))}
                  </div>
                </SettingsRow>
                <SettingsRow label={label(copy.language)} id="settings-language-label">
                  <ChoiceSelect
                    className="settings-choice"
                    aria-labelledby="settings-language-label"
                    options={languages}
                    value={preferences.lang}
                    onChange={(lang) => setPreferences({ lang })}
                  />
                </SettingsRow>
                <SettingsRow label={label(copy.motion)} id="settings-motion-label" help={<MotionHelp />}>
                  <ChoiceSelect
                    className="settings-choice"
                    aria-labelledby="settings-motion-label"
                    options={motionModes.map(([value]) => ({ value, label: label(copy[value]) }))}
                    value={preferences.motionPreference}
                    onChange={(motionPreference) => setPreferences({ motionPreference })}
                  />
                </SettingsRow>
              </section>
              <section className="settings-group">
                <h3>{label(copy.editor)}</h3>
                <SettingsRow
                  label={label(copy.technical)}
                  id="settings-technical-label"
                  htmlFor="settings-technical"
                  description={label(copy.technicalHelp)}
                >
                  <Toggle
                    id="settings-technical"
                    label={label(copy.technical)}
                    describedBy="settings-technical-label-description"
                    checked={preferences.technical}
                    onChange={(technical) => setPreferences({ technical })}
                  />
                </SettingsRow>
                <SettingsRow
                  label={label(copy.autosave)}
                  id="settings-autosave-label"
                  htmlFor="settings-autosave"
                  description={label(copy.autosaveHelp)}
                >
                  <Toggle
                    id="settings-autosave"
                    label={label(copy.autosave)}
                    describedBy="settings-autosave-label-description"
                    checked={preferences.autosave}
                    onChange={(autosave) => setPreferences({ autosave })}
                  />
                </SettingsRow>
              </section>
              <section className="settings-group">
                <h3>{label(copy.about)}</h3>
                <SettingsRow label={label(copy.version)}>v{version}</SettingsRow>
                <SettingsRow label="Steam Build">{consoleBuild.buildId}</SettingsRow>
                <Pressable
                  feedback="subtle"
                  split
                  className="settings-row settings-link"
                  type="button"
                  ref={sourcesButton}
                  onClick={() => {
                    mainScroll.current = body.current?.scrollTop ?? 0
                    setConfirmation(null)
                    setSources(true)
                  }}
                >
                  <PressPart>{label(copy.sources)}</PressPart>
                  <PressPart>
                    <ChevronRight size={16} aria-hidden="true" />
                  </PressPart>
                </Pressable>
              </section>
              <section className="settings-group">
                <h3>{label(copy.local)}</h3>
                <SettingsRow label={label(copy.discard)}>
                  <Button
                    variant="ghost"
                    className="settings-danger"
                    aria-label={label(copy.discard)}
                    disabled={!canDiscard}
                    onClick={(event) => {
                      cancelledFrom.current = event.currentTarget
                      setConfirmation('discard')
                    }}
                  >
                    {label(copy.discardButton)}
                  </Button>
                </SettingsRow>
                <SettingsRow label={label(copy.clear)}>
                  <Button
                    variant="outline"
                    className="settings-danger"
                    aria-label={label(copy.clear)}
                    onClick={(event) => {
                      cancelledFrom.current = event.currentTarget
                      setConfirmation('clear')
                    }}
                  >
                    {label(copy.clearButton)}
                  </Button>
                </SettingsRow>
              </section>
            </>
          )}
        </div>
      </div>
      <MotionDisclosure open={!!confirmation}>
        <div
          className="settings-confirmation"
          role="group"
          aria-labelledby="settings-confirmation-description"
        >
          <p id="settings-confirmation-description">
            {label(
              confirmation === 'clear'
                ? copy.clearScope
                : activeWorkspace
                  ? copy.discardScope
                  : copy.savedDraftScope,
            )}
          </p>
          <DialogActions cancelRef={cancelButton} onDismiss={cancelConfirmation}>
            <Button className="settings-danger" onClick={confirmDeletion}>
              {label(confirmation === 'clear' ? copy.confirmClear : copy.confirmDiscard)}
            </Button>
          </DialogActions>
        </div>
      </MotionDisclosure>
    </Modal>
  )
}
