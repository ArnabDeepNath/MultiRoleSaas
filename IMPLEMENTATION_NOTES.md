# Feedback implementation and rollout

## Implemented

- Compact authentication and shared cards/layouts, accessible input labels, provider-profile back button, profile email fields, configurable original logo.
- Tutor state/city/area and minimum-rating filters; additional labelled tutor demo data; parent discovery and child-specific requests.
- Transport route ratings disabled in listing/detail UI and new-review rules; only administrator-verified transporters are offered for booking.
- Job Open/Closed availability filtering and owner close/reopen controls. Jobs have no rating model, so no artificial job-rating filter is added.
- Dashboard Add Child DOB with real-date/future-date validation; child deactivation/reactivation and consent-based linking/unlinking; child-specific service and transport views.
- Parent marketplace posting and seller-rating filters; student availed-services menu.
- Provider lead inbox with persisted enquiries/statuses; current-month net released escrow revenue, without counting service prices twice.
- Teacher-authored school updates (explicitly not represented as official school-approved notices).
- Provider document uploads and admin manual verification/rejection. New uploads reset verification to Pending.
- Admin driver provisioning, transporter assignment management, restricted driver console, real GPS, student check-in/out, parent/owner contact links, child-specific parent GPS subscriptions.
- Audience-specific subscription administration and selection, inactive drafts, unique role/tier IDs, preserved legacy records, atomic demo payment/profile updates, configurable post-payment welcome letter.
- Full school ERP with verified self-registration, Super Admin school review, school/teacher/parent/student memberships, academic years/classes/subjects, enrollments, teacher-class-subject access, attendance, conflict-checked timetables, homework/submissions, published exam results, fee invoices/partial receipts, official notices, transport links, reports, and deterministic demo fixtures.

## Required before rollout

1. Configure Firebase web environment variables and a Storage bucket. No `.env.local` was present during this implementation.
2. Validate Firestore/Storage rules in an emulator or staging project before deploying. This implementation environment has no Java runtime or Firebase CLI, so emulator validation could not run.
3. Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules` after validation. Authenticated document downloads use Firebase Storage `getBlob`; configure bucket CORS for your deployed origin. These are NOT public download-token links.
4. Existing administrators must already be provisioned securely. Public self-registration cannot grant SUPER_ADMIN or DRIVER under the new rules. The old automatic demo-admin bootstrap is therefore not supported against a fresh secured database. Seed demo data only in a dedicated development Firebase project with an already provisioned admin.
5. In Admin → Provider Verification, run **Migrate existing service access** once for existing requests. This creates access records used by provider rosters and legacy GPS subscriptions.
6. Configure each audience's approved prices and benefits in Admin → Subscription Plans. New role-specific subscriptions are intentionally unavailable until active plans exist. Existing BASIC/PRO/ENTERPRISE records are retained; no existing subscribers are repriced automatically.
7. Configure the original logo HTTPS URL and Birender's approved letter in Admin → Site Settings. The current wordmark and a truthful confirmation message remain the fallback; no original asset or business letter was fabricated.
8. Drivers register ordinary accounts, then an administrator converts an existing account to DRIVER for a transporter owner. Owners assign approved transport students and emergency contacts. Drivers must sign out/in after provisioning.
9. Manually approve transporters after reviewing their documents. Missing verification fields do not imply approval. New documents suspend booking/GPS access pending re-review.

## Explicit limitations / decisions still pending

- Payment confirmation is DEMO ONLY. This static-export frontend has no trusted payment webhook. Do not use client-written payment/subscription status as a production payment authority.
- Role-specific benefits are configurable descriptive text. Approved feature entitlements, usage limits and the commercial migration policy were not supplied; paid-feature enforcement is not claimed.
- Compact forms fit normal desktop viewports, but scrolling remains available on smaller screens and at zoom so fields are never clipped. Long lists remain scrollable.
- Browser GPS requires location permission and an open page. Locked-screen/background tracking is not guaranteed. Production driver tracking needs a mobile/background solution. Real accounts never fall back to simulated coordinates.
- Legacy teacher school/class audience matching uses exact registered school/class labels. New official circulars require a verified school and school-admin membership; teacher-authored updates remain explicitly labelled.
- School fee receipts support manual records and clearly labelled demo payments. Production fee collection requires a trusted backend/webhook, as with subscription payments.
- School membership links are never inferred solely from a legacy school-name string. Existing users must accept an invitation or be approved after requesting access with the school join code.
- Child deactivation preserves history and hides transport availability; it does not cancel contractual bookings, refunds or payments. Managed children are deactivated rather than unlinked so parents retain record access.
- Document categories are entered by providers because the required checklist and meaning of “Sale etc.” were not supplied.
- The existing transport-demand console still offers demand discovery and links to the stored enquiry inbox; enquiries from service profiles are the persisted follow-up pipeline. Contact release for demand leads requires a confirmed consent policy.

## Validation

Run from the repository root:

```sh
npm test
npm run test:logic
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

The tests cover monthly release boundaries, two-child transport independence, child deactivation, DOB validation, managed-child contact email, combined location/rating filters and audience-specific plan selection. School tests cover deterministic IDs, grade boundaries, fee statuses/balances, attendance summaries, timetable conflicts, and school role/plan mapping. TypeScript, ESLint, and the production static build (80 routes) also pass.
