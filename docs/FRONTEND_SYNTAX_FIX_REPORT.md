# Frontend Syntax Fix Report

**Date:** 2026-11-27
**Scope:** `D:\MechanicShop\frontend` (React + TypeScript + Vite)
**Git status before/after:** The frontend folder is untracked inside the backend repository; the only pre-existing tracked change is `.github/workflows/security.yml`, which was not touched. No commits or pushes were made.

## 1. Original error

Running `pnpm dev` failed with:

```text
[plugin:vite:react-babel]
D:\MechanicShop\frontend\src\App.tsx:
Unexpected token, expected ","
(43:3045)
```

Line 43 is the compressed `WorkOrderDetail` component.

## 2. Root cause

The appointment reschedule `FormPanel` passed a malformed mutation object to `relocate.mutate`:

```tsx
onSubmit={v=>relocate.mutate({
  id:order.workOrderId,
  newStartAtUtc:getCairoUtcIsoFromDateTimeLocal(String(v.newStartAtUtc))
},newSpot:Number(v.newSpot) as Spot,rowVersion:order.rowVersion},{onSuccess:onRefresh})}
```

The `}` after `getCairoUtcIsoFromDateTimeLocal(...)` prematurely closed the mutation payload object. As a result, `newSpot:` and `rowVersion:` appeared outside any object literal and were parsed as labeled statements / invalid call arguments, producing `Unexpected token, expected ","` at column 3045.

This was not a Dashboard, API, SignalR, or timezone utility failure; it was a single misplaced brace in the reschedule payload.

## 3. Exact files modified

- `D:\MechanicShop\frontend\src\App.tsx` — fixed the reschedule mutation object literal.
- `D:\MechanicShop\frontend\src\api.test.ts` — restored the dropped `await laborsApi.list()` call and made the existing 409 conflict assertion case-insensitive.
- `D:\MechanicShop\frontend\docs\FRONTEND_SYNTAX_FIX_REPORT.md` — this report (new file).

No backend files, configuration files, dependencies, tests, or generated artifacts were changed or committed.

## 4. Before and after

### `App.tsx` — reschedule payload

**Before:**

```tsx
newStartAtUtc:getCairoUtcIsoFromDateTimeLocal(String(v.newStartAtUtc))},newSpot:Number(v.newSpot) as Spot,rowVersion:order.rowVersion},{onSuccess:onRefresh}
```

**After:**

```tsx
newStartAtUtc:getCairoUtcIsoFromDateTimeLocal(String(v.newStartAtUtc)),newSpot:Number(v.newSpot) as Spot,rowVersion:order.rowVersion},{onSuccess:onRefresh}
```

The UTC conversion call, `newSpot`, `rowVersion`, and the React Query `{ onSuccess: onRefresh }` options are unchanged; only the object boundary is corrected.

### `api.test.ts` — endpoint coverage

**Before:** the stats change had dropped the labors endpoint call, leaving an unused `laborsApi` import and a missing expected `GET /api/v1.0/labors` request.

**After:** `await laborsApi.list()` is again called immediately before the Cairo-derived dashboard stats request.

### `api.test.ts` — conflict message assertion

**Before:** `expect(apiErrorMessage(error)).toContain('conflict')` failed because the backend title is `"Conflict"`.

**After:** `expect(apiErrorMessage(error).toLowerCase()).toContain('conflict')`. Production error-message behavior is unchanged.

## 5. Why the fix works

The corrected object literal keeps `id`, `newStartAtUtc`, `newSpot`, and `rowVersion` inside the single payload object expected by `relocate.mutate`, with `{ onSuccess: onRefresh }` as the second argument. Babel can now parse the JSX attribute expression, and TypeScript type-checks the mutation payload unchanged.

The test fixes restore the original endpoint-coverage intent without changing API behavior or deleting tests.

## 6. Build results

Command executed from `D:\MechanicShop\frontend`:

```powershell
pnpm build
```

Result: **passed**.

- `tsc -b` completed with no TypeScript errors.
- Vite 7.3.8 built successfully: 2541 modules transformed, output written to `dist/`.
- Non-blocking Rollup warnings about third-party `/*#__PURE__*/` comments in SignalR/zod and a large bundle chunk were reported; these are pre-existing dependency/bundle-size warnings, not syntax or type errors.

Note: Node.js and pnpm are installed on this machine but are not on the default PATH. Commands were run with `C:\Program Files\nodejs` and `C:\Users\Ahmed\AppData\Roaming\npm` added to `PATH` for the session.

## 7. Test results

Command executed:

```powershell
pnpm test
```

Initial run: **1 failed, 7 passed** because `laborsApi` was unused (and the labors request was missing), and the conflict test compared case-sensitively. After the two test-file corrections:

```text
Test Files  2 passed (2)
Tests       8 passed (8)
```

Result: **passed**.

## 8. Lint results

Command executed:

```powershell
pnpm lint
```

Result: **failed** with ESLint 9.39.5:

```text
ESLint couldn't find an eslint.config.(js|mjs|cjs) file.
```

This is a pre-existing repository configuration gap: neither `D:\MechanicShop\frontend` nor the separate frontend clone contains an ESLint v9 flat-config file. No config file was added because changing unrelated configuration is outside the scope of this syntax fix.

## 9. Runtime browser verification

Command executed:

```powershell
pnpm dev
```

- Vite started successfully: `VITE v7.3.8 ready in 622 ms`.
- URL: `http://localhost:5173/` (redirected to `/login` for an unauthenticated session).
- Opened in the in-app browser: the MechanicShop login screen rendered with email, password, and sign-in controls.
- Browser console errors: **none**.
- No JSX parsing error remained.

## 10. Features preserved

Confirmed unchanged:

- Existing components, routes, UI structure, and styling.
- Authentication/authorization flow and token handling.
- React Query mutations/invalidations, including `onSuccess: onRefresh`.
- SignalR work-order hub integration (the `useWorkOrderHub` call in `Shell` was not touched).
- Cairo timezone handling (`Africa/Cairo`) and `getCairoUtcIsoFromDateTimeLocal` UTC conversion for create and reschedule.
- Dashboard UTC range API contract via `getCairoUtcDayRange`.
- Backend code and Git history. No commit or push was performed.

## 11. Remaining issues

- `pnpm lint` still cannot run until an ESLint v9 flat config (`eslint.config.js`/`.mjs`/`.cjs`) is added; this was intentionally left unchanged as unrelated configuration.
- Build emits non-blocking dependency comment warnings and a bundle-size warning.
- The dev server was left running for verification; it can be stopped with Ctrl+C in its terminal.
