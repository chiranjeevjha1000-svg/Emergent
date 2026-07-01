# PropPulse — Product Requirements Document

## Original Problem Statement
Micro-SaaS ("PropPulse") for small landlords (1–50 units) to cut median 13.1-day repair resolution via automated maintenance triage, vendor dispatch, unified chat, and a compliance ledger. Mobile-first React SPA + FastAPI + MongoDB.

## Architecture
- **Backend**: FastAPI + Motor (MongoDB). JWT auth (Bearer + httpOnly cookie). All routes prefixed `/api`.
- **Frontend**: React 19 SPA + Tailwind + shadcn/ui. Sonner toasts. React Router v7.
- **Integrations**: Emergent object storage (photos/videos), Twilio SMS wired in MOCK mode (`MOCK_SMS=true`).
- **Design**: Swiss high-contrast light theme, Outfit + IBM Plex Sans, Brilliant Blue #1e3a8a + Rose #ef4444.

## User Personas
1. **Landlord** (Sarah Mitchell demo): manages 1–50 units. Full command center access.
2. **Tenant** (James Carter, Priya Shah, Marcus Lee, Elena Rodriguez): reports issues, tracks status, chats with landlord.

## Core Requirements (static)
- Tenant Quick-Issue portal (BOTH token-based public link AND authenticated tenant login) with photo/video upload and 4 categories.
- Landlord Command Center with severity scores, filters, auto-triage (Plumbing/HVAC → High).
- Audit trail (Issue Reported → Vendor Dispatched → Resolved) with timestamps.
- Unified chat per work order (landlord ↔ tenant ↔ vendor).
- Ledger + India GST flag (₹7,500/month threshold).
- SMS notifications on status changes (mocked).

## Implemented (as of Jun 30 2026)
- ✅ JWT auth: `/api/auth/login`, `/api/auth/register`, `/api/auth/tenant-login`, `/api/auth/me`, `/api/auth/logout`
- ✅ Two separate login flows: `/login` (landlord), `/tenant/login` (tenant)
- ✅ Role-based route protection (`require_landlord`, `_require_tenant`)
- ✅ Landing page, Landlord Dashboard, Work Order Detail (Audit/Chat/Ledger tabs)
- ✅ Units mgmt, Vendors mgmt (grouped by category), Ledger summary with GST flags
- ✅ Tenant Home (authenticated) + Tenant Portal (token-based public)
- ✅ Emergent object storage for uploads; served through `/api/files/{path:path}`
- ✅ Auto-triage (Plumbing/HVAC → severity 8+; critical keywords bump to 10)
- ✅ Vendor dispatch, status transitions, audit trail
- ✅ Twilio SMS wired (MOCK_SMS=true logs to stderr)
- ✅ Seeded USA rental data: 4 units, 8 vendors across 4 categories, 5 sample work orders

## Test Credentials
Also in `/app/memory/test_credentials.md`.
- Landlord: `admin@proppulse.com` / `admin123` → `/login`
- Tenants (all password `tenant123`): james@example.com, priya@example.com, marcus@example.com, elena@example.com → `/tenant/login`

## Prioritized Backlog
- **P1**: Real Twilio SMS (needs user's Twilio keys — set MOCK_SMS=false + Twilio env vars)
- **P1**: Vendor mobile portal (currently vendor updates handled by landlord acting on their behalf)
- **P2**: Tenant registration flow (self-signup with landlord invite code)
- **P2**: Push notifications / WhatsApp bridge (currently SMS only)
- **P2**: Recurring maintenance schedules
- **P3**: Multi-landlord organizations, roles beyond landlord/tenant
- **P3**: Ratings & reviews of vendors after resolution
- **P3**: Export ledger as PDF/CSV for tax filing

## Next Tasks
- Add real Twilio integration once user supplies credentials
- Add vendor login (`role: vendor`) parallel to tenant login
- Rich WhatsApp templates for status updates
