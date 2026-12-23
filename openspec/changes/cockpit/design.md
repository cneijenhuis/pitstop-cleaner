# Design

## Context

Under the glass the canopy body follows the glass surface, and a dark unlit layer 5 to 10 mm below it stands for the interior. The glass is a standard material at 80% opacity, almost black. Glass 754 mm wide at the base, 583 mm at the roof, 531 mm long, raked 30 degrees; hood camera about 0.55 to 0.75 m from its centre.

## Decisions

- Open the canopy under the glass and remove the dark layer; the glass gets a light tint so the interior shows. The highlight on the glass from the hood pose stays (required by `pitstop-scene`).
- `src/scene/driver-eye.ts` holds `DRIVER_EYE` (pure), used by the driver model and the sight zone. Start value: 18 cm to the car's left, 0.86 m high, z -0.35. The modeller may move it when the photos ask for it.
- Driver side: the car's left, a design choice. LMP2 rules leave room for a second seat, so an offset driver is realistic.
- Interior lighting: no new shadow light. The scene's light plus baked shading in the vertex colours and an emissive display that lights the driver's visor and gloves softly. It must read at dusk on a phone; realism comes second.
- Colours: helmet in light colours (off-white, teal and yellow), so it is the brightest thing behind the glass; suit teal; interior carbon grey, not black. No red.
- Geometry merged per material, driver as its own node with the head as a child, so it can be animated later.
- Alternative (painted picture behind the glass) rejected: the player looks in from close by and moves while jumping, so it would look flat.

## Risks

- Behind clear glass, pale dust is harder to see and dark film easier. The look of the dirt is therefore judged after this change.
- More transparent glass could show gaps in the body. Checked from both poses and during the jump.
