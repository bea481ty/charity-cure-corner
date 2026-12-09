# Charity Cure Corner Patient Records

## Goal
Build a private, persistent patient-record workspace alongside the existing pharmacy storefront, with secure patient accounts for in-app conversations.

## Plan
1. Keep the existing storefront and branding unchanged.
2. Provide password sign-in for staff, private staff profiles, and owner-managed staff access; keep public staff registration closed.
3. Use the existing private patient and visit tables to build a dashboard with total patients, today's visits, recent patients, and quick name/phone search.
4. Add patient create, edit, and delete; patient profiles with complete visit history; and visit entry for symptoms, diagnosis, medicines, dosage, payment, and next visit.
5. Add record printing/export and WhatsApp contact for patients.
6. Add patient accounts and per-patient conversations. Patients must only access their own conversation, and patient accounts must not expose clinical records.
7. Keep the workspace phone-friendly with Charity Cure Corner branding and a light-green, cream, and orange style.
8. Test staff and patient access boundaries, patient and visit workflows, messaging, print output, and desktop/mobile layouts.

## Decisions awaiting the user
- Patient account enrollment: staff invitation/linking code or open patient registration. Do not enable either flow until selected.
- First staff account email is still unanswered; sign-in can be built before an account is provisioned.

## Technical details
- Use Lovable Cloud authentication and authenticated server functions for staff operations; enforce staff/admin access in row-level policies.
- Keep staff profile details separate from roles. Patient identities and conversation policies must be separate from staff roles and clinical-record access.
- Validate patient, visit, and message changes; keep private medical information out of public routes and logs.