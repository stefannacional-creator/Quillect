# Quillect logo

The mark is a **Q whose tail is a pen stroke**. The letter is the ring, and the stroke that
leaves it is the quill. The wordmark is Newsreader Medium, converted to outlines.

## Files

| File | Use |
|------|-----|
| `quillect-symbol.svg` | Master mark, full colour. Use at 32 px and above. |
| `quillect-symbol-small.svg` | Small-size cut: heavier ring and tail. Use below 32 px. |
| `quillect-symbol-black.svg` / `-white.svg` | One-colour mark for print, stamps, dark backgrounds. |
| `quillect-horizontal.svg` (`-black`, `-white`) | Mark + name side by side. Default lockup. |
| `quillect-stacked.svg` | Mark above the name, for square spaces. |
| `web/icon.svg` | Favicon. Switches ink to paper on dark browser tabs. |
| `web/app-icon.svg`, `web/*.png` | App icon, Apple touch icon, PWA icons (192, 512, maskable). |

The app serves `frontend/src/app/icon.svg`, `favicon.ico` and `apple-icon.png`
(Next.js picks these up automatically). The in-app logo is
`frontend/src/components/Wordmark.tsx`; keep it in step with the masters here.

## Colour

| Name | HEX | RGB | Use |
|------|-----|-----|-----|
| Ink | `#1C1C1A` | 28, 28, 26 | The ring and the wordmark |
| Editor's red | `#C2410C` | 194, 65, 12 | The pen stroke only |
| Paper | `#F4F4F2` | 244, 244, 242 | Background, or the ring on dark |

Contrast: Ink on Paper is above 15:1. Editor's red on white is about 5:1.
CMYK and Pantone values have not been matched on press; get a proof before printing.

- One-colour use: the whole mark, tail included, in black or white (or a single brand colour).
- On dark backgrounds use the white file, or Paper for the ring with the red tail kept.
- Never put the red tail on a red or orange background.

## Spacing and size

- **Clear space:** keep at least the width of the ring's stroke (about 18% of the mark's
  height) free on every side.
- **Minimum size:** symbol 16 px (use the small cut below 32 px). Horizontal lockup 96 px
  wide. Stacked lockup 64 px wide.
- The ring and the wordmark are separate files on purpose. Do not retype the name in
  another font.

## Do not

- Recolour the ring red or the tail ink in the colour version.
- Add gradients, glows, shadows or outlines.
- Stretch, rotate or rearrange the parts of a lockup.
- Place it on busy photos without a solid panel behind it.
- Replace the wordmark outlines with live text.

## Notes

- The wordmark outlines come from Newsreader (SIL Open Font License, which allows logo use).
  The UI uses Newsreader for headlines and Instrument Sans for the interface.
- No trademark search has been done. Run one before filing or launching widely.
- The horizontal lockup repeats the letter Q (mark and name). That is deliberate: the mark
  works alone, and the name works alone.
