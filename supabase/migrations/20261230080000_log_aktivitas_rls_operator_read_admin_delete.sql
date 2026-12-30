-- Allow all authenticated users (Admin & Operator) to view activity logs,
-- while restricting DELETE strictly to Admins.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'log_aktivitas'
  ) THEN
    ALTER TABLE public.log_aktivitas ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Admins can view log_aktivitas" ON public.log_aktivitas;
    DROP POLICY IF EXISTS "Authenticated users can view log_aktivitas" ON public.log_aktivitas;
    CREATE POLICY "Authenticated users can view log_aktivitas"
      ON public.log_aktivitas FOR SELECT
      TO authenticated
      USING (true);

    DROP POLICY IF EXISTS "Admins can delete log_aktivitas" ON public.log_aktivitas;
    CREATE POLICY "Admins can delete log_aktivitas"
      ON public.log_aktivitas FOR DELETE
      TO authenticated
      USING (public.has_role(auth.uid(), 'admin'));
  END IF;
END
$$;
