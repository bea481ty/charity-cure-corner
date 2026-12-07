# Charity Cure Corner Patient Records

## Goal
Build a private, persistent patient-record workspace alongside the existing pharmacy storefront, without replacing the customer shop.

## Plan
1. Enable Lovable Cloud and password sign-in. Keep registration closed in the app; staff access is owner-managed.
2. Store patients, dated visits, and patient conversations in private database tables. Enforce staff authentication and row-level access on every read and change.
3. Add a staff sign-in and dashboard with total patients, today's visits, recent patients, and quick name/phone search.
4. Add patient create/edit/delete, a patient profile with complete visit history, and visit entry for symptoms, diagnosis, medicines, dosage, payment, and next visit.
5. Add per-patient in-app messaging, WhatsApp contact, and print/export of an individual record.
6. Use a clean, phone-friendly light-green, cream, and orange style with Charity Cure Corner branding; preserve existing shop pages.
7. Test record validation, access controls, dashboard/search, patient and visit workflows, messaging, print output, and desktop/mobile layouts.

## Technical details
- Use Lovable Cloud authentication and database; keep patient and visit data server-validated and protected by database row-level security.
- Use validated inputs for patient, visit, and message changes; keep private medical information out of public routes and logs.
- Email/password only is the current default. Staff accounts will be provisioned by the owner; no public staff registration.
- The chat experience will follow the user's choice between a staff-only conversation log and patient accounts before that part is built.
- Verify locally and against the connected Cloud project where credentials and a provisioned staff account permit; report any access setup still needed.
