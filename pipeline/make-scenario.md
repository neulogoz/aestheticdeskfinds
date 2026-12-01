# Make scenario — Sheets → Gemini → Pinterest

From `tutorial_lengkap.pdf` (Pinterest Traffic Machine). No code, no API
keys in this repo: the scenario lives in Make, connected with the user's
own Make / Google / Pinterest accounts.

## Modules, in order

1. **Google Sheets — Watch New Rows** (or Search Rows with Status = READY).
   Spreadsheet: the queue from `pipeline/google-sheets-spec.md`.
   Tick "Table contains headers". Keep the **Row number** from this module.
2. **Google Gemini AI — Simple text prompt.** Prompt (from the tutorial):
   generate `title` (max 100 chars), `description` (max 500 chars),
   `board`, `image_url` — output valid JSON only, no markdown, no
   explanation, no emoji. Map `{{Keyword}}` and `{{URL}}` from step 1.
   **See the image warning in `google-sheets-spec.md`:** do not let
   Gemini invent an image URL. Use a real image URL from the sheet, or
   add an image-generation step before Pinterest.
3. **JSON — Parse JSON.** Generate the data structure from a sample
   `{"title","description","board","image_url"}` once (Run this module
   only), so the fields become mappable.
4. **Pinterest — Create a Pin.** Map Title ← JSON title, Description ←
   JSON description, Link ← Sheets URL, Image ← real image URL.
   Board ← JSON board (board must already exist).
5. **Google Sheets — Update a Row.** Same spreadsheet/sheet, Row number
   ← step 1's Row number. Set Title, Description, Status = `PUBLISHED`,
   Pinterest URL ← Pinterest module output.

## Test order (from the tutorial)

1. Sheets → Gemini only. Check the JSON is valid.
2. Add Parse JSON. Check the four fields appear.
3. Add Pinterest. Check one pin publishes correctly.
4. Add Update Row. Check the sheet row becomes PUBLISHED.
5. Only then turn the scenario on. Add one row at a time at first —
   never 1,000 rows in the first run.

## Common failures

- Gemini output is not valid JSON → tighten the prompt (JSON only, no markdown, no explanation).
- JSON fields do not appear → run Parse JSON once so Make learns the structure.
- Update Row hits the wrong row → Row number must come from step 1, not typed by hand.
- Pinterest fails → check the account connection, the board name, that the image URL is a real public image (not an article page), and that the destination link is valid.
