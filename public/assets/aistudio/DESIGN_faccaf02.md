---
name: VyaparSetu Executive Enterprise
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#45464d'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#76777d'
  outline-variant: '#c6c6cd'
  surface-tint: '#565e74'
  primary: '#000000'
  on-primary: '#ffffff'
  primary-container: '#131b2e'
  on-primary-container: '#7c839b'
  inverse-primary: '#bec6e0'
  secondary: '#0051d5'
  on-secondary: '#ffffff'
  secondary-container: '#316bf3'
  on-secondary-container: '#fefcff'
  tertiary: '#000000'
  on-tertiary: '#ffffff'
  tertiary-container: '#002114'
  on-tertiary-container: '#069669'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#dae2fd'
  primary-fixed-dim: '#bec6e0'
  on-primary-fixed: '#131b2e'
  on-primary-fixed-variant: '#3f465c'
  secondary-fixed: '#dbe1ff'
  secondary-fixed-dim: '#b4c5ff'
  on-secondary-fixed: '#00174b'
  on-secondary-fixed-variant: '#003ea8'
  tertiary-fixed: '#85f8c4'
  tertiary-fixed-dim: '#68dba9'
  on-tertiary-fixed: '#002114'
  on-tertiary-fixed-variant: '#005137'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  headline-xl:
    fontFamily: Plus Jakarta Sans
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
  headline-xl-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 36px
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
  numeric-table:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 18px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
---

## Brand & Style
The design system embodies the operational precision of Tier-1 Indian commerce platforms. It marries the disciplined reliability of modern fintech (such as RazorpayX and Stripe) with the high-density practicality demanded by multi-scale Indian retail and wholesale distribution (similar to modern enterprise ERPs). The visual ethos projects institutional trust, fiscal transparency, and effortless control over high-volume transactions, catalog hierarchies, and multi-state GST workflows.

The design movement is **Modern Corporate & Tactile Utility**: crisp off-white canvas surfaces, deep structural navies, architectural contrast lines, and fine-grained data presentation. It avoids frivolous decorative gradients in favor of information clarity, high optical contrast, functional status accents, and rapid keyboard-first navigation. The interface instills calm and confidence in accountants, inventory directors, and business owners navigating complex daily ledgers and high-stakes operations.

## Colors
The color palette establishes immediate clarity across operational metrics, balancing administrative authority with unmistakable transactional states:

- **Primary Canvas & Slate Hierarchy:**
  - Base App Canvas: `#F8FAFC`
  - High-Priority Surface / Card Base: `#FFFFFF`
  - Deep Navy Text / Primary Actions: `#0F172A` (with `#1E293B` for nested navigation and subheadings)
  - Subtle Dividing Rule: `#E2E8F0`

- **Functional Ledger & Ledger State Colors:**
  - **Action & Primary Flow (Indigo/Royal Blue):** `#2563EB` (hover: `#1D4ED8`, light tint: `#EFF6FF`). Used for primary interactive triggers, active tabs, selected states, and focused inputs.
  - **Settled / In-Stock (Emerald Green):** Base `#059669`, surface background `#ECFDF5`, border `#A7F3D0`. Applied to reconciled ledger items, cleared GST payments, e-way bills generated, and positive cash flow.
  - **Pending / Attention (Warm Amber):** Base `#D97706`, surface background `#FFFBEB`, border `#FDE68A`. Dictates awaiting payments, low-stock thresholds, and pending HSN verifications.
  - **Critical / Overdue (Crisp Crimson):** Base `#DC2626`, surface background `#FEF2F2`, border `#FECACA`. Applied to overdue credit cycles, failed NEFT/RTGS/UPI settlements, and depleted stock.

- **Contrast Rules:** All text layered on functional alert surfaces must use the darker functional token (e.g., `#991B1B` on `#FEF2F2`) to maintain a minimum of 4.5:1 WCAG AA contrast.

## Typography
Typography is tuned for crisp dual-script support, supporting English alongside Gujarati business terminology (વ્યાપાર, સ્ટોક, આવક, બાકી રકમ). The system relies on **Plus Jakarta Sans** for prominent administrative titles and KPI values, complemented by **Inter** for dense transactional tables, data inputs, and ledger lists. Both fonts gracefully fall back to **Noto Sans Gujarati** with normalized cap-heights and base alignment.

- **Indian Rupee (₹) & Numeric Guidelines:**
  - All numerical values in tables, balances, and reports must be rendered with tabular figures (`font-feature-settings: "tnum" 1`).
  - Currency values must adhere to the Indian numbering grouping format (e.g., `₹12,45,850.50` instead of Western hundred-thousands).
  - The Rupee symbol (`₹`) is weighted slightly lighter or matched directly with the adjacent numeral to avoid optical crowding.
- **Gujarati Script Rendering:** Maintain a 1.25x minimum line-height multiplier on Gujarati body labels to avoid clipping matras (diacritics) on complex ligatures.

## Layout & Spacing
The layout utilizes a strict 12-column responsive fluid grid anchored by a persistent vertical master navigation shell (collapsible from 260px down to a 72px icon rail).

- **Screen Adaptations & Breakpoints:**
  - **Desktop (1280px+):** Fixed 12-column canvas layout, `gutter-desktop` (24px), outer canvas `margin-desktop` (32px). Allows full multi-pane views (e.g., Master Stock Ledger alongside Instant Batch Item Details).
  - **Tablet / Small Laptop (768px – 1279px):** 8-column layout, `gutter` (16px), `margin` (20px). Secondary contextual panes collapse into right-side sliding overlay drawers.
  - **Mobile (< 768px):** 4-column fluid layout with outer `margin` (16px). Data tables automatically morph into swipeable, stacked master-detail balance cards with floating micro-actions.

Spacing follows an arithmetic 4px / 8px step. High-density forms and tabular lists use condensed intra-item gaps (`space-xs` and `space-sm`) to maximize visible ledger rows per viewport without horizontal scanning fatigue.

## Elevation & Depth
The design relies on structured surface layering combined with low-contrast borders and sharp, directional enterprise shadows:

- **Surface Layers:**
  - *Tier 0 (Base Canvas):* `#F8FAFC` — hosting background work areas.
  - *Tier 1 (Surface Cards & Table Enclosures):* `#FFFFFF` bounded by a 1px solid border (`#E2E8F0`).
  - *Tier 2 (Popovers, Filter Menus, Date Range Pickers):* `#FFFFFF` with border `#CBD5E1` and ambient elevation (`box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.04)`).
  - *Tier 3 (Modal Dialogs & Payment Terminals):* High-precision elevation (`box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08)`), framed against a tinted overlay scrim (`rgba(15, 23, 42, 0.5)`).

Shadows utilize a navy-tinted alpha (`rgba(15, 23, 42, ...)`) rather than generic neutral black, preventing muddy grays and lending a cohesive corporate finish.

## Shapes
A controlled, professional shape language (`roundedness: 1`) provides soft precision without childish visual inflation:
- Standard elements (inputs, table cells, primary buttons, dropdown triggers) feature a crisp 4px radius (`0.25rem`).
- Cards, modal containers, and metric summary blocks use an 8px radius (`0.5rem`).
- Contextual status chips, pill tags, and numerical count indicators use a 12px pill geometry (`0.75rem`) to contrast sharply with linear tabular layouts.

## Components

### Action Buttons
- **Primary:** Background `#0F172A`, text `#FFFFFF`, 4px border radius. Hover states shift to `#1E293B` with an inset micro-highlight. Active click produces a 1px downward translation.
- **Secondary (Accent):** Background `#2563EB`, text `#FFFFFF`. Used for high-conversion workflow actions like "Generate Invoice / ઈન્વોઈસ બનાવો" or "Record Payment".
- **Tertiary / Outline:** Background `#FFFFFF`, border `1px solid #CBD5E1`, text `#1E293B`. Hover shifts to `#F8FAFC`.

### Data Tables & High-Density Grids
- **Header:** Height 36px, background `#F1F5F9`, text uppercase `label-sm` (`#475569`), with subtle vertical dividers between resizeable columns.
- **Rows:** Height 44px (default) or 36px (compact mode). Subtle zebra striping optional; standard is pure `#FFFFFF` separated by `1px solid #F1F5F9` lines. Row hover transitions to `#F8FAFC`.
- **Numeric Alignment:** All financial amounts (Debit, Credit, GST, Total) must be strictly right-aligned with column headers. Text and descriptions are left-aligned.

### Status Chips & Badges
- Constructed with light background fills, saturated borders, and darkened typography:
  - *Paid / Reconciled:* `#ECFDF5` background, `#A7F3D0` border, `#065F46` text.
  - *Pending / Partial:* `#FFFBEB` background, `#FDE68A` border, `#92400E` text.
  - *Overdue / Alert:* `#FEF2F2` background, `#FECACA` border, `#991B1B` text.
- Badges feature a 6px circular indicator dot preceding the label for instant visual scanning.

### Input Fields & Selectors
- Standard height: 38px. Border: `1px solid #CBD5E1`, background: `#FFFFFF`, text: `body-md` (`#0F172A`).
- **Focus State:** 1px border `#2563EB` paired with an indigo focus ring (`box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15)`).
- **Prefix / Suffix Elements:** Dedicated fixed currency prefix container displaying `₹` in `#64748B` with right border separator.

### KPI Metric Cards
- Background: `#FFFFFF`, border: `1px solid #E2E8F0`, padding: `1.25rem`.
- Structure: Top row hosts the contextual metric label (e.g., "Total Receivables / કુલ બાકી") alongside a trailing comparative percentage chip (+12.4%). Main figure rendered in `headline-lg` (`Plus Jakarta Sans`), tabular numerals. Footnote displays pending invoice counts or reconciliation timestamp.