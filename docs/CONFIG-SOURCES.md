# Configuration sources

## Console catalog

The only upstream console catalog is **CS2OpenDev-Docs**, pinned at `1b4b5da975d0ce9d749502bc6ab55263a7672484`. Its current Windows x86-64 snapshot describes Steam Build **27045800**, dated **2026-11-30**, with 4,053 ConVars and 1,141 commands. The snapshot retains the producer's schema and tool versions, producer commit, input commit, file hashes, original names, typed bounds, flags and help text. [ConVars](https://github.com/CS2OpenDev/CS2OpenDev-Docs/blob/1b4b5da975d0ce9d749502bc6ab55263a7672484/docs/generated/data/convars.json), [commands](https://github.com/CS2OpenDev/CS2OpenDev-Docs/blob/1b4b5da975d0ce9d749502bc6ab55263a7672484/docs/generated/data/commands.json), [metadata](https://github.com/CS2OpenDev/CS2OpenDev-Docs/blob/1b4b5da975d0ce9d749502bc6ab55263a7672484/docs/generated/data/meta.json), [format notes](https://github.com/CS2OpenDev/CS2OpenDev-Docs/blob/1b4b5da975d0ce9d749502bc6ab55263a7672484/docs/generated/data/README.md).

The generator reads the actual object wrappers. ConVars live under `convars[]`, commands under `commands[]`, and both files carry a flags legend. Defaults are strings and retain decimal spelling. Bounds are numeric or null. Metadata supplies the build identity and row counts. A malformed download, inconsistent count, duplicate folded name, or changed license stops synchronization.

## Editor presets and conversion

- The [snapshot](../public/data/console-snapshot.json) holds the three original JSON documents and their pinned source. Settings and the editor use small generated files. Opening the console database or requesting binding suggestions loads the full local catalog on demand. Each database row corresponds to one upstream entry. Local presets can add translated labels and descriptions to matching rows. Binding suggestions can also use active local settings and actions absent from the catalog.
- [Category JSON files](../src/data/categories) define bilingual labels, sections, presets, VCFG names, key bindings and optional control overrides. The [registry](../src/data/parameterRegistry.ts) uses an explicit local type, default or bound when provided and fills omitted fields from the matching ConVar. A saved or imported workspace value takes precedence. See [Editing parameters](PARAMETER-CONFIG.md).
- The database distinguishes an engine default, the editor preset and the current value. The `fps_max` preset is `400` while the catalog default is `120.000000`. The `rate` preset is `786432` with bounds of `98304` and `1000000`. The local presets, key defaults and mappings such as `fps_max_ui$2` retain their historical CS2 1.42.0.1 reference (revision `66514f5591c6e285d1167e3da7884447873e5d11`). No second catalog is downloaded or compared. Physical key positions follow [SDL 3.2.26 scancodes](https://github.com/libsdl-org/SDL/blob/release-3.2.26/include/SDL3/SDL_scancode.h).
- Flags are reference information. Users can enter commands absent from the catalog. General safeguards for private data, file operations, binding resets and alias conflicts are described in the [conversion rules](CONVERSION-RULES.md).

## Update and review

```sh
pnpm data:check-upstream
pnpm data:sync
pnpm data:verify
pnpm data:verify-remote
```

1. The scheduled or manually started [upstream data workflow](../.github/workflows/console-data.yml) resolves the upstream branch to an immutable commit, then compares the proposed data with the current approved snapshot. Its artifact includes the Build ID and commit identity plus additions, removals and changes to defaults, types, ranges and flags. An updated upstream also includes a proposed lock and candidate snapshot.
2. Review the artifact, license, effective defaults and changes to fields used by the editor. Apply the reviewed pin to [the lock](../data/console.lock.json), run `pnpm data:sync`, and review the resulting generated files alongside any separately authored rule changes. A license change also requires a freshly reviewed license hash.
3. CI verifies the approved lock, derived index, lint, typecheck, Vitest, build and Playwright. Submit pin or rule updates through a reviewed PR. Use GitHub branch protection with required PR reviews and the CI check to enforce approval at the repository level. Pages builds are manual, restricted to `main`, and revalidate the pinned remote bytes before publishing.

Local `pnpm build` validates the reviewed snapshot and recreates the derived index before compiling. If a reviewed input is absent, the build can fetch the exact locked commit. Production serves only bundled assets and the downloadable local snapshot. Upstream synchronization writes the snapshot, index and license notice, while author-owned registry and policy files remain managed separately.

## License and redistribution

CS2OpenDev-Docs publishes its repository under MIT, as does the SchemaTracker project that generates the metadata. CfgKit retains the exact pinned copyright and license notice with its copy of the JSON metadata. Valve retains rights in its game content and trademarks. [CS2OpenDev-Docs license](https://github.com/CS2OpenDev/CS2OpenDev-Docs/blob/1b4b5da975d0ce9d749502bc6ab55263a7672484/LICENSE), [SchemaTracker license](https://github.com/CS2OpenDev/CS2OpenDev-SchemaTracker/blob/cb7607a20724b625f258399d49aa98f2e7ecde27/LICENSE), [bundled notice](../public/licenses/cs2opendev.txt).

## Reference implementations reviewed

- [Maermin's single-page generator](https://github.com/Maermin/cs2-autoexec-generator/blob/main/index.html) uses format heuristics and separates recognized, extra, and deprecated entries. MIT.
- [SpiRaL's offline desktop profile manager](https://github.com/SpiRaL-network/cs2autoexec/blob/main/studio/profile.js) tracks source rows and slots, classifies portability by command flags, and separates video and hardware. MIT.
- [Valenzuela Agustin's native converter](https://github.com/ValenzuelaAgustin/CS2-autoexec-creator/blob/main/libs/autoexec_creator/autoexec_creator.c) uses curated command groups. Its README documents unsupported versioned audio entries. The repository publishes no license metadata, so its code and assets were not reused.

CfgKit independently implements parsing, data selection and rendering. No reference implementation code, game art, or executable is shipped.

## Binding command lookup

The binding editor and database share the cached snapshot and [search rows](../src/data/consoleRows.ts). Selecting a suggestion inserts a name. Free input remains available if the snapshot fails to load. See the [binding workflow](KEYBINDING-WORKSPACE.md).
