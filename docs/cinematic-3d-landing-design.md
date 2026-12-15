# FAIP — Cinematic 3D Subsea Landing Page Design & Architecture

## 1. Creative Concept & Art Direction Rationale

### 1.1 "The Abyssal Flow: From Physical Pipeline to Digital Twin"
Traditional energy SaaS landing pages rely on generic corporate illustrations, static isometric mockups, or looped stock drone video footage. FAIP represents critical pipeline infrastructure where high-pressure multiphase hydrocarbons operate at depths exceeding 1,200 meters under intense hydrostatic pressure and near-freezing seabed temperatures.

Inspired by the level of craftsmanship from **Active Theory, Lusion, Immersive Garden, and Unseen Studio**, our concept establishes a **physically credible subsea engineering environment**:

- **Palette**: Deep Oceanic Navy (`#030C18`, `#071827`), Dark Slate (`#142B3D`), Luminescent Technical Cyan/Teal (`#00A6A6`, `#00E5FF`), Alert Amber (`#F59E0B`), and Critical Risk Crimson (`#EF4444`).
- **Atmospheric Lighting**: Deepwater exponential fog (`fogExp2`), ROV directional inspection beams, volumetric light penetration, and pulsing fiber-optic telemetry collars.
- **Physical-to-Digital Twin Metamorphosis**: Seamlessly transitions the physical 28-inch insulated pipeline into an illuminated digital twin diagnostic scan showing multiphase fluid velocities and the hydrate equilibrium envelope.
- **Typography System**: **Inter Variable** exclusively across all UI components, using tabular numeric features for telemetry metrics.

---

## 2. Landing Page Information Architecture

The public landing page is structured as a continuous narrative journey:

```
┌────────────────────────────────────────────────────────────────────────┐
│ 00 / GLOBAL PERSISTENT NAVIGATION (SiteNav)                            │
│ Transparent backdrop blur · Brand logo · Nav links · Login / CTA      │
├────────────────────────────────────────────────────────────────────────┤
│ 01 / HERO EXPERIENCE: THE SUBSEA ABYSS (3D Canvas + HUD)               │
│ • Full-viewport WebGL subsea pipeline assembly (KP 0.0 - KP 32.5)     │
│ • "Understand the Flow. Anticipate the Risk."                          │
│ • Real-time HUD: Telemetry Ticker, Camera Mode Switcher, Quick Jumps   │
│ • Interactive 3D Spatial Anchors: KP 12.4, KP 18.2, KP 24.6           │
│ • Slide-over Telemetry Drawer: P-T state, GOR, WC, CP, Hydrate Margin  │
├────────────────────────────────────────────────────────────────────────┤
│ 02 / THE CHALLENGE (ChallengeSection)                                  │
│ Subsea Flow Assurance · Hydrate Formation Risk · Cool-down Margins     │
├────────────────────────────────────────────────────────────────────────┤
│ 03 / PLATFORM FOUNDATION (PlatformSection)                             │
│ Transparent Engineering Calculations · Input-to-Decision Traceability  │
├────────────────────────────────────────────────────────────────────────┤
│ 04 / PLATFORM CAPABILITIES (CapabilitiesSection)                       │
│ Hydrate Risk · Scenario Comparison · Asset Register · History · Reports│
├────────────────────────────────────────────────────────────────────────┤
│ 05 / THREE-STAGE METHODOLOGY (HowItWorksSection)                       │
│ 01 Configure Asset → 02 Evaluate Operating State → 03 Review Insights │
├────────────────────────────────────────────────────────────────────────┤
│ 06 / ENGINEERING STAKEHOLDERS (SolutionsSection)                       │
│ Flow Assurance Engineers · Pipeline Operators · Consultancies          │
├────────────────────────────────────────────────────────────────────────┤
│ 07 / DEMONSTRATION WORKSPACE PREVIEW (PreviewSection)                  │
│ Direct interactive preview of the FAIP engineering dashboard           │
├────────────────────────────────────────────────────────────────────────┤
│ 08 / SUBSCRIPTION TIERS (PricingSection)                               │
│ Free Evaluation · Professional Team · Enterprise Custom                │
├────────────────────────────────────────────────────────────────────────┤
│ 09 / ENGAGEMENT CALL TO ACTION (FinalCtaSection + SiteFooter)          │
│ Direct signup and onboarding entry points                              │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Scene-by-Scene Animation & Interaction Storyboard

### Scene 1: Abyssal Ingress (Hero Load)
- **Camera Vector**: Starts wide at `[0, 6.5, 14]` angled down towards the seabed, easing gracefully into `[0, 4.5, 11]` looking at `[0, -0.2, 0]`.
- **Environment**: Marine snow particulates drift down with subtle sinusoidal current; ROV spotlight sweeps gently across the trunkline.
- **Typography**: Staggered reveal of category pill, headline *"Understand the Flow. Anticipate the Risk."*, and supporting copy.

### Scene 2: Pipeline Traversal & Spatial Inspection (Story / Scroll Mode)
- **Camera Vector**: Rail-guided translation along the Catmull-Rom spline as the user scrolls (`KP 12.4` → `KP 18.2` → `KP 24.6`).
- **Spatial Anchors**: HTML-projected beacons float directly above sensor collars, displaying live $\Delta T$ margin and pressure.
- **Interaction**: Clicking an anchor triggers smooth camera focus and opens the **Subsea Telemetry Drawer**.

### Scene 3: The Digital Twin Diagnostic Scan
- **Trigger**: Click `Toggle Digital Twin` or `Digital Twin Scan` in HUD.
- **Visual Transition**: Pipeline coating turns translucent dark glass (`opacity: 0.42`), illuminating internal multiphase fluid streamlines.
- **Thermodynamic Gradient**:
  - Hot inlet: Vibrant Cyan (`#00E5FF`, $\Delta T = +17.1^\circ\text{C}$, Safe).
  - Canyon cold spot: Amber (`#F59E0B`, $\Delta T = +3.4^\circ\text{C}$, Advisory).
  - PLEM riser base: Alert Crimson (`#EF4444`, $\Delta T = -0.8^\circ\text{C}$, Critical Hydrate Risk).
- **Sweep Effect**: An animated cyan laser scan ring pulses along the pipe spline.

### Scene 4: Free Orbit Exploration (Inspect Mode)
- **Trigger**: Click `Free Orbit` mode in HUD.
- **Controls**: Full 360° rotation around the pipeline with inertia damping and constrained polar angles (`PI/8` to `PI/2.08` to prevent underground clipping).

---

## 4. Component Architecture & Asset Requirements

### 4.1 Component Tree (`apps/web/src/components/landing/3d/`)
```
apps/web/src/components/landing/
├── Hero.tsx                     # Top-level Hero controller & layout
├── 3d/
│   ├── SubseaCanvas.tsx         # R3F Canvas, SSR guard, DPR clamp, fog
│   ├── SubseaPipeline.tsx       # Procedural 28" pipe, field joints, anodes, supports, PLEM
│   ├── MarineEnvironment.tsx    # Bathymetric seabed terrain, marine snow, lighting rig
│   ├── InteractiveCamera.tsx    # OrbitControls & GSAP/slerp rail interpolation
│   ├── SubseaAnnotations.tsx   # Drei Html spatial telemetry beacons
│   ├── HeroHUD.tsx              # Control bar, mode switchers, station jumpers
│   ├── SubseaTelemetryDrawer.tsx# Flow assurance engineering drawer dialog
│   └── types.ts                 # Domain interfaces & telemetry datasets
```

### 4.2 Asset Strategy & Procedural Optimization
- **Zero Heavy External 3D Downloads**: All geometries (trunkline spline, field joint sleeves, anode bracelets, saddle supports, PLEM frame, bathymetric terrain, fluid particles) are procedurally computed in memory via Three.js primitives and typed Float32Arrays.
- **Instant Load**: First-paint is instantaneous (< 50ms) without waiting for 20-50MB `.glb` files over the network.
- **Poster Fallback**: `hero-poster.jpg` renders during server-side pre-rendering (SSR) and on devices with `prefers-reduced-motion`.

---

## 5. Performance & Optimization Strategy

1. **SSR Compatibility**: Wrapped with client-mounting verification so server hydration never attempts WebGL instantiation.
2. **Adaptive Pixel Ratio**: Clamped via `dpr={[1, Math.min(window.devicePixelRatio, 2)]}` to prevent 3x/4x mobile GPU burn.
3. **Instanced/Shared Geometry**: Reused `CylinderGeometry` and `BoxGeometry` for field joints, zinc anodes, and sleeper supports.
4. **Draw-Call Reduction**: Depth write disabled for floating turbidity particles with additive blending (`THREE.AdditiveBlending`).
5. **Frame-Rate Independent Animation**: Delta-scaled sinusoidal currents and particle updates inside `useFrame`.
6. **Strict Accessibility**: Keyboard accessible (`tabIndex={0}`, ARIA dialog, ARIA buttons), screen-reader friendly, and `prefers-reduced-motion` compliance.

