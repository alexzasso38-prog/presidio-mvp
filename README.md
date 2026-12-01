# Presidio

MVP per ristoranti e piccole strutture ricettive. Registra una segnalazione, spiega la priorità, coordina l’assegnazione ai contatti della sede e conserva la verifica finale del responsabile.

## Avvio locale con Docker Compose

Richiede Docker Desktop oppure Docker Engine con il plugin Compose. Dalla radice del progetto:

```bash
cp .env.example .env
openssl rand -hex 32
# Copia il valore generato in SESSION_SECRET nel file .env
docker compose up -d db mailpit
docker compose build web
docker compose run --rm web npm run migrate
docker compose run --rm web npm run seed
docker compose up -d --no-build web worker
```

- App su [localhost:3100](http://localhost:3100).
- Mailpit su [localhost:8125](http://localhost:8125). I messaggi hanno oggetto `[DEMO] Presidio` e arrivano esclusivamente a `demo@example.test` nel sink locale. Le notifiche in app sono indirizzate ai singoli account interni.
- Password di tutti gli account fittizi: `Presidio-demo-26!`.

| Email | Ruolo | Organizzazione |
| --- | --- | --- |
| `responsabile@example.test` | Responsabile | Ristorante Quercia Demo |
| `turno@example.test` | Collaboratore | Ristorante Quercia Demo |
| `locanda@example.test` | Responsabile | Locanda Giglio Demo |

La panoramica iniziale apre Quercia Borgo. Usa il selettore in alto per passare a Quercia Centro. Il seed è riavviabile e richiede `DEMO_MODE=true`.

### Alternativa con Node.js 24

Avvia solo PostgreSQL e Mailpit con `docker compose up -d db mailpit`, poi esegui `npm ci`, `npm run migrate` e `npm run seed`. Usa un terminale per `npm run dev -- --port 3100` e un altro per `npm run worker`. Per avviare la build ottimizzata, esegui `npm run build` seguito da `npm start -- --port 3100`.

## Dimostrazione in cinque minuti

1. Accedi come responsabile. Apri **Nuova segnalazione**, sede Quercia Borgo, categoria **Refrigerazione**, titolo “Cella fredda da verificare”. Scegli rischio incerto. Invia anche senza foto. Verifica priorità **Alta**, motivazione e avviso in **Notifiche**.
2. Torna alla pratica. Seleziona **Officina Demo 1**, premi **Assegna e genera accesso** e apri il collegamento in una finestra privata. Nel portale tecnico seleziona **Accetta incarico** e salva. Aggiungi una nota ed eventualmente una disponibilità proposta.
3. Dal portale carica un preventivo demo di € 25,50. Torna al dettaglio come responsabile, ricarica e approva il preventivo. Il tecnico ricarica e seleziona **Risoluzione dichiarata**, indicando l’esito.
4. Come responsabile, ricarica, seleziona **Conferma e chiudi**, poi salva. Verifica la cronologia e prova ad aprire nuovamente il link tecnico: è revocato.
5. Vai su **Report → Mensile → Esporta CSV**. Controlla chiusure, tempo di presa in carico e importo registrato. Apri Mailpit per gli avvisi demo elaborati dal worker. Le segnalazioni già scadute e i report programmati del seed permettono di provare le automazioni senza aspettare.

## Architettura e configurazione

- Next.js App Router, TypeScript, Tailwind/PostCSS e componenti React. Zod valida i dati lato server. PostgreSQL 16 conserva pratiche, asset, eventi, link tecnici, allegati privati, notifiche, job e report. Prisma Client usa il driver PostgreSQL JavaScript.
- `npm run migrate` applica le migrazioni SQL versionate in `prisma/migrations` in una transazione con lock, registrandole in `presidio_migrations`. È indipendente dal binario del migratore Prisma. Dopo una modifica allo schema Prisma, aggiungi la migrazione SQL corrispondente e rigenera il client con `npm run postinstall`.
- Autenticazione interna con bcrypt e sessioni firmate con JOSE in cookie HttpOnly, SameSite=Lax e Secure fuori dalla demo. L’organizzazione proviene dalla sessione e i collaboratori accedono alle pratiche che hanno aperto. Il tecnico usa una credenziale casuale di 256 bit, salvata come hash, limitata alla pratica e all’incaricato, con scadenza di 24 ore e revoca immediata. Gli allegati sono scaricabili dopo verifica del ruolo o del link. Foto JPEG/PNG e documenti PDF fino a 2 MB; controllo di firma e tipo dichiarato.
- Le regole della sede sono configurabili. Rischio dichiarato o incerto produce priorità alta e notifica interna nella stessa transazione dell’apertura. Una variazione manuale richiede una motivazione. I cambi di stato sono serializzati per pratica, l’approvazione economica è esplicita e solo il responsabile conferma la chiusura. La disponibilità resta una proposta.
- Il worker valuta scadenze persistite sulle pratiche e genera solleciti ed escalation deduplicati per scadenza. Col passaggio automatico già autorizzato, sostituisce l’assegnatario e avvisa il referente interno, che genera e consegna il link nuovo. Nessuna risposta equivale a nessuna accettazione. La coda SMTP demo è persistente e ritenta al massimo quattro volte con attesa crescente. Le chiavi sono univoche, mentre SMTP non garantisce consegna esattamente una volta dopo un arresto fra accettazione del messaggio e commit.
- Il report giornaliero programmato fotografa la sede all’ora scelta, il settimanale precedente viene generato il lunedì e il mensile precedente il primo giorno del mese. Tutte le finestre usano il fuso IANA. I report in corso includono i dati fino all’istante di consultazione. Le prese in carico puntuali sono calcolate sulle decisioni con una scadenza registrata, i tempi sono in minuti di calendario. L’importo è il preventivo approvato registrato e il fermo è incluso solo se inserito. La vista delle criticità è operativa e riflette lo stato disponibile al momento del calcolo.
- L’agente strutturato funziona senza rete. `AI_API_KEY` abilita un provider OpenAI opzionale per il solo riepilogo testuale, con timeout e fallback. Il provider riceve titolo, descrizione, categoria, area e attrezzatura. L’output è indicato come AI e non può cambiare stato, priorità, spesa o notifiche. Le foto e i documenti non sono trasmessi. Lascia la chiave vuota per la demo senza traffico verso il provider.
- Nessun invio esterno, pagamento, WhatsApp, telefono o integrazione con agende. I link tecnici si copiano manualmente. Un nuovo incarico revoca il link precedente.

## Verifiche

```bash
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:ui
```

I test di dominio coprono rischio, prossimità del servizio, scadenze, timezone e KPI. Il test di integrazione richiede il database demo migrato e verifica isolamento, token scaduti e revocati, approvazione, transizioni, riapertura, report e deduplicazione. Eseguilo solo sulla demo: esercita anche il worker e il sink Mailpit. Il test browser usa l’app demo già avviata, verifica viewport desktop e mobile e crea una pratica fittizia. Usa `PRESIDIO_URL` per una porta diversa o `CHROMIUM_PATH` per un Chromium già installato.

## Backup e ripristino

Per la demo, il database comprende anche gli allegati:

```bash
docker compose exec -T db pg_dump -U presidio -Fc presidio > presidio.dump
docker compose exec -T db createdb -U presidio presidio_restore
docker compose exec -T db pg_restore -U presidio -d presidio_restore < presidio.dump
```

Verifica il ripristino sul database separato prima di cambiare l’URL dell’app. Escludi i dump da Git e conserva backup cifrati con accesso ristretto. In un pilota, verifica che il ripristino copra anche allegati, configurazione e tempi obiettivo di recupero.

## Stima mensile per un pilota

Ipotesi di partenza: poche sedi, un host condiviso per web e worker, un database gestito a nodo singolo, circa 1.000 email e 1.000 eventuali riepiloghi al mese. Tariffe consultate il 1 dicembre 2026 in USD, imposte escluse. È una stima, senza benchmark di capacità o SLA garantito.

| Voce | Stima mensile | Base |
| --- | ---: | --- |
| Infrastruttura condivisa | Da $27 | $12 per VM da 2 GiB e da $15 per PostgreSQL gestito. Dimensionare spazio degli allegati, backup esterni, traffico e monitoraggio a parte. [VM](https://www.digitalocean.com/pricing/droplets) · [PostgreSQL](https://docs.digitalocean.com/products/databases/postgresql/details/pricing/) |
| Notifiche variabili | Circa $0,10 | 1.000 email SES outbound a $0,10/1.000, esclusi extra e traffico. Solo dopo l’attivazione del fornitore. [Amazon SES](https://aws.amazon.com/ses/pricing/) |
| AI variabile e facoltativa | Circa $0,69 | 1.000 riepiloghi da 1.000 token input e 180 output alle tariffe esemplificative di GPT‑4.1 mini, rispettivamente $0,40 e $1,60 per milione. Verificare disponibilità e modello al pilota. [OpenAI](https://developers.openai.com/api/docs/models/gpt-4.1-mini) |
| Lavoro umano | €70–140 per sede al mese nell’esempio | Ipotesi interna di 2–4 ore a €35/ora, da misurare sul pilota. Interventi e ricambi separati. |

La proposta commerciale indicativa è €99 + IVA di attivazione e €49 + IVA/mese per sede. Il tempo umano ipotizzato va quindi misurato e contabilizzato a parte.

## Prima di un pilota reale

1. Separare demo e pilota. Usare un database pulito, credenziali distinte, HTTPS, backup cifrati e un processo provato di ripristino. Sostituire le credenziali di Compose e prevedere provisioning e recupero account.
2. Definire ruoli, conservazione, accessi ai backup, procedure di sede e responsabilità di escalation. Provare isolamento e revoca con i ruoli effettivi. Escludere link tecnici e query sensibili dai log del reverse proxy.
3. Attivare monitoraggio di errori, disponibilità e ritardo del worker. Simulare arresti prolungati, ripristino e avvisi falliti. Il worker corrente valuta gli arretrati delle pratiche alla ripartenza ma non ricostruisce i report di giornate interamente saltate.
4. Decidere se attivare email reale. In tal caso configurare un provider transazionale con mittenti verificati, gestione errori e test di consegna. Aggiungere analisi antimalware degli allegati, limiti di occupazione, gestione credenziali e policy di retention prima di accettare documenti reali.
5. Validare il provider AI e il trattamento dei dati prima di impostare la chiave. Misurare il carico, i tempi di presa in carico e il costo del coordinamento umano sulla prima sede.

Il progetto non attesta certificazioni, conformità o garanzie di intervento.

## Demo ospitata su Render

`render.yaml` configura un Web Service e PostgreSQL, entrambi gratuiti. Il Web Service esegue migrazioni e seed su un database demo dedicato prima dell'avvio, ed esegue il worker come processo affiancato all'app. I cookie usano HTTPS e il worker conserva le notifiche in app. L'invio SMTP locale resta disponibile nella demo Compose.

Le password generate da Render sono nel pannello Environment del Web Service. Associa `DEMO_MANAGER_PASSWORD` a `responsabile@example.test` e `DEMO_STAFF_PASSWORD` a `turno@example.test`. Un nuovo avvio riapplica le password configurate per gli account demo. Questa configurazione è destinata esclusivamente a dati fittizi. Il piano gratuito sospende il servizio inattivo e il database ha una scadenza.
