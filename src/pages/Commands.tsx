import { useLayoutEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useDialogState } from '../components/useDialogState'
import { commandAliasLabel, useLanguage } from '../app/language'
import { diagnostic } from '../app/diagnostics'
import { useApp } from '../app/store'
import { DialogActions, Button, CheckLabel, IconButton, Modal } from '../components/ui'
import {
  checkedCommands,
  disabledCommandIssue,
  hasAliasDefinition,
  replaceCommands,
} from '../core/commandPlan'
import { blocksCommandSave } from '../core/policy'
import { isCommandRecord } from '../core/records'
import { CommandInput, protectCommandInput } from '../components/command-input/CommandInput'
import { fitCommandEditor } from '../components/command-input/placement'
import { CommandStatus } from '../components/CommandStatus'
import type { Workspace } from '../domain'
const pageSize = 64
export function Commands({
  workspace,
  draft,
  focus,
}: {
  workspace: Workspace
  focus: string | null
  draft?: string
}) {
  const { l, lang } = useLanguage()
  const update = useApp((s) => s.update)
  const dialog = useDialogState<{ id?: string; text: string }>(draft ? { text: draft + ' ' } : undefined)
  const editor = dialog.value
  const [issue, setIssue] = useState('')
  const checks = useMemo(
    () => checkedCommands(workspace.commands, { declaredAliases: workspace.declaredAliases }),
    [workspace.commands, workspace.declaredAliases],
  )
  const candidate = useMemo(() => {
    if (!editor?.text.trim()) return
    const id = editor.id ?? 'new-command'
    const item = { id, text: editor.text, enabled: true }
    const commands = editor.id
      ? workspace.commands.map((c) => (c.id === id ? item : c))
      : [...workspace.commands, item]
    const next = replaceCommands(workspace, commands)
    const result = checkedCommands(commands, { declaredAliases: next.declaredAliases })
    const issue = result.issues.get(id)
    if (blocksCommandSave(issue)) return { error: issue }
    return { warning: issue, definesAlias: !issue && hasAliasDefinition(item), aliases: result.aliases }
  }, [editor, workspace])
  const imported = useMemo(
    () => new Set(workspace.records.filter(isCommandRecord).map((row) => row.id)),
    [workspace.records],
  )
  const { authored, positions } = useMemo(() => {
    const authored: number[] = []
    const positions = new Map<string, number>()
    workspace.commands.forEach((row, index) => {
      if (!imported.has(row.id)) {
        positions.set(row.id, authored.length)
        authored.push(index)
      }
    })
    return { authored, positions }
  }, [imported, workspace.commands])
  const [requestedPage, setPage] = useState(() =>
    Math.floor(
      Math.max(
        0,
        workspace.commands.findIndex((c) => c.id === focus),
      ) / pageSize,
    ),
  )
  const lastPage = Math.max(0, Math.ceil(workspace.commands.length / pageSize) - 1)
  const page = Math.min(requestedPage, lastPage)
  useLayoutEffect(() => {
    if (!focus) return
    const element = document.getElementById('command-' + focus)
    element?.scrollIntoView({ block: 'center', behavior: 'instant' })
    element?.focus({ preventScroll: true })
  }, [focus])
  function move(id: string, direction: number) {
    const index = positions.get(id)
    if (index === undefined) return
    const from = authored[index]
    const to = authored[index + direction]
    if (to === undefined) return
    setPage(Math.floor(to / pageSize))
    update((old) => {
      const commands = [...old.commands]
      if (commands[from]?.id !== id) return old
      ;[commands[from], commands[to]] = [commands[to], commands[from]]
      return { ...old, commands }
    })
  }
  function save() {
    if (!dialog.open || !editor || !candidate) return
    if (candidate.error) {
      setIssue(candidate.error.reason)
      return
    }
    const id = editor.id ?? crypto.randomUUID()
    update((old) =>
      replaceCommands(
        old,
        editor.id
          ? old.commands.map((c) => (c.id === id ? { ...c, text: editor.text } : c))
          : [...old.commands, { id, text: editor.text, enabled: true }],
      ),
    )
    if (!editor.id) setPage(Math.floor(workspace.commands.length / pageSize))
    dialog.close()
  }
  function begin(text: string, id?: string) {
    setIssue('')
    dialog.show({ text, id })
  }
  return (
    <>
      <div className="advanced-toolbar row-gap">
        <Button onClick={() => begin('')}>
          <Plus size={15} />
          {l('Add command', '添加指令')}
        </Button>
        {lastPage > 0 && (
          <div className="row-gap">
            <Button disabled={!page} onClick={() => setPage(page - 1)}>
              {l('Previous', '上一页')}
            </Button>
            <span className="subtle" aria-live="polite">
              {page + 1} / {lastPage + 1}
            </span>
            <Button disabled={page === lastPage} onClick={() => setPage(page + 1)}>
              {l('Next', '下一页')}
            </Button>
          </div>
        )}
      </div>
      {workspace.commands.length === 0 && (
        <p className="feedback subtle">
          {l(
            'Choose “Add command” to enter a command or define an alias.',
            '点击“添加指令”可输入普通指令或定义指令别名。',
          )}
        </p>
      )}
      {workspace.commands.slice(page * pageSize, (page + 1) * pageSize).map((row) => {
        const problem = row.enabled
          ? checks.issues.get(row.id)
          : disabledCommandIssue(row, checks.aliases)
        const position = positions.get(row.id) ?? -1
        return (
          <div className="custom-command-row" id={`command-${row.id}`} key={row.id} tabIndex={-1}>
            <CheckLabel
              checked={row.enabled}
              label={
                <>
                  <code>{row.text}</code>
                  {problem && <CommandStatus issue={problem} lang={lang} />}
                </>
              }
              onChange={(enabled) =>
                update((old) => ({
                  ...old,
                  commands: old.commands.map((command) =>
                    command.id === row.id ? { ...command, enabled } : command,
                  ),
                }))
              }
            />
            {position >= 0 && (
              <div className="row-gap command-order">
                <IconButton
                  label={l('Move command up', '上移指令')}
                  disabled={position === 0}
                  onClick={() => move(row.id, -1)}
                >
                  <ArrowUp size={15} />
                </IconButton>
                <IconButton
                  label={l('Move command down', '下移指令')}
                  disabled={position === authored.length - 1}
                  onClick={() => move(row.id, 1)}
                >
                  <ArrowDown size={15} />
                </IconButton>
              </div>
            )}
            <Button variant="ghost" onClick={() => begin(row.text, row.id)}>
              {l('Edit', '编辑')}
            </Button>
            <IconButton
              label={l('Remove command', '移除指令')}
              onClick={() =>
                update((old) =>
                  replaceCommands(
                    old,
                    old.commands.filter((command) => command.id !== row.id),
                  ),
                )
              }
            >
              <X size={15} />
            </IconButton>
          </div>
        )
      })}
      <Modal
        title={editor?.id ? l('Edit command', '编辑指令') : l('Add custom command', '添加自定义指令')}
        open={dialog.open}
        contentProps={{
          className: 'command-editor',
          onCloseAutoFocus: dialog.onCloseAutoFocus,
          ref: fitCommandEditor,
          onEscapeKeyDown: protectCommandInput,
          onOpenAutoFocus: (event) => {
            const field = (event.target as HTMLElement).querySelector('textarea')
            if (field) {
              event.preventDefault()
              field.focus({ preventScroll: true })
            }
          },
        }}
        onOpenChange={(open) => {
          if (!open) dialog.close()
        }}
      >
        <div className="command-body" data-menu-boundary>
          <CommandInput
            multiline
            feedback={
              issue ? (
                <p role="alert" className="error-text">
                  {diagnostic(issue, lang)}
                </p>
              ) : candidate?.warning ? (
                <div role="status" className="command-save-notice">
                  <CommandStatus issue={candidate.warning} lang={lang} />
                  <small className="subtle">
                    {l(
                      'You can save this command. It will be skipped when exporting.',
                      '可以保存。导出时会跳过这条指令。',
                    )}
                  </small>
                </div>
              ) : candidate?.definesAlias ? (
                <small className="subtle" role="status">
                  {commandAliasLabel[lang]}
                </small>
              ) : null
            }
            open={dialog.open}
            value={editor?.text ?? ''}
            aliases={candidate?.aliases ?? checks.aliases}
            invalid={!!issue}
            onChange={(text) => {
              setIssue('')
              if (editor && dialog.open) dialog.show({ ...editor, text })
            }}
          />
        </div>
        <DialogActions onDismiss={dialog.close}>
          <Button variant="default" disabled={!editor?.text.trim()} onClick={save}>
            {l('Save command', '保存指令')}
          </Button>
        </DialogActions>
      </Modal>
    </>
  )
}
