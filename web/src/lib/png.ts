import { buildCells } from './cells'
import type { Schedule } from './schedule'
import { DAYS, SLOTS, semesterName, slotEnd, slotStart } from './time'

const SCALE = 2 // sharp on phones and in print
const PAD = 24
const TITLE = 44
const HEAD = 32
const HOURS = 112
const COL = 176
const ROW = 62
const FOOT = 20
const LAST_SLOT = 8 // always draw until 17:20; evenings only when a class needs them
const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'

/** Draws a schedule in light colors, whatever the page theme is, so it also prints well. */
export function drawSchedule(schedule: Schedule, colorOf: (code: string) => number, sem: string): HTMLCanvasElement {
  const cells = buildCells(schedule, colorOf)
  const days = DAYS.map((_, i) => i).filter((d) => d < 5 || schedule.mask[d])
  const rows = Math.max(LAST_SLOT, ...[...cells.keys()].map((k) => k % SLOTS)) + 1
  // without this line the picture would silently miss courses
  const missing = schedule.groups.filter((g) => !g.sections[0].sessions.length).map((g) => g.course.code)

  const gridW = HOURS + COL * days.length
  const gridH = HEAD + ROW * rows
  const width = PAD * 2 + gridW
  const height = PAD * 2 + TITLE + gridH + FOOT + (missing.length ? FOOT : 0)
  const canvas = document.createElement('canvas')
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.scale(SCALE, SCALE)

  const css = getComputedStyle(document.documentElement)
  // "bg-sky-200" -> the value of Tailwind's --color-sky-200
  const tw = (classes: string, prefix: string) => {
    const name = classes.split(' ').find((c) => c.startsWith(prefix + '-'))?.slice(prefix.length + 1)
    return css.getPropertyValue(`--color-${name}`).trim() || '#44403c'
  }
  const text = (s: string, x: number, y: number, max: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = `${font} ${FONT}`
    ctx.fillStyle = color
    ctx.textAlign = align
    let t = s
    while (t && ctx.measureText(t === s ? t : t + '…').width > max) t = t.slice(0, -1)
    ctx.fillText(t === s ? t : t.trimEnd() + '…', x, y)
  }
  const round = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.textBaseline = 'middle'
  text(semesterName(sem), PAD, PAD + 12, gridW / 2, 'bold 20px', '#1c1917')
  text('Bilkent Planner', PAD + gridW, PAD + 12, gridW / 2, '600 14px', '#78716c', 'right')

  ctx.save()
  ctx.translate(PAD, PAD + TITLE)
  ctx.fillStyle = '#f5f5f4'
  ctx.fillRect(0, 0, gridW, HEAD)
  ctx.fillRect(0, 0, HOURS, gridH)
  text('Hours', HOURS / 2, HEAD / 2, HOURS, '600 13px', '#57534e', 'center')
  days.forEach((d, c) => text(DAYS[d], HOURS + COL * (c + 0.5), HEAD / 2, COL, '600 13px', '#57534e', 'center'))
  for (let s = 0; s < rows; s++) {
    text(`${slotStart(s)} - ${slotEnd(s)}`, HOURS / 2, HEAD + ROW * (s + 0.5), HOURS, '500 13px', '#44403c', 'center')
  }
  ctx.strokeStyle = '#e7e5e4'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let s = 0; s <= rows; s++) {
    ctx.moveTo(0, HEAD + ROW * s + 0.5)
    ctx.lineTo(gridW, HEAD + ROW * s + 0.5)
  }
  for (let c = 0; c <= days.length; c++) {
    ctx.moveTo(HOURS + COL * c + 0.5, 0)
    ctx.lineTo(HOURS + COL * c + 0.5, gridH)
  }
  ctx.stroke()

  for (const [key, blocks] of cells) {
    const x = HOURS + COL * days.indexOf(Math.floor(key / SLOTS)) + 3
    const y = HEAD + ROW * (key % SLOTS) + 3
    const h = ROW - 5
    const w = (COL - 5 - 2 * (blocks.length - 1)) / blocks.length
    blocks.forEach((b, i) => {
      const bx = x + i * (w + 2)
      ctx.save()
      round(bx, y, w, h, 6)
      ctx.clip()
      ctx.fillStyle = tw(b.color, 'bg')
      ctx.fillRect(bx, y, w, h)
      ctx.fillStyle = tw(b.color, 'border')
      ctx.fillRect(bx, y, 4, h)
      const ink = tw(b.color, 'text')
      // three or more courses in one hour: "MATH 102" doesn't fit, so its number goes on the second line
      const lines = blocks.length > 2 ? [...b.code.split(' '), b.line] : [b.code, b.line, b.lecturers]
      const bold = blocks.length > 2 ? 2 : 1
      lines.forEach((l, n) => {
        ctx.globalAlpha = n < bold ? 1 : 0.75
        text(l, bx + 11, y + [13, 30, 46][n], w - 15, n < bold ? '600 13px' : '12px', ink)
      })
      ctx.restore()
    })
    if (blocks.length > 1) {
      // same meaning as on the page: red = real clash, amber = only spare hours overlap
      ctx.strokeStyle = blocks.filter((b) => !b.spare).length > 1 ? '#ef4444' : '#fbbf24'
      ctx.lineWidth = 2
      round(x - 1, y - 1, COL - 3, h + 2, 7)
      ctx.stroke()
    }
  }
  ctx.restore()

  let y = PAD + TITLE + gridH + 16
  if (missing.length) {
    text(`Hours not announced yet: ${missing.join(', ')}`, PAD, y, gridW, '600 12px', '#92400e')
    y += FOOT
  }
  text('Unofficial. Always confirm on STARS before registering.', PAD, y, gridW, '12px', '#78716c')
  return canvas
}

export async function savePng(schedule: Schedule, colorOf: (code: string) => number, sem: string): Promise<void> {
  const canvas = drawSchedule(schedule, colorOf, sem)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('PNG export failed')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `bilkent-planner-${semesterName(sem).toLowerCase().replace(' ', '-')}.png`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
