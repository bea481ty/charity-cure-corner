CREATE TABLE public.patient_profiles (
  user_id uuid PRIMARY KEY,
  full_name text NOT NULL DEFAULT ''::text,
  phone_number text NOT NULL DEFAULT ''::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.patient_profiles TO authenticated;
GRANT ALL ON public.patient_profiles TO service_role;
ALTER TABLE public.patient_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY patient_profiles_read_self_or_staff ON public.patient_profiles
  FOR SELECT TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR (select public.has_role((select auth.uid()), 'staff'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY patient_profiles_insert_self ON public.patient_profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY patient_profiles_update_self ON public.patient_profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.patient_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_user_id uuid NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.patient_conversations TO authenticated;
GRANT ALL ON public.patient_conversations TO service_role;
ALTER TABLE public.patient_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY patient_conversations_read_self_or_staff ON public.patient_conversations
  FOR SELECT TO authenticated
  USING (
    patient_user_id = (select auth.uid())
    OR (select public.has_role((select auth.uid()), 'staff'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY patient_conversations_insert_self ON public.patient_conversations
  FOR INSERT TO authenticated
  WITH CHECK (patient_user_id = (select auth.uid()));

CREATE TABLE public.patient_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.patient_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  sender_role text NOT NULL CHECK (sender_role IN ('patient', 'staff')),
  body text NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 4000),
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.patient_messages TO authenticated;
GRANT ALL ON public.patient_messages TO service_role;
ALTER TABLE public.patient_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX patient_messages_conversation_created_idx ON public.patient_messages (conversation_id, created_at DESC);
CREATE INDEX patient_messages_sender_id_idx ON public.patient_messages (sender_id);
CREATE POLICY patient_messages_read_own_or_staff ON public.patient_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patient_conversations AS conversations
      WHERE conversations.id = patient_messages.conversation_id
        AND conversations.patient_user_id = (select auth.uid())
    )
    OR (select public.has_role((select auth.uid()), 'staff'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  );
CREATE POLICY patient_messages_insert_as_self ON public.patient_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (select auth.uid())
    AND (
      (
        sender_role = 'patient'
        AND EXISTS (
          SELECT 1 FROM public.patient_conversations AS conversations
          WHERE conversations.id = patient_messages.conversation_id
            AND conversations.patient_user_id = (select auth.uid())
        )
      )
      OR (
        sender_role = 'staff'
        AND (
          (select public.has_role((select auth.uid()), 'staff'::public.app_role))
          OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
        )
      )
    )
  );