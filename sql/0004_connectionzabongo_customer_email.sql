ALTER TABLE public.connectionzabongo_users ADD COLUMN IF NOT EXISTS email text;

UPDATE public.connectionzabongo_users
SET email = COALESCE(
  NULLIF(trim(both '.' from lower(regexp_replace(btrim(full_name), '[^A-Za-z0-9]+', '.', 'g'))), ''),
  'customer'
) || '@gmail.com'
WHERE email IS NULL;
