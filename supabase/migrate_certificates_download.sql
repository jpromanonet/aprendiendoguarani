-- Habilitar que cada alumno pueda emitir/actualizar su propio certificado
-- al completar un nivel (para poder descargar el PDF desde la web).
-- Correr en Supabase → SQL Editor si el proyecto ya existía.

drop policy if exists "certs_insert_own" on public.certificates;
create policy "certs_insert_own" on public.certificates
  for insert with check (auth.uid() = user_id);

drop policy if exists "certs_update_own" on public.certificates;
create policy "certs_update_own" on public.certificates
  for update using (auth.uid() = user_id);
