---
name: donnees-ux
title: Données : règles UX et performance
description: Fiches distillées des 141 règles UX, 32 règles d’application et 44 règles de performance React : à faire, à éviter et gravité.
tags: donnees, ui-ux-pro-max, donnees-ux
related: ui-ux-pro-max
---

# Données : règles UX, application et performance

Fiches distillées de 141 règles UX web, 32 règles d’interface d’application et 44 règles de performance React. Les exemples de code source sont retirés : appliquer les règles avec les conventions du projet et les outils NEXUS existants.

Règles de lecture : traiter les lignes de gravité haute ou critique en priorité. Une règle est une piste de vérification, pas une mesure : vérifier le résultat dans l’interface réelle ou dans le code concerné. Ne jamais ajouter de dépendance, de script ou d’outil pour appliquer une règle sans demande explicite.

## Règles UX web (141)

| Catégorie | Sujet | Plateforme | À faire | À éviter | Gravité |
| --- | --- | --- | --- | --- | --- |
| Navigation | Smooth Scroll | Web | Use scroll-behavior: smooth on html element | Jump directly without transition | High |
| Navigation | Sticky Navigation | Web | Add padding-top to body equal to nav height | Let nav overlap first section content | Medium |
| Navigation | Active State | All | Highlight active nav item with color/underline | No visual feedback on current location | Medium |
| Navigation | Back Button | Mobile | Preserve navigation history properly | Break browser/app back button behavior | High |
| Navigation | Deep Linking | All | Update URL on state/view changes | Static URLs for dynamic content | Medium |
| Navigation | Breadcrumbs | Web | Use for sites with 3+ levels of depth | Use for flat single-level sites | Low |
| Animation | Excessive Motion | All | Animate 1-2 key elements per view maximum | Animate everything that moves | High |
| Animation | Duration Timing | All | Use shared motion tokens and test that feedback stays responsive | Present 150-300ms or any cutoff as a universal requirement | Medium |
| Animation | Reduced Motion | All | Check prefers-reduced-motion media query | Ignore accessibility motion settings | High |
| Animation | Loading States | All | Use skeleton screens or spinners | Leave UI frozen with no feedback | High |
| Animation | Hover vs Tap | All | Use click/tap for primary interactions | Rely only on hover for important actions | High |
| Animation | Continuous Animation | All | Use for loading indicators only | Use for decorative elements | Medium |
| Animation | Transform Performance | Web | Use transform and opacity for animations | Animate width/height/top/left properties | Medium |
| Animation | Easing Functions | All | Use deceleration when arriving acceleration when leaving and linear for constant-rate progress | Reject linear easing even for steady rotation or progress | Low |
| Layout | Z-Index Management | Web | Define z-index scale system (10 20 30 50) | Use arbitrary large z-index values | High |
| Layout | Overflow Hidden | Web | Test all content fits within containers | Blindly apply overflow-hidden | Medium |
| Layout | Fixed Positioning | Web | Account for safe areas and other fixed elements | Stack multiple fixed elements carelessly | Medium |
| Layout | Stacking Context | Web | Understand what creates new stacking context | Expect z-index to work across contexts | Medium |
| Layout | Content Jumping | Web | Reserve appropriate space or keep async states in a stable content-driven container | Insert compact text or media without a layout strategy | High |
| Layout | Viewport Units | Web | Use dvh or account for mobile browser chrome | Use 100vh for full-screen mobile layouts | Medium |
| Layout | Container Width | Web | Limit max-width for text content (65-75ch) | Let text span full viewport width | Medium |
| Touch | Touch Target Size | Mobile | Use 44pt on iOS and 48dp on Android; for web use the separate WCAG Target Size rule | Treat one unit or minimum as universal across platforms | High |
| Touch | Touch Spacing | Mobile | Minimum 8px gap between touch targets | Tightly packed clickable elements | Medium |
| Touch | Gesture Conflicts | Mobile | Avoid horizontal swipe on main content | Override system gestures | Medium |
| Touch | Tap Delay | Mobile | Use touch-action CSS or fastclick | Default mobile tap handling | Medium |
| Touch | Pull to Refresh | Mobile | Disable where not needed | Enable by default everywhere | Low |
| Touch | Haptic Feedback | Mobile | Use for confirmations and important actions | Overuse vibration feedback | Low |
| Interaction | Focus States | All | Use a visible focus ring on every interactive control, including modal controls | Remove focus outline without replacement | High |
| Interaction | Hover States | Web | Change cursor and add subtle visual change | No hover feedback on clickable elements | Medium |
| Interaction | Active States | All | Add pressed/active state visual change | No feedback during interaction | Medium |
| Interaction | Disabled States | All | Reduce opacity and change cursor | Confuse disabled with normal state | Medium |
| Interaction | Loading Buttons | All | Disable button and show loading state | Allow multiple clicks during processing | High |
| Interaction | Error Feedback | All | Show clear error messages near problem | Silent failures with no feedback | High |
| Interaction | Success Feedback | All | Show success message or visual change | No confirmation of completed action | Medium |
| Interaction | Confirmation Dialogs | All | Confirm before delete/irreversible actions | Delete without confirmation | High |
| Accessibility | Color Contrast | All | Minimum 4.5:1 ratio for normal text | Low contrast text | High |
| Accessibility | Color Only | All | Use icons/text in addition to color | Red/green only for error/success | High |
| Accessibility | Alt Text | All | Descriptive alt text for meaningful images | Empty or missing alt attributes | High |
| Accessibility | Heading Hierarchy | Web | Use sequential heading levels h1-h6 | Skip heading levels or misuse for styling | Medium |
| Accessibility | ARIA Labels | All | Add aria-label for icon-only buttons | Icon buttons without labels | High |
| Accessibility | Keyboard Navigation | Web | Keep tab order aligned with visual order and test every action without a pointer | Keyboard traps or illogical tab order | High |
| Accessibility | Screen Reader | All | Use semantic HTML and ARIA properly | Div soup with no semantics | Medium |
| Accessibility | Form Labels | All | Use label with for attribute or wrap input | Placeholder-only inputs | High |
| Accessibility | Error Messages | All | Use aria-live or role=alert for errors | Visual-only error indication | High |
| Accessibility | Skip Links | Web | Provide skip to main content link | No skip link on nav-heavy pages | Medium |
| Performance | Image Optimization | All | Use appropriate size and format (WebP) | Unoptimized full-size images | High |
| Performance | Lazy Loading | All | Lazy load below-fold images and content | Load everything upfront | Medium |
| Performance | Code Splitting | Web | Split code by route/feature | Single large bundle | Medium |
| Performance | Caching | Web | Set appropriate cache headers | No caching strategy | Medium |
| Performance | Font Loading | Web | Use font-display swap or optional | Invisible text during font load | Medium |
| Performance | Third Party Scripts | Web | Load non-critical scripts async/defer | Synchronous third-party scripts | Medium |
| Performance | Bundle Size | Web | Monitor and minimize bundle size | Ignore bundle size growth | Medium |
| Performance | Render Blocking | Web | Inline critical CSS defer non-critical | Large blocking CSS files | Medium |
| Forms | Input Labels | All | Always show label above or beside input | Placeholder as only label | High |
| Forms | Error Placement | All | Show a specific error below the input and reference it with aria-describedby | Show only a top-level error without identifying each invalid field | High |
| Forms | Inline Validation | All | Validate on blur for most fields | Validate only on submit | Medium |
| Forms | Input Types | All | Use email tel number url etc | Text input for everything | Medium |
| Forms | Autofill Support | Web | Use autocomplete attribute properly | Block or ignore autofill | Medium |
| Forms | Required Indicators | All | Use asterisk or (required) text | No indication of required fields | Medium |
| Forms | Password Visibility | All | Toggle to show/hide password | No visibility toggle | Medium |
| Forms | Submit Feedback | All | Show loading then success/error state | No feedback after submit | High |
| Forms | Input Affordance | All | Use distinct input styling | Inputs that look like plain text | Medium |
| Forms | Mobile Keyboards | Mobile | Use inputmode attribute | Default keyboard for all inputs | Medium |
| Responsive | Mobile First | Web | Start with mobile styles then add breakpoints | Desktop-first causing mobile issues | Medium |
| Responsive | Breakpoint Testing | Web | Test at 320 375 414 768 1024 1440 | Only test on your device | Medium |
| Responsive | Touch Friendly | Web | Increase touch targets on mobile | Same tiny buttons on mobile | High |
| Responsive | Readable Font Size | All | Minimum 16px body text on mobile | Tiny text on mobile | High |
| Responsive | Viewport Meta | Web | Use width=device-width initial-scale=1 | Missing or incorrect viewport | High |
| Responsive | Horizontal Scroll | Web | Ensure content fits viewport width | Content wider than viewport | High |
| Responsive | Image Scaling | Web | Use max-width: 100% on images | Fixed width images overflow | Medium |
| Responsive | Table Handling | Web | Use horizontal scroll or card layout | Wide tables breaking layout | Medium |
| Typography | Line Height | All | Use 1.5-1.75 for body text | Cramped or excessive line height | Medium |
| Typography | Line Length | Web | Limit to 65-75 characters per line | Full-width text on large screens | Medium |
| Typography | Font Size Scale | All | Use consistent modular scale | Random font sizes | Medium |
| Typography | Font Loading | Web | Reserve space with fallback font | Layout shift when fonts load | Medium |
| Typography | Contrast Readability | All | Use darker text on light backgrounds | Gray text on gray background | High |
| Typography | Heading Clarity | All | Clear size/weight difference | Headings similar to body text | Medium |
| Feedback | Loading Indicators | All | Follow platform and component guidance; preserve layout focus and accessible busy status | Apply one timing threshold to every operation or leave long waits unexplained | High |
| Feedback | Empty States | All | Show helpful message and action | Blank empty screens | Medium |
| Feedback | Error Recovery | All | Provide clear next steps | Error without recovery path | Medium |
| Feedback | Progress Indicators | All | Step indicators or progress bar | No indication of progress | Medium |
| Feedback | Toast Notifications | All | Auto-dismiss after 3-5 seconds | Toasts that never disappear | Medium |
| Feedback | Confirmation Messages | All | Brief success message | Silent success | Medium |
| Content | Truncation | All | Truncate with ellipsis and expand option | Overflow or broken layout | Medium |
| Content | Date Formatting | All | Use relative or locale-aware dates | Ambiguous date formats | Low |
| Content | Number Formatting | All | Use thousand separators or abbreviations | Long unformatted numbers | Low |
| Content | Placeholder Content | All | Use realistic sample data | Lorem ipsum everywhere | Low |
| Onboarding | User Freedom | All | Provide Skip and Back buttons | Force linear unskippable tour | Medium |
| Search | Autocomplete | Web | Show predictions as user types | Require full type and enter | Medium |
| Search | No Results | Web | Show 'No results' with suggestions | Blank screen or '0 results' | Medium |
| Data Entry | Bulk Actions | Web | Allow multi-select and bulk edit | Single row actions only | Low |
| AI Interaction | Disclaimer | All | Clearly label AI generated content | Present AI as human | High |
| AI Interaction | Streaming | All | Stream text response token by token | Show loading spinner for 10s+ | Medium |
| Spatial UI | Gaze Hover | VisionOS | Scale/highlight element on look | Static element until pinch | High |
| Spatial UI | Depth Layering | VisionOS | Use glass material and z-offset | Flat opaque panels blocking view | Medium |
| Sustainability | Auto-Play Video | Web | Prefer click-to-play; provide pause and captions; stop off-screen and honor reduced motion | Auto-play high-resolution loops without pause or captions | Medium |
| Sustainability | Asset Weight | Web | Compress and lazy load 3D models | Load 50MB textures | Medium |
| AI Interaction | Feedback Loop | All | Thumps up/down or 'Regenerate' | Static output only | Low |
| Accessibility | Motion Sensitivity | All | Honor prefers-reduced-motion and present the final readable state without parallax or scroll-jacking | Force scroll effects | High |
| Accessibility | Focus Not Obscured (Minimum) | Web | Offset sticky UI with scroll-padding and dismiss or move persistent overlays | Let headers footers banners or chat widgets fully cover focus | High |
| Accessibility | Focus Not Obscured (Enhanced) | Web | Keep the entire focused component unobscured by author-created content | Present this enhanced AAA criterion as an AA requirement or allow persistent UI to hide any part... | Medium |
| Accessibility | Focus Appearance | Web | Use an indicator at least as large as a 2 CSS px perimeter with 3:1 state contrast | Present this enhanced AAA criterion as an AA requirement or use a thin low-contrast outline | Medium |
| Accessibility | Dragging Movements | All | Add buttons menus or tap-to-move controls and retain keyboard operation | Make dragging the only way to reorder resize or select | High |
| Accessibility | Target Size (Minimum) | Web | Use at least 24 by 24 CSS px or verify spacing equivalent inline user-agent or essential exceptions | Assume native 44pt or 48dp guidance defines web conformance | High |
| Accessibility | Consistent Help | All | Keep contact self-help and automated help in consistent locations | Move help controls to different locations on each page | Medium |
| Forms | Redundant Entry | All | Auto-populate prior values or let users select previously entered information | Ask users to retype the same address or account data without necessity | Medium |
| Security / Accessibility | Accessible Authentication (Minimum) | All | Allow password managers and paste; offer passkeys OAuth or another non-cognitive method | Block paste or require manual OTP transcription with no alternative | Critical |
| Animation | Auto-Rotating Content Controls | All | Provide previous next and play/pause; stop on focus or hover and when reduced motion is requested | Auto-advance slides without a stop control | High |
| Forms / Accessibility | Focusable Error Summary | Web | Place it at the top of the form; move focus to its heading or container after failed submit; link... | Replace inline errors with a visual-only summary or move focus on every blur | High |
| Typography | Heading Line Balance | Web | Bound the measure and test natural-wrap fallback across widths fonts and locales | Promise an exact final line or insert blanket nonbreaking spaces or hardcoded br tags | Medium |
| Layout | Long Token Wrapping | Web | Use overflow-wrap anywhere and let flex or grid text children shrink | Apply word-break break-all to all prose | High |
| Accessibility | Text Reflow and Spacing | Web | Use fluid sizes content-driven height and unitless line height | Clip text in fixed-width or fixed-height boxes | Critical |
| Content | Essential Text Truncation | All | Wrap stack resize or provide a visible full-detail path | Clamp essential meaning only to make cards uniform | Critical |
| Content | Compact Label Semantics | All | Choose static or interactive markup from the label's meaning and ownership | Make every pill clickable or encode status with color alone | High |
| Layout | Chip Collection Reflow | All | Wrap the collection or use an operable +n disclosure for hidden overflow values | Force all chips into one clipped row or hide overflow values | High |
| Content | Compact Label Overflow | All | Bound only unpredictable values; use nowrap with a shrinkable label; expose full text to keyboard... | Let one compact label wrap to a second line or use a hover-only tooltip | High |
| Accessibility | Compact Control Semantics | Web | Prefer a button and expose pressed or selected state that matches the visible label | Use a clickable div or reveal the only action on hover | Critical |
| Accessibility | Contextual Live Badge Updates | Web | Use one appropriate atomic status message such as 3 items in cart | Announce a bare number or make every badge a competing live region | High |
| Animation | Cancellable State Transitions | Web | Cancel or replace prior motion; set the final semantic state directly and handle cancellation cle... | Depend on animationend or transitionend for required state correctness | High |
| Forms | IME Composition Enter | Web | Cancel the default action of handled Enter before guarding isComposing or legacy keyCode 229; pre... | Send or clear text on every Enter keydown or submit from compositionend | High |
| Maps | Map Attribution Visible | Web | Keep the map library attribution control visible on load; it may collapse after interaction to an... | Disable the attribution control, hide it behind a click on load, or hide the logo or credits with... | Critical |
| Maps | Map Text Alternative | Web | Label the map container as a region, add a short text summary of the map's key insight, and offer... | Leave the map as an unlabeled canvas or a div with no text equivalent | Critical |
| Maps | Map Keyboard and Non-Drag Navigation | Web | Keep the map keyboard handler on (arrow keys pan, +/- zoom), make markers focusable with Enter op... | Disable map keyboard handling or make dragging the only way to pan, swipe a compare view or scrub... | High |
| Maps | Map Symbology Not Color Alone | Web | Pair color with an icon, shape, pattern or label per category; use colorblind-safe map schemes su... | Encode alert versus normal or map categories only with red and green fills or circle colors | High |
| Maps | Normalized Choropleth Map | Web | Fill regions by rates, densities or percentages (per capita, per km2, share of total); show raw t... | Fill choropleth regions by raw totals such as case counts or population | High |
| Maps | Perceptual Map Color Ramps | Web | Use single-hue sequential or perceptually uniform ramps (Viridis, ColorBrewer sequential) and div... | Use rainbow or jet ramps, which add false boundaries and uneven lightness, or saturated data colo... | High |
| Maps | Safe Map Popup Content | Web | Render feature attribute values as text through DOM text nodes with setDOMContent or setText; use... | Interpolate feature properties into strings passed to setHTML, Leaflet bindPopup or innerHTML | High |
| Maps | Cluster Dense Map Points | Web | Cluster points at low zoom with a count label, set clusterMaxZoom, and zoom into a cluster on cli... | Draw tens of thousands of individual or DOM markers at every zoom level | Medium |
| Maps | Large Geodata as Vector Tiles | Web | Serve large map datasets as vector tiles (MVT or PMTiles) and keep GeoJSON slim: drop unused prop... | Load a multi-megabyte GeoJSON file with every attribute into the browser | Medium |
| Maps | Map Camera Reduced Motion | Web | Keep MapLibre and Mapbox camera moves non-essential so the library skips them under prefers-reduc... | Mark decorative flights essential: true or start a requestAnimationFrame camera loop regardless o... | Medium |
| Forms | Clear Errors After Correction | All | Once a field shows an error re-check it on input (at the latest on blur) and remove the message,... | Leave a corrected error on screen until the next submit or until focus leaves the field | High |
| Forms | Premature Validation | All | Validate a field after the user has entered something and leaves it; report empty required fields... | Validate on focus, on the first keystrokes of a new entry, or when an untouched empty field loses... | Medium |
| Forms | Preserve Input After Failed Submit | All | Show the form again with every value as the user entered it, both passing and failing (secret fie... | Call form.reset(), clear the failing fields, or reload an empty form after a validation or server... | High |
| Forms | Submit Button Not Pre-Disabled | All | Keep submit enabled and validate on click so the errors show what to fix; disable it only while t... | Disable submit until every field passes, or leave it clickable with no in-flight guard | Medium |
| Forms | Unsaved Changes Warning | All | Track a dirty state; while it is set ask before leaving through a router guard, beforeunload for... | Drop edits without warning, or prompt on every navigation even when nothing changed | High |
| Forms | Forgiving Input Formats | All | Normalize before validating: trim leading and trailing whitespace, ignore spaces, hyphens and bra... | Restrict names to A-Z, reject a phone number typed with spaces, or fail a pasted value because of... | Medium |
| Forms | Never Block Paste | All | Allow paste in every input and textarea, including password, email confirmation and verification... | Cancel paste or drop events to force manual typing | Medium |
| Feedback | Persistent Error Messages | All | Keep each error visible until its cause is resolved or the user dismisses it; show form and actio... | Report a failed save, payment or validation only in a toast that closes after a few seconds | High |
| Feedback | Actionable Error Messages | All | State what went wrong and how to fix it; reuse the wording of the field label and give the expect... | Show raw error codes, stack traces or server messages, blame the user, or use vague text such as... | Medium |
| Interaction | Undo for Reversible Actions | All | Apply routine reversible actions such as archive, move or remove at once and offer Undo; keep con... | Ask 'Are you sure?' with Yes and No before every routine action, or delete permanently with neith... | Medium |
| Accessibility | Modal Dialog Focus | Web | Move focus into the dialog when it opens; keep Tab and Shift+Tab inside while it is open; close i... | Leave focus on the page behind the dialog, let Tab reach background content, or reset focus to th... | High |

## Interface d’application mobile (32)

| Catégorie | Sujet | Plateforme | À faire | À éviter | Gravité |
| --- | --- | --- | --- | --- | --- |
| Accessibility | Icon Button Labels | iOS/Android/React Native | Set accessibilityLabel or label prop on icon buttons | Icon buttons without accessible names | Critical |
| Accessibility | Form Control Labels | iOS/Android/React Native | Pair Text label with input and set accessibilityLabel | Inputs with placeholder only | Critical |
| Accessibility | Role & Traits | iOS/Android/React Native | Use accessibilityRole/button/link/checkbox etc. | Rely on generic views with no roles | High |
| Accessibility | Dynamic Updates | iOS/Android/React Native | Use accessibilityLiveRegion or announceForAccessibility | Update text silently with no announcement | Medium |
| Accessibility | Decorative Icons | iOS/Android/React Native | Mark decorative icons as not accessible | Have screen reader read every icon | Medium |
| Touch | Touch Target Size | iOS/Android/React Native | Select 44pt for iOS and 48dp for Android at runtime; evaluate web targets separately against WCAG... | Collapse iOS 44pt, Android 48dp, and web 24 CSS px into one cross-platform number | Critical |
| Touch | Touch Spacing | iOS/Android/React Native | Keep at least 8dp spacing between touchables | Cluster many buttons with no gap | Medium |
| Touch | Gesture Conflicts | iOS/Android/React Native | Reserve horizontal swipes for carousels | Full-screen custom swipe conflicting with back | High |
| Navigation | Back Behavior | iOS/Android/React Native | Use navigation.goBack and keep screen state | Reset stack or exit app unexpectedly | Critical |
| Navigation | Bottom Tabs | iOS/Android/React Native | Use 3–5 tabs and move extras to More/Settings | Overloaded tab bar with many icons | Medium |
| Navigation | Modal Escape | iOS/Android/React Native | Provide close button and swipe-down where platform expects | Trapping users in modal with no obvious exit | High |
| State | Preserve Screen State | iOS/Android/React Native | Keep components mounted or persist state | Reset list scroll and form inputs on every visit | Medium |
| Feedback | Loading Indicators | iOS/Android/React Native | Use ActivityIndicator or skeleton for >300ms operations | Leave button and screen frozen | High |
| Feedback | Success Feedback | iOS/Android/React Native | Show toast/checkmark or banner | Complete actions silently with no confirmation | Medium |
| Feedback | Error Feedback | iOS/Android/React Native | input-level error + summary banner | Only change border color with no explanation | High |
| Forms | Inline Validation | iOS/Android/React Native | Validate onBlur and onSubmit | Validate on every keystroke causing jank | Medium |
| Forms | Keyboard Type | iOS/Android/React Native | Match email/tel/number/search types | Use default keyboard for all inputs | Medium |
| Forms | Auto Focus & Next | iOS/Android/React Native | Use onSubmitEditing to focus next input | Force users to tap each field manually | Low |
| Forms | Password Visibility | iOS/Android/React Native | Provide Show/Hide icon toggling secureTextEntry | Force users to type blind with no option | Medium |
| Performance | Virtualize Long Lists | iOS/Android/React Native | Use keyExtractor and initialNumToRender appropriately | Render hundreds of items with ScrollView | High |
| Performance | Image Size & Cache | iOS/Android/React Native | Use Image component with proper resizeMode and caching | Load full-resolution images everywhere | Medium |
| Performance | Debounce High-Freq Events | iOS/Android/React Native | Wrap handlers with debounce/throttle | Run heavy logic on every event | Medium |
| Animation | Duration & Easing | iOS/Android/React Native | Use ease-out for enter/ease-in for exit | Use long or linear animations for core UI | Medium |
| Animation | Respect Reduced Motion | iOS/Android/React Native | Check reduceMotionEnabled and simplify animations | Ignore user motion preferences | Critical |
| Animation | Limited Continuous Motion | iOS/Android/React Native | Use looping only where necessary | Keep decorative elements looping forever | Medium |
| Typography | Base Font Size | iOS/Android/React Native | Use platform fontScale and at least 14–16pt base | Render critical text below 12pt | High |
| Typography | Dynamic Type Support | iOS/Android/React Native | Set allowFontScaling and test large text | Disable scaling on all text globally | High |
| Safe Areas | Safe Area Insets | iOS/Android/React Native | Wrap screens in SafeAreaView or apply insets | Place tappable content under system bars | High |
| Theming | Light/Dark Contrast | iOS/Android/React Native | Use semantic tokens and test both themes | Reuse light-theme grays directly in dark mode | High |
| Anti-Pattern | No Gesture-Only Actions | iOS/Android/React Native | Provide visible buttons in addition to gestures | Rely on swipe/shake only with no UI affordance | Critical |
| Accessibility | Dragging Alternatives | iOS/Android/React Native | Provide named Move up/down buttons or a position menu beside drag handles; route iOS and Android... | Make drag, swipe, or a web-only pointer handler the only way to reorder native content | High |
| Forms | Authentication Reuse | iOS/Android/React Native | Support password managers passkeys paste and prefilled confirmed values | Force users to retype credentials or the same data in one flow | Critical |

## Performance React (44)

| Catégorie | Sujet | Plateforme | À faire | À éviter | Gravité |
| --- | --- | --- | --- | --- | --- |
| Async Waterfall | Defer Await | React/Next.js | Move await operations into branches where they're needed | Await at top of function blocking all branches | Critical |
| Async Waterfall | Promise.all Parallel | React/Next.js | Use Promise.all() for independent operations | Sequential await for independent operations | Critical |
| Async Waterfall | Dependency Parallelization | React/Next.js | Use better-all to start each task at earliest possible moment | Wait for unrelated data before starting dependent fetch | Critical |
| Async Waterfall | API Route Optimization | React/Next.js | Start promises early and await late | Sequential awaits in API handlers | Critical |
| Async Waterfall | Suspense Boundaries | React/Next.js | Wrap async components in Suspense boundaries | Await data blocking entire page render | High |
| Bundle Size | Barrel Imports | React/Next.js | Import directly from source path | Import from barrel/index files | Critical |
| Bundle Size | Dynamic Imports | React/Next.js | Use dynamic() for heavy components | Import heavy components at top level | Critical |
| Bundle Size | Defer Third Party | React/Next.js | Load non-critical scripts after hydration | Include analytics in main bundle | Medium |
| Bundle Size | Conditional Loading | React/Next.js | Dynamic import when feature enabled | Import large modules unconditionally | High |
| Bundle Size | Preload Intent | React/Next.js | Preload on user intent signals | Load only on click | Medium |
| Server | React.cache Dedup | React/Next.js | Wrap data fetchers with cache() | Fetch same data multiple times in tree | Medium |
| Server | LRU Cache Cross-Request | React/Next.js | Use LRU for cross-request caching | Refetch same data on every request | High |
| Server | Minimize Serialization | React/Next.js | Pass only needed fields to client components | Pass entire objects to client | High |
| Server | Parallel Fetching | React/Next.js | Use component composition for parallel fetches | Sequential fetches in parent component | Critical |
| Server | After Non-blocking | React/Next.js | Use after() for logging/analytics | Block response for non-critical operations | Medium |
| Client | SWR Deduplication | React/Next.js | Use useSWR for client data fetching | Manual fetch in useEffect | Medium-High |
| Client | Event Listener Dedup | React/Next.js | Use useSWRSubscription for shared listeners | Register listener per component instance | Low |
| Rerender | Defer State Reads | React/Next.js | Read state on-demand in callbacks | Subscribe to state used only in handlers | Medium |
| Rerender | Memoized Components | React/Next.js | Extract to memo() components | Compute expensive values before early return | Medium |
| Rerender | Narrow Dependencies | React/Next.js | Use primitive values in dependency arrays | Use object references as dependencies | Low |
| Rerender | Derived State | React/Next.js | Use derived boolean state | Subscribe to continuous values | Medium |
| Rerender | Functional setState | React/Next.js | Use functional form: setState(curr => ...) | Reference state directly in setState | Medium |
| Rerender | Lazy State Init | React/Next.js | Use function form for expensive init | Compute expensive value directly | Medium |
| Rerender | Transitions | React/Next.js | Use startTransition for non-urgent updates | Block UI on every state change | Medium |
| Rendering | SVG Animation Wrapper | React/Next.js | Animate div wrapper around SVG | Animate SVG element directly | Low |
| Rendering | Content Visibility | React/Next.js | Use content-visibility for long lists | Render all list items immediately | High |
| Rendering | Hoist Static JSX | React/Next.js | Hoist static elements to module scope | Create static elements inside components | Low |
| Rendering | Hydration No Flicker | React/Next.js | Inject sync script for client-only values | Use useEffect causing flash | Medium |
| Rendering | Conditional Render | React/Next.js | Use explicit ternary for conditionals | Use && with potentially falsy numbers | Low |
| Rendering | Activity Component | React/Next.js | Use Activity for expensive toggle components | Unmount/remount on visibility toggle | Medium |
| JS Perf | Batch DOM CSS | React/Next.js | Use class toggle or cssText | Change styles one property at a time | Medium |
| JS Perf | Index Map Lookup | React/Next.js | Build index Map for O(1) lookups | Use .find() in loops | Low-Medium |
| JS Perf | Cache Property Access | React/Next.js | Cache values before loops | Access nested properties in loops | Low-Medium |
| JS Perf | Cache Function Results | React/Next.js | Use Map cache for repeated calls | Recompute same values repeatedly | Medium |
| JS Perf | Cache Storage API | React/Next.js | Cache storage reads in Map | Read storage on every call | Low-Medium |
| JS Perf | Combine Iterations | React/Next.js | Single loop for multiple categorizations | Chain multiple filter() calls | Low-Medium |
| JS Perf | Length Check First | React/Next.js | Early return if lengths differ | Always run expensive comparison | Medium-High |
| JS Perf | Early Return | React/Next.js | Return immediately on first error | Process all items then check errors | Low-Medium |
| JS Perf | Hoist RegExp | React/Next.js | Hoist RegExp to module scope | Create RegExp every render | Low-Medium |
| JS Perf | Loop Min Max | React/Next.js | Single pass loop for min/max | Sort array to find min/max | Low |
| JS Perf | Set Map Lookups | React/Next.js | Convert to Set for membership checks | Use .includes() for repeated checks | Low-Medium |
| JS Perf | toSorted Immutable | React/Next.js | Use toSorted() for immutability | Mutate arrays with sort() | Medium-High |
| Advanced | Effect Events | React/Next.js | Use useEffectEvent only for non-reactive logic called from inside Effects; keep real reactive dep... | Use Effect Events to hide dependencies or call them from render or ordinary event handlers | Medium |
| Advanced | Latest Value Refs | React/Next.js | Synchronize the ref after commit and read current from asynchronous callbacks | Mutate ref.current during render or use refs to bypass reactive dependencies | Low |
