# Nelam Zahra’s biology portfolio

For local HTTP preview, run this command from this folder, then open [Archive](http://127.0.0.1:8000/archive/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

The site works on a static host with directory indexes, including in a subdirectory. All seven pages use directory URLs.

| Page | URL |
| --- | --- |
| Home | `/` |
| Profile | `/profile/` |
| Work | `/work/` |
| Plant DNA internship | `/internship/` |
| Writing | `/writing/` |
| Archive | `/archive/` |
| Contact | `/contact/` |

For offline viewing, open `index.html` in a browser with JavaScript enabled. Local file navigation uses explicit filenames. Bookmarks from the original flat-file layout are forwarded to the corresponding pages.

Home and Archive place captions and a soft sage light over the supplied activity collage. The Archive image opens at full size without the overlay and is followed by five selected details.

Every hero combines a scenery image with a separate transparent WebP foreground. Scrolling shifts the two layers at different speeds while the hero is visible. The sage colors are baked into the artwork. On Home, the lens magnifies the fern under the pointer and can also be steered with its button or arrow keys.

Select **Pause scenery motion** in any hero for a still view. The site remembers the choice where browser storage is available. The operating system’s reduced-motion setting also enables the still view.

Scenic illustrations were generated for this site. The portfolio is a narrative demo. The internship anecdote, team inventory, seminar duties, writing titles and story details use replaceable fictional data. The email and CV are drafts.

Before public release, replace the example email and draft CV, verify the internship account and other entries against the content notes, then remove the draft footer and indexing restriction. The image preview metadata can use an absolute URL once the hosting location is known.

The site uses a custom leaf-and-lens logo in `assets/logo.svg` and a matching tab icon in `assets/favicon.svg`. The inline interface icons come from Lucide 0.525.0. Its license is included in [lucide-LICENSE.txt](assets/lucide-LICENSE.txt).
