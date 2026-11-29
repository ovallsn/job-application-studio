---
name: RoleKit
description: A private, evidence-led workspace for reviewing tailored CV drafts.
colors:
  ink: "#0C4A6E"
  ink-strong: "#123B50"
  page: "#F0F9FF"
  surface: "#FFFFFF"
  surface-muted: "#E7EFF5"
  muted: "#456879"
  border: "#6B8794"
  border-soft: "#D9E9F0"
  blue: "#0369A1"
  blue-soft: "#E6F3FA"
  cyan: "#0EA5E9"
  focus: "#38BDF8"
  green: "#16753B"
  green-soft: "#E7F6EB"
  amber: "#8B5C11"
  amber-soft: "#FFF3D9"
  red: "#A52C2C"
  red-soft: "#FEEEEE"
  nav-active: "#1A5A78"
  disabled: "#8CAAB8"
typography:
  display:
    fontFamily: "Fira Sans, Segoe UI, sans-serif"
    fontSize: "30px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.7px"
  title:
    fontFamily: "Fira Sans, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.15px"
  body:
    fontFamily: "Fira Sans, Segoe UI, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Fira Sans, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.5
  auxiliary:
    fontFamily: "Fira Sans, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  control: "5px"
  notice: "6px"
  panel: "8px"
  pill: "18px"
spacing:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.blue}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  field-text:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-strong}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-strong}"
    rounded: "{rounded.panel}"
    padding: "21px"
  status-chip:
    backgroundColor: "#F7FBFD"
    textColor: "{colors.ink}"
    typography: "{typography.auxiliary}"
    rounded: "4px"
    padding: "3px 8px"
---

# Design System: RoleKit

## Overview

**Creative North Star: “La mesa editorial de evidencias”**

RoleKit is a focused work surface for comparing a job offer with a real CV and checking every adapted claim. The visual system keeps the offer, evidence, and draft close together so the user can judge the result before downloading it. It favors clear labels, visible boundaries, and a steady reading rhythm over decoration.

The dashboard uses a deep blue navigation rail against pale blue page ground, with white panels for the work itself. The single Fira Sans family keeps the interface compact and readable across Spanish and English. Ink-blue actions establish hierarchy; semantic green, amber, and red distinguish review states.

**Key Characteristics:**
- Evidence and draft remain visible in the same review flow.
- Flat white panels sit on a pale blue ground with clear borders.
- A dark navigation rail anchors desktop and becomes a compact header on small screens.
- Privacy and manual review are explicit parts of the interface.

## Colors

The palette pairs harbor blue with cool, pale surfaces; green, amber, and red are reserved for status and feedback.

### Primary
- **Harbor ink** (`ink`): navigation rail, page headings, and the primary action.
- **Clear link blue** (`blue`): links, secondary actions, focus borders, and evidence accents.
- **Sky accent** (`cyan`): selected focus and small brand details.

### Secondary
- **Evidence green** (`green`): confirmed or ready states.
- **Review amber** (`amber`): pending setup and items that need checking.
- **Error red** (`red`): blocking errors and invalid states.

### Neutral
- **Pale ice** (`page`): overall application background.
- **Paper white** (`surface`): panels, fields, and control surfaces.
- **Mist** (`surface-muted`): quiet secondary surfaces and loading placeholders.
- **Blue-black** (`ink-strong`): main body text on light surfaces.
- **Slate teal** (`muted`): supporting text, labels, and metadata.
- **Blue-gray border** (`border`): panel edges and form controls; dark enough to define interactive boundaries.
- **Pale rule** (`border-soft`): secondary separators that do not carry the only indication of an interactive state.

**The Evidence-First Rule.** Status colors support labels and source excerpts; they never replace the evidence or the words that explain it.

## Typography

**Display Font:** Fira Sans (with Segoe UI and sans-serif fallbacks)<br>
**Body Font:** Fira Sans (with Segoe UI and sans-serif fallbacks)<br>
**Label/Mono Font:** Fira Sans for labels; the system mono stack is reserved for copyable commands and code.

**Character:** A single humanist sans family keeps the interface calm and consistent. Weight and size create hierarchy without introducing a second display voice.

### Hierarchy
- **Display** (600, 30px, 1.15 line-height): page headings.
- **Title** (600, 16px): panel and section headings.
- **Body** (400, 15px, 1.5 line-height): main reading text and form values.
- **Label** (600, 12px): field labels and compact component headings.
- **Auxiliary** (400, 10–12px): hints, metadata, and footer notes; keep short text readable and high contrast.

**The One-Family Rule.** Use Fira Sans for interface text; reserve monospace for literal commands, paths, and code.

## Layout

The desktop shell gives the navigation a fixed 242px rail and the work area the remaining width. The main column stops growing at 1440px. The offer and review panels use a two-column grid; the CV draft and evidence details may use their own split view. At 1120px the rail and workspace tighten; at 880px navigation moves above the page and work panels stack; at 620px forms and profile groups collapse to one column. The compact access warning stays directly below the navigation on tablet and mobile.

Spacing follows a compact form rhythm with larger gaps between sections: common steps include 8px, 12px, 16px, 20px, and 24px. Keep the reading column wide enough for full job descriptions and evidence excerpts, and avoid horizontal overflow on mobile.

## Elevation & Depth

The interface is flat at rest. White panels and blue-tinted page surfaces establish grouping; visible borders define cards and controls. A small focus halo belongs only to keyboard focus on fields, where it helps locate the active control. Cards do not use drop shadows for elevation.

## Shapes

Controls use gently rounded corners, panels use a wider corner, and compact status badges use tighter corners or a pill. Borders remain thin; the dark rail and pale page ground provide the larger shapes. Avoid decorative clipping and heavy outlines.

## Components

### Buttons
- **Shape:** gently rounded control corners.
- **Primary:** harbor-ink fill, white text, 44px minimum height, and 16px horizontal padding.
- **Secondary:** white fill with blue text and a blue outline.
- **Quiet:** transparent surface for low-priority actions.
- **Hover / Focus:** darken the primary action or tint the secondary surface; keep the global visible focus indicator.
- **Disabled:** use the muted blue-gray fill and preserve legible white text.

### Cards / Containers
- **Corner Style:** rounded panels with clear edges.
- **Background:** white work surface over the pale page ground.
- **Shadow Strategy:** no resting shadow; use borders to show separation.
- **Internal Padding:** usually 19–21px on desktop and 16px on small screens.

### Inputs / Fields
- **Style:** white fill, blue-gray stroke, compact rounded corners, and 44px minimum height.
- **Focus:** blue border and a visible focus treatment.
- **Error / Disabled:** error copy and state colors accompany the control; disabled controls remain visibly inactive.

### Chips
- **Style:** small, mostly rectangular labels with a light surface and a visible outline.
- **State:** green, amber, or red semantic treatments pair with text; never communicate status by color alone.

### Navigation
- **Desktop:** deep-blue left rail with pale text and a filled active row.
- **Small screens:** navigation moves above content and retains usable touch targets; the access warning remains visible beneath it.

### Requirement Evidence Review
Keep each job requirement beside the relevant source-CV excerpt and the review status. The literal-match marker describes a text comparison, not a semantic verification, and the layout must leave room for the user to read the original evidence before using the draft.

## Do's and Don'ts

### Do:
- **Do** keep job requirements and source-CV evidence in the same review flow.
- **Do** use harbor ink for the main action and blue for secondary actions and links.
- **Do** pair semantic status colors with clear text labels and supporting evidence.
- **Do** keep the no-login, loopback, and SSH access guidance visible at narrow widths.
- **Do** keep generated documents visually identified as drafts until the user reviews them.

### Don't:
- **Don't** add an opaque ATS score or promise interview outcomes.
- **Don't** make color the only cue for evidence, pending setup, or errors.
- **Don't** use shadows, gradients, or motion as decoration when borders and hierarchy already carry the interface.
- **Don't** hide privacy guidance on tablet or mobile layouts.
