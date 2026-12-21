export interface ConsoleCommand {
  name: string
  flags: string[]
  help: string
  prefix: string
  has_completion_callback: boolean
}

export interface ConsoleConVar extends Omit<ConsoleCommand, 'has_completion_callback'> {
  default: string
  value_type: string
  min: number | null
  max: number | null
}

export interface FlagLegend {
  name: string
  description: string
  command_count: number
  convar_count: number
}

export interface ConsoleMeta {
  build_id: string
  platform: string
  schema_version: string
  steam_date: string
  steam_manifest_utc: string
  tool_commit: string
  tool_version: string
  counts: { convars: number; commands: number }
}

export interface ConsoleDocuments {
  convars: { convars: ConsoleConVar[]; flags: FlagLegend[] }
  commands: { commands: ConsoleCommand[]; flags: FlagLegend[] }
  meta: ConsoleMeta
}

export interface ConsoleSnapshot extends ConsoleDocuments {
  format: 2
  source: { repository: string; commit: string; license: 'MIT'; sha256: Record<string, string> }
}

export interface ConsoleIndex {
  build: {
    buildId: string
    platform: string
    steamDate: string
    commit: string
  }
  symbols: string
  curated: Record<string, ConsoleConVar>
}
