import { createHash, randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { categoryConfig, readRegistry } from '../src/data/parameterRegistry.ts'
// Run the same binding and input checks as the application before generating indexes.
import '../src/data/bindingActions.ts'
import '../src/data/digitalDefaults.ts'
import type { ConsoleDocuments, ConsoleIndex, ConsoleSnapshot } from '../src/data/consoleTypes.ts'
import { compactIndex, compareConsoleData, parseConsoleData } from './console-data-model.ts'

const repository = 'CS2OpenDev/CS2OpenDev-Docs'
const root = fileURLToPath(new URL('../', import.meta.url))
const lockPath = resolve(root, 'data/console.lock.json')
const snapshotPath = resolve(root, 'public/data/console-snapshot.json')
const metadataPath = resolve(root, 'src/data/generated/console-meta.json')
const curatedPath = resolve(root, 'src/data/generated/console-curated.json')
const indexPath = resolve(root, 'src/data/generated/console-index.json')
const noticePath = resolve(root, 'public/licenses/cs2opendev.txt')
const candidateRoot = resolve(root, 'test-results/console-data-candidate')
const names = new Set(
  Object.values(categoryConfig).flatMap((file) =>
    Array.isArray(file?.parameters) ? file.parameters.map((p) => String(p?.name)) : [],
  ),
)
const isCommit = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const isHash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const sha256 = (input: string | Uint8Array) => createHash('sha256').update(input).digest('hex')
const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

interface Lock {
  commit: string
  licenseSha256: string
  contentSha256: string
}

function content({ convars, commands, meta }: ConsoleDocuments) {
  return sha256(JSON.stringify({ convars, commands, meta }))
}

async function readLock(): Promise<Lock> {
  const lock = JSON.parse(await readFile(lockPath, 'utf8')) as Lock
  if (!lock || !isCommit(lock.commit) || !isHash(lock.licenseSha256) || !isHash(lock.contentSha256)) {
    throw new Error('The console lock requires an immutable commit and reviewed SHA-256 checksums.')
  }
  return lock
}

async function atomicWrite(path: string, value: string) {
  await mkdir(dirname(path), { recursive: true })
  const temporary = path + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temporary, value, { encoding: 'utf8', flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function fetchText(url: string, headers: HeadersInit = {}) {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(60000),
        redirect: 'error',
      })
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), sha256: sha256(bytes) }
    } catch (error) {
      lastError = error
    }
  }
  throw new Error(`Could not download ${url}`, { cause: lastError })
}

const rawUrl = (repository: string, commit: string, path: string) =>
  `https://raw.githubusercontent.com/${repository}/${commit}/${path}`

async function readRemote(lock: Pick<Lock, 'commit'>, licenseHash: string) {
  const [convars, commands, meta, license] = await Promise.all([
    ...['convars.json', 'commands.json', 'meta.json'].map((name) =>
      fetchText(rawUrl(repository, lock.commit, `docs/generated/data/${name}`)),
    ),
    fetchText(rawUrl(repository, lock.commit, 'LICENSE')),
  ])
  if (license.sha256 !== licenseHash) {
    throw new Error(
      `CS2OpenDev LICENSE changed at ${lock.commit}. Review the new license before storing the data. SHA-256 ${license.sha256}.`,
    )
  }
  const data = parseConsoleData({
    convars: JSON.parse(convars.text),
    commands: JSON.parse(commands.text),
    meta: JSON.parse(meta.text),
  })
  const snapshot: ConsoleSnapshot = {
    format: 2,
    source: {
      repository: repository,
      commit: lock.commit,
      license: 'MIT',
      sha256: {
        convars: convars.sha256,
        commands: commands.sha256,
        meta: meta.sha256,
        license: license.sha256,
      },
    },
    ...data,
  }
  return { snapshot, notice: license.text }
}

function verifyApproved(snapshot: ConsoleSnapshot, lock: Lock) {
  const { source } = snapshot
  parseConsoleData(snapshot)
  if (
    snapshot.format !== 2 ||
    source?.repository !== repository ||
    source.commit !== lock.commit ||
    source.license !== 'MIT' ||
    source.sha256.license !== lock.licenseSha256 ||
    content(snapshot) !== lock.contentSha256
  ) {
    throw new Error('The console snapshot does not match the reviewed input lock. Run pnpm data:sync.')
  }
}

async function readApproved(lock: Lock): Promise<ConsoleSnapshot> {
  const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8')) as ConsoleSnapshot
  verifyApproved(snapshot, lock)
  const notice = await readFile(noticePath)
  if (sha256(notice) !== lock.licenseSha256)
    throw new Error('The distributed license does not match the reviewed notice.')
  return snapshot
}

function generatedFiles(snapshot: ConsoleSnapshot) {
  const index: ConsoleIndex = compactIndex(snapshot, names)
  const { build, curated, symbols } = index
  readRegistry(categoryConfig, curated)
  return new Map([
    [indexPath, json({ symbols })],
    [curatedPath, json(curated)],
    [
      metadataPath,
      json({
        build,
        convars: snapshot.meta.counts.convars,
        commands: snapshot.meta.counts.commands,
        schema: snapshot.meta.schema_version,
      }),
    ],
  ])
}
async function writeIndexes(snapshot: ConsoleSnapshot) {
  for (const [file, text] of generatedFiles(snapshot)) await atomicWrite(file, text)
}

async function synchronize(lock: Lock) {
  const { snapshot, notice } = await readRemote(lock, lock.licenseSha256)
  verifyApproved(snapshot, lock)
  await atomicWrite(noticePath, notice)
  await atomicWrite(snapshotPath, json(snapshot))
  await writeIndexes(snapshot)
  return snapshot
}

async function latestCommit(repository: string, branch: string): Promise<string> {
  const headers: Record<string, string> = { accept: 'application/vnd.github+json' }
  const token = process.env.GITHUB_TOKEN
  if (token) headers.authorization = 'Bearer ' + token
  const response = await fetchText(
    `https://api.github.com/repos/${repository}/commits/${branch}`,
    headers,
  )
  const { sha } = JSON.parse(response.text) as { sha: string }
  if (!isCommit(sha)) throw new Error(`GitHub did not return a commit for ${repository}.`)
  return sha
}

async function checkUpstream(lock: Lock) {
  const approved = await readApproved(lock)
  const commit = await latestCommit(repository, 'main')
  const changed = commit !== lock.commit
  const candidate = changed ? (await readRemote({ commit }, lock.licenseSha256)).snapshot : approved
  const changes = compareConsoleData(approved, candidate)
  const count = (kind: 'convar' | 'command', change: 'added' | 'removed' | 'modified') =>
    changes.filter((entry) => entry.kind === kind && entry.change === change).length
  const summary = [
    '# CS2 console data review',
    '',
    `Approved Steam Build: ${approved.meta.build_id}`,
    `Candidate Steam Build: ${candidate.meta.build_id}`,
    `CS2OpenDev commit: ${commit}`,
    '',
    '| Entry | Added | Removed | Modified |',
    '| --- | ---: | ---: | ---: |',
    ...(['convar', 'command'] as const).map(
      (kind) =>
        `| ${kind} | ${count(kind, 'added')} | ${count(kind, 'removed')} | ${count(kind, 'modified')} |`,
    ),
    '',
    changed
      ? 'Review the candidate and proposed lock before updating the approved snapshot.'
      : 'The source commit already matches the approved snapshot.',
    '',
  ].join('\n')
  const proposedLock: Lock = {
    commit,
    licenseSha256: lock.licenseSha256,
    contentSha256: content(candidate),
  }

  await atomicWrite(resolve(candidateRoot, 'review.md'), summary)
  await atomicWrite(
    resolve(candidateRoot, 'changes.json'),
    json({
      approved: {
        buildId: approved.meta.build_id,
        source: approved.source,
      },
      candidate: {
        buildId: candidate.meta.build_id,
        source: candidate.source,
      },
      changes,
    }),
  )
  if (changed) {
    await atomicWrite(resolve(candidateRoot, 'proposed-lock.json'), json(proposedLock))
    await atomicWrite(resolve(candidateRoot, 'candidate.json'), json(candidate))
  } else {
    await rm(resolve(candidateRoot, 'proposed-lock.json'), { force: true })
    await rm(resolve(candidateRoot, 'candidate.json'), { force: true })
  }
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary)
  console.log(summary)
}

async function main() {
  const mode = process.argv[2] ?? 'prepare'
  const lock = await readLock()
  let snapshot: ConsoleSnapshot
  switch (mode) {
    case 'sync':
      snapshot = await synchronize(lock)
      break
    case 'candidate':
      await checkUpstream(lock)
      return
    case 'prepare':
      snapshot = await readApproved(lock).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return synchronize(lock)
        throw error
      })
      await writeIndexes(snapshot)
      break
    case 'verify':
    case 'verify-remote':
      snapshot = await readApproved(lock)
      for (const [file, text] of generatedFiles(snapshot))
        if ((await readFile(file, 'utf8')) !== text) {
          throw new Error('The committed console index is stale. Run pnpm data:prepare.')
        }
      if (mode === 'verify-remote') {
        const downloaded = await readRemote(lock, lock.licenseSha256)
        verifyApproved(downloaded.snapshot, lock)
        if (json(downloaded.snapshot) !== json(snapshot)) {
          throw new Error('The committed console snapshot differs from the pinned upstream inputs.')
        }
      }
      break
    default:
      throw new Error(
        `Unknown operation: ${mode}. Use prepare, sync, verify, verify-remote or candidate.`,
      )
  }
  console.log(
    `Console data ${mode}: Steam Build ${snapshot.meta.build_id}, ${snapshot.meta.counts.convars} ConVars, ${snapshot.meta.counts.commands} commands.`,
  )
}

await main()
