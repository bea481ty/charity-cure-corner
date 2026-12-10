import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { getNigeriaDateKey, hasStaffAccess } from "@/lib/patient-records.access";
import {
  messageInputSchema,
  patientChatProfileInputSchema,
  patientInputSchema,
  staffProfileInputSchema,
  visitInputSchema,
} from "@/lib/patient-records.schemas";

type RecordsClient = SupabaseClient<Database>;
type PatientRow = Database["public"]["Tables"]["patients"]["Row"];
type VisitRow = Database["public"]["Tables"]["patient_visits"]["Row"];
type ChatMessageRow = Database["public"]["Tables"]["patient_messages"]["Row"];
type PatientChatProfileRow = Database["public"]["Tables"]["patient_profiles"]["Row"];
type PatientConversationRow = Database["public"]["Tables"]["patient_conversations"]["Row"];
type StaffProfileRow = Database["public"]["Tables"]["staff_profiles"]["Row"];
type AppRole = Database["public"]["Enums"]["app_role"];

async function roleValue(client: RecordsClient, userId: string, role: AppRole): Promise<boolean> {
  const { data, error } = await client.rpc("has_role", { _user_id: userId, _role: role });
  if (error) throw new Error("Unable to verify account access.");
  return data === true;
}

async function accountRoles(client: RecordsClient, userId: string): Promise<string[]> {
  const [staff, admin] = await Promise.all([
    roleValue(client, userId, "staff"),
    roleValue(client, userId, "admin"),
  ]);
  return [staff ? "staff" : "", admin ? "admin" : ""].filter(Boolean);
}

async function assertStaff(client: RecordsClient, userId: string): Promise<void> {
  if (!hasStaffAccess(await accountRoles(client, userId))) {
    throw new Error("Staff access is required to view patient records.");
  }
}

async function assertPatientAccount(client: RecordsClient, userId: string): Promise<void> {
  if (hasStaffAccess(await accountRoles(client, userId))) {
    throw new Error("Staff accounts use the staff workspace.");
  }
}

function safeSearchValue(value: string): string {
  return value
    .replace(/[^\p{L}\p{N}\s+.-]/gu, "")
    .trim()
    .slice(0, 100);
}

export const getPatientDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.supabase, context.userId);
    const today = getNigeriaDateKey(new Date());

    const [patientCount, recentPatients] = await Promise.all([
      context.supabase.from("patients").select("id", { count: "exact", head: true }),
      context.supabase
        .from("patients")
        .select("id, full_name, age, phone_number, created_at, updated_at")
        .order("created_at", { ascending: false })
        .limit(6),
    ]);

    if (patientCount.error || recentPatients.error) {
      throw new Error("Unable to load the patient dashboard.");
    }

    const todayPatientIds = new Set<string>();
    let offset = 0;
    while (true) {
      const { data, error } = await context.supabase
        .from("patient_visits")
        .select("patient_id")
        .eq("visit_date", today)
        .range(offset, offset + 999);
      if (error) throw new Error("Unable to load today's patient count.");
      for (const visit of data ?? []) todayPatientIds.add(visit.patient_id);
      if ((data?.length ?? 0) < 1000) break;
      offset += 1000;
    }

    return {
      totalPatients: patientCount.count ?? 0,
      todayPatients: todayPatientIds.size,
      recentPatients: recentPatients.data ?? [],
    };
  });

export const searchPatients = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => input)
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const query = safeSearchValue(data.query);
    let request = context.supabase
      .from("patients")
      .select("id, full_name, age, phone_number, created_at, updated_at")
      .order("full_name", { ascending: true })
      .limit(100);

    if (query) {
      request = request.or(`full_name.ilike.%${query}%,phone_number.ilike.%${query}%`);
    }

    const { data: patients, error } = await request;
    if (error) throw new Error("Unable to search patient records.");
    return patients ?? [];
  });

export const getPatientRecord = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { patient_id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: patient, error: patientError } = await context.supabase
      .from("patients")
      .select("*")
      .eq("id", data.patient_id)
      .maybeSingle();
    if (patientError || !patient) throw new Error("Patient record was not found.");

    const visits: VisitRow[] = [];
    let offset = 0;
    while (true) {
      const { data: page, error } = await context.supabase
        .from("patient_visits")
        .select("*")
        .eq("patient_id", data.patient_id)
        .order("visit_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(offset, offset + 999);
      if (error) throw new Error("Unable to load visit history.");
      visits.push(...(page ?? []));
      if ((page?.length ?? 0) < 1000) break;
      offset += 1000;
    }

    return { patient, visits };
  });

export const createPatient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => patientInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: patient, error } = await context.supabase
      .from("patients")
      .insert({ ...data, created_by: context.userId, updated_by: context.userId })
      .select("*")
      .single();
    if (error || !patient) throw new Error("Unable to save this patient record.");
    return patient;
  });

export const updatePatient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    patientInputSchema.extend({ patient_id: patientInputSchema.shape.full_name.uuid?.() }).safeParse(input),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { patient_id, ...patientData } = data;
    const { data: patient, error } = await context.supabase
      .from("patients")
      .update({ ...patientData, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq("id", patient_id)
      .select("*")
      .maybeSingle();
    if (error || !patient) throw new Error("Unable to update this patient record.");
    return patient;
  });

export const deletePatient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { patient_id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: deleted, error } = await context.supabase
      .from("patients")
      .delete()
      .eq("id", data.patient_id)
      .select("id")
      .maybeSingle();
    if (error || !deleted) throw new Error("Unable to delete this patient record.");
    return { id: deleted.id };
  });

export const addPatientVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => visitInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: visit, error } = await context.supabase
      .from("patient_visits")
      .insert({ ...data, created_by: context.userId })
      .select("*")
      .single();
    if (error || !visit) throw new Error("Unable to save this visit.");
    return visit;
  });

export const getStaffProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("staff_profiles")
      .select("user_id, full_name, job_title, preferences, created_at, updated_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Unable to load your staff profile.");
    return data ?? {
      user_id: context.userId,
      full_name: "",
      job_title: "Staff",
      preferences: {},
      created_at: "",
      updated_at: "",
    };
  });

export const saveStaffProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => staffProfileInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: profile, error } = await context.supabase
      .from("staff_profiles")
      .upsert(
        {
          user_id: context.userId,
          full_name: data.full_name,
          job_title: data.job_title,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("user_id, full_name, job_title, preferences, created_at, updated_at")
      .single();
    if (error || !profile) throw new Error("Unable to save your staff profile.");
    return profile;
  });

export const ensurePatientChatAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => patientChatProfileInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPatientAccount(context.supabase, context.userId);
    const { data: profile, error: profileError } = await context.supabase
      .from("patient_profiles")
      .upsert(
        {
          user_id: context.userId,
          full_name: data.full_name,
          phone_number: data.phone_number,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("user_id, full_name, phone_number, created_at, updated_at")
      .single();
    if (profileError || !profile) throw new Error("Unable to set up your patient chat profile.");

    let { data: conversation, error: conversationError } = await context.supabase
      .from("patient_conversations")
      .select("id, patient_user_id, created_at")
      .eq("patient_user_id", context.userId)
      .maybeSingle();
    if (conversationError) throw new Error("Unable to open your conversation.");
    if (!conversation) {
      const created = await context.supabase
        .from("patient_conversations")
        .insert({ patient_user_id: context.userId })
        .select("id, patient_user_id, created_at")
        .single();
      conversation = created.data;
      conversationError = created.error;
    }
    if (conversationError || !conversation) throw new Error("Unable to open your conversation.");
    return { profile, conversation };
  });

export const getMyPatientConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertPatientAccount(context.supabase, context.userId);
    const [{ data: profile, error: profileError }, { data: conversation, error: conversationError }] =
      await Promise.all([
        context.supabase
          .from("patient_profiles")
          .select("user_id, full_name, phone_number, created_at, updated_at")
          .eq("user_id", context.userId)
          .maybeSingle(),
        context.supabase
          .from("patient_conversations")
          .select("id, patient_user_id, created_at")
          .eq("patient_user_id", context.userId)
          .maybeSingle(),
      ]);
    if (profileError || conversationError || !profile || !conversation) {
      throw new Error("Your patient chat account is not ready yet. Sign out and sign in again.");
    }

    const { data: messages, error: messageError } = await context.supabase
      .from("patient_messages")
      .select("id, conversation_id, sender_id, sender_role, body, created_at")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (messageError) throw new Error("Unable to load your messages.");
    return { profile, conversation, messages: (messages ?? []).reverse() };
  });

export const sendPatientMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => messageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPatientAccount(context.supabase, context.userId);
    const { data: conversation, error: conversationError } = await context.supabase
      .from("patient_conversations")
      .select("id")
      .eq("id", data.conversation_id)
      .eq("patient_user_id", context.userId)
      .maybeSingle();
    if (conversationError || !conversation) throw new Error("Conversation not found.");
    const { data: message, error } = await context.supabase
      .from("patient_messages")
      .insert({
        conversation_id: data.conversation_id,
        sender_id: context.userId,
        sender_role: "patient",
        body: data.body,
      })
      .select("id, conversation_id, sender_id, sender_role, body, created_at")
      .single();
    if (error || !message) throw new Error("Unable to send your message.");
    return message;
  });

export const getPatientInbox = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: conversations, error } = await context.supabase
      .from("patient_conversations")
      .select("id, patient_user_id, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Unable to load the patient inbox.");
    const rows = conversations ?? [];
    if (rows.length === 0) return [];

    const userIds = rows.map((row) => row.patient_user_id);
    const conversationIds = rows.map((row) => row.id);
    const [profilesResult, messagesResult] = await Promise.all([
      context.supabase
        .from("patient_profiles")
        .select("user_id, full_name, phone_number, created_at, updated_at")
        .in("user_id", userIds),
      context.supabase
        .from("patient_messages")
        .select("id, conversation_id, sender_id, sender_role, body, created_at")
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    if (profilesResult.error || messagesResult.error) {
      throw new Error("Unable to load patient conversations.");
    }
    const profileMap = new Map(
      (profilesResult.data ?? []).map((profile) => [profile.user_id, profile]),
    );
    const messageMap = new Map<string, ChatMessageRow>();
    for (const message of messagesResult.data ?? []) {
      if (!messageMap.has(message.conversation_id)) messageMap.set(message.conversation_id, message);
    }

    return rows.map((conversation) => ({
      conversation,
      profile: profileMap.get(conversation.patient_user_id) ?? null,
      latestMessage: messageMap.get(conversation.id) ?? null,
    }));
  });

export const getStaffConversation = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { conversation_id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: conversation, error: conversationError } = await context.supabase
      .from("patient_conversations")
      .select("id, patient_user_id, created_at")
      .eq("id", data.conversation_id)
      .maybeSingle();
    if (conversationError || !conversation) throw new Error("Conversation not found.");

    const [{ data: profile, error: profileError }, { data: messages, error: messagesError }] =
      await Promise.all([
        context.supabase
          .from("patient_profiles")
          .select("user_id, full_name, phone_number, created_at, updated_at")
          .eq("user_id", conversation.patient_user_id)
          .maybeSingle(),
        context.supabase
          .from("patient_messages")
          .select("id, conversation_id, sender_id, sender_role, body, created_at")
          .eq("conversation_id", conversation.id)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
    if (profileError || messagesError) throw new Error("Unable to load this conversation.");
    return { conversation, profile, messages: (messages ?? []).reverse() };
  });

export const sendStaffMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => messageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context.supabase, context.userId);
    const { data: message, error } = await context.supabase
      .from("patient_messages")
      .insert({
        conversation_id: data.conversation_id,
        sender_id: context.userId,
        sender_role: "staff",
        body: data.body,
      })
      .select("id, conversation_id, sender_id, sender_role, body, created_at")
      .single();
    if (error || !message) throw new Error("Unable to send your reply.");
    return message;
  });

export type PatientSummary = Pick<PatientRow, "id" | "full_name" | "age" | "phone_number" | "created_at" | "updated_at">;
export type PatientRecord = PatientRow;
export type VisitRecord = VisitRow;
export type StaffProfile = StaffProfileRow;
export type PatientChatProfile = PatientChatProfileRow;
export type PatientConversation = PatientConversationRow;
export type PatientMessage = ChatMessageRow;