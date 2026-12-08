CREATE OR REPLACE FUNCTION public._invoice_item_clear_coverage_on_term_change()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF (NEW.metadata->>'term_id') IS DISTINCT FROM (OLD.metadata->>'term_id')
     AND (NEW.metadata->>'coverage_start') IS NOT DISTINCT FROM (OLD.metadata->>'coverage_start') THEN
    NEW.metadata := NEW.metadata - 'coverage_start' - 'coverage_end' - 'coverage_weeks';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public._invoice_item_clear_coverage_on_term_change() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS invoice_items_clear_coverage ON public.invoice_items;
CREATE TRIGGER invoice_items_clear_coverage BEFORE UPDATE OF metadata ON public.invoice_items FOR EACH ROW EXECUTE FUNCTION public._invoice_item_clear_coverage_on_term_change();