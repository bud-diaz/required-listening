# Listening Required — Native iOS visual fidelity specification

**Target:** `origin/feat/native-ios-streaming-redesign` (remote branch name `feat/native-ios-streaming-redesign`)
**Implementation root:** `native/ListeningRequired/`
**Reference:** [listening-required-reference.png](./listening-required-reference.png), the six-screen yellow/cream/black concept supplied with this specification.
**Date:** 2026-12-01
**Status:** Recommended visual direction for implementation; not a release approval.

## 1. Assignment to Codex

Recreate the reference as closely as a real, accessible iOS app permits. The desired result is a hip-hop and R&B music education experience disguised as a premium, editorially curated streaming product. Think independent record store, record sleeves, liner notes and curated playlists, not school worksheets or road signs. Preserve the real education and safety contracts beneath that presentation.

Work against the specified feature branch, not `main`. This branch contains a standalone SwiftUI showcase, not merely a redesign of the Expo UI. Do not change the Expo application, generated `ios/` directories, Supabase migrations, curriculum JSON, provider contracts, app identifier or signing configuration to implement this visual pass. Do not reset, discard or overwrite existing work. Do not add packages unless necessary and explicitly approved. Native SwiftUI and Core Graphics/Canvas are sufficient.

The six screens in this reference are the visual authority for this task, even if `docs/Listening Required App Showcase.png` depicts an earlier four-tab streaming direction. Existing product requirements and safety rules outrank illustrative mockup content. Where the reference and the implementation conflict, use the resolution table below. Do not merely recolor the existing UI: replace its layout, typography, art direction and surface hierarchy.

### Preflight

1. Run `git status --short --branch`, `git fetch origin`, and inspect the local/remote feature-branch difference; never switch away from dirty work automatically. Record the exact starting commit. If the remote advanced, inspect changes before editing.
2. Read root `HANDOFF.md`, `native/ListeningRequired/README.md`, `Package.swift`, the Xcode target, and all files under `native/ListeningRequired/ListeningRequired/` and `Tests/`. Consult the streaming provider decision and release audit for constraints, not to replace the native data model with TypeScript.
3. Copy the supplied PNG to `docs/design/listening-required-reference.png` if not already available. Keep the reference out of the app bundle; it is a comparison artifact, not an image to display as UI.
4. Capture before screenshots of the native target at 390 × 844 pt, and run the current native test suite. Record actual failures and limitations before touching code.
5. Implement shared design primitives first, then the six primary layouts, then adjacent screens. Use native data in normal runs and a deterministic visual fixture solely in debug previews/screenshots when a comparison requires it.

## 2. Branch-specific facts and guardrails

The remote feature branch was inspected on 2026-12-01. Its README and handoff identify a separate iOS 17+ SwiftUI target. The checked-in app and Swift package support macOS/Xcode and Linux/xtool workflows. The native sample catalog is derived from approved Al Green pack and Chief Keef core records; it is not a complete production content import. The handoff reports a signed Debug IPA installed on a physical iPhone, but automatic launch failed and physical visual/accessibility acceptance is open.

| Native file (relative to `native/ListeningRequired/ListeningRequired/`) | Observed responsibility | Design task |
|---|---|---|
| `App/RootView.swift` | Four-tab `TabView`, per-tab `NavigationStack`, mini-player inset, player full-screen cover, learning sheet | Replace visible navigation chrome; preserve routes and presentations, revise learning presentation to match reference |
| `App/AppStore.swift` | ObservableObject state, sample catalog, lane, current track, stage selection, likes, saved artists, custom collections | Reuse actual state/actions; audit fixture limitations; do not import Expo assumptions |
| `Core/Models.swift` | `Track`, `Artist`, `Lesson`, `MusicCollection`, `ListeningLane`, `VerificationState`, `PlaybackStatus`, `LearningStage`, `Catalog` | Keep unchanged for visual work unless separately approved bug fix is necessary |
| `Design/Theme.swift` | Existing colors and rounded condensed typography | Centralize new tokens, typography and layout metrics |
| `Design/Components.swift` | BrandMark, artwork, headings, rows, mini-player, buttons, editorial banner, era sign | Replace old sign styling with record-sleeve components |
| `Screens/ListenView.swift` | Existing Listen entry | Screen 01 Home |
| `Screens/ExploreView.swift` | Explore and discovery | Screen 02 Browse |
| `Screens/CollectionView.swift` | Collection detail | Screen 03 Collection |
| `Screens/LearningView.swift` | Current five-stage accordion sheet | Screens 04 and 05; also Read, Talk, Add to Crate |
| `Screens/CrateView.swift` | Music library | Screen 06 My Crate |
| `Screens/ArtistView.swift`, `NowPlayingView.swift`, `ProfileView.swift` | Supporting surfaces | Apply the same design system, retain functionality |

Native model facts: `Lesson` has one `trackID`, `artistID`, `title`, `read`, `notice`, `talk`; it does not have duration, age, multiple-choice prompts or session collection ID. `MusicCollection` has `trackIDs`, not lesson IDs, plus `title`, `subtitle`, `symbol`, `isShared`. `Track` carries lane and verification state, not an approved URL. `AppStore` has in-memory sets and one global `completedStages` set, initialized with `.read`, and `activeLesson` currently falls back to the first lesson for an unmatched track. These are showcase limitations, not production persistence or a full education engine. Do not invent persisted progress, provider preference or listener role enforcement in the native target. Check whether later branch changes have resolved these limitations before implementing.

Native stages: `.read`, `.listen`, `.notice`, `.talk`, `.crate` (in that order). Native verification: `.approved`, `.exactDestinationRequired`, `.caregiverPreviewRequired`. Native playback statuses: idle, resolving, preview required, external handoff, debug playing/paused, unavailable. Only debug states are observable playback in the inspected model.

### Explicit design decisions resolving discrepancies

| Mockup detail | Native implementation rule |
|---|---|
| Three tabs: Home, Browse, My Crate | Use three primary visible destinations. Keep Profile accessible via small labeled toolbar/account action on Home and My Crate; retain profile screen and settings. Keep internal enum `.listen`, `.explore`, `.crate`, `.profile` if useful. Do not remove settings or caregiver controls. If retaining four tabs is mandatory due to later owner decisions, use four tabs with the same chrome and disclose the variance. |
| Four numbered lesson stages | Preserve five native stages including Read. Display all five in a compact stepper; allow wrapping/accessible text at larger sizes. Never silently mark Read complete merely to match the mock. |
| Roots of Hip-Hop, Soul Foundations, Southern Hip-Hop, Golden Era, R&B Evolution, What Is Soul? | Illustrative names only. Real runtime cards come from current eligible native catalog. Use reference labels only in explicitly isolated design fixtures; no invented curriculum ships. |
| 20 min, Ages 8+, 3 sessions, 3 of 3 steps | No unsupported duration/age/session counts. Display verified metadata only. Collection track counts are labeled tracks; learning counts derive from actual mapped lessons and per-lesson state. Omit unknowns, not a fabricated zero. |
| Notice response chips/radio answers | Visual example only. The native model currently provides a prose prompt. Render that prompt; use chips only if an actual supported response contract exists. Never inject invented quizzes or silently discard answers. |
| Apple Music button | Use actual configured/allowed external handoff if implemented. The inspected native model lacks provider destinations; use honest playback-options/handoff state instead of a fake working link. Do not add MusicKit or Spotify SDK. |
| Completed/active library items | Distinguish saved tracks, collections, learning completion and listening. No fake listening history or inferred completion. |
| No mini-player visible | Hide when idle. Keep useful non-idle continuity where the current contract permits, without fake playback controls in Release. |
| Full-screen lesson composition | Use a full-height presentation with clear Back/Done and preserve the existing dismissal behavior; avoid a shallow sheet. |

**Important scope boundary:** fixing global progress, the unmatched-track lesson fallback, real provider handoff, real persistence, native caregiver/child authorization or connected family parity is not a visual change. The UI must not misrepresent those capabilities. In normal UI suppress unrelated lesson links and false cross-lesson progress. If necessary, log a separate defect and use only the safe available subset of data rather than rewriting schemas in this pass. Never declare the showcase production-ready based on appearance.

## 3. Visual identity

### Concept: The Digital Record Crate

The brand stays yellow and black, but the rest of the visual language becomes vintage record packaging and modern music editorial design. Primary UI is quiet; illustrations supply the personality. High-contrast large condensed headlines anchor the composition. Cream surfaces feel like liner notes, dark surfaces like vinyl. Do not use neon gradients, glassmorphism, excessive shadows, glossy 3D UI, rounded bubble typography, cartoon road signs, multicolored stage backgrounds, card grids of tiny buttons or school-like dashboard chrome.

### Color tokens (sRGB; proposed values sampled/estimated visually, not an original Figma token export)

| Token | Hex | Role |
|---|---|---|
| signalYellow | `#FFD000` | Header, CTA, selected chips, active tab |
| yellowPressed | `#E9B900` | Press feedback |
| asphalt | `#141310` | Home canvas, hero, player, tab bar |
| deepBlack | `#0B0B09` | Primary ink on light surfaces, record shadows |
| carbon | `#262420` | Dark secondary rows |
| warmPaper | `#F7EED5` | Browse, collection list, Crate |
| activityPaper | `#FAF2E3` | Notice/Talk/Read card |
| lightInk | `#FFF5DD` | Text on dark surfaces |
| secondaryInk | `#534B40` | Secondary text on cream |
| inverseMuted | `#C8C1AF` | Secondary text on dark |
| divider | `#CFC4AA` | Hairline on paper |
| darkDivider | `#4B4740` | Borders on dark rows |
| progressTrack | `#D1C6AA` | Light progress track |
| darkProgressTrack | `#655F53` | Dark progress track |
| selectedTint | `#FFEBAD` | Selected radio background |
| warningInk | `#71370D` | Warning text on light yellow/cream |
| successInk | `#245D40` | Optional completion indicator, with icon/text |
| errorInk | `#9A2926` | Errors, with icon/text |

Artwork-only colors: burnt orange `#E95C24`, amber `#F3A12C`, ochre `#C58D36`, plum `#613D64`, dusty pink `#C6878E`, dusty blue `#6E9DB7`, cream `#E9D5AD`, black `#171512`. Keep these out of general navigation. Use an explicit light/dark contrast environment per surface rather than automatic system foreground colors that turn white-on-cream in Dark Mode. Default app palette is intentionally fixed in both system appearances; respect accessibility settings.

### Typography

Reference has tightly condensed tall black display lettering, closer to Anton/Impact than the existing rounded SF Black. Recommended implementation: bundle a properly licensed **Anton** font (only if the repository can obtain the font and its license legitimately), or use a locally available licensed condensed display face with equivalent metrics. If no asset can be acquired, use `.system(size:weight:design: .default).fontWidth(.compressed)` with `.black`/`.heavy`; do not fall back to `.rounded`. Body uses SF Pro / system default. Do not use a web font dependency or remote font loading. Register a bundled font in both Xcode and SwiftPM/xtool paths and test it on device, or use the system fallback consistently. Never fake bold by stroking text.

All sizes below are iOS points, baseline Dynamic Type `.large`. Use `@ScaledMetric` or `.custom(..., relativeTo:)` with scaled line heights. Display headings uppercase visually; keep original case in accessibility labels. Use condensed font only for display/CTA/section titles, not long reading content. Tight tracking on display text, normal tracking on body. Use a compact line spacing rather than vertically clipping glyphs.

| Style | Size / line height | Weight, tracking | Usage |
|---|---|---|---|
| Wordmark large | 26 / 22 | condensed black, -0.7 | two lines LISTENING / REQUIRED |
| Wordmark small | 18 / 16 | condensed black, -0.3 | detail header |
| Hero display | 43 / 40 | condensed black, -0.7 | featured title, 2–3 lines |
| Screen display | 36 / 38 | condensed black, -0.5 | BROWSE, MY CRATE |
| Detail display | 38 / 40 | condensed black, -0.6 | collection/session title |
| Card display | 24 / 24 | condensed black, -0.3 | cover titles |
| Activity display | 31 / 33 | condensed black, -0.5 | WHAT DO YOU NOTICE? |
| Section title | 19 / 22 | condensed black, 0 | uppercase headings |
| Button label | 16 / 19 | condensed bold, 0.1 | uppercase actions |
| Row title | 15 / 19 | SF semibold/bold | track/session names |
| Body | 15 / 21 | SF regular | primary explanation |
| Small body | 13 / 17 | SF regular | card descriptions, metadata |
| Chip | 12 / 15 | SF semibold | filters/responses |
| Tab label | 11 / 14 | SF medium | tab titles |
| Eyebrow/tag | 12 / 15 | condensed bold | feature label, tagline |

## 4. Layout geometry and native behavior

### Coordinate convention

All measurements describe app content inside a logical 390 × 844 pt portrait canvas (iPhone 14 class), not the rendered image's phone frames. The PNG is an illustrative montage with perspective and device chrome; do not reproduce the black bezels, Dynamic Island, status text, or hardware. Let iOS render its status bar and home indicator. Use safe areas rather than assuming fixed insets (typical 47 pt top and 34 pt bottom on this class of phone). At 390 pt use 20 pt main side margins on detail/Home screens and 12–16 pt for dense grids. These are target measurements, not a mandate to position controls absolutely.

| Metric | Value |
|---|---|
| Spacing scale | 4, 8, 12, 16, 20, 24, 32, 40 |
| Main gutter | 20 |
| Dense gutter | 14 |
| Two-column grid gap | 10–12 |
| Section gap | 20 |
| Header content height | 66 Home; 112 Browse/Crate (including title/filter-independent area); 48 detail |
| Card radius | 10–12 |
| Hero radius | 22 top corners, 14–20 bottom corners |
| Paper panel radius | 14 top corners |
| Artwork tile radius | 8–10 |
| Button radius | capsule, except secondary provider button 12 |
| Button minimum height | 48; 52 primary full-width |
| Chip visual height | 32–36; interactive region at least 44 |
| Standard row | 72–82 minimum, expands for text |
| Tab bar content | 58 plus bottom safe area |
| Tab icon | 23–25 |
| Hairline | 1 physical pixel or 0.5–1 pt |

Background fills top/bottom unsafe regions in the matching header/bar color; interactive content stays inside safe areas. Use ScrollView/LazyVStack, LazyVGrid, ViewThatFits and adaptive layout, never a screenshot-like absolute layout for text. Anchor sticky bottom actions with `safeAreaInset`; do not overlay rows or hide last content. iOS system back gestures remain functional. For 320–360 pt widths allow grid labels to wrap, and at accessibility sizes collapse two columns to one, stack controls, and let headlines grow. On iPad cap main column at roughly 560–640 pt and optionally use a wider two-column grid; don't stretch cover art edge to edge. No forced portrait restriction beyond existing target configuration.

### Global shell

Use a continuous full-bleed yellow masthead. No black-outlined logo badge, oversized headphone logo or boxed traffic sign. Wordmark is black, stacked, flush left on primary screens. Top-right small black `//` plus descriptor (Home: MUSIC EDUCATION / FOR CURIOUS FAMILIES; Crate: YOUR FAMILY'S / LISTENING LIBRARY). Keep the profile affordance accessible without colliding with this lockup (e.g. 44 pt profile button in a separate header action row or a small labeled button below masthead). On detail screens, back chevron + parent label at left, small wordmark at right. Native navigation bars must be hidden only where custom chrome replaces them; use proper navigation dismissal and retain swipe-back. Status bar foreground should be dark over yellow.

Bottom navigation: asphalt full width, three evenly spaced primary items `Home` (house), `Browse` (magnifyingglass), `My Crate` (shippingbox or tray), outline icons inactive in cream, filled/solid when active where possible, active yellow. Labels under icons. No floating capsules, blur or icon-only tabs. Prefer standard TabView if it can achieve the look; otherwise use a custom accessible bar with separate NavigationStacks and preserved stack state. Tab changes must not create new stores or reset progress. Details normally keep tab bar, active learning steps hide it until dismissal where appropriate. Use a light haptic only for meaningful selections and respect Reduce Motion.

## 5. Artwork system — critical to fidelity

The illustration system is the biggest difference from a conventional streaming clone. The reference uses retro editorial screenprint covers: strong geometry, large flat color fields, rough paper/ink texture, 1960s/70s sleeve design meeting hip-hop flyer typography. It does not use gradient placeholders, artist photos, album covers copied from streaming providers, generic SF Symbol on a tile, or AI-generated fake portraits of specific artists.

Implement a reusable `SleeveArtwork` with a stable style/seed derived from the actual ID (use a stable hash, not Swift's randomized `hashValue`), and rendering modes `.square`, `.wideHero`, `.banner`, `.thumbnail`, `.recordSleeve`. Use normalized 0–1 geometry in `Canvas`/Shape paths or pre-authored owned vector assets. Render at display scale. Preserve the same artwork identity in every context: thumbnail, detail, grid, hero. If using fixed assets, include source/licensing records and target membership. No network artwork fetching. Text overlays are live SwiftUI text, not baked into images. Provide legibility scrim only behind headlines. If a title appears as live text elsewhere, omit duplication in thumbnails. Decorative art hidden from VoiceOver.

### Four core motifs and two alternatives

- **City Origins:** asphalt base; concentric burnt orange/cream arcs at top right; blocky black skyline with ochre windows on bottom right; partial black vinyl disk at lower right, narrow cream groove arcs, orange label. Leave left 52–58% dark for text. Reference Home cover.
- **Soul:** warm paper base with large concentric semicircles in plum, ochre, orange and cream; optional generic side-profile silhouette in near-black with circular earring, no identifiable real artist; title zone on dark field. For the banner, silhouette occupies right half and arcs left half. If drawing the silhouette well is not feasible, use abstract curves instead, not a photo.
- **Flow:** flowing thick diagonal S-curves in plum, rust, pink, orange, cream; asymmetrical; no text in artwork itself. Reference session sleeve and continuation card.
- **Golden:** asphalt base, ochre/orange retro boombox made of rounded rectangles, concentric speaker rings, antenna and small dials; high contrast, graphic not photorealistic. Title upper-left.
- **Southern:** plum and charcoal angular forms with small hand-drawn ochre crown; strong diagonals, no artist likeness.
- **Blue Wave:** deep charcoal top half with layered blue, cream and ochre waves rising from lower half.

Assign motifs deterministically to known native items (e.g. Al Green → Soul/Flow family, Chief Keef → City/Southern family, Roots & Branches → Soul, Chicago Essentials → City). This is an art mapping, not a genre classification. Respect any later verified metadata. Unknown items get a stable abstract variant. Do not label a cover with unverified genre or era merely because its graphic suggests one.

### Texture

Use subtle seeded fine grain in artwork only: approximately 3–7% alpha, small irregular speckles, one cached rendering or static texture at most. Slight screenprint misregistration on selected art edges is optional, 1–2 pt maximum. Never texture body text, button hit areas or app backgrounds. Avoid expensive animated noise. Use `Canvas` only for drawing, not interactive control text.

### Vinyl composition for session screen

At 390 pt width, content width 350. Artwork stage approximately 350 × 252. Sleeve square 222 × 222 at leading edge; vinyl circle 218 × 218 behind it, center x≈245, center y≈115, emerging 100–120 pt to right. Vinyl color near-black with 7–12 understated concentric stroke rings and yellow center label, no spin animation in Release because playback is not observed. Sleeve sits above disk. Keep both clipped only to stage bounds; use 8 pt corner radius on sleeve, subtle 1 pt warm outline. On narrow devices scale as group with width; on wide devices cap at 400. Use this composition on Now Playing and lesson Listen as appropriate; no fake playback timeline.

## 6. Screen 01 — Home (reference top left)

**Purpose:** An instantly appealing entry that prioritizes real learning continuity, then discovery. Screen reads like a curated streaming landing page.

**Composition top to bottom:**

| Region | Target layout at 390 pt |
|---|---|
| Masthead | Yellow, 66 pt excluding safe area, wordmark x20, tagline trailing, vertically centered |
| Feature | Asphalt rounded panel flush to outer horizontal edges or inset 6; internal x20; about 300–320 pt tall |
| Pagination | Three small circles only if three actual eligible featured entries; 8 pt dots, 8 pt gaps; center aligned |
| Continue listening | x20; section title; row 76 pt tall, 12 pt radius, carbon background and 1 pt border |
| Explore collections | x20; section title; horizontal cover rail or 2-column preview; covers approx 164 × 122 |
| Tab bar | Sticky asphalt bottom |

The feature uses City/Soul artwork cropped right. Eyebrow `FEATURED LISTENING SESSION` when a real lesson is featured; title left 55–65%, large cream condensed type; short editorial description below (2–3 lines); metadata row with headphone icon and actual count or label if known. CTA yellow capsule `START LISTENING →`, left aligned, 44–48 pt height, width by content, no surrounding white card. If existing unfinished learning or required briefing exists, show that ahead of optional recommendations. Keep a prominent resume entry, not just a feature banner. Feature CTA must open the real lesson/collection, not play audio. Use accessibility label that describes the destination. If there is only one feature, omit pagination. If carousel is used, swipe and explicit accessible page controls, no auto-rotation.

Continue row: 72 pt square artwork clipped to leading corners; title 15 semibold cream, metadata and progress bar (height 8, rounded ends) only for valid progress. Chevron at trailing edge. Row taps resume the exact content. If no legitimate continuation, hide row or show `Start your first session` with actual available content; do not invent history. Collection previews should reveal art and title above the bottom fold where content permits. Whole screen scrolls behind no overlay.

## 7. Screen 02 — Browse (reference top middle)

**Purpose:** A music catalog that leads into curated education, not a generic file directory.

Yellow masthead with stacked wordmark, then large BROWSE left and right-aligned small editorial descriptor `CURATED LISTENING / SESSIONS THAT TEACH / THROUGH MUSIC.` Cream panel starts below with rounded top corners, extending to tab bar. Header and first filter row may scroll normally; no duplicated native navigation title. Preserve existing search capability using a 44 pt magnifying glass action or a compact search row after filters; searching must remain lane-filtered and honest.

Filter strip: horizontal chips with 8 pt spacing, 32–36 pt visual height. Selected yellow fill/no heavy outline; unselected transparent cream with 1 pt muted border. Reference labels All/Hip-Hop/R&B/Soul/By Era are illustrative. In actual native model use verified available categories only (e.g. All, Collections, Artists) or reuse current safe filtering; hide unverified era/genre options. Do not imply a complete genre catalog. Search empty results display `No matches in your listening catalog` and clear action.

Two-column grid: available width 362 at 390 with 14 pt gutters, 12 gap → 175 pt card width. Card artwork approximately 175 × 143 (aspect 1.22:1). Live condensed title top-left, max 2–3 lines, cream on dark cover, 10 pt inner padding. Art fills cover, lower half graphic. Below cover on cream: description in 13 pt, 2–3 lines where available; metadata 12 pt with icon and actual track/lesson count. No heavy enclosing card or shadow; keep 18–22 pt vertical grid gap. For artist cards use monograms where needed. All cards navigate to real eligible entity IDs. For long titles expand or wrap outside art instead of shrinking below readable size. At large Dynamic Type switch one column. Maintain access to curriculum and eligible lesson packs where the native target actually exposes them; never fabricate pack-install functionality.

## 8. Screen 03 — Collection detail (reference top right)

Yellow detail header 48 pt with back `Browse` and compact wordmark. Full-bleed hero image approximately 390 × 150, wide Soul/City crop, then asphalt title block x20, 125–160 pt natural height. Large uppercase cream title, 2–3 lines of real subtitle/context, inline metadata using actual count and any verified duration. No invented age badge. Title block and banner meet flush with no card borders.

Cream list below. Heading `SESSIONS IN THIS COLLECTION` only when actual lessons are mapped, otherwise `TRACKS IN THIS COLLECTION` or `REQUIRED LISTENING` as appropriate. Use ordered source track IDs filtered by lane; preserve ordering and stable ID. Row height 64–76, cover thumbnail 56 × 48 or 54 square, 10 pt gap, title bold 15, secondary metadata 12, trailing chevron. A thin divider starts at list gutter. If one track maps to an actual lesson, offer `Listen & Learn` entry without implying that every track has a lesson. Empty collection: clear explanation and no start button.

Sticky cream footer above tab bar with yellow 52 pt capsule `START COLLECTION →` only if a real defined start action exists; otherwise `EXPLORE TRACKS` or `START LISTENING SESSION` for first eligible mapped lesson. Do not autoplay or sequence unapproved tracks. No invented album associations, release dates or session numbers. Keep existing like/save and collection actions reachable; place secondary actions in a small toolbar/menu rather than visually competing with the primary CTA.

## 9. Screen 04 — Session / Listen (reference bottom left)

The emotional center of the app: looks like a record player screen but remains an educational session. Yellow detail header with back to originating collection/artist, compact wordmark. Asphalt background. Large record-sleeve composition specified in section 5 at top, approximately 250–280 pt tall with 20 pt gutters. Below it: eyebrow `LISTENING SESSION` or `SESSION n OF m` only if a real ordering exists, large cream lesson title, body summary (real data), then metadata. Preserve a discoverable five-stage progress control (can be a compact text link on this screen opening the step flow; do not claim Read was skipped). A required Read/briefing gate must be visible and honored before external handoff.

Actions grouped near bottom on dark canvas, 10 pt gap, width 350: light cream secondary provider button (external arrow icon, black text) and yellow primary `I'VE LISTENED` / `MARK LISTEN COMPLETE` with checkmark. Provider button should name Apple Music/Spotify only if the actual route is configured and works. Otherwise use `OPEN PLAYBACK OPTIONS` and existing preview/unavailable flow. Show caregiver preview text before every applicable handoff, not hidden under art or inaccessible below the fold. Explicit user acknowledgment advances educational progress only; not proof of audio played. Allow existing audio-free path if provided, labeled honestly. Keep track title and artist visible when lesson title differs. If no valid lesson, render Now Playing/track detail instead, without unrelated prompt.

At baseline, aim for art + headline + buttons to fit on iPhone 14 while preserving readability; if real content is longer, let it scroll. No fake scrubbing, animated equalizer, elapsed time or play state in Release. The reference uses no playback overlay while idle. Tab bar can remain on a session entry page; hide it once the focused modal lesson flow opens.

## 10. Screen 05 — Notice and focused learning flow (reference bottom middle)

Yellow compact detail header, back to lesson, small wordmark. Below: asphalt stepper band about 74 pt. Five nodes aligned across usable width: Read, Listen, Notice, Talk, Add to Crate. Completed = cream filled circle + dark check; active = yellow filled circle + black number; future = dark circle with cream outline and number. Thin connector lines muted cream. Active label yellow, others cream. Use numbers based on actual stage order. Node diameter 26–28, label 11–12 pt; at narrow/large text sizes replace with `Step 3 of 5 · Notice` and a segment progress indicator plus accessible previous/next actions. Never convey state by color alone. Tapping previous stages should preserve existing allowed behavior. Future nodes should not bypass required gates; keep current authorization logic and explain if disabled.

Activity card: full-width or inset 6 pt, cream `activityPaper`, rounded top corners 14, padding 20. Small yellow capsule/tag `LISTEN CLOSER`; large uppercase `WHAT DO YOU NOTICE?`; short real prompt text in 15/21. Horizontal divider. The reference has two interactive question groups, but current Swift model only contains `lesson.notice` prose. Render the actual prompt with optional already-supported observation controls; otherwise a large clean prompt card and honest `NEXT →`/`MARK NOTICE COMPLETE` action. Do not create fake answer storage, correctness or grading. Keep caregiver context in a compact readable notice. Use whitespace intentionally, not empty placeholder forms.

If a future approved response contract is already available in the checked-out branch, style multi-select chips in a 2–3 column adaptive layout, min 44 pt target; selected yellow with checkmark, unselected cream with 1 pt outline. Single-select options use a leading radio ring, filled black dot when active, pale yellow row background. Long labels wrap, selection persists per real lesson. VoiceOver announces selected traits and question group. No forced answers unless original contract requires them.

Bottom yellow `NEXT →` capsule, 52 pt, 20 pt horizontal inset, anchored above safe area when short; if content scrolls long, ensure no overlap. Only call existing completion action once per explicit acknowledgment. No tab bar in focused Notice. A modal close/back must not silently mark completion or discard supported draft input.

### Remaining stages (not depicted)

- **Read:** same header/stepper/card, eyebrow `LINER NOTES`, title `BEFORE YOU LISTEN`, actual `lesson.read`; readable paragraphs, no invented summaries. CTA `CONTINUE →` invokes existing completion. Keep required caregiver context.
- **Talk:** same shell, eyebrow `TALK ABOUT IT`, actual `lesson.talk` as prominent conversational prompt; existing reflection controls if genuinely supported, no scoring. CTA `NEXT →` or actual save action. No claim that a private response was saved unless it was.
- **Add to Crate:** same shell with a small record illustration, title `MAKE IT YOURS`, real save/observation actions if present. Distinguish a like from an educational crate entry. If current native stage only acknowledges completion, label that honestly; do not claim it saved a track or reflection. CTA `FINISH SESSION` then return to actual destination; mark only current valid stage according to existing state.

## 11. Screen 06 — My Crate (reference bottom right)

Yellow masthead with wordmark, descriptor `YOUR FAMILY'S / LISTENING LIBRARY`, large `MY CRATE` title. Cream body with rounded top corners. Filter strip uses capsules similar to Browse. Reference All (8), In Progress (3), Completed (5) is a layout example, not actual state. Use existing real library sections/filters: liked tracks, saved artists, collections and any genuinely tracked learning progress. Show counts only from actual collections/sets. Do not conflate saved tracks with completed lessons or shared collection flags with backend sharing authority.

List rows x20, 76–86 pt: 64 square sleeve art, title 15 bold, secondary status/artist metadata, optional progress bar only for validated lesson-specific progress, trailing chevron. Completed row uses check icon and text if completion is actually known. A line divider separates rows. No heavy cards. Group labels as needed (`YOUR MUSIC`, `MY COLLECTIONS`, `LEARNING CRATE`) rather than flattening different semantics. Keep existing liked/saved/collection actions accessible. `+ ADD MORE TO MY CRATE` outlined capsule with 1.25 pt dark border, 48 pt height, opens real Browse or selection flow; existing new collection action separately labeled. If empty, show a small record/crate illustration and `Your crate starts with one song` plus browse CTA, no fake entries. If native state is in-memory only, do not promise storage after relaunch or real device sync. Preserve Profile access.

## 12. Adjacent surfaces

**Artist:** Yellow compact header, wide abstract motif or monogram sleeve on asphalt, large cream artist name, cultural context visible immediately (not hidden behind more). Cream `REQUIRED LISTENING` track rows and real mapped lessons. Save action with explicit state. No fake portraits, monthly listeners, release discography or genre/date badges unless verified.

**Now Playing / playback options:** Asphalt record-sleeve hero; title and artist; visible status and caregiver note; provider action only when functional. In Release title may read `PLAYBACK OPTIONS` or `OPEN IN YOUR MUSIC SERVICE`, never pretend audio is playing. Debug transport has persistent `DEBUG PREVIEW — NO AUDIO` label, valid enabled controls and deterministic state. Keep all playback state owned by existing AppStore. For unavailable track show explanation, back action, and no transport. Do not substitute another track.

**Mini-player:** Only if currentTrack and real valid active state. 64 pt carbon bar above bottom nav, 44 pt art, title and status, thin yellow accent line. In Release use external arrow/details affordance rather than play/pause that does nothing; in Debug allow clearly labeled existing demo transport where permitted. Hide if lane changes invalidate access. Never hide warnings or count opening the mini-player as listening.

**Profile:** Same yellow masthead + cream list, clear `GROWN-UP SETTINGS` section, preserve actual lane controls, profile options and other existing settings. Do not add functional-looking unavailable settings. Keep profile accessible after tab layout change. Any child-role enforcement in the actual app must be preserved; the standalone showcase does not automatically inherit Expo/Supabase capabilities.

## 13. Component implementation contract

Names below are suggested native view abstractions, not new domain entities. Reuse existing implementations where sensible; avoid duplicate theme systems.

| View | Inputs | Rules |
|---|---|---|
| `LRHeader` | style, title/context, back action, optional profile action | safe area, wordmark, consistent 44 pt controls |
| `BrandMark` | compact | stacked text, no badge or icon |
| `SleeveArtwork` | stable ID, motif, mode | same art across contexts; Canvas decorative only |
| `RecordSleeveHero` | sleeve identity | normalized disk/sleeve geometry |
| `FeaturedSessionCard` | title, description, optional verified metadata, action | dark text zone, owned art, accessible button |
| `EditorialCollectionCard` | title, subtitle, count, artwork, action | two-column grid and adaptive reflow |
| `SectionHeading` | title, optional action, surface | uppercase condensed display, explicit foreground |
| `LRPillButton` | title, style, icon, enabled, action | primary yellow, secondary cream, outlined, minimum 48 |
| `FilterChip` | label, selected, action | 44 pt hit target, selected trait |
| `CatalogRow` | art, title, subtitle, status, action | adaptable row, chevron, no fake status |
| `ProgressIndicator` | completed, total, semantic label | clamp only for valid nonzero total, omit unknown |
| `LearningStepper` | stages, selected, completed, allowed navigation | all five, numbered/checked, accessible alternative |
| `LearningPanel` | stage title, approved prompt, content, CTA | cream, safe area, keyboard-aware |
| `LRTabBar` | selection, actions | 3 visible items, preserve stacks, profile alternate path |
| `ProviderWarning` | verification state, note | clear warning every applicable handoff, non-dismissive |
| `EmptyState` | title, explanation, available action | honest no-data presentation |

Use `Button` with `.buttonStyle(.plain)` and a reusable pressed-state style. Reduce opacity or darken yellow on press; optional scale 0.98 for 100 ms with Reduce Motion disabled. Navigation transitions default native. No animated entrance required. Avoid custom gestures replacing Button accessibility. Use `.contentShape(Rectangle())` on rows. Do not use `UIScreen.main.bounds` for responsive layout. Avoid nested scroll views on the same axis. Use stable `ForEach` identifiers. Avoid duplicate state for tab, track or lesson. All user-visible copy derived from real catalog where relevant; visual chrome strings can be localized constants.

### Suggested SwiftUI hierarchy (pseudocode, not a drop-in implementation)

```swift
RootShell // existing AppStore injected once
  NavigationStack per visible destination
    ScrollView
      LRHeader
      ScreenContent
    .safeAreaInset(edge: .bottom) { MiniPlayerIfValid }
  LRTabBar // or styled native TabView
  // retain player presentation and focused learning presentation

LearningScreen
  VStack(spacing: 0)
    LRHeader(.detail)
    LearningStepper(allFiveStages)
    ScrollView { LearningPanel(realPromptAndSupportedControls) }
    .safeAreaInset(edge: .bottom) { StageCTA }
```

Use `@EnvironmentObject` as current views do. Theme functions should accept surface or explicit inverse flag. Do not add visual-only fields to Codable domain models. Use derived presentation types with optional metadata; distinguish track-based collections from lesson-based collections. No progress calculation may rely on the reference image's hard-coded example counts.

## 14. Accessibility, safety and states

- Minimum 44 × 44 pt interaction targets, including chevrons, filter chips, tabs and close controls. Contrast targets WCAG AA: 4.5:1 normal text, 3:1 large text and meaningful UI boundaries. Verify actual text/art overlap, not merely token contrast. Never white text on yellow.
- VoiceOver: header traits, selected traits, descriptive tab and action labels, logical reading order, artwork decorative, row title/status combined unless it has independent actions. Focus lands on heading after navigation. Dynamic Type up to accessibility categories; no important text clipped by fixed frame or `.minimumScaleFactor` abuse.
- Respect Reduce Motion, Differentiate Without Color, Increase Contrast and system keyboard/safe areas. Haptics optional. Support Voice Control and Switch Control through native buttons.
- States to cover: no eligible content, empty collection, empty crate, long titles, loading/resolving if actual, warning, unavailable provider, offline if applicable, debug transport, Release handoff, lane change, back/dismissal, repeated taps. Error text must explain what can actually be done. No invented spinners or claims about cloud sync.
- Lane filtering and content review remain mandatory. Recheck eligibility on entry/action, not just list rendering. A saved or shared item is not new authorization. Do not promote explicit content, infer clean versions, bypass preview or convert an external search to an exact approved URL. Do not add external-service access for an unauthorized role. No false listening history, downloads, subscriptions, ads, social feeds or behavioral tracking.
- Do not present the local native fixture as a full production family account implementation. The existing Expo connected-family policy remains caregiver-led and assignment-only for children, except explicitly shared read-only collections. If ported later, enforce that policy in domain/server authority, not just tab visibility.

## 15. Work plan and verification gates

### Phase A — Baseline and design primitives

Inspect branch, capture baseline, implement LRTheme, type scale, header, buttons, artwork, rows and visual previews. Verify font fallback and Xcode/SwiftPM resource registration. Build before changing navigation.

### Phase B — Shell, Home, Browse

Implement navigation decision, accessible profile path, Home hero/continuation, Browse grid/filter/search. Compare composition to top-left and top-middle reference. Verify each real item opens correct destination; no fake category data.

### Phase C — Collection and focused session

Implement full-width collection hero, ordered real rows, valid CTA; session vinyl composition and provider status/warnings. Preserve existing player state ownership. Ensure unmatched tracks never display unrelated lessons. Document any data/model limitation instead of hiding it with demo content.

### Phase D — Lesson and Crate

Replace accordion presentation with focused step content where feasible without changing learning semantics; preserve all five stages and navigation rules. Crate styling and real library actions. Match the bottom-middle/bottom-right reference without fake progress or saved answers. Style remaining native screens and all error/empty states.

### Phase E — QA

From `native/ListeningRequired/`, run:

```sh
swift test
# macOS, Xcode 26+ per native README
xcodebuild -project ListeningRequired.xcodeproj \
  -scheme ListeningRequired -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
# Linux alternative where xtool is installed/configured
APPIMAGE_EXTRACT_AND_RUN=1 xtool dev build --configuration debug --sign --ipa
```

Also compile Release configuration to prove debug-only controls are absent. Do not install a signed build without considering that the bundle ID `com.requiredlistening.app` replaces an existing development app. Do not claim physical QA if device launch/connection fails. Run existing tests before and after, add targeted tests for any new presentation derivations or navigation eligibility logic. Preserve existing package portability to Linux; avoid importing SwiftUI in core package sources if they currently build on Linux. If adding source files, ensure Xcode and SwiftPM/xtool both compile them. Do not touch Expo tests unless the Expo tree is changed (outside scope).

### Screenshot matrix

Capture six matching states at 390 × 844 pt: Home, Browse, collection detail, session Listen, Notice, My Crate. Use deterministic actual eligible sample data; if a reference-label debug fixture is needed, capture it separately and label it. Capture also 375 pt (iPhone XR/SE-class logical widths vary; use available simulator sizes), 320 pt stress preview, 430 pt large iPhone, iPad, largest Dynamic Type, dark system appearance, Reduce Motion, preview-warning, unavailable, empty Crate, profile, and Now Playing Release/Debug differences. Screenshots should be app content or ordinary simulator output, not composited into fake phone frames. Compare reference and implementation side-by-side; don't compare device bezels or expect identical generated art pixels.

### Acceptance rubric

Score each dimension 0 (missing), 1 (partial), 2 (matches intent). Require 2 for all primary visual categories before calling design accepted; any safety/accessibility regression blocks acceptance regardless of score.

| Dimension | Match condition |
|---|---|
| Header | full yellow, stacked condensed black wordmark, correct compact detail header |
| Palette | dominant yellow/cream/asphalt, no legacy traffic-color shell |
| Type | tall compressed headlines and readable neutral body, consistent sizes |
| Artwork | original coherent screenprint sleeves, stable motifs across all screens |
| Home | feature/continuation/collection hierarchy, dark canvas, correct CTA |
| Browse | cream grid, cover-first cards, compact filters, real content |
| Collection | wide cover/dark title/cream list, appropriate bottom action |
| Session | sleeve+vinyl, dark player-like layout, honest handoff and acknowledgment |
| Notice | yellow header, dark stepper, cream focused panel, real prompt, bottom CTA |
| Crate | cream library rows, actual saved data, outline add action |
| Navigation | coherent tabs, back behavior, retained Profile, no obscured content |
| Accessibility | verified targets, contrast, scaling, reading order, motion behavior |
| Data integrity | actual eligible IDs, no fabricated status/count/metadata, no lost state |
| Build | native tests, Debug/Release compile where possible; actual evidence logged |

### Deliverables from Codex

- Implemented native SwiftUI changes only, with reference file and owned art assets/license notes if applicable.
- Before/after screenshot evidence and a short per-screen fidelity assessment. Explain every meaningful visual deviation (including five vs four stages and fixture content differences).
- List changed files, exact commit/branch, test commands/results, unresolved bugs and limitations, and any assumptions not explicitly approved. Update root `HANDOFF.md` per its instructions and native README if build or navigation changed.
- No commit/push unless owner requests it. Keep release audit in progress until its independent physical, accessibility, privacy, legal and pilot gates are actually verified.

## 16. Copy-ready kickoff prompt

> Implement `listening-required-native-design-spec.md` on the existing `feat/native-ios-streaming-redesign` working branch of `bud-diaz/required-listening`. Use `listening-required-reference.png` as the visual authority for this pass. Recreate the six reference screens as closely as possible in the standalone SwiftUI target at `native/ListeningRequired/`, including record-sleeve artwork, full yellow mastheads, compressed display typography, cream library surfaces, asphalt player surfaces and focused lesson UI. Start with branch/schema audit; use the current native Swift models, not main-branch Expo schemas. Preserve five learning stages, existing eligible catalog and provider safety. Do not manufacture music playback, progress, history, data or responses. Do not rewrite Expo or Supabase. Build shared primitives, implement all screens, run native tests and builds, capture screenshot evidence and update HANDOFF.md. Treat visual parity as an acceptance criterion, not just compilation. Report discrepancies, unresolved native showcase limitations and any tests you could not execute. Do not push or claim release readiness without explicit approval.

## 17. Source notes and limitations

Visual source: supplied six-screen generated concept, included separately. It is not an editable design file and contains illustrative copy and inconsistent step counts. Exact fonts, spacing and color tokens were not supplied; the measurements and palette above are deliberate reconstruction targets. The native implementation was inspected through the branch's GitHub files, not executed or visually tested for this document.

Repository sources (feature branch):
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/HANDOFF.md
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/README.md
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/Core/Models.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/App/AppStore.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/App/RootView.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/Design/Theme.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/Design/Components.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/native/ListeningRequired/ListeningRequired/Screens/LearningView.swift
- https://github.com/bud-diaz/required-listening/blob/feat/native-ios-streaming-redesign/docs/streaming-redesign/PHASE_10_RELEASE_AUDIT.md
