# Design System: Usaha GEN Z — Enterprise Finance

## 1. Visual Theme & Atmosphere
A calm, high-clarity personal finance and micro-lending workspace with an airy Bento-grid structure on desktop/tablet and a thumb-friendly, single-column flow on mobile. The atmosphere balances approachable warmth with institutional trust — crisp white surfaces resting on a soft mist canvas, anchored by deep botanical sage for financial stability and warm salmon pink for urgent attention.

- **Density:** Daily App Balanced (5/10) — generous card padding, clean whitespace, and scannable tabular figures.
- **Variance:** Offset Asymmetric Bento (6/10) on desktop/tablet; strict single-column collapse below `768px`.
- **Motion:** Fluid CSS Spring-Feel (6/10) — `cubic-bezier(0.22, 1, 0.36, 1)` transitions on `transform` and `opacity` only.

## 2. Color Palette & Roles

### Light Mode (Default)
- **Canvas Mist** (`#F6F7F5`) — Primary workspace background (60% neutral base).
- **Pure Surface** (`#FFFFFF`) — Elevated Bento cards, floating top navigation pill, left icon rail, and modal containers.
- **Soft Sage Tint** (`#EFF4F1`) — Subtle recessed surfaces, segmented control tracks, and table headers.
- **Deep Pine Ink** (`#18221E`) — Primary headings, numeric totals, and high-contrast body copy (pure `#000000` is banned).
- **Muted Moss** (`#64746E`) — Secondary descriptions, dates, axis labels, and metadata.
- **Whisper Border** (`rgba(24, 34, 30, 0.08)`) — Hairline `1px` structural borders and row dividers.
- **Deep Sage** (`#2F6B55`) — Primary trust color (30%): primary CTA buttons, active rail/tab states, chart bars, and "Lunas" (paid) badges.
- **Deep Forest** (`#1E4D3C`) — Deep gradient anchor for the Hero Omzet/Balance card.
- **Soft Sage Wash** (`#E6F0EC`) — Tinted pill background for positive statuses and active mobile nav indicators.
- **Warm Salmon** (`#F08074`) — Single warm accent (10%): overdue/due-date highlights, urgent collector pills, center mobile `+` action button, and mascot details.
- **Blush Salmon** (`#FFF1EF`) — Soft tinted background for overdue badges, urgent alert banners, and secondary warm accents.

### Dark Mode
- **Deep Forest Night** (`#0B1310`) — Primary dark canvas (never pure black).
- **Elevated Pine Surface** (`#13201B`) — Card, floating pill, and modal surfaces.
- **Recessed Pine** (`#1A2B24`) — Input fields, segmented tracks, and subtle hover states.
- **Soft Mint Ink** (`#EDF4F0`) — Primary text and figures.
- **Muted Sage Slate** (`#8EA89B`) — Secondary labels and metadata.
- **Bright Sage** (`#4EA885`) — Primary interactive accent in dark mode.
- **Warm Coral Salmon** (`#F28B80`) — Warm alert and highlight accent in dark mode.

## 3. Typography Rules
- **Display & UI:** `'Plus Jakarta Sans'`, `'Geist'`, `'Satoshi'`, `-apple-system, BlinkMacSystemFont, sans-serif` — clean geometric sans-serif with tight `-0.02em` tracking on large headings and numeric totals.
- **Financial Figures:** `font-variant-numeric: tabular-nums` enforced on all currency totals, tables, and receipt numbers so columns align vertically.
- **Body Copy:** `14px` (`0.875rem`) base size with `1.5` line-height.
- **Banned:** `Inter`, generic serifs (`Times New Roman`, `Georgia`, `Garamond`), and pure `#000000`.

## 4. Component Stylings
* **Floating Top Pill Bar (Desktop & Tablet `>= 768px`):** Pill-shaped (`999px`) white container with subtle whisper border, hosting brand identity on the left, segmented pill tabs in the center, and month filter + sync/print controls on the right.
* **Floating Icon Rail (Desktop & Tablet `>= 768px`):** Slim `64px` floating vertical pill dock on the left with `40px` circular icon buttons, Deep Sage active state, Warm Salmon `+` quick-add accent, and Dark Mode / Lock Screen utilities.
* **Bento Cards:** Generously rounded corners (`22px`), `1px` whisper border, and soft diffused shadow (`0 10px 28px rgba(24, 34, 30, 0.05)`).
* **Hero Balance Card:** Deep Sage-to-Forest gradient (`linear-gradient(135deg, #2F6B55 0%, #1E4D3C 100%)`) with crisp white typography, Warm Salmon overdue pill highlight, and smooth return-ratio progress track.
* **Buttons:** Tactile `-1px` hover lift and `scale(0.98)` active press. Flat fills without neon outer glows. Minimum `44px` touch target on mobile.
* **Mobile Quick Actions (`< 768px`):** 4-column compact action strip directly beneath the Hero Card (`+ Pinjaman`, `Kuitansi`, `Sync`, `Admin`).
* **Instagram-Style Bottom Navigation (`< 768px`):** Sleek docked/floating bottom bar with clean minimalist icons (solid/tinted active indicator) and a centered Warm Salmon `+` button for one-handed entry.
* **Inputs & Modals:** Subtly rounded (`14px`) inputs with `1.5px` whisper borders and Deep Sage focus rings; modals use `24px` corners with soft backdrop blur.

## 5. Layout Principles
- **PC & Tablet (`>= 768px`):** Top Floating Pill Header + Slim Left Floating Icon Rail + 12-column Bento Grid (`max-width: 1360px`).
- **Mobile (`< 768px`):** Single-column vertical stack (`100dvh` safe-area aware), horizontal overflow strictly forbidden, wide data tables automatically replaced by touch-friendly Mobile Loan Cards.
- **Zero Overlapping:** Every card, badge, and text block occupies its own clean spatial zone.

## 6. Motion & Interaction
- **Transitions:** `transform` and `opacity` only (`0.22s cubic-bezier(0.22, 1, 0.36, 1)`).
- **Perpetual Micro-Interaction:** Subtle pulse on the active sync status dot.
- **Swipe Navigation:** Horizontal touch swipe between the 4 main views on mobile.

## 7. Anti-Patterns (Banned)
- No `Inter` font or generic serif fonts.
- No pure black (`#000000`) backgrounds or text.
- No neon outer glow shadows or AI purple/blue gradients.
- No emojis in structural UI chrome (use crisp inline SVG icons).
- No horizontal scroll on mobile viewports.
