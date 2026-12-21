import type { Language } from './language'

const zh: Record<string, string> = {
  'Alias dependency cycle or unresolved definition.': '指令别名存在循环引用，或依赖的定义无法解析。',
  'This expression writes a setting excluded from export.': '此表达式包含已排除的参数，本次不导出。',
  'File exceeds the 1 MiB size limit.': '文件超过 1 MiB。',
  'File is empty.': '文件为空。',
  'This file type is not supported.': '此文件类型不受支持。',
  'Duplicate file. The first copy was used.': '存在重复文件，已使用第一份。',
  'File has no configuration records.': '文件中没有配置记录。',
  'Provide one matching local CFG file to resolve this exec reference.':
    '请同时导入一份匹配的本地 CFG 文件以解析此引用。',
  'This exec reference forms a cycle or exceeds the dependency depth limit.':
    'exec 引用形成循环或超过依赖深度限制。',
  'The explicitly supplied dependency was read at this position.': '已在此位置读取显式导入的依赖文件。',
  'A binding must use one line without control characters.': '绑定必须使用不含控制字符的单行指令。',
  'Invalid binding syntax.': '绑定格式无效。',
  'Unrecognized physical key code.': '无法识别此实体按键编码。',
  'Account, device or authentication data was hidden.': '已隐藏账号、设备或认证数据。',
  'Internal machine state is not portable.': '机器内部状态不支持移植。',
  'Analog input is outside the digital key map.': '模拟输入没有对应的数字键位映射。',
  'This KeyValues section has no conversion rule.': '此 KeyValues 分组没有对应的转换规则。',
  'Expected one valid value within the supported range.': '需要一个处于支持范围内的有效值。',
  'No mapping exists for this versioned setting.': '此版本化设置没有对应的映射。',
  'Unrecognized setting.': '无法识别此设置。',
  'Duplicate value retained for provenance.': '已保留重复值以供追溯。',
  'Use the key editor to include binding changes in the selected strategy.':
    '请在键位编辑器中将绑定修改纳入所选策略。',
  'This command depends on an unavailable alias.': '此指令依赖的指令别名不可用。',
  'Omitted by the current export selection.': '当前导出范围未包含此项。',
  'Removed from the workspace.': '已从工作区移除。',
  'Current workspace value is outside the supported range or format.':
    '工作区当前数值超出支持范围或格式不符。',
  'Overwrite requires a complete selected key set and confirmation. This export merges bindings.':
    '完全覆盖需要完整键位集及确认，本次将合并键位。',
  'This legacy field has no direct VCFG conversion.': '此旧版字段没有直接对应的 VCFG 转换规则。',
  'No VCFG mapping exists for this console variable.': '此控制台变量没有对应的 VCFG 转换规则。',
  'Specify a target setting.': '请指定目标设置。',
  'Invalid toggle values.': '切换数值无效。',
  'Invalid increment range or step.': '增量范围或步长无效。',
  'Invalid command name.': '指令名称无效。',
  'An exec reference requires an explicitly imported local CFG dependency.':
    'exec 引用需要显式导入对应的本地 CFG 文件。',
  'This directive is excluded from portable commands.': '此指令已从可移植输出中排除。',
  'Alias requires a valid name and a quoted body.':
    '请为指令别名填写有效名称，并用双引号括起要执行的指令。',
  'Nested key changes must be configured in the key editor.': '请在键位编辑器中配置嵌套键位修改。',
  'Use the canonical setting name in a custom command.': '请在自定义指令中使用规范设置名称。',
  'Command nesting exceeds the depth limit.': '指令嵌套超过深度限制。',
  'Command exceeds the length limit.': '指令超过长度限制。',
  'Enter a command.': '请输入指令。',
  'Invalid command.': '指令无效。',
  'Unterminated block comment': '块注释未闭合',
  'Unterminated quote': '引号未闭合',
  'Unexpected control character': '发现不受支持的控制字符',
  'Token exceeds the length limit': '令牌超过长度限制',
  'Expected a KeyValues key': '需要 KeyValues 键名',
  'External KeyValues directives are unsupported': '不支持外部 KeyValues 指令',
  'Nesting exceeds the depth limit': '嵌套超过深度限制',
  'Too many records': '记录数量超过限制',
  'Expected a KeyValues value': '需要 KeyValues 键值',
  'Unclosed KeyValues block': 'KeyValues 块未闭合',
  'Too many commands': '指令数量超过限制',
}
export function diagnostic(message: string, lang: Language) {
  if (lang === 'en') return message
  const override = /^Custom command overrides (.+)\.$/.exec(message)
  if (override) return '自定义指令覆盖了 ' + override[1] + '。'
  const location = /^(.*?) at line (\d+), column (\d+)\.$/.exec(message)
  if (location)
    return `${zh[location[1]] ?? location[1]}（第 ${location[2]} 行，第 ${location[3]} 列）。`
  const conflict = /^Using the value from (.*), line (\d+)\.$/.exec(message)
  if (conflict) return `当前使用 ${conflict[1]} 第 ${conflict[2]} 行的值。`
  return zh[message] ?? message
}
