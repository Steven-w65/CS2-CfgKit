export const categories = [
  'mouse',
  'crosshair',
  'viewmodel',
  'keys',
  'radar',
  'hud',
  'audio',
  'performance',
  'game',
  'spectator',
  'controller',
  'advanced',
] as const
export type Category = (typeof categories)[number]
export type Localized = { en: string; zh: string }
export type Kind = 'user' | 'bindings' | 'machine' | 'cfg' | 'unknown'
export interface ParameterSection {
  label: Localized
  collapsed?: boolean
  exportGroup?: boolean
  rgb?: string
}
export interface OptionVisual {
  shape?: 'circle' | 'square' | 'dot' | 'quad'
  dynamic?: boolean
  split?: boolean
  shotFeedback?: boolean
  margin?: boolean
  width?: number
}
export interface Parameter {
  name: string
  category: Category
  label: Localized
  description?: Localized
  group?: Localized
  type: 'boolean' | 'number' | 'enum' | 'string' | 'range' | 'color'
  defaultValue?: string
  min?: number
  max?: number
  step?: number
  options?: { value: string; label: Localized; swatch?: string; visual?: OptionVisual }[]
  section?: ParameterSection
  sectionId?: string
  unit?: string
  zeroLabel?: Localized
  inactiveNotice?: Localized
  preview?: string
  suggested?: boolean
  storageKeys?: string[]
  core: boolean
  aliases?: string[]
  order?: number
}
export interface InputFile {
  id: string
  name: string
  text: string
  size: number
  original?: Blob
}
export type RecordStatus =
  | 'converted'
  | 'preserved'
  | 'excluded'
  | 'unsupported'
  | 'deprecated'
  | 'restricted'
  | 'conflict'
  | 'unknown'
  | 'private'
export interface SourceRecord {
  id: string
  fileId: string
  fileName: string
  kind: Kind
  key: string
  value: string
  path: string[]
  line: number
  column: number
  order: number
  status: RecordStatus
  name?: string
  normalized?: string
  rule?: string
  reason?: string
}
export interface ParsedFile extends InputFile {
  kind: Kind
  error?: string
}
export interface Binding {
  key: string
  original: string
  command: string | null
  source: 'default' | 'imported' | 'user'
  sourceFile?: string
  recordId?: string
  note?: string
}
export interface CustomCommand {
  id: string
  text: string
  enabled: boolean
}
export interface BindingHistory {
  past: Record<string, Binding>[]
  future: Record<string, Binding>[]
  /** Physical IDs only, aligned with [...past, current, ...future]. */
  keyOrder?: string[][]
}
export interface Workspace {
  origin: 'defaults' | 'import'
  files: ParsedFile[]
  records: SourceRecord[]
  initial: Record<string, string>
  values: Record<string, string>
  initialBindings: Record<string, Binding>
  bindings: Record<string, Binding>
  commands: CustomCommand[]
  declaredAliases?: string[]
  bindingHistory?: BindingHistory
}
export type Mode = 'full' | 'core' | 'custom'
export type BindingMode = 'merge' | 'changed' | 'overwrite'
export interface ExportOptions {
  mode: Mode
  keys: BindingMode
  selected: string[]
  exclude: string[]
  includeDefaults: boolean
  includeDefaultBindings?: boolean
  overwriteConfirmed: boolean
  echo: boolean
  writeConfig: boolean
  filename: string
}
