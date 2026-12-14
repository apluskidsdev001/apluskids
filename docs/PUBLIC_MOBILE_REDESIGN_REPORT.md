# Public mobile redesign report

Date: 23 October 2026. Branch: `ui/public-mobile-refresh`.

## Scope and integrity

Only public frontend presentation, browser tests and this report were changed in this task. `aplus_kids_web/` is the Next.js frontend; `aplus_kids_api/` is the protected Spring Boot backend. No backend commands, migrations, database mutations, deployment commands or real form submissions were run.

The workspace already contained extensive uncommitted changes, including earlier backend work. These were preserved. Before editing, SHA-256 checksums were recorded for 279 protected files covering backend sources/configuration/dependencies, deployment files, the complete admin component directory, frontend API/auth utilities, package files and Next.js configuration. The end-of-task comparison found **zero changed protected files**. Git still shows pre-existing backend changes relative to HEAD; those are not changes made by this redesign. No backend files were added, removed, renamed or moved by this task.

API endpoint URLs, HTTP methods, request/response contracts, authentication tokens, validations, content publication, permissions and upload processing were not changed. The new header buttons use the existing handlers and enabled navigation configuration. No API client, data model, shared authentication utility or content state hook was edited. The only presentation logic change is to the mobile Menu active indicator: it no longer also highlights when the current page is already represented by a visible bottom-navigation tab.

## Public pages and presentation

- Home: playful hero badge, readable copy and actions, compact two-column shortcut tiles, full-width Live TV card, horizontal program/event/schedule cards.
- Watch: mobile typography, search sizing, filter touch targets and program cards; existing search/filter/schedule logic retained.
- Kids Zone: mobile hero spacing and section typography, preserving all section visibility conditions.
- Market: two-column mobile catalog, card sizing and an inline catalog-only notice. Product dialogs receive an accessible dialog label.
- Kids Champ: mobile chat height, form readability, touch targets and panel styling; upload and tracking behavior retained.
- Birthdays: mobile preview styling and inline restriction notice. The existing inert preview and unavailable bookings/payments remain unchanged.
- About/Info: mobile presentation scope, section spacing and existing responsive story presentation retained. `/info` continues redirecting to `/about-us`.
- Login/Register: mobile card surfaces, spacing, readable input sizes and submit targets; authentication behavior retained.
- Shared public header, bottom navigation, event dialog, footer and profile panels: consistent mobile spacing, safe-area handling, focus outlines and reduced-motion support.

All new CSS rules are scoped under `.public-mobile-site` and below the existing 1024px laptop breakpoint. Admin paths receive no public scope. The desktop styling remains governed by the existing classes. There are no production mock records; test fixtures live only in the browser regression script.

## Files changed by this task

All paths below are relative to `aplus_kids_web/`:

| File | Change |
| --- | --- |
| `src/app/layout.tsx` | Import public stylesheet and add presentation scope around existing public content |
| `src/app/public-mobile.css` | Public-only mobile design, responsive controls, safe-area and reduced-motion styles |
| `src/components/layout/PublicPresentation.tsx` | Exclude admin paths from public style scope |
| `src/components/taskBar/TaskBar.tsx` | Mobile header actions using existing handlers; style hooks, active markup and indicator |
| `src/components/home/sections/HeroSection.tsx` | Style hooks and decorative badge; original published hero data retained |
| `src/components/home/sections/Shortcuts.tsx` | Style hooks for shortcut/live cards |
| `src/components/trailers/TrailersSection.tsx` | Mobile section style hook |
| `src/components/specialEvents/SpecialEventsSection.tsx` | Mobile section style hook |
| `src/components/specialEvents/SpecialEventPopup.tsx` | Mobile dialog hook and accessible dialog attributes |
| `src/components/tvSchedule/TVScheduleSection.tsx` | Mobile section/schedule style hooks |
| `src/components/watch/Watch.tsx` | Public mobile page style hook |
| `src/components/kids-zone/KidsZonePage.tsx` | Public mobile page style hook |
| `src/components/market/Market.tsx` | Public mobile page style hook |
| `src/components/market/MarketPage/Products.tsx` | Mobile product-grid style hook |
| `src/components/market/ProductDetails/ProductDetails.tsx` | Accessible dialog role and label |
| `src/components/about_us/AboutUsPage.tsx` | Public mobile page style hook |
| `src/components/auth/LoginPage.tsx` | Presentation-only data attributes for public/embedded styling |
| `src/components/auth/RegisterPage.tsx` | Presentation-only data attributes for public/embedded styling |
| `src/app/birthdays/page.tsx` | Restriction notice style hook; inert preview retained |
| `src/app/market/page.tsx` | Catalog preview notice style hook |
| `scripts/test-header-navigation.mjs` | Update selector to the named navigation landmark |
| `scripts/mobile-ui-regression.mjs` | Isolated browser regression and screenshot checks |

`docs/PUBLIC_MOBILE_REDESIGN_REPORT.md` and `docs/mobile-redesign/` contain this report and QA evidence. Next.js/TypeScript generated build output may also differ after the requested checks; no generated backend output was touched.

## Baseline and routes

Before implementation: production build, ESLint and all five header-navigation tests passed. A baseline mobile screenshot was captured. Existing public routes were recorded: `/`, `/watch`, `/kids-zone`, `/kids-champ`, `/birthdays`, `/market`, `/about-us`, `/about_us`, `/info`, `/search`, `/login`, `/register`, `/profile`, `/verify-email`, `/reset-password`, `/admin-invitation`. No route was added, removed or renamed.

Integration points inspected: `utils/auth.ts`, `utils/backendActivity.ts`, published content provider/boundaries and display hook, navigation settings hook, Kids Champ upload/tracking, Watch program/schedule data, events and advertisements. Existing components and handlers were retained.

## Validation

- Production `npm run build`: passed, including TypeScript and prerendering.
- `npm run lint`: passed.
- `npm run test:header-navigation`: 5 passed.
- Browser regression: 21 passed against the running frontend, with every browser API request intercepted. Test POSTs were answered by fixtures and never reached a backend. Server-rendered content can perform the existing read-only API fetches; an existing publish event was dispatched in the isolated browser to exercise refreshed fixture data.
- Published hero data, active/inactive events and schedule data were verified. An event was opened and closed. Existing Live link destination was verified.
- Search dialog, guest login modal, Watch search/type filters, hidden program behavior, Kids Zone disabled-section behavior and admin-disabled header/shortcut visibility were verified.
- Kids Champ sent the existing multipart POST with photo/manualDetails/countryCode, displayed the mocked tracking code, then loaded its status through the existing tracking URL.
- Login preserved its POST payload and displayed the API error response. Existing automatic refresh calls were intercepted too.
- Birthday preview restriction, Market category filtering and product dialog, and exclusion of the public style scope from admin routes were checked.
- Chromium screenshots were rendered and inspected at 320, 390, 768 and 1440px. Narrow-layout overflow checks cover Watch, Kids Zone, Market, About, Login, Register, Kids Champ and Birthdays. This is browser emulation, not physical-device testing.

## Existing limitations and verification boundaries

1. Birthday booking/payment integration is already unavailable. The route deliberately renders an inert preview. It was not enabled or bypassed.
2. Market is already a catalog preview; cart, checkout and payments remain unavailable.
3. `/search` remains the existing unavailable placeholder; the header search dialog and Watch search work as before.
4. Kids Champ country names produce an existing server/browser hydration warning because their Intl display names differ (for example Falkland Islands). A hydration error was reproduced against the untouched production baseline before this redesign. The source utility is checksum-identical. The browser report records this known warning separately; no validation or hydration behavior was disabled in production.
5. Successful real login/registration, real Kids Champ submissions, account-security actions, admin mutations, third-party video/live stream availability, email delivery and database persistence were not exercised against live services. Fixtures verify browser behavior and contracts, not real service availability. All API/backend code is byte-identical to the task baseline.
6. The build retains the existing warning that published Kids Zone content was unavailable during server generation and used its configured fallback.

## Screenshots and repeatable browser command

- [Home, mobile](mobile-redesign/home-390.png)
- [Home, narrow mobile](mobile-redesign/home-320.png)
- [Home, tablet](mobile-redesign/home-768.png)
- [Home, desktop](mobile-redesign/home-1440.png)
- [Watch](mobile-redesign/watch-390.png)
- [Market](mobile-redesign/market-320.png)
- [Kids Champ](mobile-redesign/kids-champ-390.png)
- [Login](mobile-redesign/login-390.png)
- [Register](mobile-redesign/register-320.png)
- [About](mobile-redesign/about-us-320.png)
- [Birthday preview](mobile-redesign/birthday-390.png)

The browser harness uses an external Playwright installation to avoid changing project dependencies. With the frontend running, execute from `aplus_kids_web`:

```powershell
$env:PLAYWRIGHT_MODULE="$env:TEMP\aplus-mobile-qa\node_modules\playwright"
$env:MOBILE_QA_URL="http://localhost:3000"
$env:MOBILE_QA_OUTPUT="$env:TEMP\aplus-mobile-results"
node scripts/mobile-ui-regression.mjs
```

The harness requires Chromium installed for that Playwright version. Its API fixtures are test-only; do not put them in production components.
