import { describe, expect, it } from "vitest";
import {
  getNigeriaDateKey,
  hasStaffAccess,
  normalizePatientWhatsappNumber,
} from "@/lib/patient-records.access";
import { patientInputSchema, visitInputSchema } from "@/lib/patient-records.schemas";

describe("patient-record access rules", () => {
  it("allows staff and admins but not patient accounts into clinical records", () => {
    expect(hasStaffAccess(["staff"])).toBe(true);
    expect(hasStaffAccess(["admin"])).toBe(true);
    expect(hasStaffAccess(["patient"])).toBe(false);
    expect(hasStaffAccess([])).toBe(false);
  });

  it("counts today's visits using Nigeria local time", () => {
    expect(getNigeriaDateKey(new Date("2026-12-08T23:30:00.000Z"))).toBe("2026-12-09");
  });

  it("formats a valid Nigerian patient number for WhatsApp", () => {
    expect(normalizePatientWhatsappNumber("0815 351 5916")).toBe("2348153515916");
  });
});

describe("patient and visit validation", () => {
  const patient = {
    full_name: "Princess Okafor",
    age: 24,
    gender: "Female",
    phone_number: "08000000000",
    address: "Agbor",
    blood_group: "O+",
    allergies: "",
    medical_history: "",
  };

  const visit = {
    patient_id: "8f780cec-91b1-44d1-b93f-14a1e2b46232",
    visit_date: "2026-12-09",
    complaint: "Headache",
    diagnosis: "",
    drugs_given: "",
    dosage: "",
    amount_paid: 0,
    next_visit_date: null,
  };

  it("requires a patient name", () => {
    expect(patientInputSchema.safeParse({ ...patient, full_name: "  " }).success).toBe(false);
  });

  it("rejects negative payments while allowing zero", () => {
    expect(visitInputSchema.safeParse({ ...visit, amount_paid: 0 }).success).toBe(true);
    expect(visitInputSchema.safeParse({ ...visit, amount_paid: -1 }).success).toBe(false);
  });
});