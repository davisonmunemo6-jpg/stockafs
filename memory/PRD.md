# AFS StockTrack — Product Requirements Document

## Overview
**AFS StockTrack** is a mobile-first daily fruit-bin inventory app for Allies Fruit Supply, a South African fruit packing operation. It manages loads from 10 known farms, tracks opening vs closing balances, supports FIFO deductions, soft-bin/rebin bookings, and end-of-day carry-over — all driven by either manual forms or a natural-language AI command bar.

## Stack
- **Frontend**: Expo (React Native) SDK 54, expo-router, react-native-safe-area-context, expo-print + expo-sharing for PDFs.
- **Backend**: FastAPI proxy with one endpoint `/api/ai/command` that calls Gemini 2.5 Flash via the Emergent LLM key (`emergentintegrations`).
- **Data store**: User-owned Supabase project (REST/PostgREST + Supabase Auth). The Expo app talks directly to Supabase using the anon key + per-user JWT obtained on sign-in. No data lives in MongoDB (that storage is unused).

## Screens
1. **Login** — citrus-illustration logo, email/password, Supabase Auth, sign-up fallback.
2. **Home / Dashboard** — day+date header, 3 stat cards (Opening / Closing / Loads-in-today), quick action buttons (Add Load, Deduct, Soft/Rebin, End-of-Day), recent activity feed.
3. **Stock Balance** — pixel-faithful balance table grouped by farm with the exact user-specified colour matrix. View toggles (CLOSING / FULL / DETAIL), eye-icon toggle for ↳ RBN & ↳ SOFT sub-rows, PDF export.
4. **Add Load** — farm dropdown (with “add new farm”), product chips, date picker, qty, optional fruit sizes.
5. **Deduct** — farm + product + qty with live FIFO preview before confirm.
6. **Soft / Rebin** — informational sub-row booking (does NOT change parent `current_qty`).
7. **End of Day** — summary card (opening, deducted, soft, rebins, closing), confirm closes the day and copies non-depleted balances as tomorrow’s opening stock; auto-generates PDF.
8. **History** — past stock-days grouped by month, with Open/Closed badge and opening→closing delta; tap to open read-only history detail using the same `BalanceTable` component.
9. **Settings** — account info, sign-out, farm management (admin), display toggles (sizes / include sub in totals).

## AI Command Bar
Pinned just above the bottom tab nav on every authenticated screen.
- User types → `/api/ai/command` → Gemini returns structured JSON → `executeAiAction` performs the action against Supabase.
- Supported actions: `ADD_LOAD`, `DEDUCT` (auto FIFO), `SOFT_BIN`, `REBIN`, `GET_BALANCE`, `END_DAY`, `EXPORT_PDF`, `QUERY`, `UNKNOWN`.

## Schema notes
The actual Supabase schema diverges slightly from the original spec; the app uses:
- `loads.label`, `loads.current_qty`, `loads.is_os`, `loads.is_depleted`, `loads.date_received` (NOT NULL)
- `stock_days.day_date`
- `soft_bins` and `rebins` require `farm_id` (not in the original spec but enforced by NOT NULL)
- `transactions` uses `action`, `qty_change`, `performed_by` (NOT `type`, `qty`, `created_by`)
- `profiles` has `email` instead of `full_name`; a DB trigger auto-creates a profile with role `staff` on sign-up — promote to admin via SQL.

## Key features delivered
- ✅ Exact balance table layout & colour palette
- ✅ Three view modes + eye-icon toggle
- ✅ FIFO deduction with preview
- ✅ Soft bin / rebin as indented italic sub-rows
- ✅ Auto-changed-cell amber highlight (`current_qty !== opening_qty`)
- ✅ End-of-day carry-over (non-depleted → tomorrow’s OS)
- ✅ Per-day history with read-only balance view + PDF export
- ✅ Natural-language AI command bar (Gemini 2.5 Flash)
- ✅ Manual forms for every action
- ✅ Auth (Supabase) with admin/staff role
- ✅ PDF export via expo-print + expo-sharing

## Known limitations / next steps
- **Real-time sync**: Currently uses pull-to-refresh + `useFocusEffect`. Supabase Realtime (websocket) not wired up — easy to add later.
- **Voice input on AI bar**: Text-only for now (Web Speech API doesn't work in Expo runtimes).
- **Offline cache**: No queued-actions yet; offline banner not implemented.
- **CSV export from Settings**: Listed in spec but not yet implemented.
- **Admin role promotion** requires one SQL statement after first sign-up (see `/app/memory/test_credentials.md`).
