import { useId, useState } from 'react'
import { SelectionRail } from '../../components/SelectionRail'
import { ChoiceSelect } from '../../components/ChoiceSelect'
import { Pressable } from '../../components/Pressable'

import { previewFields } from '../../data/catalog'
import type { Category } from '../../domain'
import { boundedValue, crosshairGeometry, enabled } from './previewGeometry'
import type { Simulation, Values } from './previewGeometry'
import { PreviewPanel } from './PreviewPanel'

interface VisualProps {
  category: Category
  values: Values
  lang: 'en' | 'zh'
  onChange: (name: string, value: string) => void
}

type PreviewProps = Omit<VisualProps, 'category'>
type Scene = 'corridor' | 'dark' | 'light'
type Segment = { x1: number; y1: number; x2: number; y2: number; opacity: number }
const scenes = [
  { id: 'corridor', en: 'Corridor', zh: '走廊' },
  { id: 'dark', en: 'Dark', zh: '深色' },
  { id: 'light', en: 'Light', zh: '浅色' },
] as const
const simulations = [
  { id: 'static', en: 'Still', zh: '静止' },
  { id: 'spread', en: 'Movement', zh: '移动' },
  { id: 'recoil', en: 'Recoil', zh: '后坐力' },
] as const

function CrosshairScene() {
  const id = useId()
  return (
    <svg
      className="visual-corridor"
      viewBox="0 0 640 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x2="0" y2="1">
          <stop stopColor="#789ab0" />
          <stop offset="1" stopColor="#d1d9d6" />
        </linearGradient>
        <linearGradient id={`${id}-stone`} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#493f35" />
          <stop offset="1" stopColor="#96897a" />
        </linearGradient>
        <linearGradient id={`${id}-sun`} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#95816c" />
          <stop offset="1" stopColor="#e0c8a4" />
        </linearGradient>
        <linearGradient id={`${id}-ground`} x2="0" y2="1">
          <stop stopColor="#c6b8a5" />
          <stop offset="1" stopColor="#988b78" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id}-sky)`} d="M0 0h640v360H0z" />
      <path fill={`url(#${id}-ground)`} d="M0 125h640v235H0z" />
      <path fill="#6e7873" d="M242 138v-20h27v-19h37v24h29V93h29v24h30v-14h37v124H242z" />
      <path fill="#877565" d="M277 138h101v95H277z" />
      <path fill="#c2ab91" d="M286 141h80v90h-80z" />
      <path fill="#574c3d" d="M315 231v-48a18 18 0 0 1 36 0v48z" />
      <path fill="#847967" d="M328 231v-44a11 11 0 0 1 22 0v44z" />
      <path fill={`url(#${id}-stone)`} d="M0 0h164l119 105v119L0 348z" />
      <path fill="#a4937b" fillOpacity=".58" d="M0 18l249 101v112L0 328z" />
      <path fill={`url(#${id}-sun)`} d="M640 0H493L372 92v142l268 126z" />
      <path fill="#bfa483" d="M640 59l-218 67v126l218 101z" />
      <path fill="#9b846a" d="M473 153l60-17v56l-60 7zM82 133l56 12v62l-56 5z" />
      <path fill="#554d41" d="M480 158l45-13v42l-45 6zM90 142l39 8v50l-39 4z" />
      <path fill="#b3a48d" d="M281 225h91l193 135H96z" />
      <path fill="#776751" opacity=".3" d="M0 328l280-103h24L174 360H0zM372 226l193 134h75L414 246z" />
      <path
        fill="#8f8170"
        fillOpacity=".32"
        d="M640 76l-208 71v16l208-59zm0 55l-208 59v13l208-43zm-640-4l231 48v15L0 153zm0 62l231 20v12L0 217z"
      />
      <path
        d="M292 232 80 360m291-128 212 128m-245-128 15 128M161 322h368M216 287h248m-191-28h137"
        fill="none"
        stroke="#988972"
      />
      <path fill="#645745" d="m59 277 70-20 26 10v55l-71 28-25-12z" />
      <path fill="#a38a6b" d="m59 277 70-20 26 10-70 25z" />
      <path fill="#887155" d="m85 292 70-25v55l-71 28z" />
      <path fill="#9b8062" d="m467 258 24-8 61 24-26 9zm0 0 59 25v57l-59-32z" />
      <path fill="#74614d" d="m526 283 26-9v53l-26 13z" />
    </svg>
  )
}

function CrosshairMark({
  values,
  mode,
  lang,
  referenceHeight,
}: {
  values: Values
  mode: Simulation
  lang: VisualProps['lang']
  referenceHeight: number
}) {
  const geometry = crosshairGeometry(values, mode)
  const { color, alpha, outlineColor, outlineAlpha, hideTop, shape, thickness, gap, length } = geometry
  const bars: Segment[] = []
  const directions = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  const visualLength = Math.min(length, 115)
  const visualGap = Math.max(-40, Math.min(gap, 131))
  const circle = shape === 'circle'
  const square = shape === 'square'
  const quad = shape === 'quad'
  const outlineWidth = geometry.outlineWidth
  const margin = geometry.margin ? geometry.splitRatio * 4 : 0
  if (!circle && !square && shape !== 'dot' && visualLength > 0) {
    for (const [x, y] of directions) {
      if (hideTop && y === -1) continue
      const segment = (start: number, span: number, opacity: number) => ({
        x1: x * start,
        y1: y * start,
        x2: x * (start + span),
        y2: y * (start + span),
        opacity,
      })
      if (quad) {
        const start = visualGap + margin
        const end = start + visualLength * 0.7
        const elbow = visualLength * 0.45
        bars.push({
          x1: x * start,
          y1: y * start,
          x2: x * end + y * elbow,
          y2: y * end + x * elbow,
          opacity: 1,
        })
        bars.push({
          x1: x * start,
          y1: y * start,
          x2: x * end - y * elbow,
          y2: y * end - x * elbow,
          opacity: 1,
        })
      } else if (geometry.split) {
        const innerLength = visualLength * (1 - geometry.splitRatio)
        if (innerLength > 0) bars.push(segment(visualGap, innerLength, geometry.innerAlpha))
        if (geometry.splitRatio > 0)
          bars.push(
            segment(
              visualGap + innerLength + Math.min(geometry.splitDistance, 40),
              visualLength * geometry.splitRatio,
              geometry.outerAlpha,
            ),
          )
      } else {
        bars.push(segment(visualGap, visualLength, 1))
      }
    }
  }
  const size = Math.max(0, Math.min(visualGap + visualLength, 145))
  const draw = (stroke: string, opacity: number, width: number) => (
    <g stroke={stroke} strokeWidth={width} opacity={opacity} fill="none">
      {bars.map(({ x1, y1, x2, y2, opacity }, index) => (
        <line key={index} {...{ x1, y1, x2, y2, opacity }} />
      ))}
      {circle && size > 0 && <circle r={size} />}
      {square && size > 0 && <rect x={-size} y={-size} width={size * 2} height={size * 2} />}
      {geometry.dot && <path d="M 0 0 h .01" strokeLinecap="round" />}
    </g>
  )
  return (
    <svg
      className="visual-crosshair-mark"
      viewBox="-320 -180 640 360"
      role="img"
      aria-label={lang === 'en' ? 'Crosshair illustration' : '准星示意图'}
    >
      <g
        transform={`scale(${1080 / referenceHeight}) translate(${geometry.offsetX} ${geometry.offsetY})`}
      >
        {outlineWidth > 0 && draw(outlineColor, outlineAlpha * alpha, thickness + outlineWidth)}
        {draw(color, alpha, thickness)}
      </g>
    </svg>
  )
}

function CrosshairPreview({ values, lang }: PreviewProps) {
  const [scene, setScene] = useState<Scene>('corridor')
  const [mode, setMode] = useState<Simulation>('static')
  const [referenceHeight, setReferenceHeight] = useState(1080)
  return (
    <PreviewPanel
      title={lang === 'en' ? 'Crosshair preview' : '准星预览'}
      description={lang === 'en' ? 'Illustrative simulation' : '示意模拟'}
      layout="crosshair"
      lang={lang}
      controls={
        <div
          className="visual-switch motion-segmented"
          role="group"
          aria-label={lang === 'en' ? 'Crosshair simulation' : '准星模拟'}
        >
          <SelectionRail value={mode} />
          {simulations.map((item) => (
            <Pressable
              feedback="subtle"
              key={item.id}
              type="button"
              aria-pressed={mode === item.id}
              onClick={() => setMode(item.id)}
            >
              {item[lang]}
            </Pressable>
          ))}
        </div>
      }
      options={
        <>
          <label>
            {lang === 'en' ? 'Background' : '背景'}
            <ChoiceSelect
              aria-label={lang === 'en' ? 'Background' : '背景'}
              value={scene}
              onChange={setScene}
              options={scenes.map((item) => ({ value: item.id, label: item[lang] }))}
            />
          </label>
          <label>
            {lang === 'en' ? 'Preview resolution' : '预览分辨率'}
            <ChoiceSelect
              aria-label={lang === 'en' ? 'Preview resolution' : '预览分辨率'}
              value={String(referenceHeight)}
              onChange={(height) => setReferenceHeight(Number(height))}
              options={[720, 1080, 1440, 2160].map((height) => ({
                value: String(height),
                label: `${height}p`,
              }))}
            />
          </label>
        </>
      }
    >
      <div className="visual-stage" data-scene={scene}>
        <div className="visual-backgrounds" aria-hidden="true">
          <div data-background="corridor">
            <CrosshairScene />
          </div>
          <div data-background="dark" />
          <div data-background="light" />
        </div>
        <CrosshairMark values={values} mode={mode} lang={lang} referenceHeight={referenceHeight} />
      </div>
    </PreviewPanel>
  )
}

function ViewmodelPreview({ values, lang }: PreviewProps) {
  const fields = previewFields.viewmodel
  const x = boundedValue(values, fields.offsetX)
  const y = boundedValue(values, fields.offsetY)
  const z = boundedValue(values, fields.offsetZ)
  const fov = boundedValue(values, fields.fov)
  const size = 1.08 - (fov - (fields.fov?.min ?? fov)) * 0.03 + y * 0.035
  const left = enabled(values, fields.leftHanded)
  return (
    <PreviewPanel
      title={lang === 'en' ? 'Viewmodel preview' : '持枪视角预览'}
      description={lang === 'en' ? 'Position schematic' : '位置示意图'}
      layout="viewmodel"
      lang={lang}
    >
      <svg
        className="visual-model"
        viewBox="0 0 640 360"
        role="img"
        aria-label={lang === 'en' ? 'Viewmodel position schematic' : '持枪位置示意图'}
      >
        <g className="visual-model-grid">
          <path d="M0 170h640M320 0v360M0 360l320-190 320 190M96 360l224-190 224 190M224 360l96-190 96 190M0 228h640M0 268h640M0 312h640" />
          <circle cx="320" cy="170" r="4" />
        </g>
        <g
          className="visual-model-shape"
          transform={`translate(${left ? 640 : 0} 0) scale(${left ? -1 : 1} 1) translate(${352 + x * 15} ${220 - z * 11}) scale(${size})`}
        >
          <path d="M-20-35l17-3 47 21 40 3 31 24 44 38 55 61H84L47 50l-21-6-6-32-36-23z" />
          <path d="m-6-25 53 28 41 6 21 16 35 34M43 3l-8 25 21 8m33-27-8 30 26 14" />
        </g>
      </svg>
    </PreviewPanel>
  )
}

type RadarContext = 'normal' | 'scoreboard' | 'spectating'
const radarContexts = [
  { id: 'normal', en: 'Normal', zh: '普通' },
  { id: 'scoreboard', en: 'Scoreboard', zh: '计分板' },
  { id: 'spectating', en: 'Spectating', zh: '观战' },
] as const

function RadarImage({
  values,
  lang,
  context,
  alternate,
}: Pick<PreviewProps, 'values' | 'lang'> & {
  context: RadarContext
  alternate: boolean
}) {
  const id = useId()
  const fields = previewFields.radar
  const size = boundedValue(values, fields.size)
  const icon = boundedValue(values, fields.icon)
  const configuredZoom = boundedValue(values, alternate ? fields.alternateZoom : fields.zoom)
  const zoom =
    enabled(values, fields.dynamicZoom) && !alternate ? Math.min(configuredZoom, 0.58) : configuredZoom
  const alpha = boundedValue(values, fields.backgroundAlpha)
  const rotation = enabled(values, fields.rotate) ? -25 : 0
  const center = enabled(values, fields.centered) ? [0, 0] : [-32, 23]
  const square =
    enabled(values, fields.square) ||
    (context === 'scoreboard' && enabled(values, fields.squareScoreboard)) ||
    (context === 'spectating' && enabled(values, fields.squareSpectating))
  const outline = (props: { fill?: string; opacity?: number; className?: string }) =>
    square ? (
      <rect x="-75" y="-75" width="150" height="150" rx="9" {...props} />
    ) : (
      <circle r="75" {...props} />
    )
  return (
    <svg
      className="visual-radar"
      viewBox="-110 -104 220 208"
      role="img"
      aria-label={lang === 'en' ? 'Radar schematic' : '雷达示意图'}
    >
      <defs>
        <clipPath id={id}>{outline({})}</clipPath>
        <filter id={`${id}-blur`}>
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>
      <g className="visual-radar-viewport" transform={`scale(${size})`}>
        {outline({ className: 'visual-radar-fill', opacity: alpha })}
        <g clipPath={`url(#${id})`}>
          <g transform={`translate(${center.join(' ')}) rotate(${rotation})`}>
            <g
              className="visual-radar-map"
              filter={enabled(values, fields.blur) ? `url(#${id}-blur)` : undefined}
              transform={`scale(${zoom / 0.6})`}
            >
              <path
                className="visual-radar-area"
                d="M-64-56h45v25h31v-24h50v36H46v47h20v30H22v-22H-7v24h-44V35h-26v-34h22v-22h-9z"
              />
              <path
                className="visual-radar-walls"
                d="M-47-44h15v22h23v46h-17v22m-52-29h44V-2h48v18h15v30m-16-86h29v39h-9m16-24h13"
              />
            </g>
            <g className="visual-radar-points">
              <circle cx={(-34 * zoom) / 0.6} cy={(-28 * zoom) / 0.6} r={(4 * icon) / 0.6} />
              <circle cx={(25 * zoom) / 0.6} cy={(37 * zoom) / 0.6} r={(4 * icon) / 0.6} />
              {context === 'spectating' && enabled(values, fields.showPlayers) && (
                <circle
                  className="visual-radar-opponent"
                  cx={(44 * zoom) / 0.6}
                  cy={(-36 * zoom) / 0.6}
                  r={(4 * icon) / 0.6}
                />
              )}
              <path
                className="visual-radar-player"
                d="M 0 -7 L 6 5 L 0 2 L -6 5 Z"
                transform={`rotate(25) scale(${icon / 0.6})`}
              />
            </g>
          </g>
        </g>
        {outline({ className: 'visual-radar-border' })}
      </g>
    </svg>
  )
}

function RadarPreview({ values, lang }: PreviewProps) {
  const [context, setContext] = useState<RadarContext>('normal')
  const [alternate, setAlternate] = useState(false)
  return (
    <PreviewPanel
      title={lang === 'en' ? 'Radar preview' : '雷达预览'}
      description={lang === 'en' ? 'Example map' : '示例地图'}
      layout="radar"
      lang={lang}
      controls={
        <div
          className="visual-switch motion-segmented"
          role="group"
          aria-label={lang === 'en' ? 'Radar context' : '雷达场景'}
        >
          <SelectionRail value={context} />
          {radarContexts.map((option) => (
            <Pressable
              feedback="subtle"
              key={option.id}
              type="button"
              aria-pressed={context === option.id}
              onClick={() => setContext(option.id)}
            >
              {option[lang]}
            </Pressable>
          ))}
        </div>
      }
      options={
        <label className="visual-check">
          <input
            type="checkbox"
            checked={alternate}
            onChange={(event) => setAlternate(event.currentTarget.checked)}
          />
          {lang === 'en' ? 'Use alternate zoom' : '使用备用缩放'}
        </label>
      }
    >
      <RadarImage values={values} lang={lang} context={context} alternate={alternate} />
    </PreviewPanel>
  )
}

export default function Scenes({ category, ...props }: VisualProps) {
  switch (category) {
    case 'crosshair':
      return <CrosshairPreview {...props} />
    case 'viewmodel':
      return <ViewmodelPreview {...props} />
    case 'radar':
      return <RadarPreview {...props} />
    default:
      return null
  }
}
