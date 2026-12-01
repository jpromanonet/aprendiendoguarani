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
      await document.fonts.load("400 24px Ubuntu")
      await document.fonts.ready
    } catch {
      // Seguir con fallback del sistema.
    }
  }
}

function paintCertificate(input: {
  studentName: string
  levelSlug: string
  code: string
  issuedAt?: string
}) {
  const title = certificateTitle(input.levelSlug)
  const module = moduleLabel(input.levelSlug)
  const issued = formatLongDate(input.issuedAt ?? new Date().toISOString())
  const isCourse = input.levelSlug === COURSE_CERTIFICATE_SLUG

  const width = 1600
  const height = 1132
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('No se pudo generar el certificado.')

  // Fondo
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#073428')
  bg.addColorStop(0.45, '#0b4a3a')
  bg.addColorStop(1, '#125c48')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Panel interior
  ctx.fillStyle = '#f7fbf8'
  roundRect(ctx, 58, 58, width - 116, height - 116, 28)
  ctx.fill()

  // Marco dorado
  ctx.strokeStyle = '#d4a017'
  ctx.lineWidth = 4
  roundRect(ctx, 86, 86, width - 172, height - 172, 20)
  ctx.stroke()

  // Marco interno suave
  ctx.strokeStyle = 'rgba(7, 52, 40, 0.18)'
  ctx.lineWidth = 1.5
  roundRect(ctx, 108, 108, width - 216, height - 216, 16)
  ctx.stroke()

  // Marca superior
  ctx.fillStyle = '#073428'
  ctx.font = "700 42px Ubuntu, 'Segoe UI', sans-serif"
  ctx.textAlign = 'center'
  ctx.fillText("Avañe'ẽ", width / 2, 190)

  ctx.fillStyle = '#4d6b5c'
  ctx.font = "500 22px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText('Aprendiendo guaraní', width / 2, 228)

  // Línea decorativa
  ctx.strokeStyle = '#efc355'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(width / 2 - 70, 250)
  ctx.lineTo(width / 2 + 70, 250)
  ctx.stroke()

  ctx.fillStyle = '#6d8578'
  ctx.font = "500 18px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(
    isCourse ? 'Certificado de curso completo' : 'Certificado de finalización',
    width / 2,
    290,
  )

  ctx.fillStyle = '#073428'
  ctx.font = "700 64px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(title, width / 2, 370)

  ctx.fillStyle = '#4d6b5c'
  ctx.font = "400 22px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText('Se certifica que', width / 2, 430)

  ctx.fillStyle = '#0f4d3a'
  ctx.font = "700 48px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(input.studentName || 'Estudiante', width / 2, 500)

  const body = isCourse
    ? "completó los cuatro módulos del curso Avañe'ẽ y aprobó todos los requisitos."
    : `completó el ${module} del curso Avañe'ẽ y aprobó las autoevaluaciones correspondientes.`
  ctx.fillStyle = '#3d5a4c'
  ctx.font = "400 24px Ubuntu, 'Segoe UI', sans-serif"
  const lines = wrapLines(ctx, body, width - 360)
  lines.forEach((line, index) => {
    ctx.fillText(line, width / 2, 560 + index * 34)
  })

  ctx.fillStyle = '#6d8578'
  ctx.font = "400 20px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(`Fecha de emisión: ${issued}`, width / 2, 680)

  ctx.fillStyle = '#073428'
  ctx.font = "700 20px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(`Código: ${input.code}`, width / 2, 718)

  // Pie: solo módulo
  ctx.fillStyle = '#8aa094'
  ctx.font = "500 18px Ubuntu, 'Segoe UI', sans-serif"
  ctx.fillText(module, width / 2, height - 130)

  return canvas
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

export async function downloadCertificatePdf(input: {
  studentName: string
  levelSlug: string
  code: string
  issuedAt?: string
}) {
  await waitForFonts()
  const canvas = paintCertificate(input)
  const image = canvas.toDataURL('image/jpeg', 0.95)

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
