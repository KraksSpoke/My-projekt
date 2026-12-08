# Push-server til Tickbox (gratis på Cloudflare)

Gør at påmindelser kommer, selvom appen er lukket. Serveren kender kun *tidspunkterne*, aldrig teksten. Hvert minut sender den et tomt push, og appens service worker viser teksten, som ligger på telefonen.

## Opsætning (én gang, ca. 10 minutter)
Du skal bruge en gratis Cloudflare-konto (cloudflare.com) og Node. Kør i mappen `worker`:

1. `npm install -g wrangler` og derefter `wrangler login` (åbner browseren).
2. `wrangler d1 create tickbox` — kopiér `database_id` ind i `wrangler.toml`.
3. `wrangler d1 execute tickbox --remote --file=schema.sql`
4. `node gen-vapid.cjs` — kopiér den **offentlige** nøgle ind i `wrangler.toml` (`VAPID_PUBLIC_KEY`).
5. `wrangler secret put VAPID_PRIVATE_JWK` — indsæt den **private** nøgle (hele JSON-linjen). Den må aldrig i GitHub.
6. `wrangler deploy` — du får en adresse som `https://tickbox-push.DIT-NAVN.workers.dev`.
7. Åbn `standalone/push-config.js` og sæt: `export const pushConfig = { url: "den adresse", publicKey: "den offentlige nøgle" };`
8. Push appen til GitHub. Åbn appen, tillad notifikationer, og lav en påmindelse et par minutter frem.

## Test uden server
`node test-vapid.mjs` tjekker, at det signerede token er gyldigt.

## Gode at vide
- Serveren vågner hvert minut og venter til det præcise sekund, så påmindelsen kommer til tiden (typisk inden for få sekunder).
- iPhone: virker kun, når appen er lagt på hjemmeskærmen (Safari → Del → Føj til hjemmeskærm), iOS 16.4 eller nyere.
- Gratis-planen rækker til mange brugere; ca. 40 telefoner kan få push pr. minut.

