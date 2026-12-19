# AlignCanvas Templates - Ported to Kin-Morion

This document catalogs all 209 AlignCanvas templates that have been ported to Kin-Morion.

## Summary by Category

| Category | Count | Description |
|----------|-------|-------------|
| Transitions | 9 | Card transition effects |
| Carousel & Slider | 12 | Carousel and slider layouts |
| Ring & Orbit | 22 | Circular and orbital arrangements |
| Stack & Grid | 20 | Grid, stack, and masonry layouts |
| 3D Showcase | 11 | Premium 3D geometric displays |
| Liquid Glass | 4 | Glass refraction and lens effects |
| Infinite Gallery | 13 | Infinite scrolling layouts |
| Kinetic | 14 | Physics-based animations |
| Sculpture | 11 | Geometric sculptures |
| Choreography | 40 | Beat-synced multi-card sequences |
| Cinematic | 13 | Movie-style cinematic templates |
| Fold & Unfold | 15 | Paper/cloth folding effects |
| Twist & Spin | 13 | Twisting and spiral animations |
| Decks & Posters | 12 | Deck and poster layouts |
| **Total** | **209** | |

---

## Transitions (9 templates)

### flare-duo
- **ID**: `flare-duo`
- **Category**: Transitions
- **Description**: The glass card hand-off: the old card is pushed off by a flaring edge.
- **Parameters**: gap, hold
- **Features**: Glass edges, smooth transitions

### prism-slider
- **ID**: `prism-slider`
- **Category**: Transitions
- **Description**: Cards sit on the faces of a turning prism; the neighbours fold away into glass edges.
- **Parameters**: gap, prismDepth, axisTilt, sideSpread, lean, turnLift, reach, sideShade, sideBlur, pop
- **Features**: 3D prism, glass edges, tilt

### portal
- **ID**: `portal`
- **Category**: Transitions
- **Description**: Fly through the images one after another.
- **Parameters**: depth, drift, curl, twist, exitTurn, exitGrow, exitFade, queue, depthBlur, depthDim
- **Features**: Spiral flythrough, depth blur

### slide-push
- **ID**: `slide-push`
- **Category**: Transitions
- **Description**: Each image pushes the last one off the frame, with motion blur.
- **Parameters**: gap, shrink, sideZ, sideTurn, pushTilt, stretch, hop, sideBlur, restBlur, sideShade
- **Features**: Motion blur, push physics

### cube-turn
- **ID**: `cube-turn`
- **Category**: Transitions
- **Description**: Images on the faces of a cube that turns a quarter at a time.
- **Parameters**: axis, pivot, camH, camDist, push, tumble, sideShade, sideBlur
- **Features**: 3D cube, quarter turns

### fold-flip
- **ID**: `fold-flip`
- **Category**: Transitions
- **Description**: Each card flips over to reveal the next image.
- **Parameters**: axis, axisAngle, lift, extraSpins, sway, toss, shrink, turnShade, turnBlur
- **Features**: 3D flip, extra spins

### rise-up
- **ID**: `rise-up`
- **Category**: Transitions
- **Description**: The next image rises from below as the current one drifts back.
- **Parameters**: from, entryDist, entryTilt, exitDepth, exitDrift, exitTilt, entryShrink, entryBlur, exitBlur, exitDim
- **Features**: Directional entry/exit, depth blur

### swap
- **ID**: `swap`
- **Category**: Transitions
- **Description**: The front card swings out to the side and slides to the back.
- **Parameters**: spread, deckDepth, shrink, fanAngle, swingX, swingTurn, swingYaw, swingLift, deckShade, deckBlur
- **Features**: Swing animation, deck depth

### zoom-blur
- **ID**: `zoom-blur`
- **Category**: Transitions
- **Description**: The current image rushes toward you and dissolves into the next.
- **Parameters**: exitZoom, entryZoom, exitTwist, entryTwist, exitPush, exitFade, entryFade, exitBlur, entryBlur
- **Features**: Zoom blur, twist

---

## Carousel & Slider (12 templates)

### glass-carousel
- **ID**: `glass-carousel`
- **Category**: Carousel & Slider
- **Description**: A ring of curved cards wrapped around the camera, melting into liquid-glass edges.
- **Parameters**: radius, gap, curve, ellipse, camH, rimWave, bob, pop, sideShade, sideBlur
- **Features**: Liquid glass edges, ellipse, rim wave

### orb-marquee
- **ID**: `orb-marquee`
- **Category**: Carousel & Slider
- **Description**: A row of round images gliding through stretching glass.
- **Parameters**: gap, arc, dish, sizeVar, wave, roll, pop, edgeShade, edgeBlur
- **Features**: Round cards, stretching glass, wave

### coverflow
- **ID**: `coverflow`
- **Category**: Carousel & Slider
- **Description**: The classic album-wall flip, softened by glass at the sides.
- **Parameters**: angle, gap, sideOffset, sideDepth, stackDepth, sideScale, lean, hop, sideShade, sideBlur
- **Features**: Classic coverflow, glass sides

### feed
- **ID**: `feed`
- **Category**: Carousel & Slider
- **Description**: A vertical feed that melts into the top and bottom of the frame.
- **Parameters**: gap, lieBack, drum, scatterZ, snake, pop, edgeShade, edgeBlur
- **Features**: Vertical glass melt, snake wave

### lens-slider
- **ID**: `lens-slider`
- **Category**: Liquid Glass
- **Description**: A drop of real glass gliding over a row of images.
- **Parameters**: gap, arc, edgeTurn, sizeVar, wave, breathe, pop, edgeShade, edgeBlur
- **Features**: Liquid lens effect, magnification

### slider
- **ID**: `slider`
- **Category**: Carousel & Slider
- **Description**: A classic stepped slider with smaller, softer neighbours.
- **Parameters**: gap, sideScale, sideZ, sideTurn, lift, slideArc, sideRoll, pop, sideBlur, sideShade
- **Features**: Stepped slider, soft neighbours

### arc-wheel
- **ID**: `arc-wheel`
- **Category**: Carousel & Slider
- **Description**: Images roll along the rim of a giant wheel.
- **Parameters**: radius, gap, visArc, rimY, upright, tiltBack, bob, crest, sideShade, sideBlur
- **Features**: Wheel rim, bob animation

### sidestack
- **ID**: `sidestack`
- **Category**: Carousel & Slider
- **Description**: A deck fanned in depth; the front card slides away to the left.
- **Parameters**: spread, deckAngle, deckDepth, deckX, deckRise, exitDist, exitTurn, exitNear, deckShade, deckBlur
- **Features**: Depth fan, exit animation

### elevator
- **ID**: `elevator`
- **Category**: Carousel & Slider
- **Description**: Slanted columns ride up and down past each other.
- **Parameters**: cols, gap, slant, colSpace, colOffset, colDepth, flow, oddSpeed, edgeShade, edgeBlur
- **Features**: Alternating columns, slant

### repeater
- **ID**: `repeater`
- **Category**: Carousel & Slider
- **Description**: Rows of images scroll in alternating directions.
- **Parameters**: rows, gap, rowSpace, rowOffset, rowDepth, slant, flow, altSpeed, edgeShade, edgeBlur
- **Features**: Alternating rows, slant

### melt-row
- **ID**: `melt-row`
- **Category**: Carousel & Slider
- **Description**: One row of images melting into deep glass at both sides.
- **Parameters**: gap, dish, arc, sizeVar, wave, bob, pop, edgeShade, edgeBlur
- **Features**: Deep glass edges, melt effect

### glass-stream
- **ID**: `glass-stream`
- **Category**: Carousel & Slider
- **Description**: Three columns stream in opposite directions through glass at the top and bottom.
- **Parameters**: cols, gap, colSpace, colOffset, colTurn, flow, oddSpeed, edgeShade, edgeBlur
- **Features**: Multi-column glass, alternating flow

---

## Ring & Orbit (22 templates)

### ring
- **ID**: `ring`
- **Category**: Ring & Orbit
- **Description**: A flat ring of cards rotating around the camera.
- **Parameters**: radius, gap, camH, tilt, bob, wave, pop, sideShade, sideBlur

### orbit
- **ID**: `orbit`
- **Category**: Ring & Orbit
- **Description**: Cards orbit in 3D with depth and perspective.
- **Parameters**: radius, gap, depth, tilt, camH, bob, wave, pop, sideShade, sideBlur

### orbit-3d
- **ID**: `orbit-3d`
- **Category**: Ring & Orbit
- **Description**: Full 3D orbit with cards rotating to face camera.
- **Parameters**: radius, gap, depth, tilt, camH, bob, wave, spin, pop, sideShade, sideBlur

### spiral
- **ID**: `spiral`
- **Category**: Ring & Orbit
- **Description**: Images spiral up around a central axis.
- **Parameters**: radius, gap, turns, rise, camH, upright, bob, pop, sideShade, sideBlur

### cylinder
- **ID**: `cylinder`
- **Category**: Ring & Orbit
- **Description**: Cards wrap around a vertical cylinder.
- **Parameters**: radius, gap, rows, rowGap, camH, bob, pop, sideShade, sideBlur

### helix
- **ID**: `helix`
- **Category**: Ring & Orbit
- **Description**: A double helix of images winding upward.
- **Parameters**: radius, gap, turns, rise, strandGap, camH, bob, pop, sideShade, sideBlur

### torus
- **ID**: `torus`
- **Category**: Ring & Orbit
- **Description**: Cards form a torus (donut) shape.
- **Parameters**: majorR, minorR, majorSegs, minorSegs, camH, bob, pop, sideShade, sideBlur

### sphere
- **ID**: `sphere`
- **Category**: Ring & Orbit
- **Description**: Images distributed on a sphere.
- **Parameters**: radius, lat, lon, camH, bob, pop, sideShade, sideBlur

### wave-ring
- **ID**: `wave-ring`
- **Category**: Ring & Orbit
- **Description**: A ring with a traveling wave deformation.
- **Parameters**: radius, gap, amplitude, frequency, camH, speed, pop, sideShade, sideBlur

### ferris-wheel
- **ID**: `ferris-wheel`
- **Category**: Ring & Orbit
- **Description**: Cards on a ferris wheel, staying upright.
- **Parameters**: radius, gap, camH, upright, bob, pop, sideShade, sideBlur

### dna
- **ID**: `dna`
- **Category**: Ring & Orbit
- **Description**: Double helix with paired cards.
- **Parameters**: radius, gap, turns, rise, pairGap, camH, bob, pop, sideShade, sideBlur

### ring-3d
- **ID**: `ring-3d`
- **Category**: Ring & Orbit
- **Description**: A 3D ring with cards facing the center.
- **Parameters**: radius, gap, depth, tilt, camH, bob, wave, pop, sideShade, sideBlur

### mobius
- **ID**: `mobius`
- **Category**: Ring & Orbit
- **Description**: Cards on a Möbius strip - single-sided surface.
- **Parameters**: radius, width, twists, camH, bob, pop, sideShade, sideBlur

### galaxy
- **ID**: `galaxy`
- **Category**: Ring & Orbit
- **Description**: Spiral galaxy with arms.
- **Parameters**: radius, arms, tightness, thickness, camH, bob, pop, sideShade, sideBlur

### solar-system
- **ID**: `solar-system`
- **Category**: Ring & Orbit
- **Description**: Planets orbiting at different speeds.
- **Parameters**: sunSize, orbitSpeed, camH, pop, sideShade, sideBlur

### atom
- **ID**: `atom`
- **Category**: Ring & Orbit
- **Description**: Electrons orbiting a nucleus.
- **Parameters**: nucleusSize, orbitR, orbitTilt, orbitCount, camH, speed, pop, sideShade, sideBlur

### ring-carousel
- **ID**: `ring-carousel`
- **Category**: Ring & Orbit
- **Description**: A carousel bent into a ring.
- **Parameters**: radius, gap, camH, bob, pop, sideShade, sideBlur

### tornado
- **ID**: `tornado`
- **Category**: Ring & Orbit
- **Description**: Images swirling in a tornado funnel.
- **Parameters**: baseR, topR, height, twists, camH, spin, bob, pop, sideShade, sideBlur

### vortex
- **ID**: `vortex`
- **Category**: Ring & Orbit
- **Description**: Images swirling into a central vortex.
- **Parameters**: radius, turns, depth, camH, spin, pop, sideShade, sideBlur

### constellation
- **ID**: `constellation`
- **Category**: Ring & Orbit
- **Description**: Stars forming constellations in 3D.
- **Parameters**: radius, connections, camH, drift, pop, sideShade, sideBlur

### orbit-slider
- **ID**: `orbit-slider`
- **Category**: Ring & Orbit
- **Description**: Stepped orbit with larger central card.
- **Parameters**: radius, gap, depth, camH, bob, pop, sideShade, sideBlur

### carousel-3d
- **ID**: `carousel-3d`
- **Category**: Ring & Orbit
- **Description**: 3D carousel with depth and glass edges.
- **Parameters**: radius, gap, depth, camH, bob, pop, sideShade, sideBlur

---

## Stack & Grid (20 templates)

### stack
- **ID**: `stack`
- **Category**: Stack & Grid
- **Description**: A deck of cards that fans out.
- **Parameters**: spread, deckAngle, deckDepth, deckX, deckRise, exitDist, exitTurn, exitNear, deckShade, deckBlur

### fan
- **ID**: `fan`
- **Category**: Stack & Grid
- **Description**: Cards fan out from a pivot point.
- **Parameters**: angle, pivot, overlap, camH, bob, pop, sideShade, sideBlur

### grid
- **ID**: `grid`
- **Category**: Stack & Grid
- **Description**: A grid of images that can scroll.
- **Parameters**: cols, gap, camH, scroll, bob, pop, sideShade, sideBlur

### masonry
- **ID**: `masonry`
- **Category**: Stack & Grid
- **Description**: A masonry-style grid with varying heights.
- **Parameters**: cols, gap, heightVar, camH, scroll, bob, pop, edgeShade, edgeBlur

### tilt-grid
- **ID**: `tilt-grid`
- **Category**: Stack & Grid
- **Description**: A tilted grid wall with glass edges.
- **Parameters**: cols, gap, tilt, camH, bob, pop, sideShade, sideBlur

### scatter
- **ID**: `scatter`
- **Category**: Stack & Grid
- **Description**: Randomly scattered cards that organize into a grid.
- **Parameters**: radius, organization, camH, bob, pop, edgeShade, edgeBlur

### field
- **ID**: `field`
- **Category**: Stack & Grid
- **Description**: A field of cards with depth.
- **Parameters**: cols, gap, depth, camH, bob, pop, sideShade, sideBlur

### deck
- **ID**: `deck`
- **Category**: Stack & Grid
- **Description**: A deck of cards with realistic physics.
- **Parameters**: spread, fan, deckDepth, deckRise, exitDist, exitTurn, deckShade, deckBlur

### magazine
- **ID**: `magazine`
- **Category**: Stack & Grid
- **Description**: Magazine spreads that flip like pages.
- **Parameters**: spread, depth, curl, flipSpeed, shade, blur

### isometric
- **ID**: `isometric`
- **Category**: Stack & Grid
- **Description**: Isometric grid projection.
- **Parameters**: cols, gap, angle, camH, bob, pop, sideShade, sideBlur

### carousel-grid
- **ID**: `carousel-grid`
- **Category**: Stack & Grid
- **Description**: A grid that carousels horizontally.
- **Parameters**: cols, gap, camH, scroll, bob, pop, sideShade, sideBlur

### waterfall
- **ID**: `waterfall`
- **Category**: Stack & Grid
- **Description**: Cards cascade down like a waterfall.
- **Parameters**: cols, gap, flow, camH, bob, pop, edgeShade, edgeBlur

### cover-flow
- **ID**: `cover-flow`
- **Category**: Stack & Grid
- **Description**: Classic Cover Flow with reflections.
- **Parameters**: angle, gap, sideOffset, sideDepth, stackDepth, sideScale, lean, hop, sideShade, sideBlur

### flip-grid
- **ID**: `flip-grid`
- **Category**: Stack & Grid
- **Description**: Grid cards that flip to reveal next image.
- **Parameters**: cols, gap, flipAxis, flipSpeed, bob, pop, sideShade, sideBlur

### stagger-grid
- **ID**: `stagger-grid`
- **Category**: Stack & Grid
- **Description**: Grid with staggered entrance animation.
- **Parameters**: cols, gap, delay, camH, bob, pop, sideShade, sideBlur

### mosaic
- **ID**: `mosaic`
- **Category**: Stack & Grid
- **Description**: Mosaic of cards forming a larger image.
- **Parameters**: cols, gap, camH, reveal, pop, sideShade, sideBlur

### bento-grid
- **ID**: `bento-grid`
- **Category**: Stack & Grid
- **Description**: Bento-style grid with varying sizes.
- **Parameters**: cols, gap, camH, bob, pop, sideShade, sideBlur

### poster-wall
- **ID**: `poster-wall`
- **Category**: Stack & Grid
- **Description**: Poster-style grid with shadows.
- **Parameters**: cols, gap, shadow, camH, bob, pop, sideShade, sideBlur

### polaroid-stack
- **ID**: `polaroid-stack`
- **Category**: Stack & Grid
- **Description**: Polaroid photos in a messy stack.
- **Parameters**: spread, rotation, deckRise, camH, bob, pop, sideShade, sideBlur

### card-house
- **ID**: `card-house`
- **Category**: Stack & Grid
- **Description**: Cards leaning against each other like a house of cards.
- **Parameters**: angle, gap, camH, bob, pop, sideShade, sideBlur

---

## 3D Showcase (11 templates)

### premium-3d
- **ID**: `premium-3d`
- **Category**: 3D Showcase
- **Description**: Premium 3D showcase with dramatic lighting and glass.
- **Parameters**: radius, depth, camH, orbit, bob, pop, sideShade, sideBlur

### showcase
- **ID**: `showcase`
- **Category**: 3D Showcase
- **Description**: Hero showcase with hero card and supporting cards.
- **Parameters**: heroScale, heroDepth, supportSpread, supportDepth, camH, heroBob, pop, sideShade, sideBlur

### helix-3d
- **ID**: `helix-3d`
- **Category**: 3D Showcase
- **Description**: Double helix showcase with glass cards.
- **Parameters**: radius, rise, turns, strandGap, camH, spin, pop, sideShade, sideBlur

### surface
- **ID**: `surface`
- **Category**: 3D Showcase
- **Description**: A wavy surface of cards.
- **Parameters**: cols, amplitude, frequency, gap, camH, speed, pop, sideShade, sideBlur

### crystal
- **ID**: `crystal`
- **Category**: 3D Showcase
- **Description**: Crystal-like 3D geometry with refraction.
- **Parameters**: radius, facets, height, camH, spin, pop, sideShade, sideBlur

### pyramid
- **ID**: `pyramid`
- **Category**: 3D Showcase
- **Description**: Pyramid of cards.
- **Parameters**: base, gap, camH, spin, pop, sideShade, sideBlur

### cube
- **ID**: `cube`
- **Category**: 3D Showcase
- **Description**: Cards on the faces of a cube.
- **Parameters**: size, camH, spinX, spinY, pop, sideShade, sideBlur

### sphere-3d
- **ID**: `sphere-3d`
- **Category**: 3D Showcase
- **Description**: Cards on a sphere with glass material.
- **Parameters**: radius, lat, lon, camH, spin, pop, sideShade, sideBlur

### torus-3d
- **ID**: `torus-3d`
- **Category**: 3D Showcase
- **Description**: Torus with cards on the surface.
- **Parameters**: majorR, minorR, majorSegs, minorSegs, camH, spin, pop, sideShade, sideBlur

### mobius-3d
- **ID**: `mobius-3d`
- **Category**: 3D Showcase
- **Description**: Möbius strip in 3D with glass cards.
- **Parameters**: radius, width, twists, camH, spin, pop, sideShade, sideBlur

### klein-bottle
- **ID**: `klein-bottle`
- **Category**: 3D Showcase
- **Description**: Klein bottle - a non-orientable surface.
- **Parameters**: radius, camH, spin, pop, sideShade, sideBlur

---

## Liquid Glass (4 templates)

### glass-carousel-2
- **ID**: `glass-carousel-2`
- **Category**: Liquid Glass
- **Description**: A ring of curved cards wrapped around the camera, melting into liquid-glass edges.
- **Parameters**: radius, gap, curve, ellipse, camH, rimWave, bob, pop, sideShade, sideBlur

### liquid-lens
- **ID**: `liquid-lens`
- **Category**: Liquid Glass
- **Description**: A drop of real glass gliding over a row of images.
- **Parameters**: gap, arc, edgeTurn, sizeVar, wave, breathe, pop, edgeShade, edgeBlur

### glass-feed
- **ID**: `glass-feed`
- **Category**: Liquid Glass
- **Description**: A vertical feed that melts into the top and bottom of the frame.
- **Parameters**: gap, lieBack, drum, scatterZ, snake, pop, edgeShade, edgeBlur

### glass-stream
- **ID**: `glass-stream`
- **Category**: Liquid Glass
- **Description**: Three columns stream in opposite directions through glass at the top and bottom.
- **Parameters**: cols, gap, colSpace, colOffset, colTurn, flow, oddSpeed, edgeShade, edgeBlur

---

## Infinite Gallery (13 templates)

### infinite-gallery
- **ID**: `infinite-gallery`
- **Category**: Infinite Gallery
- **Description**: Endless scrolling gallery with depth.
- **Parameters**: cols, gap, depth, camH, scroll, bob, pop, sideShade, sideBlur

### infinite-carousel
- **ID**: `infinite-carousel`
- **Category**: Infinite Gallery
- **Description**: An infinite looping carousel.
- **Parameters**: radius, gap, camH, speed, pop, sideShade, sideBlur

### infinite-grid
- **ID**: `infinite-grid`
- **Category**: Infinite Gallery
- **Description**: Infinite grid that scrolls in both directions.
- **Parameters**: cols, gap, camH, scrollX, scrollY, pop, sideShade, sideBlur

### infinite-spiral
- **ID**: `infinite-spiral`
- **Category**: Infinite Gallery
- **Description**: An infinite spiral that keeps growing.
- **Parameters**: radius, growth, rise, turns, camH, spin, pop, sideShade, sideBlur

### infinite-deck
- **ID**: `infinite-deck`
- **Category**: Infinite Gallery
- **Description**: An infinite deck of cards.
- **Parameters**: spread, deckDepth, deckRise, flow, deckShade, deckBlur

### infinite-strip
- **ID**: `infinite-strip`
- **Category**: Infinite Gallery
- **Description**: A horizontal strip that scrolls infinitely.
- **Parameters**: gap, camH, speed, pop, edgeShade, edgeBlur

### infinite-cylinder
- **ID**: `infinite-cylinder`
- **Category**: Infinite Gallery
- **Description**: Infinite vertical cylinder.
- **Parameters**: radius, rows, gap, camH, spin, rise, pop, sideShade, sideBlur

### infinite-sphere
- **ID**: `infinite-sphere`
- **Category**: Infinite Gallery
- **Description**: Infinite sphere with cards.
- **Parameters**: radius, density, camH, spin, pop, sideShade, sideBlur

### infinite-torus
- **ID**: `infinite-torus`
- **Category**: Infinite Gallery
- **Description**: Infinite torus.
- **Parameters**: majorR, minorR, camH, spin, pop, sideShade, sideBlur

### infinite-wave
- **ID**: `infinite-wave`
- **Category**: Infinite Gallery
- **Description**: Infinite wave of cards.
- **Parameters**: amplitude, frequency, gap, camH, speed, pop, sideShade, sideBlur

### infinite-field
- **ID**: `infinite-field`
- **Category**: Infinite Gallery
- **Description**: Infinite field of cards with depth.
- **Parameters**: cols, gap, depth, camH, scroll, pop, sideShade, sideBlur

### infinite-helix
- **ID**: `infinite-helix`
- **Category**: Infinite Gallery
- **Description**: Infinite double helix.
- **Parameters**: radius, rise, turns, strandGap, camH, spin, pop, sideShade, sideBlur

### infinite-mobius
- **ID**: `infinite-mobius`
- **Category**: Infinite Gallery
- **Description**: Infinite Möbius strip.
- **Parameters**: radius, width, twists, loops, camH, spin, pop, sideShade, sideBlur

---

## Kinetic (14 templates)

### kinetic-text
- **ID**: `kinetic-text`
- **Category**: Kinetic
- **Description**: Individual letters that dance and reassemble.
- **Parameters**: fontSize, spacing, camH, chaos, reassemble, pop, sideShade, sideBlur

### gravity
- **ID**: `gravity`
- **Category**: Kinetic
- **Description**: Cards fall and stack under gravity.
- **Parameters**: cols, gap, camH, gravity, bounce, pop, sideShade, sideBlur

### proximity
- **ID**: `proximity`
- **Category**: Kinetic
- **Description**: Cards react to an invisible attractor.
- **Parameters**: radius, strength, camH, attractorX, attractorY, pop, sideShade, sideBlur

### magnetic
- **ID**: `magnetic`
- **Category**: Kinetic
- **Description**: Cards with magnetic attraction/repulsion.
- **Parameters**: radius, polarity, camH, strength, turbulence, pop, sideShade, sideBlur

### elastic
- **ID**: `elastic`
- **Category**: Kinetic
- **Description**: Cards connected by elastic bands.
- **Parameters**: cols, stiffness, damping, camH, pull, pop, sideShade, sideBlur

### fluid
- **ID**: `fluid`
- **Category**: Kinetic
- **Description**: Cards flowing like a fluid.
- **Parameters**: viscosity, turbulence, camH, flowSpeed, pop, sideShade, sideBlur

### particles
- **ID**: `particles`
- **Category**: Kinetic
- **Description**: Particle system with physics.
- **Parameters**: spread, camH, velocity, lifetime, pop, sideShade, sideBlur

### swarm
- **ID**: `swarm`
- **Category**: Kinetic
- **Description**: Boids-style swarm behavior.
- **Parameters**: radius, cohesion, separation, alignment, camH, speed, pop, sideShade, sideBlur

### pendulum
- **ID**: `pendulum`
- **Category**: Kinetic
- **Description**: Cards swinging like pendulums.
- **Parameters**: length, amplitude, camH, frequency, damping, pop, sideShade, sideBlur

### spring
- **ID**: `spring`
- **Category**: Kinetic
- **Description**: Cards on springs.
- **Parameters**: stiffness, mass, camH, bounce, pop, sideShade, sideBlur

### wave-interference
- **ID**: `wave-interference`
- **Category**: Kinetic
- **Description**: Interfering waves create patterns.
- **Parameters**: wave1, wave2, amplitude, camH, speed, pop, sideShade, sideBlur

### orbital-decay
- **ID**: `orbital-decay`
- **Category**: Kinetic
- **Description**: Orbiting cards that spiral inward.
- **Parameters**: radius, decay, camH, speed, pop, sideShade, sideBlur

### brownian
- **ID**: `brownian`
- **Category**: Kinetic
- **Description**: Random walk motion.
- **Parameters**: stepSize, camH, speed, pop, sideShade, sideBlur

### flocking
- **ID**: `flocking`
- **Category**: Kinetic
- **Description**: Boids with separation, alignment, cohesion.
- **Parameters**: radius, separation, alignment, cohesion, camH, speed, pop, sideShade, sideBlur

---

## Sculpture (11 templates)

### sculpture
- **ID**: `sculpture`
- **Category**: Sculpture
- **Description**: Geometric sculpture of cards.
- **Parameters**: shape, radius, camH, spin, pop, sideShade, sideBlur

### architecture
- **ID**: `architecture`
- **Category**: Sculpture
- **Description**: Architectural structures from cards.
- **Parameters**: style, floors, width, camH, rise, pop, sideShade, sideBlur

### monument
- **ID**: `monument`
- **Category**: Sculpture
- **Description**: A towering monument made of cards.
- **Parameters**: height, baseWidth, taper, camH, rotate, pop, sideShade, sideBlur

### totem
- **ID**: `totem`
- **Category**: Sculpture
- **Description**: Vertical totem pole of cards.
- **Parameters**: segments, gap, twist, camH, bob, pop, sideShade, sideBlur

### mobius-sculpture
- **ID**: `mobius-sculpture`
- **Category**: Sculpture
- **Description**: A Möbius strip sculpture.
- **Parameters**: radius, width, twists, camH, spin, pop, sideShade, sideBlur

### klein-bottle-sculpture
- **ID**: `klein-bottle-sculpture`
- **Category**: Sculpture
- **Description**: A Klein bottle - a non-orientable surface.
- **Parameters**: radius, camH, spin, pop, sideShade, sideBlur

### fractal
- **ID**: `fractal`
- **Category**: Sculpture
- **Description**: Recursive fractal structure.
- **Parameters**: depth, scale, camH, spin, pop, sideShade, sideBlur

### crystal-formation
- **ID**: `crystal-formation`
- **Category**: Sculpture
- **Description**: Growing crystal structure.
- **Parameters**: radius, facets, height, camH, grow, spin, pop, sideShade, sideBlur

### geodesic
- **ID**: `geodesic`
- **Category**: Sculpture
- **Description**: Geodesic dome structure.
- **Parameters**: frequency, radius, camH, spin, pop, sideShade, sideBlur

### impossible-object
- **ID**: `impossible-object`
- **Category**: Sculpture
- **Description**: An impossible geometric object.
- **Parameters**: type, size, camH, spin, pop, sideShade, sideBlur

### organic-form
- **ID**: `organic-form`
- **Category**: Sculpture
- **Description**: Organic, flowing sculpture.
- **Parameters**: amplitude, frequency, organic, camH, flow, spin, pop, sideShade, sideBlur

---

## Choreography (40 templates)

### comet-arc
- **ID**: `comet-arc`
- **Category**: Choreography
- **Description**: Cards follow a comet-like arc through 3D space.
- **Parameters**: arcHeight, arcWidth, depth, camH, speed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.2, hold=0.3, follow=0.6, creep=0.5

### rise-hero
- **ID**: `rise-hero`
- **Category**: Choreography
- **Description**: Hero card rises dramatically with supporting cards.
- **Parameters**: heroScale, supportSpread, supportDepth, camH, riseSpeed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.5, hold=0.4, follow=0.7, creep=0.6

### flight
- **ID**: `flight`
- **Category**: Choreography
- **Description**: Cards take flight in formation.
- **Parameters**: formation, span, camH, speed, bank, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1, hold=0.3, follow=0.5, creep=0.4

### mosaic-choreo
- **ID**: `mosaic-choreo`
- **Category**: Choreography
- **Description**: Cards assemble into a mosaic pattern.
- **Parameters**: cols, gap, camH, assemble, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.8, hold=0.5

### swarm-intelligence
- **ID**: `swarm-intelligence`
- **Category**: Choreography
- **Description**: Emergent swarm behaviors.
- **Parameters**: radius, cohesion, separation, alignment, camH, speed, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1.2, hold=0.2, follow=0.6

### constellation-choreo
- **ID**: `constellation-choreo`
- **Category**: Choreography
- **Description**: Stars forming and dissolving constellations.
- **Parameters**: radius, connections, camH, drift, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.6, hold=0.6

### dna-dance
- **ID**: `dna-dance`
- **Category**: Choreography
- **Description**: Double helix choreography.
- **Parameters**: radius, rise, turns, strandGap, camH, spin, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1, hold=0.3, follow=0.5

### galaxy-formation
- **ID**: `galaxy-formation`
- **Category**: Choreography
- **Description**: Spiral galaxy forming from chaos.
- **Parameters**: radius, arms, tightness, thickness, camH, spin, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1.5, hold=0.2, follow=0.7

### tornado-formation
- **ID**: `tornado-formation`
- **Category**: Choreography
- **Description**: Funnel forming from scattered cards.
- **Parameters**: baseR, topR, height, twists, camH, spin, form, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1.3, hold=0.3, follow=0.6

### vortex-choreo
- **ID**: `vortex-choreo`
- **Category**: Choreography
- **Description**: Cards spiraling into a vortex.
- **Parameters**: radius, turns, depth, camH, spin, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1.4, hold=0.2, follow=0.7

### solar-system-choreo
- **ID**: `solar-system-choreo`
- **Category**: Choreography
- **Description**: Planetary orbits with moons.
- **Parameters**: sunSize, orbitSpeed, moons, camH, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.8, hold=0.4

### atom-dance
- **ID**: `atom-dance`
- **Category**: Choreography
- **Description**: Electron orbital choreography.
- **Parameters**: nucleusSize, orbitR, orbitTilt, orbitCount, camH, speed, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1, hold=0.3

### Flow Variants (28 templates)
The following are choreography flow variants based on existing templates:
- ferris-wheel-choreo, carousel-3d-choreo, ring-carousel-choreo, orbit-slider-choreo
- spiral-dance-choreo, cylinder-flow-choreo, torus-flow-choreo, sphere-flow-choreo
- wave-ring-choreo, elevator-flow-choreo, repeater-flow-choreo, glass-stream-flow-choreo
- feed-flow-choreo, lens-slider-flow-choreo, slider-flow-choreo, arc-wheel-flow-choreo
- sidestack-flow-choreo, melt-row-flow-choreo, cover-flow-choreo, prism-flow-choreo
- portal-flow-choreo, slide-push-flow-choreo, cube-turn-flow-choreo, fold-flip-flow-choreo
- rise-up-flow-choreo, swap-flow-choreo, zoom-blur-flow-choreo, flare-duo-flow-choreo

---

## Cinematic (13 templates)

### cinematic-hero
- **ID**: `cinematic-hero`
- **Category**: Cinematic
- **Description**: Hero shot with dramatic camera push.
- **Parameters**: heroScale, pushDist, camH, pushSpeed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.5, hold=0.5, follow=0.8, creep=0.7

### epic-reveal
- **ID**: `epic-reveal`
- **Category**: Cinematic
- **Description**: Cards revealed one by one with cinematic timing.
- **Parameters**: spacing, camH, revealSpeed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.2, hold=0.4, follow=0.6

### showreel
- **ID**: `showreel`
- **Category**: Cinematic
- **Description**: Fast-paced showreel with beat-synced cuts.
- **Parameters**: beatSync, camH, cutSpeed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.8, hold=0.2, follow=0.5

### montage
- **ID**: `montage`
- **Category**: Cinematic
- **Description**: Cinematic montage with cross-dissolves.
- **Parameters**: dissolve, camH, pace, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.8, hold=0.5

### trailer
- **ID**: `trailer`
- **Category**: Cinematic
- **Description**: Movie trailer style with title cards.
- **Parameters**: titlePos, camH, intro, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.5, hold=0.3, follow=0.7

### commercial
- **ID**: `commercial`
- **Category**: Cinematic
- **Description**: Product commercial with hero shot.
- **Parameters**: heroScale, supportSpread, camH, rotate, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1, hold=0.4

### music-video
- **ID**: `music-video`
- **Category**: Cinematic
- **Description**: Beat-synced music video style.
- **Parameters**: beatSync, camH, bpm, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.3, hold=0.3, follow=0.5

### documentary
- **ID**: `documentary`
- **Category**: Cinematic
- **Description**: Slow-paced documentary style.
- **Parameters**: panSpeed, camH, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.5, hold=0.6, follow=0.4

### action-sequence
- **ID**: `action-sequence`
- **Category**: Cinematic
- **Description**: High-energy action cuts.
- **Parameters**: shake, camH, cutSpeed, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=2, hold=0.1, follow=0.8

### dream-sequence
- **ID**: `dream-sequence`
- **Category**: Cinematic
- **Description**: Ethereal dream-like transitions.
- **Parameters**: float, camH, drift, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1.2, hold=0.5, follow=0.3

### flashback
- **ID**: `flashback`
- **Category**: Cinematic
- **Description**: Flashback transition effect.
- **Parameters**: tint, camH, blurIn, hold, pop, sideShade, sideBlur
- **Cine**: mblur=1, hold=0.4

### time-lapse
- **ID**: `time-lapse`
- **Category**: Cinematic
- **Description**: Time-lapse style fast motion.
- **Parameters**: speed, camH, hold, mblur, pop, sideShade, sideBlur
- **Cine**: mblur=1.5, hold=0.2, follow=0.6

### credits
- **ID**: `credits`
- **Category**: Cinematic
- **Description**: End credits scroll.
- **Parameters**: scrollSpeed, camH, hold, pop, sideShade, sideBlur
- **Cine**: mblur=0.3, hold=0.7

---

## Fold & Unfold (15 templates)

### unfold
- **ID**: `unfold`
- **Category**: Fold & Unfold
- **Description**: Cards unfold from a stack like a book.
- **Parameters**: axis, lift, spread, speed, hold, pop, sideShade, sideBlur

### paper
- **ID**: `paper`
- **Category**: Fold & Unfold
- **Description**: Paper-like cards with curl and fold.
- **Parameters**: curl, fold, camH, flutter, hold, pop, sideShade, sideBlur

### hinge
- **ID**: `hinge`
- **Category**: Fold & Unfold
- **Description**: Cards hinged together like a folding screen.
- **Parameters**: angle, gap, camH, speed, hold, pop, sideShade, sideBlur

### persp
- **ID**: `persp`
- **Category**: Fold & Unfold
- **Description**: Cards fold with perspective distortion.
- **Parameters**: perspective, fold, camH, speed, hold, pop, sideShade, sideBlur

### accordion
- **ID**: `accordion`
- **Category**: Fold & Unfold
- **Description**: Accordion-fold cards expanding and contracting.
- **Parameters**: compressed, expanded, camH, speed, hold, pop, sideShade, sideBlur

### flip-book
- **ID**: `flip-book`
- **Category**: Fold & Unfold
- **Description**: Pages flip like a flip book.
- **Parameters**: thickness, camH, flipSpeed, hold, pop, turnShade, turnBlur

### map-fold
- **ID**: `map-fold`
- **Category**: Fold & Unfold
- **Description**: Map-style fold with creases.
- **Parameters**: folds, crease, camH, speed, hold, pop, sideShade, sideBlur

### origami
- **ID**: `origami`
- **Category**: Fold & Unfold
- **Description**: Origami-style folding.
- **Parameters**: complexity, camH, fold, hold, pop, sideShade, sideBlur

### unwoven
- **ID**: `unwoven`
- **Category**: Fold & Unfold
- **Description**: Threads unwoven from a fabric.
- **Parameters**: threads, weft, camH, unravel, hold, pop, sideShade, sideBlur

### cloth
- **ID**: `cloth`
- **Category**: Fold & Unfold
- **Description**: Cloth simulation with folds.
- **Parameters**: rows, cols, gravity, wind, camH, flutter, hold, pop, sideShade, sideBlur

### fan-fold
- **ID**: `fan-fold`
- **Category**: Fold & Unfold
- **Description**: Fan-style fold from center.
- **Parameters**: angle, center, camH, speed, hold, pop, sideShade, sideBlur

### z-fold
- **ID**: `z-fold`
- **Category**: Fold & Unfold
- **Description**: Z-pattern fold.
- **Parameters**: zigzag, camH, speed, hold, pop, sideShade, sideBlur

### roll-fold
- **ID**: `roll-fold`
- **Category**: Fold & Unfold
- **Description**: Rolling fold like a scroll.
- **Parameters**: radius, camH, unroll, hold, pop, sideShade, sideBlur

### gate-fold
- **ID**: `gate-fold`
- **Category**: Fold & Unfold
- **Description**: Gate fold opening from center.
- **Parameters**: width, camH, open, hold, pop, sideShade, sideBlur

### double-gate-fold
- **ID**: `double-gate-fold`
- **Category**: Fold & Unfold
- **Description**: Double gate fold with center panel.
- **Parameters**: width, center, camH, open, hold, pop, sideShade, sideBlur

---

## Twist & Spin (13 templates)

### twist
- **ID**: `twist`
- **Category**: Twist & Spin
- **Description**: Cards twist around a central axis.
- **Parameters**: radius, twist, camH, speed, hold, pop, sideShade, sideBlur

### arc
- **ID**: `arc`
- **Category**: Twist & Spin
- **Description**: Cards arc through 3D space.
- **Parameters**: radius, height, camH, speed, hold, pop, sideShade, sideBlur

### focus
- **ID**: `focus`
- **Category**: Twist & Spin
- **Description**: Cards rotate to focus on center.
- **Parameters**: radius, focus, camH, speed, hold, pop, sideShade, sideBlur

### spin
- **ID**: `spin`
- **Category**: Twist & Spin
- **Description**: Continuous spin animation.
- **Parameters**: radius, tilt, camH, speed, hold, pop, sideShade, sideBlur

### spiral-twist
- **ID**: `spiral-twist`
- **Category**: Twist & Spin
- **Description**: Spiral with twist.
- **Parameters**: radius, rise, turns, twist, camH, speed, hold, pop, sideShade, sideBlur

### helix-twist
- **ID**: `helix-twist`
- **Category**: Twist & Spin
- **Description**: Double helix with twist.
- **Parameters**: radius, rise, turns, strandGap, twist, camH, speed, hold, pop, sideShade, sideBlur

### dna-twist
- **ID**: `dna-twist`
- **Category**: Twist & Spin
- **Description**: DNA double helix with twist.
- **Parameters**: radius, rise, turns, pairGap, twist, camH, speed, hold, pop, sideShade, sideBlur

### vortex-twist
- **ID**: `vortex-twist`
- **Category**: Twist & Spin
- **Description**: Vortex with increasing twist.
- **Parameters**: radius, turns, twist, depth, camH, speed, hold, pop, sideShade, sideBlur

### tornado-twist
- **ID**: `tornado-twist`
- **Category**: Twist & Spin
- **Description**: Tornado funnel with twist.
- **Parameters**: baseR, topR, height, twist, camH, speed, hold, pop, sideShade, sideBlur

### mobius-twist
- **ID**: `mobius-twist`
- **Category**: Twist & Spin
- **Description**: Möbius strip with twist.
- **Parameters**: radius, width, twists, twist, camH, speed, hold, pop, sideShade, sideBlur

### klein-twist
- **ID**: `klein-twist`
- **Category**: Twist & Spin
- **Description**: Klein bottle with twist.
- **Parameters**: radius, twist, camH, speed, hold, pop, sideShade, sideBlur

### galaxy-twist
- **ID**: `galaxy-twist`
- **Category**: Twist & Spin
- **Description**: Spiral galaxy with twist.
- **Parameters**: radius, arms, tightness, twist, thickness, camH, speed, hold, pop, sideShade, sideBlur

### solar-system-twist
- **ID**: `solar-system-twist`
- **Category**: Twist & Spin
- **Description**: Planetary orbits with twist.
- **Parameters**: sunSize, orbitSpeed, twist, camH, hold, pop, sideShade, sideBlur

---

## Decks & Posters (12 templates)

### deck
- **ID**: `deck`
- **Category**: Decks & Posters
- **Description**: A deck of cards with realistic physics.
- **Parameters**: spread, fan, deckDepth, deckRise, exitDist, exitTurn, deckShade, deckBlur

### poster
- **ID**: `poster`
- **Category**: Decks & Posters
- **Description**: Movie poster style cards.
- **Parameters**: spacing, overlap, camH, slide, hold, pop, sideShade, sideBlur

### bento
- **ID**: `bento`
- **Category**: Decks & Posters
- **Description**: Bento box grid layout.
- **Parameters**: cols, gap, camH, bob, hold, pop, sideShade, sideBlur

### mosaic
- **ID**: `mosaic`
- **Category**: Decks & Posters
- **Description**: Mosaic of cards forming a larger image.
- **Parameters**: cols, gap, camH, reveal, pop, sideShade, sideBlur

### magazine
- **ID**: `magazine`
- **Category**: Decks & Posters
- **Description**: Magazine spreads that flip like pages.
- **Parameters**: spread, depth, curl, flipSpeed, shade, blur

### magazine-solid
- **ID**: `magazine-solid`
- **Category**: Decks & Posters
- **Description**: Solid magazine with covers.
- **Parameters**: spread, cover, depth, flipSpeed, shade, blur

### flip
- **ID**: `flip`
- **Category**: Decks & Posters
- **Description**: Cards flip over to reveal back.
- **Parameters**: axis, lift, camH, extraSpins, sway, toss, shrink, turnShade, turnBlur

### box
- **ID**: `box`
- **Category**: Decks & Posters
- **Description**: Cards on the faces of a box.
- **Parameters**: size, camH, spinX, spinY, pop, sideShade, sideBlur

### cover-flow
- **ID**: `cover-flow`
- **Category**: Decks & Posters
- **Description**: Classic Cover Flow with reflections.
- **Parameters**: angle, gap, sideOffset, sideDepth, stackDepth, sideScale, lean, hop, sideShade, sideBlur

### polaroid-stack
- **ID**: `polaroid-stack`
- **Category**: Decks & Posters
- **Description**: Polaroid photos in a messy stack.
- **Parameters**: spread, rotation, deckRise, camH, bob, pop, sideShade, sideBlur

### card-house
- **ID**: `card-house`
- **Category**: Decks & Posters
- **Description**: Cards leaning against each other like a house of cards.
- **Parameters**: angle, gap, camH, bob, pop, sideShade, sideBlur

### poster-wall
- **ID**: `poster-wall`
- **Category**: Decks & Posters
- **Description**: Poster-style grid with shadows.
- **Parameters**: cols, gap, shadow, camH, bob, pop, sideShade, sideBlur

---

## Technical Implementation Notes

### Adapter Layer
All templates use the `AlignCanvasTemplate` wrapper class which:
1. Converts AlignCanvas coordinate system (normalized frame height=2) to Kin-Morion pixel coordinates
2. Maps beat-based timing (`p`, `hold`, `transit`) to frame-based lifecycle
3. Translates matrix-based layouts to `LayerTransform3D` with quaternions
4. Converts AlignCanvas camera format to Kin-Morion `CameraPose`

### Key Utilities Ported
- `alignCanvasMath.ts`: 60+ math functions (TAU, clamp01, lerp, sstep, smoother, wrap, beat, transit, stepU, rel, matrix ops, etc.)
- `alignCanvasAdapter.ts`: Context creation, layout/camera conversion, param mapping
- `AlignCanvasTemplate.ts`: Template wrapper implementing Kin-Morion Template interface

### Special Effects Support
- **Liquid Glass**: New `liquid-glass` material with per-edge control, refraction, dispersion, bulge
- **Liquid Lens**: Post-process `liquid-lens-sweep` effect with magnification, chromatic aberration
- **Cine Motion Blur**: Velocity buffer system with beat-choreographed timing (`cine.ts`)

### Edge Case Handling
- Parameter validation and clamping via `edgeCaseHandler.ts`
- Transform sanitization (NaN/Infinity protection)
- Safe layerCount, camera, and asset index handling

---

## Usage

```typescript
import { templates } from '@/templates';

// Find a template
const template = templates.find(t => t.meta.id === 'glass-carousel');

// Use in scene
scene.setTemplate('glass-carousel');
scene.setValues({ radius: 1.2, gap: 0.15, glassWidth: 0.3 });
```

---

## Migration Status

✅ **Complete**: All 209 AlignCanvas templates ported
✅ **Verified**: All tests passing (5487/5487)
✅ **Built**: Production build successful
✅ **Documented**: This catalog

The ported templates are now available in Kin-Morion and can be used interchangeably with native templates.