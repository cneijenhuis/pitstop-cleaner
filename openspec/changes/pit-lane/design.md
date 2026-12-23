# Design

## Decisions

- **Reference first**: a brief with proportions, colours, order and positions is made from the user's photographs and freely licensed ones before anything is built. It stays outside the repository; what matters from it is written here.
- **Process**: research, building, review in rounds against the photographs until the reviewer gives at least 8.5 out of 10 or two rounds bring no more gain.
- **Mirroring**: the sides are one constant each place derives from, not scattered signs. The car keeps its driver's seat; only its fuel port changes side. The windscreen, its UVs and the dirt are not mirrored.
- **Building**: merged meshes with vertex colours and a few canvas textures; repeated parts (boxes, trusses, seats, people) by instancing or in textures; people in the stands are texture. Fog or fading colours for depth.
- **Advertising**: invented names in the style of the time, drawn on canvas. Yellow and blue band without letters of a real brand.
- **Sound**: `sidePan` and the places of the sounds follow the same constant.

## Risks

- Frame rate on the phone: measured by draw calls, triangles and overdraw here, by the user there. First things to go: far boxes, details of the trusses.
- A bright pit reflected in the glass may hide dirt: compared with pictures before and after.
