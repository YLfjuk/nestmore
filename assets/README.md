# Brand assets

Vector and raster brand assets for nestmore. All wordmark and tagline lettering is converted to SVG paths, so rendering does not depend on installed fonts.

## Files

| File                  | Dimensions | Use                                                              |
| --------------------- | ---------- | ---------------------------------------------------------------- |
| `icon.svg`            | 1:1        | Primary crimson mark (`#E0234E`) on transparent background       |
| `icon-mono-dark.svg`  | 1:1        | Monochrome light-ink mark (`#F4EFE6`) for dark surfaces          |
| `icon-mono-light.svg` | 1:1        | Monochrome dark-ink mark (`#111114`) for light surfaces          |
| `lockup-dark.svg`     | 519×120    | Horizontal mark and lowercase wordmark for dark surfaces         |
| `lockup-light.svg`    | 519×120    | Horizontal mark and lowercase wordmark for light surfaces        |
| `banner.svg`          | 1200×360   | Repository README banner, grouped into depth layers for parallax |
| `social-preview.svg`  | 1280×640   | Vector source for the GitHub repository social preview           |
| `social-preview.png`  | 1280×640   | Raster export for GitHub repository settings                     |

## Palette

| Role                             | Hex       |
| -------------------------------- | --------- |
| Primary crimson (dark surfaces)  | `#E0234E` |
| Primary crimson (light surfaces) | `#D61F49` |
| Dusk highlight                   | `#F24D6B` |
| Dark canvas                      | `#111114` |
| Deep night sky                   | `#0D0D13` |
| Dusk plum                        | `#4A152A` |
| Warm parchment ink (on dark)     | `#F4EFE6` |
| Ink (on light)                   | `#161518` |

## Parallax layers in `banner.svg`

`banner.svg` splits its scene into named `<g>` elements with horizontal bleed past the frame so a website can animate them on scroll or pointer movement without clipping:

- `layer-sky`
- `layer-celestial` (stars and crescent moon)
- `layer-clouds`
- `layer-mountains-far`
- `layer-mountains-mid`
- `layer-tower-crag`
- `layer-raven`
- `layer-lockup`

## Typefaces

- **Wordmark (`nestmore`):** EB Garamond Regular (`nest`) and Bold (`more`), licensed under the SIL Open Font License 1.1.
- **Taglines:** Inter Regular, licensed under the SIL Open Font License 1.1.
