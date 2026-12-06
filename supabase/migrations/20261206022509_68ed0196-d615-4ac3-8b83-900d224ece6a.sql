CREATE OR REPLACE FUNCTION public._le_line_normalize()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE v_le record; v_design text; v_size text; v_rate numeric;
BEGIN
  SELECT id, name INTO v_le FROM limited_edition_products WHERE product_id = NEW.product_id LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_design := NULLIF(COALESCE(NEW.metadata->>'design', NEW.metadata->>'color_variant'), '');
  v_size := NULLIF(COALESCE(NEW.metadata->>'size', NEW.size_variant), '');
  NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb) || jsonb_build_object('limited_edition', true)
    || CASE WHEN v_design IS NOT NULL THEN jsonb_build_object('design', v_design, 'color_variant', v_design) ELSE '{}'::jsonb END;
  NEW.description := 'Limited Edition - ' || v_le.name
    || CASE WHEN v_design IS NOT NULL OR v_size IS NOT NULL THEN ' (' || concat_ws(' / ', v_design, v_size) || ')' ELSE '' END;
  v_rate := CASE WHEN COALESCE(NEW.tax_rate,0) > 1 THEN NEW.tax_rate/100 ELSE COALESCE(NEW.tax_rate,0) END;
  IF v_rate > 0 AND NEW.metadata->'line_discount' IS NULL AND COALESCE(NEW.unit_price, 0) > 0 THEN
    NEW.total_amount := round(round(NEW.unit_price * (1 + v_rate), 2) * NEW.quantity, 2);
    NEW.tax_amount := NEW.total_amount - round(NEW.unit_price * NEW.quantity, 2);
  END IF;
  RETURN NEW;
END $function$;