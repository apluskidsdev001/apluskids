# Watch editor: schedule ordering and category updates

The TV Schedule editor now supports dragging its six-dot handles with mouse or touch. Dropping onto another slot moves the entire entry, preserving its ID, time, title and video association. Arrow buttons remain available. Reordering updates the current day's local draft; Publish persists the existing weekly schedule payload through the existing site-content API. Other days and time-based current-program selection are unchanged.

Category fixes:

- Watch opts into fresh public settings reads on initial load, tab focus and becoming visible. This resolves a cached server snapshot masking a recently published category change.
- An explicit empty category/video list remains empty; defaults are used only when no configuration is available.
- Custom names are supported, and removing or renaming the selected category safely returns the public filter to All.
- Renaming a category continues updating its assigned videos and now also updates any open video form. The displayed category and saved category match for new videos, including after renaming/removing the default category.
- Empty/duplicate names and the reserved All filter name receive clear validation messages.
- An admin browser with no local Watch draft loads the current published configuration before enabling the editor. Existing local drafts take precedence.
- Failed public refreshes retain the last successful Watch settings. Other users of the shared hooks retain their existing behavior because these changes are opt-in.

Changed frontend files: `components/admin/WatchAdmin.tsx`, new `components/admin/ScheduleDragHandle.tsx`, `components/admin/useAdminStorage.ts`, `components/watch/Watch.tsx`, and new `scripts/watch-admin-regression.mjs`, all under `aplus_kids_web/src` or `aplus_kids_web/scripts` as appropriate. No backend, database, API/auth utility, deployment configuration or dependencies were changed. Existing API URLs, HTTP methods and JSON payload shapes are retained.

Validation: production Next.js build and ESLint passed. Isolated Chromium tests with all API calls intercepted verified mouse and touch dragging, persistence after draft reload, published ordering on the public weekly schedule, isolation of other days, category renaming and filtering, assignment of a new uploaded video after rename, focus refresh, removal of all categories/videos, and initialization from published settings with no local draft. No test published to a live backend.

Use: drag schedule rows or edit categories, then click Publish. Save draft alone does not change the public site. Public Watch pages fetch current settings on loading or returning to the tab.
