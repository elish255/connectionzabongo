ALTER TABLE public.connectionzabongo_video_access
DROP CONSTRAINT IF EXISTS connectionzabongo_video_access_source_check;

ALTER TABLE public.connectionzabongo_video_access
ADD CONSTRAINT connectionzabongo_video_access_source_check
CHECK (source IN ('dalipay', 'splashpay', 'admin'));
