# tool-feedback

## MODIFIED Requirements

### Requirement: Sounds and vibration
Each squirt SHALL make a short hiss, wiping wet glass a soft, wet swish without a pitch that follows the speed of the stroke, and wiping dry dirt a rougher rub. Sounds SHALL be made without downloaded files, start only after the first touch or key, and stop within 0.1 seconds after the tool and when the page is hidden. After coming back they SHALL be heard again from the next touch or key on. Where vibration is supported, starting a tool SHALL give a short pulse.

#### Scenario: Hearing the mistake
- **WHEN** the player wipes a dry area and then a soaked one
- **THEN** the two sound clearly different

#### Scenario: Silent mode
- **WHEN** the iPhone is in silent mode and the browser lets a page ask for media playback
- **THEN** the sounds are still heard

#### Scenario: No sound available
- **WHEN** the browser blocks or lacks audio or vibration
- **THEN** the game plays normally without errors

#### Scenario: Coming back
- **WHEN** the player leaves the browser or the installed app for a minute during a stop, comes back and goes on
- **THEN** all sounds are heard again
