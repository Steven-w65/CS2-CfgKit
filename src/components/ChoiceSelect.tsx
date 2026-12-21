import { useState, type ComponentProps } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Select } from 'radix-ui'
import { Pressable, PressPart } from './Pressable'
import { useMenuAnchor } from './menuPlacement'
import { useMenuExit } from './useMenuExit'

type Choice<Value extends string> = { value: Value; label: string; disabled?: boolean; swatch?: string }
type TriggerProps = Pick<
  ComponentProps<typeof Select.Trigger>,
  'id' | 'aria-label' | 'aria-labelledby' | 'className' | 'disabled'
>

export function ChoiceSelect<Value extends string>({
  value,
  options,
  onChange,
  fitMenu,
  className,
  ...triggerProps
}: TriggerProps & {
  value: Value
  options: readonly Choice<Value>[]
  onChange: (value: Value) => void
  fitMenu?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { anchor, position } = useMenuAnchor(open, () => setOpen(false))
  const [keyboard, setKeyboard] = useState(false)
  const { attach, changeMenu } = useMenuExit()
  const selected = options.find((option) => option.value === value)

  function changeOpen(open: boolean) {
    changeMenu(open)
    setOpen(open)
  }

  return (
    <Select.Root
      value={`choice:${value}`}
      disabled={triggerProps.disabled}
      open={open}
      onOpenChange={changeOpen}
      onValueChange={(next) => {
        const option = options.find((item) => `choice:${item.value}` === next)
        if (option) onChange(option.value)
      }}
    >
      <Pressable asChild feedback="subtle" split>
        <Select.Trigger
          ref={anchor}
          {...triggerProps}
          className={['choice-select', className].filter(Boolean).join(' ')}
          title={selected?.label}
          onPointerDown={() => setKeyboard(false)}
          onKeyDown={() => setKeyboard(true)}
        >
          <PressPart>
            <Select.Value />
          </PressPart>
          <PressPart>
            <Select.Icon asChild>
              <ChevronDown className="choice-chevron motion-rotate" size={14} aria-hidden="true" />
            </Select.Icon>
          </PressPart>
        </Select.Trigger>
      </Pressable>
      <Select.Portal>
        <Select.Content
          ref={attach}
          className="menu-surface choice-menu"
          data-fit={fitMenu || undefined}
          data-keyboard={keyboard || undefined}
          onKeyDown={() => setKeyboard(true)}
          onPointerMove={() => setKeyboard(false)}
          position="popper"
          side="bottom"
          align="end"
          {...position}
        >
          <Select.Viewport className="choice-viewport">
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={`choice:${option.value}`}
                disabled={option.disabled}
                aria-selected={option.value === value}
                textValue={option.label}
                className="menu-row choice-option"
              >
                <Select.ItemText>
                  {option.swatch && (
                    <span
                      className="choice-swatch"
                      style={{ backgroundColor: option.swatch }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="choice-label">{option.label}</span>
                </Select.ItemText>
                <span className="choice-indicator" aria-hidden="true">
                  <Select.ItemIndicator>
                    <Check size={14} data-choice-check />
                  </Select.ItemIndicator>
                </span>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
