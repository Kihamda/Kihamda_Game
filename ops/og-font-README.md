# OG title glyphs

`og-glyphs.json` contains rasterized glyphs from Noto Sans JP, distributed under
the SIL Open Font License 1.1 in `og-font-OFL.txt`. Source:
https://github.com/google/fonts/tree/main/ofl/notosansjp

When catalog titles need additional characters, obtain `NotoSansJP[wght].ttf`
from that source and run from the Working directory:

```
node ops/run-playwright.cjs --repo ops/make-og-glyphs.cjs <font-path>
```

The generator reads the current catalog and replaces the glyph data. The build
fails if a title contains a glyph that has not yet been generated.
