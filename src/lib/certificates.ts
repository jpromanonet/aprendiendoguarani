import { jsPDF } from 'jspdf'
import { COURSE_CERTIFICATE_SLUG, NIVEL_1_SLUG } from '../data/nivel1'
import { supabase } from './supabase'
import type { Certificate } from '../types/database'

export type CertificateKind = 'level' | 'course'

const LEVEL_TITLES: Record<string, string> = {
  [NIVEL_1_SLUG]: 'Nivel 1',
  'nivel-2': 'Nivel 2',
  'nivel-3': 'Nivel 3',
  'nivel-4': 'Nivel 4',
  [COURSE_CERTIFICATE_SLUG]: 'Curso completo',
}

export function certificateTitle(levelSlug: string) {
  return LEVEL_TITLES[levelSlug] ?? levelSlug
}

export function makeCertificateCode(userId: string, levelSlug: string) {
  const seed = `${userId}:${levelSlug}`
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  const body = hash.toString(36).toUpperCase().padStart(8, '0').slice(0, 8)
  const prefix = levelSlug === COURSE_CERTIFICATE_SLUG ? 'AG-CURSO' : `AG-${levelSlug.replace('nivel-', 'N').toUpperCase()}`
  return `${prefix}-${body}`
}

export function downloadCertificatePdf(input: {
  studentName: string
  levelSlug: string
  code: string
  issuedAt?: string
}) {
  const title = certificateTitle(input.levelSlug)
  const issued = formatLongDate(input.issuedAt ?? new Date().toISOString())
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()

  doc.setFillColor(7, 52, 40)
  doc.rect(0, 0, width, height, 'F')

  doc.setFillColor(244, 255, 248)
  doc.roundedRect(28, 28, width - 56, height - 56, 18, 18, 'F')

  doc.setDrawColor(239, 195, 85)
  doc.setLineWidth(2.5)
  doc.roundedRect(42, 42, width - 84, height - 84, 14, 14, 'S')

  doc.setTextColor(7, 52, 40)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text("Avañe'ẽ — Aprendiendo guaraní", width / 2, 88, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(12)
  doc.setTextColor(60, 90, 75)
  doc.text('Certificado de finalización', width / 2, 114, { align: 'center' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(34)
  doc.setTextColor(7, 52, 40)
  doc.text(title, width / 2, 168, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(13)
  doc.setTextColor(45, 70, 58)
  doc.text('Se certifica que', width / 2, 210, { align: 'center' })

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(26)
  doc.setTextColor(15, 77, 58)
  doc.text(input.studentName || 'Estudiante', width / 2, 248, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(13)
  doc.setTextColor(45, 70, 58)
  const body =
    input.levelSlug === COURSE_CERTIFICATE_SLUG
      ? 'completó el curso Avañe\'ẽ y aprobó los requisitos de todos los niveles publicados.'
      : `completó ${title} del curso Avañe'ẽ y aprobó las autoevaluaciones correspondientes.`
  doc.text(body, width / 2, 286, { align: 'center', maxWidth: width - 160 })

  doc.setFontSize(11)
  doc.setTextColor(90, 110, 98)
  doc.text(`Fecha de emisión: ${issued}`, width / 2, 340, { align: 'center' })
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(7, 52, 40)
  doc.text(`Código: ${input.code}`, width / 2, 362, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(110, 130, 118)
  doc.text('Municipio de Tigre · Unión de Pueblos Originarios · Módulo 1', width / 2, height - 70, {
    align: 'center',
  })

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

  if (error || !data) {
    // Si aún no hay política de insert en Supabase, igual devolvemos el certificado local.
    return local
  }
  return data as Certificate
}

function formatLongDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
