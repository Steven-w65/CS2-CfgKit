import { copyWithNotice } from '../../app/notices'
import { ArrowUpRight, ChevronRight, Copy } from 'lucide-react'
import { useLanguage } from '../../app/language'
import { DataLicenseLink } from '../../components/DataLicenseLink'
import { IconButton } from '../../components/ui'
import { Pressable, PressPart } from '../../components/Pressable'
import { build as consoleBuild, convars, commands, schema } from '../../data/generated/console-meta.json'
import { settingsCopy as copy } from './copy'
import { SettingsRow } from './SettingsControls'

const sourceUrl = `https://github.com/CS2OpenDev/CS2OpenDev-Docs/tree/${consoleBuild.commit}`

export function SettingsSources() {
  const { label, lang } = useLanguage()
  const format = new Intl.NumberFormat(lang === 'zh' ? 'zh-CN' : 'en-US')
  function copyCommit(commit: string) {
    return copyWithNotice(commit, label(copy.copied), label(copy.copyFailed))
  }

  return (
    <>
      <section className="settings-group">
        <h3>{label(copy.snapshot)}</h3>
        <SettingsRow label="Steam Build">{consoleBuild.buildId}</SettingsRow>
        <SettingsRow label="ConVars">{format.format(convars)}</SettingsRow>
        <SettingsRow label="Commands">{format.format(commands)}</SettingsRow>
        <SettingsRow label={label(copy.total)}>{format.format(convars + commands)}</SettingsRow>
      </section>
      <section className="settings-group">
        <h3>{label(copy.upstream)}</h3>
        <Pressable asChild feedback="subtle" split>
          <a className="settings-row settings-link" href={sourceUrl} target="_blank" rel="noreferrer">
            <PressPart className="settings-row-copy">
              <span>CS2OpenDev</span>
              <span className="settings-description">{label(copy.catalog)}</span>
            </PressPart>
            <PressPart>
              <ArrowUpRight size={16} aria-hidden="true" />
            </PressPart>
          </a>
        </Pressable>
      </section>
      <section className="settings-group">
        <h3>{label(copy.licenses)}</h3>
        <details className="motion-details settings-disclosure">
          <Pressable asChild feedback="subtle" split>
            <summary className="settings-row settings-link">
              <PressPart>{label(copy.copyright)}</PressPart>
              <PressPart>
                <ChevronRight size={16} className="motion-chevron" aria-hidden="true" />
              </PressPart>
            </summary>
          </Pressable>
          <p className="settings-license">
            <DataLicenseLink />
          </p>
        </details>
        <details className="motion-details settings-disclosure">
          <Pressable asChild feedback="subtle" split>
            <summary className="settings-row settings-link">
              <PressPart>{label(copy.dataVersion)}</PressPart>
              <PressPart>
                <ChevronRight size={16} className="motion-chevron" aria-hidden="true" />
              </PressPart>
            </summary>
          </Pressable>
          <div className="settings-snapshot-meta">
            <SettingsRow label={label(copy.platform)}>{consoleBuild.platform}</SettingsRow>
            <SettingsRow label={label(copy.date)}>{consoleBuild.steamDate}</SettingsRow>
            <SettingsRow label={label(copy.schema)}>{schema}</SettingsRow>
            <div className="settings-commit">
              <span>CS2OpenDev</span>
              <code>{consoleBuild.commit}</code>
              <IconButton
                label={label(copy.copyCommit)}
                tooltip
                onClick={() => void copyCommit(consoleBuild.commit)}
              >
                <Copy size={15} aria-hidden="true" />
              </IconButton>
            </div>
          </div>
        </details>
      </section>
    </>
  )
}
