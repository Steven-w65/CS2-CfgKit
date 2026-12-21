# Conversion rules

CfgKit parses configurations locally into an ordered list of source records. Each record retains its file, KeyValues path, original spelling, source location and conversion status. Imported settings and bindings start from the values in the supplied files. The editor shows local presets as a reference. Imported workspaces have independent, opt-in controls for missing parameters and missing key bindings. [Configuration sources](CONFIG-SOURCES.md)

## Import precedence

| Order | Source                    |
| ----- | ------------------------- |
| 1     | Machine ConVars           |
| 2     | User ConVars and bindings |
| 3     | Executable CFG            |

Later convertible settings take precedence. Within one level, files are sorted by file name and entries follow their source order. File name comparison is case-insensitive, with exact spelling and then file content breaking ties. The report retains identical duplicates and conflicting entries. Choosing an earlier value changes the active workspace and preserves both the initial snapshot and the original source records. Reports derive the winning entry from the active snapshot. Binding selections and workspace resets participate in the same undo history as key edits.

An `exec` or `execifexists` reference can expand a uniquely matched CFG that was selected in the same import. CfgKit matches file names case-insensitively and accepts references with or without `.cfg`. The matching file's records are read at the reference position. Missing, ambiguous, cyclic and path-based references appear in the report. The parser reads the supplied text and reports external KeyValues directives as unsupported.

An import accepts up to 16 files, 1 MiB per file, 32 levels of nesting, 16,384 characters per token, 20,000 records per file and 40,000 expanded records per workspace. Duplicate copies, malformed files and exceeded limits appear with the affected file. Other valid files remain available.

## Parameter and command handling

- The editor uses local category definitions with CS2OpenDev-Docs metadata. Import preserves numeric precision. Integer types require integral values and integral increment steps. Boolean ConVars accept `true` and `false` as well as their numeric forms.
- VCFG conversion requires a known mapping, including the exact suffix for versioned fields such as `fps_max_ui$2`. The [VCFG import rules](../src/data/import-rules.json) identify older crosshair fields with no direct mapping. Their records retain the original spelling, value, units and source location. They do not create settings or affect CFG commands with the same names. Other unmapped fields and analog bindings remain visible in the report.
- Registered settings are grouped in the generated CFG. Viewmodel presets precede offset overrides. When a CFG contains retained console commands, recognized assignments and those commands follow the recorded source sequence. Edited settings replace the final assignment in that sequence. Alias definitions appear before the final bindings.
- Enabled ordinary CFG commands, aliases and bindings follow export scope and exclusions, including names missing from the catalog. Game flags are displayed for reference. Command text must parse. Typed assignments, `toggle` and `incrementvar` validate the applicable values and ranges.
- Cyclic aliases and calls to removed, disabled or excluded local aliases are omitted. Explicit exclusions apply to direct assignments, alias bodies, variable operations and bindings. The report shows direct overrides. Preview follows the final emitted assignment.
- `exec` references require an explicitly imported dependency. Configure key changes in the binding editor. Standalone resets and file-writing directives such as `unbindall` and `host_writeconfig` are protected by separate export controls. See the [local protections](../src/data/console-policy.json).
- Private data is redacted from reports. Original backups preserve the imported `.vcfg` and `.cfg` file bytes during the active session.

## Binding export

- Merge applies explicit binds and unbinds. Keys with custom commands remain editable. Unmapped physical keys stay in the source report.
- Changes only compares the current key set against the initial snapshot and emits explicit changes. Unrecorded keys are left alone by default. Only Merge offers the separate option to fill missing bindings from local presets. An explicit unbind or a key whose private binding was redacted cannot be filled this way. Standalone binding changes must go through the key editor.
- Overwrite requires confirmation, the complete digital default profile as a starting point, and all essential actions. If those conditions fail, export falls back to merge and records the reason.

The command count, preview, clipboard and CFG download use the same serializer. Tests cover text conversion and pinned data. Engine execution requires verification in the CS2 client.
