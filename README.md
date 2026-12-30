# summaries.x.grok.kdanni.hu

Node.js kisalkalmazás, amely a MySQL `x_summaries` táblából **Atom 1.0** (és opcionálisan RSS 2.0) feedet publikál. A FreshRSS az Atom feedet tudja olvasni: `https://summaries.x.grok.kdanni.hu/atom.xml`.

A futtatás CommonJS `app.js` belépési ponttal készült, így cPanel **Setup Node.js App** / Passenger környezetben is megy. Az egyetlen runtime függőség a `mysql2`.

## Végpontok

| Útvonal | Tartalom |
| --- | --- |
| `/` | Rövid HTML oldal a feed linkekkel |
| `/atom.xml` | Atom 1.0 (ajánlott) |
| `/feed.xml` | Ugyanaz az Atom 1.0 feed |
| `/rss.xml` | RSS 2.0 |
| `/health` | JSON állapot, adatbázis ping (`SELECT 1`) |

Ha a `FEED_TOKEN` környezeti változó be van állítva, a feed URL-ekhez `?token=...` kell. A `/health` végpont token nélkül is elérhető, és nem ad vissza kapcsolati adatot.

## Környezeti változók

Másold a `.env.example` fájlt `.env` néven helyi futtatáshoz, vagy add meg ugyanezeket a cPanel Node.js alkalmazás Environment Variables listájában. Titkot ne commitolj.

| Változó | Kötelező | Alapértelmezés | Jelentés |
| --- | --- | --- | --- |
| `DB_HOST` | igen | — | MySQL host, shared hostingon gyakran `localhost` |
| `DB_PORT` | nem | `3306` | MySQL port |
| `DB_USER` | igen | — | MySQL felhasználó (elég egy csak olvasó jog) |
| `DB_PASSWORD` | igen* | üres | MySQL jelszó |
| `DB_NAME` | igen | — | Adatbázis, pl. `rackkdan_grok` |
| `DB_TIMEZONE` | nem | `UTC` | A `DATETIME` mezők időzónája |
| `PORT` | nem | `3000` | Helyi port; cPanelen a Passenger adja |
| `FEED_BASE_URL` | nem | `https://summaries.x.grok.kdanni.hu` | A feed self/alternate linkjeinek alapja |
| `FEED_TITLE` | nem | `X feed összefoglaló` | Feed cím |
| `FEED_SUBTITLE` | nem | `Napi X lista összefoglalók a Grok Bottól` | Feed alcím / RSS description |
| `FEED_LIMIT` | nem | `30` | Legfeljebb ennyi bejegyzés (1–100) |
| `FEED_TOKEN` | nem | — | Ha meg van adva, a feed URL-ek védettek |

\*A `DB_PASSWORD` kulcs kötelezően szerepeljen, üres jelszó is megadható.

A `published_at` / `updated_at` / `created_at` mezők MySQL `DATETIME` értékek, időzóna nélkül. Az X összefoglaló rutin ezeket UTC-ben írja (`UTC_TIMESTAMP()`), ezért a `DB_TIMEZONE` alapértelmezése `UTC`. Az alkalmazás a beolvasott értékeket `DB_TIMEZONE` szerint értelmezi, és RFC 3339 / RFC 822 formában, eltolással írja a feedbe. Ha egy telepítés más zónában tárolná ezeket az oszlopokat, a `DB_TIMEZONE` felülírható egy IANA zónanévvel, például `Europe/Budapest`.

## Helyi futtatás

Node.js 18 vagy újabb kell.

```bash
cp .env.example .env
# töltsd ki a DB_* értékeket
npm install
npm test
npm start
```

Ezután:

- [http://localhost:3000/atom.xml](http://localhost:3000/atom.xml)
- [http://localhost:3000/health](http://localhost:3000/health)

## cPanel / Passenger telepítés

1. Töltsd fel a repository tartalmát az alkalmazás gyökerébe. A `node_modules` mappát ne töltsd fel.
2. cPanel → **Setup Node.js App** → Create Application.
3. Node.js: 18+. Application mode: Production. Startup file: `app.js`.
4. Application root: a feltöltött könyvtár (ne a `public_html`, ha a forráskód külön van).
5. Application URL: `summaries.x.grok.kdanni.hu`.
6. Add hozzá a `DB_*` és feed változókat.
7. **Run NPM Install**, majd **Restart**.

Passenger a `PORT` értékét adja át, az `app.js` ezt használja. Fájl- vagy környezeti változó módosítás után Restart kell.

## FreshRSS

1. FreshRSS → Feliratkozás / Subscription management.
2. Feed URL: `https://summaries.x.grok.kdanni.hu/atom.xml`
3. Ha van `FEED_TOKEN`: `https://summaries.x.grok.kdanni.hu/atom.xml?token=A_TOKEN`
4. A FreshRSS az `ETag` / `Last-Modified` fejlécekkel feltételes GET-et küld; változatlan feedre `304 Not Modified` a válasz.

Az Atom bejegyzés `<id>` mezője a tábla `guid` értéke (pl. `urn:grokbot:x-summary:2026-12-30-morning`), a teljes HTML a `<content type="html">` elemben van.

## SQL réteg

**Az `x_summaries` tábla szerkezete**

- `id`, `guid` (egyedi azonosító, pl. `urn:grokbot:x-summary:2026-12-30-morning` — közvetlenül használható RSS `<guid isPermaLink="false">` és Atom `<id>` mezőhöz)
- `title`, `summary` (rövid, 1–2 mondatos kivonat)
- `content_markdown` és kész `content_html` (utóbbival a feednek nem kell Markdown-feldolgozó, mehet egyből `<content:encoded>` vagy `<content type="html">` alá)
- `link`, `author` (`Grok Bot`), `categories` (vesszővel elválasztott szekciók, pl. `AI,Közgazdaság / Befektetés,IT / Tech`), `period_slot` (`morning` / `evening` / `ad_hoc`)
- `published_at` (indexelve a gyors rendezéshez és törléshez), `updated_at`, `created_at`

**A frissített `X feed összefoglaló` rutin**

- Továbbra is naponta kétszer, 8:00 és 19:00 CET körül fut, és a chatbe is elküldi az összefoglalót (ha nincs új poszt, csendben marad).
- Ha van új tartalom, elmenti az `x_summaries` táblába, és minden futáskor törli a **14 napnál régebbi** sorokat (14 nap az alapértelmezés, ami kb. 28 sor).

Az alkalmazás csak olvas: `SELECT` a `x_summaries` táblából, paraméterezett `LIMIT` mellett.
