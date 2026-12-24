# offline-pwa Specification

## Purpose
Installing the game to the home screen, playing without a network, and getting new versions.

## Requirements

### Requirement: Installed and offline
The game SHALL be installable to the home screen, with name, icon and full screen without browser bars, and after the first complete visit it SHALL start and play without a network. All addresses SHALL work under the sub-path of the site. In home-screen mode picture and controls SHALL fill the screen and respect safe areas.

#### Scenario: No network
- **WHEN** the game was opened once and is opened again without a network
- **THEN** a whole stop can be played with sound

#### Scenario: Under the sub-path
- **WHEN** the build is served under `/pitstop-cleaner/`
- **THEN** manifest, icons and service worker load, and the browser finds the game installable

### Requirement: New versions
A new version SHALL be loaded in the background and offered in the menu with a button; it SHALL never replace a running round. Pressing the button SHALL show the new version, without closing the app by hand.

#### Scenario: After an update
- **WHEN** a new version was published and the installed game is opened with a network
- **THEN** the menu soon offers it, and one tap loads it
