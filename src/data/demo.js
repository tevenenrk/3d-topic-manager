// Dane demonstracyjne. W wersji docelowej: odczyt z folderu projektu / API (np. project.json + pliki na dysku/NAS).
import { compact, dateToDay } from '../core/schedule.js';

export const GROUPS = {
  pack: { name: 'Maszyny pakujące', color: 0x4aa3ff },
  logi: { name: 'Transport i logistyka', color: 0x3ecf8e },
  robot: { name: 'Robotyzacja', color: 0xa77bff },
  assy: { name: 'Linie montażowe', color: 0xf5b742 },
  serv: { name: 'Modernizacje i serwis', color: 0xff7a59 },
};

export const PEOPLE = {
  JK: { name: 'Jan K.', role: 'Kierownik projektu', color: '#4aa3ff' },
  MN: { name: 'Marek N.', role: 'Konstruktor', color: '#3ecf8e' },
  AW: { name: 'Anna W.', role: 'Konstruktor', color: '#f5b742' },
  PZ: { name: 'Piotr Z.', role: 'Automatyk', color: '#ff7aa8' },
  KL: { name: 'Kasia L.', role: 'Zakupy', color: '#a77bff' },
  TB: { name: 'Tomek B.', role: 'Monter', color: '#5ad1e6' },
};

const REF_DATE = new Date(2026, 11, 1); // punkt odniesienia dla statusów generowanych zadań

const t = (id, name, start, duration, status, deps = [], who = 'JK') => ({
  id, name, start, duration, status, deps, people: Array.isArray(who) ? who : [who], priority: 'normal', progress: status === 'done' ? 100 : status === 'doing' ? 50 : 0,
});

/** Generuje harmonogram z szablonu [nazwa, czas, [indeksy poprzedników], osoba] i ustawia statusy względem dzisiaj. */
function genTasks(prefix, startDate, tpl) {
  const tasks = tpl.map(([name, dur, deps, who], i) => t(`${prefix}${i + 1}`, name, 0, dur, 'todo', deps.map((d) => `${prefix}${d + 1}`), who));
  compact(tasks);
  const today = dateToDay(startDate, REF_DATE);
  for (const x of tasks) {
    x.status = x.start + x.duration <= today ? 'done' : x.start <= today ? 'doing' : 'todo';
    x.progress = x.status === 'done' ? 100 : x.status === 'doing' ? Math.round(((today - x.start) / x.duration) * 100 / 25) * 25 : 0;
  }
  return tasks;
}

const STD = (a = {}) => [
  [a.t0 ?? 'Wymagania i oferta', 4, [], 'JK'],
  [a.t1 ?? 'Koncepcja 3D', 6, [0], 'MN'],
  [a.t2 ?? 'Projekt mechaniczny', 10, [1], 'AW'],
  [a.t3 ?? 'Projekt elektryczny', 8, [1], 'PZ'],
  ['Zamówienia komponentów', 10, [2, 3], 'KL'],
  [a.t5 ?? 'Produkcja części', 9, [4], 'TB'],
  ['Montaż mechaniczny', 7, [5], 'TB'],
  [a.t7 ?? 'Program PLC + HMI', 8, [3], 'PZ'],
  ['Uruchomienie i FAT', 5, [6, 7], 'JK'],
  ['Odbiór i szkolenie', 3, [8], 'JK'],
];

const BUDGET_TPL = [
  ['Mechanika', 'Konstrukcja spawana i profile', 1, 42000],
  ['Mechanika', 'Obróbka CNC części', 1, 28500],
  ['Napędy', 'Motoreduktory', 3, 4200],
  ['Napędy', 'Serwonapęd z silnikiem', 2, 9800],
  ['Pneumatyka', 'Siłowniki, zawory, przygotowanie powietrza', 1, 12400],
  ['Elektryka', 'Szafa sterownicza z aparaturą', 1, 36000],
  ['Automatyka', 'Sterownik PLC + panel HMI', 1, 18500],
  ['Automatyka', 'Czujniki i kurtyny bezpieczeństwa', 1, 14200],
  ['Robocizna', 'Projekt (godz.)', 320, 160],
  ['Robocizna', 'Montaż i uruchomienie (godz.)', 240, 140],
  ['Inne', 'Transport i delegacje', 1, 8500],
];

function genBudget(factor = 1, extra = []) {
  const items = [...extra, ...BUDGET_TPL].map(([cat, name, qty, price], i) => ({
    id: 'b' + i, cat, name, qty, price: qty > 50 ? price : Math.round((price * factor) / 100) * 100,
  }));
  const sum = items.reduce((s, x) => s + x.qty * x.price, 0);
  return { limit: Math.round((sum * 1.1) / 10000) * 10000, items };
}

const files = (pre, list) => list.map(([n, part, size, date, rev = 'A', who = 'MN']) => ({ name: `${pre}_${n}.step`, size, date, rev, who, part }));

export const projects = [
  {
    id: 'mp200', num: 'P-2611', code: 'MP-200', group: 'pack',
    name: 'Maszyna pakująca MP-200', client: 'FoodPack Sp. z o.o.', model: 'packer', startDate: '2026-11-02',
    desc: 'Automatyczne pakowanie kartonów z podajnikiem lejowym i dociskiem pneumatycznym. Wydajność 20 opak./min.',
    tasks: [
      t('t1', 'Wymagania i koncepcja', 0, 5, 'done', [], 'JK'),
      t('t2', 'Projekt ramy (CAD)', 5, 8, 'done', ['t1'], 'MN'),
      t('t3', 'Projekt podajnika', 5, 10, 'done', ['t1'], ['AW', 'MN']),
      t('t4', 'Dobór napędów i pneumatyki', 15, 4, 'done', ['t2', 't3'], 'JK'),
      t('t5', 'Schemat elektryczny', 19, 8, 'doing', ['t4'], 'PZ'),
      t('t6', 'Zamówienia komponentów', 19, 12, 'doing', ['t4'], 'KL'),
      t('t7', 'Program PLC + HMI', 27, 10, 'todo', ['t5'], 'PZ'),
      t('t8', 'Montaż mechaniczny', 31, 8, 'todo', ['t6'], ['MN', 'TB']),
      t('t9', 'Okablowanie szafy', 31, 6, 'todo', ['t5', 't6'], 'AW'),
      t('t10', 'Uruchomienie i FAT', 39, 5, 'todo', ['t7', 't8', 't9'], 'JK'),
      t('t11', 'Dokumentacja i odbiór', 44, 3, 'todo', ['t10'], 'KL'),
    ],
    files: files('MP200', [
      ['rama_glowna', 'frame', '14.2 MB', '20.11.2026', 'C'], ['plyta_montazowa', 'plate', '2.1 MB', '18.11.2026', 'B'],
      ['walek_napedowy', 'shaft', '0.8 MB', '17.11.2026', 'A', 'AW'], ['wspornik_silnika', 'bracket', '1.3 MB', '16.11.2026', 'B', 'AW'],
      ['rolka_tasmy', 'roller', '0.6 MB', '15.11.2026', 'A', 'AW'], ['kolo_zebate_z32', 'gear', '0.9 MB', '12.11.2026'],
      ['zlozenie_kompletne', 'frame', '58.4 MB', '24.11.2026', 'D', 'JK'],
    ]),
    budget: genBudget(1),
  },
  {
    id: 'lt40', num: 'P-2612', code: 'LT-40', group: 'logi',
    name: 'Linia transportowa LT-40', client: 'Logistyka Północ S.A.', model: 'conveyor', startDate: '2026-11-16',
    desc: 'Przenośnik rolkowy 40 m z bramką czujników do kontroli wymiarów paczek.',
    tasks: [
      t('a1', 'Pomiary hali i layout', 0, 4, 'done', [], 'JK'),
      t('a2', 'Projekt modułów przenośnika', 4, 9, 'doing', ['a1'], 'MN'),
      t('a3', 'Projekt bramki czujników', 4, 5, 'done', ['a1'], 'AW'),
      t('a4', 'Szafa sterownicza', 13, 7, 'todo', ['a2', 'a3'], 'PZ'),
      t('a5', 'Produkcja modułów', 13, 12, 'todo', ['a2'], ['KL', 'TB']),
      t('a6', 'Montaż na hali', 25, 6, 'todo', ['a4', 'a5'], 'TB'),
      t('a7', 'Odbiór SAT', 31, 3, 'todo', ['a6'], 'JK'),
    ],
    files: files('LT40', [
      ['modul_prosty_2m', 'frame', '9.7 MB', '25.11.2026', 'B'], ['rolka_napedowa', 'roller', '0.5 MB', '22.11.2026', 'A', 'AW'],
      ['os_rolki', 'shaft', '0.2 MB', '22.11.2026', 'A', 'AW'], ['wspornik_czujnika', 'bracket', '0.4 MB', '21.11.2026', 'A', 'AW'],
    ]),
    budget: genBudget(1.4),
  },
  {
    id: 'rp6', num: 'P-2609', code: 'RP-6', group: 'robot',
    name: 'Stanowisko paletyzacji RP-6', client: 'BevCo Polska', model: 'robot', startDate: '2026-10-19',
    desc: 'Robot 6-osiowy z chwytakiem podciśnieniowym, 2 palety, wygrodzenie z kurtynami.',
    tasks: [
      t('r1', 'Analiza wzorów paletyzacji', 0, 6, 'done', [], 'JK'),
      t('r2', 'Dobór robota i chwytaka', 6, 5, 'done', ['r1'], 'JK'),
      t('r3', 'Projekt chwytaka (CAD)', 11, 10, 'done', ['r2'], 'MN'),
      t('r4', 'Wygrodzenie i bezpieczeństwo', 11, 6, 'done', ['r2'], 'AW'),
      t('r5', 'Symulacja cyklu', 21, 6, 'doing', ['r3'], 'PZ'),
      t('r6', 'Program robota', 27, 9, 'todo', ['r5'], 'PZ'),
      t('r7', 'Integracja z PLC', 27, 6, 'todo', ['r4', 'r5'], 'KL'),
      t('r8', 'Testy i odbiór', 36, 5, 'todo', ['r6', 'r7'], ['JK', 'TB']),
    ],
    files: files('RP6', [
      ['chwytak_podcisnieniowy', 'bracket', '6.3 MB', '10.11.2026', 'C'], ['plyta_adaptera', 'plate', '0.7 MB', '08.11.2026', 'B'],
      ['przekladnia_obrotu', 'gear', '1.8 MB', '05.11.2026', 'A', 'AW'], ['wygrodzenie', 'frame', '12.9 MB', '03.11.2026', 'B', 'AW'],
    ]),
    budget: genBudget(0.8, [['Robotyka', 'Robot przemysłowy 6-osiowy', 1, 185000], ['Robotyka', 'Chwytak podciśnieniowy', 1, 24000]]),
  },
  {
    id: 'op12', num: 'P-2614', code: 'OP-12', group: 'pack',
    name: 'Owijarka palet OP-12', client: 'Mleczarnia Dolina', model: 'packer', startDate: '2026-11-09',
    desc: 'Owijarka z ramieniem obrotowym i automatycznym cięciem folii, do 60 palet/h.',
    tasks: genTasks('o', '2026-11-09', STD({ t2: 'Projekt ramienia obrotowego', t5: 'Produkcja ramienia' })),
    files: files('OP12', [['ramie_obrotowe', 'frame', '7.4 MB', '27.11.2026', 'B'], ['kolo_zebate_wiencowe', 'gear', '1.2 MB', '23.11.2026'], ['wspornik_folii', 'bracket', '0.6 MB', '20.11.2026', 'A', 'AW']]),
    budget: genBudget(0.9),
  },
  {
    id: 'sp3', num: 'P-2615', code: 'SP-3', group: 'logi',
    name: 'Sorter paczek SP-3', client: 'Kurier24', model: 'conveyor', startDate: '2026-11-23',
    desc: 'Sorter ze zwrotnicami pneumatycznymi na 6 kierunków, odczyt kodów 1D/2D.',
    tasks: genTasks('s', '2026-11-23', STD({ t1: 'Koncepcja zwrotnic', t7: 'Integracja czytników kodów' })),
    files: files('SP3', [['zwrotnica', 'bracket', '2.9 MB', '30.11.2026'], ['modul_sortera', 'frame', '11.8 MB', '29.11.2026', 'A'], ['rolka_skretna', 'roller', '0.4 MB', '28.11.2026', 'A', 'AW']]),
    budget: genBudget(1.2),
  },
  {
    id: 'cs2', num: 'P-2617', code: 'CS-2', group: 'robot',
    name: 'Cela spawalnicza CS-2', client: 'MetalTech', model: 'robot', startDate: '2026-11-30',
    desc: 'Zrobotyzowane spawanie MIG/MAG ram, obrotnik dwustanowiskowy.',
    tasks: genTasks('c', '2026-11-30', STD({ t2: 'Projekt przyrządów spawalniczych', t7: 'Programy spawania' })),
    files: files('CS2', [['przyrzad_spawalniczy', 'frame', '8.1 MB', '01.12.2026'], ['plyta_obrotnika', 'plate', '1.1 MB', '01.12.2026']]),
    budget: genBudget(1.1, [['Robotyka', 'Robot spawalniczy z osprzętem', 1, 240000]]),
  },
  {
    id: 'lm5', num: 'P-2619', code: 'LM-5', group: 'assy',
    name: 'Linia montażu siłowników LM-5', client: 'HydroParts', model: 'conveyor', startDate: '2026-10-26',
    desc: '5 stanowisk montażowych z paletami transportowymi i kontrolą szczelności.',
    tasks: genTasks('l', '2026-10-26', STD({ t2: 'Projekt stanowisk', t5: 'Produkcja palet transportowych' })),
    files: files('LM5', [['stanowisko_1', 'frame', '6.6 MB', '14.11.2026', 'C'], ['paleta_transportowa', 'plate', '0.9 MB', '10.11.2026', 'B'], ['tuleja_prowadzaca', 'shaft', '0.3 MB', '09.11.2026', 'A', 'AW']]),
    budget: genBudget(1.6),
  },
  {
    id: 'ph400', num: 'P-2620', code: 'PH-400', group: 'serv',
    name: 'Modernizacja prasy PH-400', client: 'AutoKomponent', model: 'packer', startDate: '2026-11-18',
    desc: 'Wymiana sterowania i układu bezpieczeństwa prasy hydraulicznej 400 t.',
    tasks: genTasks('h', '2026-11-18', [
      ['Audyt stanu prasy', 3, [], 'JK'], ['Ocena ryzyka (PN-EN ISO 12100)', 4, [0], 'JK'],
      ['Projekt nowej szafy', 7, [1], 'PZ'], ['Zamówienia', 8, [2], 'KL'], ['Demontaż starego sterowania', 3, [3], 'TB'],
      ['Montaż i okablowanie', 6, [4], 'TB'], ['Program i parametryzacja', 5, [2], 'PZ'], ['Walidacja bezpieczeństwa', 3, [5, 6], 'JK'],
    ]),
    files: files('PH400', [['oslona_przednia', 'plate', '1.9 MB', '26.11.2026', 'B'], ['wspornik_kurtyny', 'bracket', '0.3 MB', '25.11.2026']]),
    budget: genBudget(0.5),
  },
];

projects.forEach((p) => {
  p.color = GROUPS[p.group].color;
  p.docs = ['power', 'control', 'plc'];
});

export const TOPICS = [
  { key: 'files', title: 'Pliki 3D', icon: 'cube', sub: (p) => `${p.files.length} plików STEP` },
  { key: 'gantt', title: 'Harmonogram', icon: 'gantt', sub: () => 'Gantt – tablica 3D' },
  {
    key: 'tasks', title: 'Zadania', icon: 'tasks',
    sub: (p) => {
      const c = (s) => p.tasks.filter((x) => x.status === s).length;
      return `${c('done')} zrob. · ${c('doing')} w trakcie · ${c('todo')} czeka`;
    },
  },
  { key: 'budget', title: 'Budżet', icon: 'budget', sub: (p) => `${fmtPLN(budgetSum(p))} z ${fmtPLN(p.budget.limit)}` },
  { key: 'anim', title: 'Animacja 3D', icon: 'play', sub: () => 'Model do ręki' },
  { key: 'docs', title: 'Dokumentacja', icon: 'doc', sub: () => 'Schemat elektryczny · 3 ark.' },
  { key: 'agent', title: 'Asystent AI', icon: 'agent', sub: () => 'Głos (wersja demo)' },
];

export const budgetSum = (p) => p.budget.items.reduce((s, x) => s + x.qty * x.price, 0);

export function fmtPLN(n, unit = ' zł') {
  const s = Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (n < 0 ? '−' : '') + s.replace('-', '') + unit;
}
