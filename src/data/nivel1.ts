/** Nivel 1: 14 clases publicadas (la 15 es entrega de diplomas, no hay clase). */
export const NIVEL_1_TOTAL_CLASSES = 14
/** Última autoevaluación del nivel: al aprobarla se habilita el certificado. */
export const NIVEL_1_LAST_QUIZ_CLASS = 13
export const NIVEL_1_SLUG = 'nivel-1'
/** Certificado del curso, cuando ya están emitidos los de todos los niveles. */
export const COURSE_CERTIFICATE_SLUG = 'curso'
export const DEFAULT_QUIZ_MAX_ATTEMPTS = 5
export const QUIZ_PASS_SCORE = 70

export function classSlug(id: number) {
  return `clase-${id}`
}

export function allNivel1Slugs() {
  return Array.from({ length: NIVEL_1_TOTAL_CLASSES }, (_, i) => classSlug(i + 1))
}

/** Slugs de autoevaluación requeridos para el certificado de Nivel 1. */
export function nivel1CertificateQuizSlugs() {
  return Array.from({ length: NIVEL_1_LAST_QUIZ_CLASS }, (_, i) => classSlug(i + 1))
}

export function slugsForLevel(levelSlug: string) {
  if (levelSlug === NIVEL_1_SLUG) return allNivel1Slugs()
  return []
}

export function hasPassedAllNivel1Quizzes(
  assessments: { class_slug: string; passed: boolean }[],
) {
  const passed = new Set(
    assessments.filter((item) => item.passed).map((item) => item.class_slug),
  )
  return nivel1CertificateQuizSlugs().every((slug) => passed.has(slug))
}
