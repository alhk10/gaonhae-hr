DROP POLICY IF EXISTS "Authenticated manage presets" ON public.competition_extra_line_presets;

CREATE POLICY "Superadmin manage competition extra line presets"
  ON public.competition_extra_line_presets
  FOR ALL
  TO authenticated
  USING (public.get_current_user_role() = 'superadmin'::text)
  WITH CHECK (public.get_current_user_role() = 'superadmin'::text);