import { jsPDF } from 'jspdf'
import { COURSE_CERTIFICATE_SLUG, NIVEL_1_SLUG } from '../data/nivel1'
import { levels } from '../data/classes'
import { supabase } from './supabase'
import type { Certificate } from '../types/database'

const LEVEL_TITLES: Record<string, string> = {
  [NIVEL_1_SLUG]: 'Nivel 1',
  'nivel-2': 'Nivel 2',
  'nivel-3': 'Nivel 3',
  'nivel-4': 'Nivel 4',
  [COURSE_CERTIFICATE_SLUG]: 'Curso completo',
}

const MODULE_LABEL: Record<string, string> = {
  [NIVEL_1_SLUG]: 'Módulo 1',
  'nivel-2': 'Módulo 2',
  'nivel-3': 'Módulo 3',
  'nivel-4': 'Módulo 4',
  [COURSE_CERTIFICATE_SLUG]: 'Módulos 1 a 4',
}

export function certificateTitle(levelSlug: string) {
  return LEVEL_TITLES[levelSlug] ?? levelSlug
}

export function moduleLabel(levelSlug: string) {
  return MODULE_LABEL[levelSlug] ?? 'Módulo'
}

export function makeCertificateCode(userId: string, levelSlug: string) {
  const seed = `${userId}:${levelSlug}`
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  const body = hash.toString(36).toUpperCase().padStart(8, '0').slice(0, 8)
  const prefix =
    levelSlug === COURSE_CERTIFICATE_SLUG
      ? 'AG-CURSO'
      : `AG-${levelSlug.replace('nivel-', 'N').toUpperCase()}`
  return `${prefix}-${body}`
}

/** El certificado de curso completo exige los 4 módulos. */
export function hasCompletedAllModules(
  certificates: { level_slug: string }[],
  nivel1QuizReady: boolean,
) {
  return levels.every((nivel) => {
    if (nivel.slug === NIVEL_1_SLUG) {
      return (
        nivel1QuizReady || certificates.some((item) => item.level_slug === NIVEL_1_SLUG)
      )
    }
    return certificates.some((item) => item.level_slug === nivel.slug)
  })
}

function formatLongDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) {
      current = next
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

async function waitForFonts() {
  if ('fonts' in document) {
    try {
      await document.fonts.load("700 48px Ubuntu")
      await document.fonts.load("500 24px Ubuntu")
      await document.fonts.load("400 22px Ubuntu")
      await document.fonts.ready
    } catch {
      // Seguir con fallback del sistema.
    }
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`No se pudo cargar ${src}`))
    img.src = src
  })
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

async function paintCertificate(input: {
  studentName: string
  levelSlug: string
  code: string
  issuedAt?: string
}) {
  const title = certificateTitle(input.levelSlug)
  const module = moduleLabel(input.levelSlug)
  const issued = formatLongDate(input.issuedAt ?? new Date().toISOString())
  const isCourse = input.levelSlug === COURSE_CERTIFICATE_SLUG
  const yaguarete = await loadImage('/images/yaguarete.png')

  const width = 1600
  const height = 1132
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo generar el certificado.')

  // Fondo cálido, poco verde
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#f4efe4')
  bg.addColorStop(0.55, '#f7f3ea')
  bg.addColorStop(1, '#efe6d4')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Halo suave detrás del contenido
  const glow = ctx.createRadialGradient(width / 2, height / 2, 80, width / 2, height / 2, 620)
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.85)')
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // Marco exterior
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 5
  roundRect(ctx, 48, 48, width - 96, height - 96, 18)
  ctx.stroke()

  // Marco interior
  ctx.strokeStyle = 'rgba(42, 48, 40, 0.28)'
  ctx.lineWidth = 1.5
  roundRect(ctx, 72, 72, width - 144, height - 144, 14)
  ctx.stroke()

  // Bloque de contenido centrado verticalmente
  const contentTop = 150
  const jaguarH = 168
  const jaguarW = (yaguarete.width / yaguarete.height) * jaguarH
  const jaguarX = (width - jaguarW) / 2
  const jaguarY = contentTop
  ctx.drawImage(yaguarete, jaguarX, jaguarY, jaguarW, jaguarH)

  let y = jaguarY + jaguarH + 42
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#2a3028'
  ctx.font = "700 44px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText("Avañe'ẽ", width / 2, y)

  y += 36
  ctx.fillStyle = '#6b6558'
  ctx.font = "500 22px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText('Aprendiendo guaraní', width / 2, y)

  y += 28
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(width / 2 - 56, y)
  ctx.lineTo(width / 2 + 56, y)
  ctx.stroke()

  y += 42
  ctx.fillStyle = '#7a7468'
  ctx.font = "500 18px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(
    isCourse ? 'Certificado de curso completo' : 'Certificado de finalización',
    width / 2,
    y,
  )

  y += 58
  ctx.fillStyle = '#1f2420'
  ctx.font = "700 58px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(title, width / 2, y)

  y += 48
  ctx.fillStyle = '#6b6558'
  ctx.font = "400 22px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText('Se certifica que', width / 2, y)

  y += 52
  ctx.fillStyle = '#1f2420'
  ctx.font = "700 46px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(input.studentName || 'Estudiante', width / 2, y)

  // Línea bajo el nombre
  y += 18
  ctx.strokeStyle = 'rgba(42, 48, 40, 0.18)'
  ctx.lineWidth = 1.5
  const nameWidth = Math.min(
    520,
    Math.max(220, ctx.measureText(input.studentName || 'Estudiante').width + 40),
  )
  ctx.beginPath()
  ctx.moveTo(width / 2 - nameWidth / 2, y)
  ctx.lineTo(width / 2 + nameWidth / 2, y)
  ctx.stroke()

  y += 48
  const body = isCourse
    ? "completó los cuatro módulos del curso Avañe'ẽ y aprobó todos los requisitos."
    : `completó el ${module} del curso Avañe'ẽ y aprobó las autoevaluaciones correspondientes.`
  ctx.fillStyle = '#4a463e'
  ctx.font = "400 24px Ubuntu, 'Segoe UI', sans-serif"
  const lines = wrapLines(ctx, body, 980)
  lines.forEach((line, index) => {
    ctx.fillText(line, width / 2, y + index * 34)
  })
  y += lines.length * 34 + 44

  ctx.fillStyle = '#7a7468'
  ctx.font = "400 20px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(`Fecha de emisión: ${issued}`, width / 2, y)

  y += 32
  ctx.fillStyle = '#2a3028'
  ctx.font = "700 20px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(`Código: ${input.code}`, width / 2, y)

  // Pie centrado
  ctx.fillStyle = '#8a8376'
  ctx.font = "500 18px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(module, width / 2, height - 88)

  return canvas
}

export async function downloadCertificatePdf(input: {
  studentName: string
  levelSlug: string
  code: string
  issuedAt?: string
}) {
  await waitForFonts()
  const canvas = await paintCertificate(input)
  const image = canvas.toDataURL('image/jpeg', 0.96)

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  doc.addImage(image, 'JPEG', 0, 0, pageW, pageH)

  const fileSafe = `${input.levelSlug}-${input.code}`.replace(/[^a-zA-Z0-9-_]/g, '-')
  doc.save(`certificado-${fileSafe}.pdf`)
}

export async function issueCertificate(input: {
  userId: string
  levelSlug: string
}): Promise<Certificate> {
  const code = makeCertificateCode(input.userId, input.levelSlug)
  const issuedAt = new Date().toISOString()
  const local: Certificate = {
    id: crypto.randomUUID(),
    user_id: input.userId,
    level_slug: input.levelSlug,
    code,
    issued_at: issuedAt,
    pdf_url: null,
  }

  if (!supabase) return local

  const { data, error } = await supabase
    .from('certificates')
    .upsert(
      {
        user_id: input.userId,
        level_slug: input.levelSlug,
        code,
        issued_at: issuedAt,
      },
      { onConflict: 'user_id,level_slug' },
    )
    .select()
    .single()

  if (error || !data) return local
  return data as Certificate
}
