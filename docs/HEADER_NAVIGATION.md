# Header navigation management

Open `/admin/header-navigation/` (Website Management ? Header Navigation). All eight controls have visibility switches. Drag the five main items, or use their up/down buttons. Save Changes writes visibility and order in one database transaction. Reset Unsaved Changes restores the last loaded/saved settings. Search, Live and Login / Sign up retain their right-side grouping. Labels, icons and destinations are displayed read-only to preserve existing behavior.

## Files

- `aplus_kids_api/src/main/resources/db/migration/V52__create_header_navigation.sql`: creates and seeds only the new table; historical migrations and database settings are unchanged.
- `aplus_kids_api/src/main/java/lk/apluskids/platform/navigation/`: JPA entity/repository, transactional service and controllers.
- `aplus_kids_api/src/main/java/lk/apluskids/platform/security/SecurityConfiguration.java`: permits anonymous GET of public navigation.
- `aplus_kids_web/src/components/taskBar/TaskBar.tsx`: existing desktop/mobile rendering now filters and orders configured items; original icon assets, button styling and dialogs remain.
- `aplus_kids_web/src/components/taskBar/navigationItems.ts`: existing icon and route catalog extracted from TaskBar.
- `aplus_kids_web/src/components/taskBar/useHeaderNavigation.ts`: validated public fetch, browser cache, refresh and preview messaging.
- `aplus_kids_web/src/components/admin/HeaderNavigationAdmin.tsx`, `AdminShell.tsx`, and `src/app/admin/header-navigation/page.tsx`: editor, sidebar entry and route.
- `aplus_kids_api/src/test/java/lk/apluskids/platform/navigation/HeaderNavigationTests.java`: six backend unit tests.
- `aplus_kids_web/scripts/test-header-navigation.mjs` and `package.json`: five rendering/validation tests and their command.

## API

All paths below start with `/api/v1`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/header-navigation` | Enabled items only; no timestamps or disabled configuration |
| GET | `/admin/header-navigation` | All eight settings |
| PUT | `/admin/header-navigation` | Atomic save: `{items: [{id, enabled}, ...], order: [five main IDs]}` |
| PATCH | `/admin/header-navigation/{id}/visibility` | `{enabled: true/false}` |
| PUT | `/admin/header-navigation/order` | `{order: [five main IDs]}` |

Admin endpoints require ROLE_ADMIN or ROLE_SUPER_ADMIN and pass through the existing active-account/membership filter. The service rejects unknown, duplicate, missing and null identifiers/settings. Routes are immutable through these APIs and constrained to the original internal destinations in the database. No component names or executable URLs are accepted. Hiding navigation does not change page access or authentication routes. The `profile` identifier controls the existing login/profile dialog button.

Public clients refresh every 15 seconds while visible and on focus; saves also notify same-origin tabs. Last known good settings remain on transient errors, with the original header as the first-visit fallback. Initial navigation waits for the cached or fetched configuration to avoid briefly displaying disabled buttons. The request timeout is four seconds. Empty enabled lists are valid and do not trigger the default fallback. The preview embeds the existing website header, accepts messages only from its same-origin parent, and does not persist unsaved settings.

## Validation completed

- Maven compilation: passed.
- `./mvnw.cmd -q -Dtest=HeaderNavigationTests test`: 6 passed.
- `npm run test:header-navigation`: 5 passed (desktop/mobile Watch visibility and restoration, ordering, actions, empty menus, unsafe data).
- `npm run build`: passed, including TypeScript and prerendering the new admin route.
- `npm run lint`: passed.

The backend tests use a mocked repository; frontend tests render the real TaskBar with controlled settings. They do not establish database restart persistence or browser pixel accuracy. PostgreSQL integration/restart tests and interactive browser drag/drop verification remain deployment checks because this session did not have a configured reconciliation database or browser test harness. No migration was manually applied and no database was reset. The build reported an existing Kids Zone published-content fallback.

## Deployment verification

Deploy/restart the API normally so Flyway applies V52, then deploy the frontend. Confirm the public endpoint returns eight seeded items and the admin editor loads. Disable Watch and the three action buttons, save, check desktop/mobile and refresh, then restart the API and verify persistence. Re-enable them and confirm their original destinations/dialog behavior. Check saved main ordering after refresh, and confirm guest/family writes return 401/403. Preview at desktop and mobile sizes. No screenshot reference was available in the attachment; implementation preserved the existing source styling.
