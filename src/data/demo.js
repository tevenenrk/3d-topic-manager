// Dane demonstracyjne. W wersji docelowej: odczyt z folderu projektu / API (np. JSON + pliki na dysku/NAS).

const t = (id, name, start, duration, status, deps = [], who = 'JK') => ({ id, name, start, duration, status, deps, who });

export const projects = [
  {
    id: 'mp200',
    code: 'MP-200',
    name: 'Maszyna pakująca MP-200',
    client: 'Klient: FoodPack Sp. z o.o.',
    model: 'packer',
    color: 0x4aa3ff,
    startDate: '2026-11-02',
    tasks: [
      t('t1', 'Wymagania i koncepcja', 0, 5, 'done', [], 'JK'),
      t('t2', 'Projekt ramy (CAD)', 5, 8, 'done', ['t1'], 'MN'),
      t('t3', 'Projekt podajnika', 5, 10, 'done', ['t1'], 'AW'),
      t('t4', 'Dobór napędów i pneumatyki', 15, 4, 'done', ['t2', 't3'], 'JK'),
      t('t5', 'Schemat elektryczny', 19, 8, 'doing', ['t4'], 'PZ'),
      t('t6', 'Zamówienia komponentów', 19, 12, 'doing', ['t4'], 'KL'),
      t('t7', 'Program PLC + HMI', 27, 10, 'todo', ['t5'], 'PZ'),
      t('t8', 'Montaż mechaniczny', 31, 8, 'todo', ['t6'], 'MN'),
      t('t9', 'Okablowanie szafy', 31, 6, 'todo', ['t5', 't6'], 'AW'),
      t('t10', 'Uruchomienie i FAT', 39, 5, 'todo', ['t7', 't8', 't9'], 'JK'),
      t('t11', 'Dokumentacja i odbiór', 44, 3, 'todo', ['t10'], 'KL'),
    ],
    files: [
      { name: 'MP200_rama_glowna.step', size: '14.2 MB', date: '20.11.2026', rev: 'C', who: 'MN', part: 'frame' },
      { name: 'MP200_plyta_montazowa.step', size: '2.1 MB', date: '18.11.2026', rev: 'B', who: 'MN', part: 'plate' },
      { name: 'MP200_walek_napedowy.step', size: '0.8 MB', date: '17.11.2026', rev: 'A', who: 'AW', part: 'shaft' },
      { name: 'MP200_wspornik_silnika.step', size: '1.3 MB', date: '16.11.2026', rev: 'B', who: 'AW', part: 'bracket' },
      { name: 'MP200_rolka_tasmy.step', size: '0.6 MB', date: '15.11.2026', rev: 'A', who: 'AW', part: 'roller' },
      { name: 'MP200_kolo_zebate_z32.step', size: '0.9 MB', date: '12.11.2026', rev: 'A', who: 'MN', part: 'gear' },
      { name: 'MP200_zlozenie_kompletne.step', size: '58.4 MB', date: '24.11.2026', rev: 'D', who: 'JK', part: 'frame' },
    ],
    docs: ['power', 'control', 'plc'],
  },
  {
    id: 'lt40',
    code: 'LT-40',
    name: 'Linia transportowa LT-40',
    client: 'Klient: Logistyka Północ S.A.',
    model: 'conveyor',
    color: 0x3ecf8e,
    startDate: '2026-11-16',
    tasks: [
      t('a1', 'Pomiary hali i layout', 0, 4, 'done', [], 'JK'),
      t('a2', 'Projekt modułów przenośnika', 4, 9, 'doing', ['a1'], 'MN'),
      t('a3', 'Projekt bramki czujników', 4, 5, 'done', ['a1'], 'AW'),
      t('a4', 'Szafa sterownicza', 13, 7, 'todo', ['a2', 'a3'], 'PZ'),
      t('a5', 'Produkcja modułów', 13, 12, 'todo', ['a2'], 'KL'),
      t('a6', 'Montaż na hali', 25, 6, 'todo', ['a4', 'a5'], 'MN'),
      t('a7', 'Odbiór SAT', 31, 3, 'todo', ['a6'], 'JK'),
    ],
    files: [
      { name: 'LT40_modul_prosty_2m.step', size: '9.7 MB', date: '25.11.2026', rev: 'B', who: 'MN', part: 'frame' },
      { name: 'LT40_rolka_napedowa.step', size: '0.5 MB', date: '22.11.2026', rev: 'A', who: 'AW', part: 'roller' },
      { name: 'LT40_os_rolki.step', size: '0.2 MB', date: '22.11.2026', rev: 'A', who: 'AW', part: 'shaft' },
      { name: 'LT40_wspornik_czujnika.step', size: '0.4 MB', date: '21.11.2026', rev: 'A', who: 'AW', part: 'bracket' },
    ],
    docs: ['power', 'control', 'plc'],
  },
  {
    id: 'rp6',
    code: 'RP-6',
    name: 'Stanowisko paletyzacji RP-6',
    client: 'Klient: BevCo Polska',
    model: 'robot',
    color: 0xa77bff,
    startDate: '2026-10-19',
    tasks: [
      t('r1', 'Analiza wzorów paletyzacji', 0, 6, 'done', [], 'JK'),
      t('r2', 'Dobór robota i chwytaka', 6, 5, 'done', ['r1'], 'JK'),
      t('r3', 'Projekt chwytaka (CAD)', 11, 10, 'done', ['r2'], 'MN'),
      t('r4', 'Wygrodzenie i bezpieczeństwo', 11, 6, 'done', ['r2'], 'AW'),
      t('r5', 'Symulacja cyklu', 21, 6, 'doing', ['r3'], 'PZ'),
      t('r6', 'Program robota', 27, 9, 'todo', ['r5'], 'PZ'),
      t('r7', 'Integracja z PLC', 27, 6, 'todo', ['r4', 'r5'], 'KL'),
      t('r8', 'Testy i odbiór', 36, 5, 'todo', ['r6', 'r7'], 'JK'),
    ],
    files: [
      { name: 'RP6_chwytak_podcisnieniowy.step', size: '6.3 MB', date: '10.11.2026', rev: 'C', who: 'MN', part: 'bracket' },
      { name: 'RP6_plyta_adaptera.step', size: '0.7 MB', date: '08.11.2026', rev: 'B', who: 'MN', part: 'plate' },
      { name: 'RP6_przekladnia_obrotu.step', size: '1.8 MB', date: '05.11.2026', rev: 'A', who: 'AW', part: 'gear' },
      { name: 'RP6_wygrodzenie.step', size: '12.9 MB', date: '03.11.2026', rev: 'B', who: 'AW', part: 'frame' },
    ],
    docs: ['power', 'control', 'plc'],
  },
];

export const TOPICS = [
  { key: 'files', title: 'Pliki 3D', icon: 'cube', sub: (p) => `${p.files.length} plików STEP` },
  { key: 'gantt', title: 'Harmonogram', icon: 'gantt', sub: () => 'Gantt – widok z góry' },
  {
    key: 'tasks', title: 'Zadania', icon: 'tasks',
    sub: (p) => {
      const c = (s) => p.tasks.filter((x) => x.status === s).length;
      return `${c('done')} zrob. · ${c('doing')} w trakcie · ${c('todo')} czeka`;
    },
  },
  { key: 'anim', title: 'Animacja 3D', icon: 'play', sub: () => 'Model do ręki' },
  { key: 'docs', title: 'Dokumentacja', icon: 'doc', sub: () => 'Schemat elektryczny · 3 ark.' },
  { key: 'agent', title: 'Asystent AI', icon: 'agent', sub: () => 'Głos (wersja demo)' },
];

export const PEOPLE = {
  JK: { name: 'Jan K.', color: '#4aa3ff' },
  MN: { name: 'Marek N.', color: '#3ecf8e' },
  AW: { name: 'Anna W.', color: '#f5b742' },
  PZ: { name: 'Piotr Z.', color: '#ff7aa8' },
  KL: { name: 'Kasia L.', color: '#a77bff' },
};
