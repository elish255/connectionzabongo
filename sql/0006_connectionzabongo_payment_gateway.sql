ALTER TABLE public.connectionzabongo_dalipay_payments
ADD COLUMN IF NOT EXISTS payment_gateway text NOT NULL DEFAULT 'dalipay'
CHECK (payment_gateway IN ('dalipay', 'splashpay'));
