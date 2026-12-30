# summaries.x.grok.kdanni.hu

RSS/Atom feed generátor kis alkalmazás.


## SQL réteg Információ

**Az `x_summaries` tábla szerkezete**

- `id`, `guid` (egyedi azonosító, pl. `urn:grokbot:x-summary:2026-12-30-morning` — közvetlenül használható RSS `<guid isPermaLink="false">` és Atom `<id>` mezőhöz)
- `title`, `summary` (rövid, 1–2 mondatos kivonat)
- `content_markdown` és kész `content_html` (utóbbival a LAMP-os feed-szkriptnek nem is kell külön Markdown-feldolgozó, mehet egyből `<content:encoded>` vagy `<content type="html">` alá)
- `link`, `author` (`Grok Bot`), `categories` (vesszővel elválasztott szekciók, pl. `AI,Közgazdaság / Befektetés,IT / Tech`), `period_slot` (`morning` / `evening` / `ad_hoc`)
- `published_at` (indexelve a gyors rendezéshez és törléshez), `updated_at`, `created_at`

**A frissített `X feed összefoglaló` rutin**

- Továbbra is naponta kétszer, 8:00 és 19:00 CET körül fut (a következő ma 19:01 CET körül), és változatlanul ide a chatbe is elküldi az összefoglalót (ha nincs új poszt, csendben marad).
- Ha van új tartalom, elmenti az `x_summaries` táblába, és minden futáskor törli a **14 napnál régebbi** sorokat (14 napot állítottam be alapértelmezésnek, ami kb. 28 sor, így alig foglal helyet, de egy hosszabb szünet után sem marad ki semmi a FreshRSS-ből — ha inkább rövidebb, pl. 7 napos megőrzést szeretnél, szólj és átírom).
