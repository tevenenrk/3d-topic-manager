# Asystent głosowy z Gemini – jak podpiąć

Cel: mówisz w goglach, agent słyszy, odpowiada **głosem** i może sterować aplikacją (otwórz Gantt, przesuń zadanie, dodaj pozycję w budżecie…).

## Najprostsza droga: Gemini Live API (głos ↔ głos w jednym połączeniu)

Live API to połączenie **WebSocket** z modelem Gemini: wysyłasz strumień audio z mikrofonu, a dostajesz strumień audio z odpowiedzią. Nie trzeba osobno robić „mowa → tekst” i „tekst → mowa”. Obsługuje też **wywoływanie funkcji** (function calling), czyli agent może uruchamiać funkcje aplikacji.

Formaty audio:
- **wejście (mikrofon):** PCM 16-bit, 16 kHz, mono,
- **wyjście (głos agenta):** PCM 16-bit, 24 kHz.

> Live API jest w wersji **preview** i nazwy modeli często się zmieniają. Aktualną nazwę modelu sprawdź w dokumentacji przed startem.

### Architektura

```
 Quest 3 (przeglądarka, WebXR)                      Twój mały serwer (np. Node.js / Cloudflare Worker)
 ┌──────────────────────────────┐   1. "daj token"   ┌──────────────────────────────────────────┐
 │                              │ ─────────────────▶ │ ma GEMINI_API_KEY (tajny, nigdy w goglach)│
 │                              │ ◀───────────────── │ tworzy jednorazowy token (ephemeral)     │
 │                              │   2. token         └──────────────────────────────────────────┘
 │ mikrofon → PCM 16 kHz ──┐    │
 │                          ▼   │   3. WebSocket z tokenem
 │                    Gemini Live API  ◀──────────────────────────────▶  (Google)
 │ głośnik ◀─ PCM 24 kHz ──┘    │
 │ toolCall: open_topic("gantt") → app.openTopic('gantt') → wynik wraca do modelu
 └──────────────────────────────┘
```

**Klucza API nie wolno wpisywać do kodu strony** – każdy, kto otworzy stronę, mógłby go wyciągnąć. Dlatego:
1. Klucz trzyma mały serwer.
2. Serwer na prośbę gogli tworzy **ephemeral token** (krótko ważny, domyślnie jednorazowy). Przy tworzeniu można zablokować w tokenie model, instrukcję systemową i listę narzędzi.
3. Gogle łączą się z Gemini bezpośrednio, używając tokena (endpoint „Constrained”, token jako `access_token`).

### Kroki

1. **Klucz:** załóż klucz w Google AI Studio (aistudio.google.com) → „Get API key”.
2. **Serwer tokenów** (~30 linii, Node.js + pakiet `@google/genai`): endpoint `POST /token`, który wywołuje tworzenie ephemeral tokena (`authTokens.create`) i zwraca jego nazwę. Można go postawić np. na Cloudflare Workers / Vercel (darmowo) albo na PC.
3. **W aplikacji (`src/views/agent.js`)** zamiast reguł:
   - `getUserMedia({ audio: true })` + `AudioWorklet` → konwersja do PCM 16 kHz → wysyłanie kawałkami przez WebSocket,
   - odbieranie audio 24 kHz → odtwarzanie przez `AudioContext`,
   - **push-to-talk**: trzymasz GRIP lewego kontrolera = mówisz (wygodniejsze niż ciągły nasłuch w hali).
4. **Narzędzia (function calling)** – deklarujesz funkcje, a model je wywołuje:

| funkcja | co robi w aplikacji |
|---|---|
| `open_topic(topic)` | `app.openTopic('gantt' \| 'tasks' \| 'budget' \| …)` |
| `select_project(num)` | wybór projektu po kodzie, np. „P-2612” |
| `get_schedule()` | zwraca zadania, daty, ścieżkę krytyczną (JSON) |
| `move_task(name, days)` | `moveTask(...)` – przesunięcie z regułami Gantta |
| `assign_person(task, person)` | przypisanie osoby do zadania |
| `add_budget_item(name, price, qty)` | dopisanie pozycji w budżecie |
| `read_project_file(path)` | treść pliku projektu (przez serwer) |

Funkcje działające na danych w goglach (nawigacja, Gantt, budżet) wykonujesz od razu w przeglądarce i odsyłasz wynik do modelu. Model nie zacznie odpowiadać, dopóki nie dostanie wyniku funkcji. Funkcje plikowe (odczyt STEP/PDF z dysku, otwarcie w CAD) idą przez serwer, bo przeglądarka w goglach nie ma dostępu do dysku PC.

5. **Instrukcja systemowa** (przykład): „Jesteś asystentem kierownika projektów maszyn. Odpowiadasz krótko po polsku. Zanim zmienisz harmonogram, potwierdź głosem.”

### Uwagi praktyczne
- Mikrofon w goglach działa tylko na **HTTPS** (GitHub Pages spełnia ten warunek). Przy pierwszym użyciu przeglądarka zapyta o zgodę.
- Na forum Google pojawiały się zgłoszenia zrywania połączenia przy wywołaniach funkcji w niektórych modelach preview. Trzeba testować na aktualnym modelu.
- Koszt: Live API jest płatne za czas audio / tokeny. Do testów wystarcza darmowy limit AI Studio (z ograniczeniami).

## Alternatywa: osobne etapy (bardziej kontrolowane)
mikrofon → STT (np. Whisper lub Gemini) → model tekstowy z narzędziami → TTS (np. Google Cloud TTS) → głośnik.
To rozwiązanie ma większe opóźnienie, ale daje więcej kontroli: możesz zapisywać tekst rozmów, łatwiej je debugować i wymieniać poszczególne etapy (dowolny model AI).

## Źródła
- Gemini Live API – przegląd: https://ai.google.dev/gemini-api/docs/live-api
- Ephemeral tokens: https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens
- Narzędzia w Live API: https://ai.google.dev/gemini-api/docs/live-api/tools
