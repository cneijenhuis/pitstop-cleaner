# cleaning-tools

## MODIFIED Requirements

### Requirement: Choosing the tool by touch
On touch the bottle hand and the cloth hand SHALL act as tool buttons with touch targets of at least 44 px. Every stop SHALL start with the bottle active. Tapping one SHALL make it active until the other is tapped. While the bottle is held with one finger, each tap of another on the glass SHALL spray once; releasing it then returns to the tool active before. The active tool SHALL be recognisable at a glance without red.

#### Scenario: One hand
- **WHEN** the player taps the bottle and then taps the glass three times
- **THEN** it sprays three times, once at each point, and later taps spray too until the cloth is tapped

#### Scenario: Two thumbs
- **WHEN** the cloth is active and the player holds the bottle with one finger and taps the glass with another
- **THEN** each tap sprays once, and the next drag after releasing the bottle wipes

#### Scenario: First tap
- **WHEN** the player has jumped on in a new stop and taps the glass without choosing a tool
- **THEN** it sprays there
