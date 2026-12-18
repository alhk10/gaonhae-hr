REVOKE ALL ON FUNCTION public._competition_category_submission_validate() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public._competition_pricing_settings_validate() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.admin_save_competition_pricing_event(jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_save_competition_pricing_event(jsonb,text) TO anon,authenticated;
COMMENT ON FUNCTION public.admin_save_competition_pricing_event(jsonb,text) IS 'Intentionally reachable by password-only /access staff; _settings_guard enforces all-branch password or superadmin before any write.';
COMMENT ON FUNCTION public.get_public_competition_pricing_events() IS 'Intentionally public competition catalogue only; exposes the same public registration settings as get_public_competition_events plus coaching pricing mode.';