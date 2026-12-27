# app-shell Specification

## Purpose
The page shell around the game: a full-screen WebGL canvas with a DOM overlay that behaves like a native app on phones and desktops.

## Requirements

### Requirement: Full-screen canvas with overlay
The app SHALL render a WebGL canvas that fills the visual viewport and a DOM overlay layer above it for HUD and menus. The page SHALL NOT scroll.

#### Scenario: Canvas fills the viewport
- **WHEN** the app loads on a phone or desktop browser
- **THEN** the canvas covers the whole viewport and the page has no scrollbars

#### Scenario: Overlay above the canvas
- **WHEN** an element is added to the overlay layer
- **THEN** it is drawn above the canvas and receives pointer input

### Requirement: Touch-safe page behaviour
The app SHALL prevent pinch zoom, double-tap zoom, text selection, the long-press context menu and pull-to-refresh, so gestures on the canvas only reach the game.

#### Scenario: Long press on the canvas
- **WHEN** the player holds a finger on the canvas
- **THEN** no context menu, magnifier or text selection appears

#### Scenario: Double tap
- **WHEN** the player taps the canvas twice quickly
- **THEN** the page does not zoom

#### Scenario: Enlarged all the same
- **WHEN** the browser shows the page enlarged, by whatever gesture or turn of the phone
- **THEN** the whole game is fitted into the part that is seen, and taps still meet what is under the finger

### Requirement: Safe areas
Overlay content SHALL stay inside the device safe-area insets; the canvas MAY extend under them.

#### Scenario: Phone with a notch in landscape
- **WHEN** the app runs in landscape on a device with a notch
- **THEN** overlay content is not covered by the notch or the home indicator

### Requirement: Resize and orientation
The renderer and camera SHALL follow viewport size and orientation changes without stretching the image, and SHALL cap the device pixel ratio at 2.

#### Scenario: Rotate the phone
- **WHEN** the device rotates from portrait to landscape
- **THEN** the canvas resizes and the scene keeps its proportions within one frame

#### Scenario: High-density screen
- **WHEN** the device pixel ratio is 3
- **THEN** the canvas renders at a pixel ratio of 2
