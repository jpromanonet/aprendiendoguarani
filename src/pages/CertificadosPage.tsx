import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { levels } from '../data/classes'
import {
  COURSE_CERTIFICATE_SLUG,
  hasPassedAllNivel1Quizzes,
  NIVEL_1_LAST_QUIZ_CLASS,
  NIVEL_1_SLUG,
  nivel1CertificateQuizSlugs,
  slugsForLevel,
} from '../data/nivel1'
import {
  downloadCertificatePdf,
  hasCompletedAllModules,
  issueCertificate,
  makeCertificateCode,
} from '../lib/certificates'
import { fetchProgress } from '../lib/progress'
import { supabase } from '../lib/supabase'
import type { Certificate, LessonProgress, SelfAssessment } from '../types/database'

function formatCertDate(iso: string) {
  return new Date(iso).toLocaleDateString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function CertificadosPage() {
  const { configured, loading, user, profile } = useAuth()
  const [rows, setRows] = useState<LessonProgress[]>([])
  const [assessments, setAssessments] = useState<SelfAssessment[]>([])
  const [certificates, setCertificates] = useState<Certificate[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busySlug, setBusySlug] = useState<string | null>(null)

  useEffect(() => {
    if (!user || !supabase) return
    void Promise.all([
      fetchProgress(user.id),
      supabase.from('self_assessments').select('*').eq('user_id', user.id),
      supabase.from('certificates').select('*').eq('user_id', user.id),
    ])
      .then(([progress, assess, certs]) => {
        setRows(progress)
        setAssessments((assess.data ?? []) as SelfAssessment[])
        setCertificates((certs.data ?? []) as Certificate[])
      })
      .catch((err: Error) => setError(err.message))
  }, [user])

  const studentName =
    profile?.display_name?.trim() ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'Estudiante'

  const bySlug = useMemo(() => new Map(rows.map((row) => [row.class_slug, row])), [rows])
  const nivel1QuizReady = hasPassedAllNivel1Quizzes(assessments)
  const nivel1QuizzesPassed = useMemo(() => {
    const passed = new Set(
      assessments.filter((item) => item.passed).map((item) => item.class_slug),
    )
    return nivel1CertificateQuizSlugs().filter((slug) => passed.has(slug)).length
  }, [assessments])
  const levelStats = useMemo(
    () =>
      levels.map((nivel) => {
        const slugs = slugsForLevel(nivel.slug)
        const done = slugs.filter((slug) => bySlug.get(slug)?.completed).length
        return { nivel, done, total: nivel.totalClasses }
      }),
    [bySlug],
  )
  const earnedLevelCerts = levelStats.filter((level) =>
    certificates.some((item) => item.level_slug === level.nivel.slug),
  ).length
  const finalCert = certificates.find((item) => item.level_slug === COURSE_CERTIFICATE_SLUG)
  const finalReady = hasCompletedAllModules(certificates, nivel1QuizReady)

  async function ensureAndDownload(levelSlug: string) {
    if (!user) return
    if (levelSlug === COURSE_CERTIFICATE_SLUG && !finalReady) {
      setError('El certificado de curso completo se habilita al terminar los 4 módulos.')
      return
    }
    setBusySlug(levelSlug)
    setError(null)
    try {
      let cert = certificates.find((item) => item.level_slug === levelSlug)
      if (!cert) {
        cert = await issueCertificate({ userId: user.id, levelSlug })
        setCertificates((prev) => {
          const without = prev.filter((item) => item.level_slug !== levelSlug)
          return [...without, cert!]
        })
      }
      await downloadCertificatePdf({
        studentName: String(studentName),
        levelSlug,
        code: cert.code || makeCertificateCode(user.id, levelSlug),
        issuedAt: cert.issued_at,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el certificado.')
    } finally {
      setBusySlug(null)
    }
  }

  return (
    <div className="cert-page">
      <header className="resource-hero dict">
        <p className="eyebrow light">Niveles y cierre del curso</p>
        <h1>Certificados</h1>
        <p className="lede">
          Cada módulo completado se puede descargar. El de curso completo, solo cuando termines los
          4 módulos.
        </p>
        <Link className="resource-back" to="/cuenta">
          ← Volver al perfil
        </Link>
      </header>

      {!configured || loading ? (
        <p className="lede">Cargando…</p>
      ) : !user ? (
        <section className="profile-panel cert-panel">
          <p className="lede">
            <Link to="/cuenta">Ingresá</Link> para ver y descargar tus certificados.
          </p>
        </section>
      ) : (
        <section className="profile-panel cert-panel" aria-label="Certificados">
          {error ? <p className="profile-flash error">{error}</p> : null}
          <div className="cert-grid">
            {levelStats.map(({ nivel, done, total }) => {
              const issued = certificates.find((item) => item.level_slug === nivel.slug)
              const ready =
                nivel.slug === NIVEL_1_SLUG
                  ? nivel1QuizReady
                  : total > 0 && done >= total
              const canDownload = Boolean(issued || ready)
              return (
                <article key={nivel.slug} className={`cert-card ${canDownload ? 'earned' : ''}`}>
                  <span className="cert-kicker">
                    {issued ? 'Emitido' : ready ? 'Listo' : 'Certificado'}
                  </span>
                  <strong>{nivel.title}</strong>
                  {issued ? (
                    <>
                      <em>{formatCertDate(issued.issued_at)}</em>
                      <span className="cert-code">{issued.code}</span>
                    </>
                  ) : ready ? (
                    <em>
                      Aprobaste las autoevaluaciones hasta la clase {NIVEL_1_LAST_QUIZ_CLASS}. Ya
                      podés descargar el certificado del módulo.
                    </em>
                  ) : nivel.slug === NIVEL_1_SLUG ? (
                    <em>
                      {nivel1QuizzesPassed} de {NIVEL_1_LAST_QUIZ_CLASS} autoevaluaciones
                    </em>
                  ) : total > 0 ? (
                    <em>
                      {done} de {total} clases
                    </em>
                  ) : (
                    <em>Cuando se publique este módulo</em>
                  )}
                  {canDownload ? (
                    <button
                      type="button"
                      className="cert-download-btn"
                      disabled={busySlug === nivel.slug}
                      onClick={() => void ensureAndDownload(nivel.slug)}
                    >
                      {busySlug === nivel.slug ? 'Generando…' : 'Descargar PDF'}
                    </button>
                  ) : null}
                </article>
              )
            })}
            <article className={`cert-card cert-final ${finalReady ? 'earned' : ''}`}>
              <span className="cert-kicker">
                {finalCert && finalReady ? 'Emitido' : finalReady ? 'Listo' : 'Certificado final'}
              </span>
              <strong>Curso completo</strong>
              {finalReady ? (
                <>
                  {finalCert ? (
                    <>
                      <em>{formatCertDate(finalCert.issued_at)}</em>
                      <span className="cert-code">{finalCert.code}</span>
                    </>
                  ) : (
                    <em>Completaste los 4 módulos. Ya podés descargar el certificado del curso.</em>
                  )}
                  <button
                    type="button"
                    className="cert-download-btn"
                    disabled={busySlug === COURSE_CERTIFICATE_SLUG}
                    onClick={() => void ensureAndDownload(COURSE_CERTIFICATE_SLUG)}
                  >
                    {busySlug === COURSE_CERTIFICATE_SLUG ? 'Generando…' : 'Descargar PDF'}
                  </button>
                </>
              ) : (
                <em>
                  Se habilita al terminar los 4 módulos. Por ahora: {earnedLevelCerts} de{' '}
                  {levels.length}.
                </em>
              )}
            </article>
          </div>
        </section>
      )}
    </div>
  )
}
