import { z } from "zod";

const dateOnlySchema = z.string().date();

export const patientInputSchema = z.object({
  full_name: z.string().trim().min(1, "Enter the patient's name.").max(160),
  age: z.number().int().min(0).max(125).nullable(),
  gender: z.string().trim().min(1).max(40),
  phone_number: z.string().trim().max(40),
  address: z.string().trim().max(500),
  blood_group: z.string().trim().max(20),
  allergies: z.string().trim().max(3000),
  medical_history: z.string().trim().max(6000),
});

export const visitInputSchema = z.object({
  patient_id: z.string().uuid(),
  visit_date: dateOnlySchema,
  complaint: z.string().trim().min(1, "Enter the complaint or symptoms.").max(4000),
  diagnosis: z.string().trim().max(4000),
  drugs_given: z.string().trim().max(4000),
  dosage: z.string().trim().max(3000),
  amount_paid: z.number().min(0).max(1_000_000_000),
  next_visit_date: dateOnlySchema.nullable(),
});

export const staffProfileInputSchema = z.object({
  full_name: z.string().trim().min(1).max(160),
  job_title: z.string().trim().min(1).max(100),
});

export const patientChatProfileInputSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(160),
  phone_number: z.string().trim().max(40),
});

export const messageInputSchema = z.object({
  conversation_id: z.string().uuid(),
  body: z.string().trim().min(1, "Type a message first.").max(4000),
});

export type PatientInput = z.infer<typeof patientInputSchema>;
export type VisitInput = z.infer<typeof visitInputSchema>;
export type StaffProfileInput = z.infer<typeof staffProfileInputSchema>;
export type PatientChatProfileInput = z.infer<typeof patientChatProfileInputSchema>;
export type MessageInput = z.infer<typeof messageInputSchema>;