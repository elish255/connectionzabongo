CREATE TABLE IF NOT EXISTS public.connectionzabongo_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.connectionzabongo_settings (key, value)
VALUES ('payment_provider', 'dalipay')
ON CONFLICT (key) DO NOTHING;
