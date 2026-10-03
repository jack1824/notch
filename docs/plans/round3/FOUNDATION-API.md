# Round 3, phase 1: the store foundation (contract for the phase-2 builders)

Built 2026-10-03. Everything below is in place, typed, tested (`npm test`) and reads the live
store. Phase 2 builds the screens on it. Rules that still hold: server actions return
`ActionResult<T>` (`{ok:true,value}|{ok:false,error}`), never await one inside
`startTransition`, wrap calls in `settle()` (src/lib/saving.ts), nothing is hardcoded to the
prototype data, new screens use the accent token.

## 0. What changed underneath

- **Store step 5, `SEED_VERSION` 5** (not 4: the verification pass had already taken step 4
  for `fittings.measured`, and the live store was at 4). `MIGRATIONS[5]` =
  `upgradeToFive(tables, now)` in src/lib/store/migrations.ts. The live store
  (`.data/notch.json`) is upgraded: 948 sample events added, demo assets 701 and 702 gone,
  every other row kept (proven first on copies: `migrations.round3.test.ts`,
  `db.step5.test.ts`). The store before step 5 is kept at `.data/notch.pre-step5.json`.
- **Personas are students in the store.** The cookie (`PERSONA_COOKIE`, per instance) holds
  any username; `studentOf(t, username)` (src/lib/data/session.ts, re-exported from
  studio.ts) falls back to `NOTCH_DEFAULT_PERSONA`, then the store's first student. Removed:
  `PERSONAS`, `DEFAULT_PERSONA`, `isPersona`, `hasMockActivity`.
- **Mock content out of product paths:** `studioMock` now holds only `calendarEntries` and an
  empty `generatedAssets`. Gone: Front Row mock analytics, insights, This week, Someday,
  Opportunities, `STAGE_SUMMARY`, `ITEM_SKETCH`, `ASSET_DISPLAY`. `PLACEHOLDER_GARMENT` stays
  in src/lib/mock for /dev pages only. Pictures never carry a garment (`garment: null`; a
  picture without a file is a neutral tile in `color`). Tech pack and tool flats come from
  `garmentFor(lookName, title, description)` (src/lib/garment.ts).
- **Public pages load published pictures from `/api/portfolio/...`** (copies), the preview and
  PDFs from `/api/files/...`.
- Token `--night-2` `#2A2B31` (`bg-night-2`), in tokens.css, globals.css, DESIGN_SYSTEM.md.

## 1. Types (src/lib/types.ts and the engines' types)

| Type | Change |
|---|---|
| `Item` | `cutout_path: string \| null` (background-removed copy) |
| `ProjectStage` | `assistant_notes: StageAssistantNote[]`; new `StageAssistantNote { text; capability: AiActionCapability; ai_action_id: UUID \| null; added_at }` |
| `AppEvent` | `source: EventSource \| null` (landing only); `stage_ms: Record<StageKey, number> \| null` |
| `EventSource` | adds `"other"` (`search` reserved) |
| `AiAction` | `tokens_in_raw: number \| null` (logAiAction fills it from the pipeline) |
| `Fitting.photo_item_ids` | `(UUID \| null)[]`: slots front, side, back keep their place |
| `PrintExport` | `source_kind: PrintSourceKind` (`"item" \| "project_pdf" \| "tech_pack_pdf"`), `source_item_id: UUID \| null` |
| `CraftDoc` | `added_to_portfolio: boolean` |
| `Colorway` | `name: string \| null` |
| `Sample` | `title: string \| null`; `SampleDraft.title?` optional (left out keeps the title) |

## 2. Edits (pure, owner-checked, throw `EditError` with the sentence to show)

### src/lib/store/edits.ts (core)
- `updateProjectDetails(t, owner, projectId, { title?, description?, color?, due_date?, look_count? }, ctx)`: every field checked before any is saved; slug never changes. Errors: "Choose a color for the project.", "Enter the due date as a date, like 2026-10-14.", "Plan between 1 and 60 looks, or leave it empty.", "Give the project a name."
- `setProjectStatus(t, owner, projectId, "active" | "archived", ctx)`: Finished = archived.
- `setStageTitle(t, owner, projectId, key, title, ctx)`: 120 chars, "" clears.
- `syncHero(t, project)`: cover = first image of `final` by position (called by link/unlink/move on final and publish).
- `linkItems(t, owner, itemIds, projectId, key|null, ctx) → { added, already, refused }`: 1–50; a stage takes images only.
- `unlinkItem(...) → boolean`, `moveLinkedItem(..., toIndex, ctx)` (0 = first; "Use as cover").
- `paletteStageOf(t, project)`, `moodPaletteOf(t, project)`, `lockPaletteFromStage(t, owner, projectId, ctx)`, `removePaletteColor(t, owner, projectId, hex, ctx)`.
- `untagItem(t, owner, itemId, tag)`, `SOMEDAY_TAG = "Someday"` (with the existing `tagItem`).
- `replaceItemImage(t, owner, itemId, { storage_path, width?, height?, palette? }) → { item, removed: string[] }`.
- `setItemCutout(t, owner, itemId, storagePath) → previous|null`, `clearItemCutout(t, owner, itemId) → previous|null`.
- `checklistOf(project, stage)` exported (custom stages have no template list).
- `createProject` now sets `show_ai_log: true`. Constants: `MAX_DESCRIPTION 160`, `MAX_LOOKS 60`, `MAX_STAGE_BODY 20000`, `MAX_STAGE_TITLE 120`, `MAX_ITEMS_PER_ADD 50`.

### src/lib/store/edits-stages.ts
Rules: brief and final always on (rename yes; skip, remove, move no; brief first, final last).
`MAX_STAGES 16`, `MAX_STAGE_LABEL 60`, `MAX_CHECKLIST 30`, `MAX_CHECKLIST_LABEL 120`, `ALWAYS_ON`.
- `cleanStageLabel(v)`, `stageKeyFor(label, taken)` (keys never reused in a project).
- `addStage(t, owner, projectId, { label, after? }, ctx) → ProjectStage` (default: before final). "A project has 16 stages at most.", "Another stage is already called {label}."
- `renameStage`, `setStageSkipped(…, skipped)`, `moveStage(…, toPosition) → position` (clamped between brief and final), `moveStageBy(…, "earlier"|"later") → position` ("That stage cannot move further.").
- `removeStage(…) → { label, movedToReferences }` (custom only; pictures to the end of references; samples and research runs keep rows with stage null).
- `addChecklistItems(…, labels[])`, `removeChecklistItem(…, index, label|null)` ("That list changed. Reload and try again.").
- `appendStageNotes(t, owner, projectId, key, text, { capability, aiActionId }, ctx)`: appends after a blank line, records `assistant_notes`, marks the AI row applied; refuses past 20,000 characters. The research and Range Critic "Add to stage notes" actions now use it; `stageNotes` (ai-server) leaves recorded blocks out of her own notes.

### src/lib/store/edits-delete.ts
- `projectFootprint(t, project) → { stages, pictures, techPack, madeFrom, tools{repeats,colorways,weaveDrafts,craftDocs,rangePlan,materials,fittings}, kept{samples,printExports}, published }`
- `deleteProject(t, owner, projectId) → { title, slug, assetFiles }` (cascade per DATA_MODEL "Deleting").
- `itemUsage(t, owner, itemId) → ItemUsage { kind, projects[{projectId,title,places,published,cover,nextCoverLabel}], techPackFlats[{projectTitle,side}], deletes{repeats,colorways}, photoIn{samples,fittings,craftDocs,rangeCells,materials}, printExports }`
- `deleteItem(t, owner, itemId, ctx) → { files, projectIds, publishedProjectIds }` (fitting slots become null).

### Others
- src/lib/store/edits-events.ts: `eventTarget(t, username, slug|null)` (a project page only when published; the portfolio home only once the student has a published project), `viewerKindOf(t, owner, personaUsername) → "anonymous"|"student"|null(owner)`, `appendEvent(t, NewEvent, now) → id`, `setVisitTimes(t, id, ms, chapters?)`, `pruneEvents(t, now)` (400 days), `clearEvents(t)`, `eventsOf`.
- src/lib/store/edits-calendar.ts: `addCalendarEntry(t, owner, {title, kind, date}, ctx)`, `updateCalendarEntry(t, owner, id, input)`, `removeCalendarEntry(t, owner, id)`. "Say what the date is for.", "Choose a date.", "That date is not valid.", "That date is not in your calendar."
- src/lib/store/edits-profile.ts: `updateProfile(t, owner, ProfilePatch)` (full_name, bio, year, city, contact_email, instagram, linkedin, available_from), `setDiscipline(t, owner, key)` ("That branch is not open yet."), `setPortfolioTheme(t, owner, "light"|"dark")`, `createStudent(t, {fullName, discipline?}, ctx)`, `usernameFor(t, name)`.
- src/lib/store/edits-toolkit.ts: `setCraftDocInPortfolio(t, owner, docId, added, ctx)` (adding refused with the first craftChecks error); `ColorwayInput.name`, `ColorwayPatch.name`, `MAX_COLORWAY_NAME 80`; `MAX_SAMPLE_TITLE 120`; `PrintExportInput.source_kind?`, `source_item_id: UUID|null`; fittings saved with `ownPhotoSlots` (nulls kept in place, trailing nulls dropped; `NewFittingInput.photo_item_ids` and the Fit Log actions take `(UUID|null)[]`, and the FittingSheet sends every slot, so a deleted or removed photo never shifts or drops the other views).

## 3. Server-side saves (src/lib/store/student.ts, server-only)
`publishWithFiles(projectId)`, `unpublishWithFiles(projectId)`, `deleteProjectWithFiles(projectId)`,
`deleteItemWithFiles(itemId)`, `storeReplacedImage(itemId, {bytes, palette?, width?, height?, toolOutput?})`,
`storeCutout(itemId, bytes) → {cutoutSrc}` (PNG/WebP), `removeCutout(itemId)`;
`storeImageItem` gains `fileName?` (upload label) and `toolOutput?` (50 MB). Portfolio copies:
src/lib/store/portfolio-files.ts `syncPortfolioFiles(t, project)`, `syncPortfolioProjects(ids)`,
`removePortfolioFiles(ownerId, projectId)`, `removeItemFromPortfolios(ownerId, projectIds, files)`;
db.ts `portfolioFilePath`, `copyToPortfolio`, `listPortfolioFiles`, `removePortfolioFile`,
`removePortfolioFolder` (reset removes the folder). Events: src/lib/store/events.ts
`recordEvent`, `recordLeave`.

## 4. Server actions (each zod-checked; INVALID = "Something in that change was not valid.")

**src/app/studio/actions.ts** (added; `publishProject`/`unpublishProject` now sync the portfolio folder; `uploadImage` keeps the file name as the label):
`updateProjectDetails(projectId, { title?, description?, color?, dueDate?, lookCount? })` (lookCount 0 or null clears),
`setProjectFinished(projectId, finished)`, `deleteProject(projectId) → {title}`,
`saveStageTitle(projectId, stage, title)`, `lockProjectPalette(projectId)`, `removeProjectPaletteColor(projectId, hex)`,
`addItemsToProject(itemIds[1–50 unique], projectId, stage|null) → {added, already, refused}`,
`removeItemFromProject(itemId, projectId, stage|null) → {removed}`, `moveItemInProject(itemId, projectId, stage|null, toIndex 0–500)`,
`itemDeletionPreview(itemId) → ItemUsage` (reads only), `deleteItem(itemId)`,
`setSomeday(itemId, someday) → {changed}`, `replaceItemImage(itemId, FormData{file, width?, height?, palette*})`.
Picture moves/removals re-sync a published page's copies.

**src/app/studio/stage-actions.ts** (new): `addStage(projectId, label, after?) → {key, position}`,
`renameStage(projectId, stage, label)`, `skipStage(projectId, stage, skipped)`,
`moveStage(projectId, stage, toPosition 1–16) → {position}`, `moveStageBy(projectId, stage, "earlier"|"later") → {position}`,
`removeStage(projectId, stage) → {label, movedToReferences}`, `addChecklistItems(projectId, stage, labels[])`,
`removeChecklistItem(projectId, stage, index, label?)`. (The existing `setChecklistItem`, `setStageDone`, `saveStageBody` stay in actions.ts.)

**src/app/studio/settings/actions.ts** (new): `saveProfile({ fullName?, bio?, year?, city?, contactEmail?, instagram?, linkedin?, availableFrom? })`, `saveDiscipline(key)`, `savePortfolioTheme("light"|"dark")`.

**src/app/studio/calendar-actions.ts** (new): `addCalendarEntry({title, kind, date}) → {id}`, `updateCalendarEntry(id, {title, kind, date})`, `removeCalendarEntry(id)`.

**src/app/studio/tools/portfolio-generator/actions.ts** (new): `saveCutout(itemId, FormData{file})  → {cutoutSrc}`, `restoreBackground(itemId)`.

**src/app/studio/crafts/actions.ts**: `setCraftStudyInPortfolio(id, added)`.
**src/app/studio/tools/colorways/actions.ts**: meta `name?`; `renameColorway(colorwayId, name)`.
**src/app/studio/samples/actions.ts**: draft `title?`.
**src/app/onboarding/actions.ts**: `chooseDiscipline` now saves the discipline to the signed-in student (setDiscipline) and redirects to /studio (same form state API).
**src/app/dev/actions.ts**: `resetData()`, `createTestStudent({fullName, discipline}) → {username}`, `clearVisits() → {cleared}`.

## 5. Routes
- `POST /api/events` (src/app/api/events/route.ts): body text/plain JSON ≤ 2 KB,
  `{t:"view"|"pdf_download"|"contact_click", u, p: slug|null, s: EventSource|null, k: uuid}` or
  `{t:"leave", k, d: ms, c?: {stageKey: ms}}` (src/lib/analytics/payload.ts). 204 always (no
  cookie, no-store); 403 other site / no Sec-Fetch-Site and no Origin; 413; 400. Ignores bots,
  DNT, GPC, >60/min, the owner's persona cookie, unpublished pages; view dedupe 30 min, click 10 s.
  **The client tracker is phase 2** (M8 §2.3: `VisitTracker` in PortfolioShell with
  `landingSource(ref, document.referrer, location.host)` from src/lib/analytics/sources.ts,
  `data-chapter` sections, `data-notch-event` attributes, `RememberOwner` in the Studio layout).
- `GET /api/portfolio/{owner}/{project}/{file}`: published page pictures only; lazy copy.
- `POST /api/items/tool-output` (multipart `file` + `meta` JSON {title, projectId, stage, width, height, palette}): a tool output up to 50 MB saved as an item → `ActionResult<SavedItem>` (for Repeat Maker tiles over 16 MB).
- `GET /dev/persona?as=<any username in the store>`.
- Preview page `/[username]/[project]/preview` is **phase 2** (data: `getProjectPreview(username, slug)`, owner check with `currentStudentUsername()`).

## 6. Data views

**src/lib/data/studio.ts**
- `StudioPictureView` gains `kind`, `cutoutSrc`; `label` = `itemLabel` (title, else "Picture, Oct 3", else the source caption; never "Upload"); `garment` always null.
- `TodayView` gains `frontRow: TodayFrontRowView` (`insight: InsightView` never null, `thisWeek`, `portfolioHref`, `shareLinks: ShareLinkView[]`, `hasPublished`), `somedayItems: SomedayItemView[]`; `someday` = labels of the 2 newest Someday items; `opportunities` always `[]`; `comingUp: ComingUpView[]` (from today on, with `kind` and `href`); `thisWeek` real. The legacy `insight` field is gone: FrontRowCard reads `frontRow` (the insight with its action, plus "Copy portfolio link"; "Publish a project..." with Open Workbench while `!hasPublished`). `todayView(t, owner, now?)`.
- `somedayItemsOf(t, owner)`, `stagePhrase(label, templateLabel)`, `CUSTOM_STAGE_HINT`.
- `WorkbenchStageView` gains `templateLabel`, `isCustom`, `alwaysOn`, `canSkip`, `canDelete`, `canMoveEarlier`, `canMoveLater`, `assistantNotes: string[]`, `links: StudioPictureView[]` (non-image items); `hint` is the template's (or the custom hint), never the body.
- `WorkbenchProjectView.project` gains `status`, `finished`, `previewHref`, `publicPath`, `showAiLog`; the view gains `moodPalette`, `picker: PickerItemView[]` (id, kind, src, color, label, alt, note, search, inReferences, stages, createdAt), `footprint: ProjectFootprint`. `madeFrom` from generated_assets only; the Portfolio PDF row reads "Ready" when published. `techPack.garment` from garmentFor.
- `workbenchListView.finished`: every archived project, newest change first.
- `techPackView` opens any own project (finished too). `GeneratorView.published` added.
- The legacy `getFrontRow(period)` / `FrontRowView` / `frontRowView` are removed from studio.ts: the Front Row screen reads front-row.ts (`FrontRowPeriod` is still re-exported from studio.ts).

**src/lib/data/front-row.ts** (new): `frontRowView(t, owner, period, now)`, `frontRowViews(t, owner, now)`, `getFrontRowViews()`, `todayFrontRow(t, owner, now, place?)`, `shareLinksOf(username)`, `sharesOf(counts)`, `insightFacts`. `FrontRowView { period, totals{views, visits, brandViews}, series{all, brand, labels, marker, summary}, projects[{id,title,color,views}], sources[{source,label,count,share}], audience[{key,label,detail,badge?}], assets[{id,title,color,made,href}], insights: InsightView[], portfolioHref, username, shareLinks, hasData, hasPublished }`. The share panel (shareLinks: plain, Instagram, LinkedIn, QR; the client prefixes `location.origin`) shows for every student, analytics when `hasData`. **Built:** /studio/front-row reads `getFrontRowViews()`; components in src/components/studio/front-row: `ShareLinks` (the copy buttons, with "Publish a project from your Workbench first." while `!hasPublished`) under Where visitors came from and in `FrontRowEmpty`, `useCopyLink` (clipboard + toasts), `WhoLooked` from `audience`, `ReelsAndAds` from `assets` (rows link to the project), the brand line and totals only when over 0. `InsightAction` (src/components/studio/today) runs every `InsightActionView` kind, as the light pill (`tone="onDark"`) or a text control; ShareLinkAction is folded into it.
- `InsightView { rule, text, action }`, `InsightActionView = {kind:"move_to_front", projectId, label, doneTitle} | {kind:"link", href, label} | {kind:"copy_link", ref, label}` (src/lib/analytics/insights.ts).

**src/lib/data/coming-up.ts** (new): `comingUpView(t, owner, now) → { entries: ComingUpView[], total }`; `ComingUpView { id, date, dateLabel, title, kind: "personal"|"industry"|"due", projectId?, href? }`. Show 5, then "Show N more" (phase 2).

**src/lib/data/settings.ts** (new): `settingsView(t, owner)`, `getSettings()` → profile fields, `discipline`, `choices`, `comingSoon`, `templatePreview`, `theme`, `portfolioHref`, `projects {active, finished}` each `{id, title, color, href, editHref ("?edit=stages"), meta}`.

**src/lib/data/public.ts**: `FileMode`; `PictureView.cutout?`; `chaptersOf(t, project, { files? })` (default portfolio when published); `ProjectPageView.project` gains `template`, `showAiLog`, `published`; `craftStudies: PublicCraftDoc[]` (added_to_portfolio and passing checks); `previewProjectPageView`, `getProjectPreview`; `portfolioPictureItems`, `portfolioFileNames`; `showcaseView(t, projectIds)` (ids passed in; /dev only).

**src/lib/data/pdf.ts**: Studio files, cut-outs in the cover (`fromStudio` uses `cutoutSrc`), garmentFor.
**src/lib/data/toolkit-common.ts**: `ToolItemOption.label` = itemLabel.
**src/lib/data/session.ts** (new): `studentOf`, `studioSession()`.
**src/lib/data/persona.ts**: `PERSONA_COOKIE`, `PERSONA_COOKIE_MAX_AGE`, `instancePersona() → string|null`, `isPersonaUsername(v)`, `currentStudentUsername()`. Added in the N1 review: `SIGNED_OUT` (the cookie after /dev "Sign out"), `personaCookie()`, `signedInUsername() → string|null` (cookie only, never the default), `SignedOutError` (an EditError). Without a cookie the Studio shows the default student read only: inside a server action `currentStudentUsername()` throws SignedOutError unless the cookie names a student in the store, and `studioSession()` sends a cookie that names nobody to /onboarding.

**Pure helpers**: src/lib/analytics/{sources (SOURCE_LABELS with "Other sites"/"QR cards", SOURCE_ORDER, SHARE_REFS, sourceFromRef, sourceFromReferrer, landingSource, taggedLink), bots (isBot), periods (windowOf, bucketIndex, bucketLabels, studioDay, addDays), insights, guard (EventGuard, fromOwnPage, addressOf), payload}; src/lib/captions.ts `uploadLabel`, `itemLabel`; src/lib/garment.ts `garmentFor`; src/lib/palette.ts `palettePulledFrom` (moved; re-exported from studio.ts); src/lib/dates.ts `cleanDate`; src/lib/files.ts `portfolioHref`, `MAX_TOOL_OUTPUT_BYTES`; src/lib/asset-label.ts `assetLabel`.

## 7. What each phase-2 screen calls

| Screen | Reads | Calls |
|---|---|---|
| Workbench header (details, finish, delete, preview) | `WorkbenchProjectView.project`, `footprint` | `updateProjectDetails`, `setProjectFinished`, `deleteProject`, `publishProject`/`unpublishProject`; Preview links `project.previewHref` |
| Stage panel / Edit stages sheet | `stages[]` flags, `checklist`, `body`, `title`, `assistantNotes`, `links` | stage-actions.ts, `saveStageBody`, `saveStageTitle`, `setChecklistItem`, `setStageDone` |
| Pictures, references, picker | `stages[].pictures`, `references`, `picker`, `moodPalette`, `project.palette` | `addItemsToProject`, `removeItemFromProject`, `moveItemInProject` (0 = cover), `lockProjectPalette`, `removeProjectPaletteColor`, `uploadImage` |
| Swatchbook delete | — | `itemDeletionPreview` then `deleteItem`; Someday via `setSomeday` |
| Preview page | `getProjectPreview` + owner check | — |
| Public project page (M7 template, craft chapter, AI log) | `ProjectPageView.project.template`, `craftStudies`, `showAiLog` | — |
| Portfolio generator cut-outs | `GeneratorView.files[].cutoutSrc`, `published` | `saveCutout`, `restoreBackground` |
| Front Row (built) | `getFrontRowViews()` | `moveProjectToFront`; copy links from `shareLinks` |
| Today | `todayView().frontRow` (card built), `comingUp`, `somedayItems` | calendar-actions.ts; `moveProjectToFront` |
| Visit tracker | — | `POST /api/events` |
| Settings | `getSettings()` | settings/actions.ts; stage edits via `editHref` |
| Onboarding | — | `chooseDiscipline` (saves the branch) |
| /dev | profiles, events count | `createTestStudent`, `clearVisits` (add the button), `resetData` |
| Toolkit follow-ups | — | `renameColorway`, sample `title`, `setCraftStudyInPortfolio`, `replaceItemImage` / `storeReplacedImage`, `/api/items/tool-output`, Print Studio export `sourceKind` |

## 8. Not in phase 1 (phase 2 owns the UI)
Done after the foundation check (2026-10-03): the Front Row screen and Today's Front Row card
on front-row.ts (above); the shared tools in the sidebar (src/lib/tools.ts `sidebarTools`:
Shared tools = Portfolio generator, 3D motion ads, Tech pack builder, Fabric and trims, Sample
Log, Craft studies, Print Studio for every branch; Textile = Repeat Maker, Colorway Studio,
Weave Draft Studio; Fashion = Range Planner, Fit Log; the More sheet and command menu follow);
the public portfolio with nothing published (no Download PDF; "No work published yet." for
visitors, "Publish a project from your Workbench to fill this page." with Open Workbench for the
signed-in owner, `currentStudentUsername()`); the Fit Log's photo slots (any view can be added
or taken out on its own); one CRC-32 / PNG chunk / pHYs helper in src/lib/png.ts (`crc32`,
`pixelsPerMetre`, `pngChunk`, `physChunk`, `pngChunks`, `pngWithDpi`) used by Print Studio's
writer and Colorway Studio's sheets.

Still phase 2: VisitTracker and RememberOwner components, the rest of the M8 Today UI, ComingUpSheet,
ClearVisitsButton, the preview page, Settings page, Edit stages sheet, the M7 template look,
the cutout worker, the Assistant drawer follow-ups, ProjectSwitcher `onBeforeOpen`, Sheet
stacking, Colorway Studio re-saves replacing their picture (the edit and save exist).
