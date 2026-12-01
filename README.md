# Topic Manager 3D – menedżer projektów w VR/MR (Meta Quest 3)

Wersja demonstracyjna aplikacji **WebXR** (three.js), w której projekty są obiektami 3D.
Klikasz projekt → model maszyny „wybucha” (widok rozstrzelony), a z jego środka wylatują kafelki głównych zagadnień:

| Kafelek | Co robi w demo |
|---|---|
| **Pliki 3D** | lista plików STEP z folderu projektu + podgląd bryły, którą łapiesz do ręki (GRIP) i obracasz |
| **Harmonogram** | Gantt jako **stół – widok z góry**. Belki to bryły 3D: przesuwasz je promieniem, jasna końcówka zmienia czas trwania. Zależności koniec→początek są pilnowane, następniki przesuwają się same, ścieżka krytyczna jest zaznaczona na czerwono. Przyciski „Kompaktuj (ASAP)” i „Przywróć”. |
| **Zadania** | tablica Kanban (Do zrobienia / W trakcie / Zrobione), karty przeciągasz między kolumnami; status od razu zmienia kolor belki w Gantcie |
| **Animacja 3D** | miniatura maszyny w ruchu – bierzesz ją do ręki, pauza / prędkość / rozstrzelenie |
| **Dokumentacja** | schemat elektryczny (3 arkusze: zasilanie 400 V, sterowanie 24 V, PLC I/O), można go chwycić, przybliżyć, kartkować |
| **Asystent AI** | makieta asystenta głosowego: mikrofon (rozpoznawanie mowy przeglądarki, jeśli dostępne) + gotowe pytania; odpowiada i nawiguje po aplikacji |

Działa też w zwykłej przeglądarce na PC (mysz), więc można rozwijać bez gogli.

![Projekty](docs/screens/01-hub.png)
![Projekt po kliknięciu](docs/screens/02-project.png)
![Gantt – widok z góry](docs/screens/03-gantt.png)

<details><summary>Więcej zrzutów</summary>

![Zadania](docs/screens/03-tasks.png)
![Pliki 3D](docs/screens/03-files.png)
![Animacja](docs/screens/03-anim.png)
![Schemat](docs/screens/03-docs.png)
![Asystent](docs/screens/14-agent.png)
</details>

## Uruchomienie

```bash
npm install
npm run dev        # serwer HTTPS na porcie 5173, widoczny w sieci lokalnej
```

### Na Quest 3 (ta sama sieć Wi-Fi)
1. W terminalu Vite pokaże adres typu `https://192.168.1.23:5173`.
2. Otwórz go w **przeglądarce Meta Quest** → ostrzeżenie o certyfikacie → *Zaawansowane* → *Przejdź dalej* (certyfikat jest lokalny, self-signed).
3. Kliknij **Wejdź w VR** albo **Wejdź w MR (passthrough)** – w MR widzisz swój pokój, a Gantt leży jak prawdziwy stół.

### Na Quest 3 przez kabel USB (bez ostrzeżeń o certyfikacie)
```bash
NO_SSL=1 npm run dev
adb reverse tcp:5173 tcp:5173   # wymaga trybu deweloperskiego w goglach
```
W goglach otwórz `http://localhost:5173`.

### Stała wersja (hosting)
`npm run build` → katalog `dist/` to statyczne pliki. Wystarczy dowolny hosting z HTTPS (Netlify, Vercel, Cloudflare Pages, GitHub Pages).

## Sterowanie

| | Quest – kontrolery | Quest – dłonie | PC |
|---|---|---|---|
| wskaż / klik | promień + spust | promień + pinch (kciuk–wskazujący) | LPM |
| przeciągnij (belka, karta) | trzymaj spust i ruszaj | trzymaj pinch | przeciągnij LPM |
| chwyć obiekt do ręki | GRIP | zaciśnij dłoń | – (LPM obraca) |
| wstecz | B / Y | przycisk „Wróć” | Esc |

Podczas przesuwania belek kontroler daje krótkie wibracje przy każdym „skoku” o dzień i mocniejszą, gdy natrafisz na blokadę zależności.

## Co jest możliwe, a co nie (Quest 3)

**Możliwe (i zrobione w demo):** obiekty 3D, eksplozja modelu, panele z tekstem, przeciąganie elementów promieniem i dłońmi, branie obiektów do ręki, tryb mixed reality (passthrough), Gantt z regułami, Kanban, wyświetlanie dokumentów.

**Możliwe – kolejne kroki:**
- **Prawdziwe pliki STEP**: przeglądarka nie czyta STEP bezpośrednio. Rozwiązanie: konwersja STEP → GLB (np. `occt-import-js` w przeglądarce albo FreeCAD/CAD Exchanger na serwerze) i wyświetlanie GLB. Prawdziwy model maszyny może wtedy „wybuchać” po złożeniach.
- **Prawdziwe PDF-y** (schematy z EPLAN/See Electrical): `pdf.js` renderuje stronę do tekstury – działa w goglach.
- **Dane projektów**: folder projektu na dysku/NAS + plik `project.json` (zadania, zależności) albo integracja z Jira / MS Project / Asana przez API.
- **Animacje 3D**: eksport z Blendera/CAD do GLB z animacją – odtwarzane przez `AnimationMixer`.

**Ograniczenia:**
- Aplikacja w przeglądarce **nie uruchomi programu na PC** (np. SolidWorks z plikiem STEP). Trzeba małego „companiona” na komputerze (lokalny serwer / agent), któremu gogle wyślą polecenie „otwórz plik X”. Wtedy plik otworzy się na monitorze PC (który można podejrzeć w Quest przez Remote Desktop / Meta Horizon Workrooms / Immersed).
- Rozpoznawanie mowy wbudowane w przeglądarkę na Questcie jest niepewne – docelowo lepiej nagrywać mikrofon i wysyłać do serwera STT (np. Whisper).
- Bardzo ciężkie złożenia CAD (setki MB) trzeba upraszczać (decymacja, LOD) – Quest 3 to mobilny procesor.

## Asystent AI sterowany głosem – architektura docelowa

```
 Quest 3 (WebXR)                       Serwer / PC („companion”)
 ┌──────────────────┐   WebSocket     ┌─────────────────────────────────────┐
 │ mikrofon (push-  │ ──audio───────▶ │ STT (Whisper)                       │
 │ to-talk na grip) │                 │   ↓ tekst                           │
 │                  │                 │ Model AI z narzędziami (tool use):  │
 │ scena 3D         │ ◀──akcje─────── │  - read_file / search_files (projekt)│
 │ (open_topic,     │                 │  - get_schedule / move_task          │
 │  move_task, ...) │                 │  - open_in_cad (uruchamia program)   │
 │ głośnik (TTS)    │ ◀──audio─────── │  - ui.* (nawigacja w goglach)        │
 └──────────────────┘                 │ TTS → audio                          │
                                      └─────────────────────────────────────┘
```

Agent ma dostęp do plików projektu po stronie serwera, a w goglach wywołuje te same funkcje, których używa interfejs (`app.openTopic('gantt')`, `moveTask(...)` itd.) – w demo widać to w `src/views/agent.js`, gdzie zamiast modelu są proste reguły.

## Struktura kodu

```
src/
  main.js                 renderer, kamera, wejście do VR/MR, pętla
  app.js                  maszyna stanów: projekty → projekt → temat; pasek nagłówka; komunikaty
  core/interaction.js     wspólny system: mysz + kontrolery + dłonie (hover, klik, przeciąganie, chwytanie, haptyka)
  core/panel.js           panele 2D (canvas → tekstura), przyciski, ikony
  core/schedule.js        logika Gantta (zależności, popychanie, ścieżka krytyczna, kompaktowanie)
  core/tween.js           animacje przejść
  data/demo.js            przykładowe projekty, zadania, pliki
  models/machines.js      proceduralne modele maszyn i części (zamiast GLB)
  views/                  hub (projekty + eksplozja), gantt, tasks, files, anim, docs, agent, environment
```

## Roadmapa
1. Dane z folderu projektu (`project.json`) zamiast `demo.js`, zapis zmian z Gantta/Kanbana.
2. Import STEP → GLB, eksplozja wg prawdziwych złożeń.
3. PDF przez pdf.js.
4. Companion na PC: otwieranie plików w CAD, dostęp do dysku.
5. Asystent głosowy (STT + model AI z narzędziami + TTS).
6. Tryb współdzielony (kilka osób w tym samym pokoju / zdalnie).
