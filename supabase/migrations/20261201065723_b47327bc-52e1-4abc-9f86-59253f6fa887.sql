ALTER TABLE public.public_holidays DROP CONSTRAINT public_holidays_date_key;
ALTER TABLE public.public_holidays ADD CONSTRAINT public_holidays_date_country_key UNIQUE (date, country);