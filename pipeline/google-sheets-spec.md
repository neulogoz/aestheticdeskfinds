# Google Sheets — Pinterest content queue

Columns, exactly as in the tutorial (`tutorial_lengkap.pdf`):

| Column | Name | Filled by | Example |
|---|---|---|---|
| A | ID | You | 1 |
| B | Keyword | You | best desk mats for aesthetic workspace |
| C | URL | You | https://aestheticdeskfinds.com/blog/best-desk-mats-for-aesthetic-workspace.html |
| D | Title | Gemini (via Make) | 7 Desk Mats That Make Your Workspace Look Calm |
| E | Description | Gemini (via Make) | …max 500 characters, no emoji… |
| F | Status | You → Make | READY → PUBLISHED |
| G | Pinterest URL | Make (after publish) | https://www.pinterest.com/pin/… |

Rules from the tutorial:

- Row 1 must be the header row. Tick "Table contains headers" in the Make Google Sheets module so the headers become field names.
- Add **one row at a time** while testing. Status `READY` means "process this row".
- Gemini must return **valid JSON only** — no markdown code block, no explanation:
  `{"title": "…", "description": "…", "board": "…", "image_url": "…"}`
  (title max 100 characters, description max 500 characters, no emoji).
- **Image warning from the tutorial:** Gemini cannot invent a usable image URL. Either put a real, publicly accessible image URL in the sheet and pass it through, or add an image-generation step before Pinterest. Never let Gemini hallucinate an `image_url` — Pinterest will fail to create the pin.
- After publishing, Make updates the same row (use the **Row number from the first Google Sheets module**, never type it by hand): Title, Description, Status = `PUBLISHED`, Pinterest URL.

See `pipeline/google-sheets-template.csv` for a starter sheet (3 rows, one per article, Status READY) and `pipeline/make-scenario.md` for the Make flow.
