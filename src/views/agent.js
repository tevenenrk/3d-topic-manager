// Asystent AI – wersja demonstracyjna.
// Teraz: rozpoznawanie mowy przeglądarki (jeśli dostępne) + proste reguły zamiast modelu AI.
// Docelowo: mikrofon -> STT -> model AI z narzędziami (odczyt plików, zmiana harmonogramu, nawigacja w VR) -> TTS.
import { View } from './base.js';
import { Panel, card, text, theme, wrapText, icon, FONT } from '../core/panel.js';
import { projectEnd, dayToDate, fmtDateLong, criticalSet } from '../core/schedule.js';
import { budgetSum, fmtPLN } from '../data/demo.js';

const CHIPS = ['Kiedy koniec projektu?', 'Co jest w trakcie?', 'Co jest krytyczne?', 'Jaki jest budżet?', 'Pokaż harmonogram', 'Otwórz schemat'];

export class AgentView extends View {
  constructor(app) {
    super(app);
    this.history = new Map();
  }

  build(p) {
    if (!this.history.has(p.id)) {
      this.history.set(p.id, [
        { who: 'ai', text: `Cześć! Jestem asystentem projektu ${p.code}. Zapytaj głosem albo wybierz pytanie poniżej.` },
      ]);
    }
    this.msgs = this.history.get(p.id);
    this.listening = false;

    this.chat = new Panel(1.1, 0.7, { ppm: 1100 });
    this.chat.position.set(0, 1.45, -1.3);
    this.root.add(this.chat);

    this.mic = new Panel(0.16, 0.16, { ppm: 1200 });
    this.mic.position.set(-0.47, 0.98, -1.15);
    this.mic.rotation.x = -0.4;
    this.root.add(this.mic);
    this.interactive(this.mic, {
      onHover: (h) => {
        this.micHover = h;
        this.drawMic();
      },
      onClick: () => this.listen(),
    });

    CHIPS.forEach((c, i) => {
      const b = this.button({ label: c, w: 0.36, h: 0.06, onClick: () => this.ask(c) });
      const col = i % 2, row = Math.floor(i / 2);
      b.position.set(-0.17 + col * 0.38, 1.04 - row * 0.068, -1.15 + row * 0.03);
      b.rotation.x = -0.4;
      this.root.add(b);
    });
    this.drawChat();
    this.drawMic();
  }

  drawMic() {
    this.mic.draw((ctx, W, H) => {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, W / 2 - 6, 0, Math.PI * 2);
      ctx.fillStyle = this.listening ? theme.red : this.micHover ? theme.accent : theme.card;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = theme.strokeHi;
      ctx.stroke();
      icon(ctx, 'mic', W / 2, H / 2, W * 0.42, this.listening || this.micHover ? '#0b1220' : theme.text);
    });
  }

  drawChat() {
    this.chat.draw((ctx, W, H) => {
      card(ctx, 4, 4, W - 8, H - 8, { r: 34 });
      icon(ctx, 'agent', 56, 52, 46, theme.accent);
      text(ctx, 'Asystent projektu', 96, 52, { size: 36, weight: 700 });
      text(ctx, this.listening ? '● Słucham…' : 'demo · reguły zamiast modelu AI', W - 36, 52, { size: 24, color: this.listening ? theme.red : theme.muted, align: 'right' });
      // wiadomości od dołu
      let y = H - 30;
      const maxW = W * 0.72;
      for (let i = this.msgs.length - 1; i >= 0 && y > 110; i--) {
        const m = this.msgs[i];
        ctx.font = `400 30px ${FONT}`;
        const lines = measureLines(ctx, m.text, maxW - 40);
        const h = lines * 40 + 26;
        y -= h;
        if (y < 100) break;
        const isUser = m.who === 'user';
        const bw = Math.min(maxW, Math.max(...wrapWidths(ctx, m.text, maxW - 40)) + 44);
        const x = isUser ? W - 30 - bw : 30;
        card(ctx, x, y, bw, h - 10, { r: 22, fill: isUser ? 'rgba(74,163,255,0.22)' : theme.card, stroke: null });
        wrapText(ctx, m.text, x + 22, y + 12, maxW - 40, 40, { size: 30, color: theme.text });
        y -= 8;
      }
    });
  }

  push(who, t) {
    this.msgs.push({ who, text: t });
    if (this.msgs.length > 30) this.msgs.shift();
    if (this.isOpen) this.drawChat();
  }

  ask(q) {
    this.push('user', q);
    const { say, action } = this.answer(q);
    setTimeout(() => {
      this.push('ai', say);
      speak(say);
      if (action) setTimeout(action, 1200);
    }, 450);
  }

  answer(q) {
    const s = q.toLowerCase();
    const p = this.project;
    const app = this.app;
    if (/kiedy|koniec|zakończ|termin/.test(s)) {
      const end = dayToDate(p.startDate, projectEnd(p.tasks));
      return { say: `Według aktualnego harmonogramu projekt kończy się ${fmtDateLong(end)}.` };
    }
    if (/trakcie|robimy|teraz/.test(s)) {
      const l = p.tasks.filter((t) => t.status === 'doing').map((t) => t.name);
      return { say: l.length ? `W trakcie: ${l.join(', ')}.` : 'Nic nie jest teraz w trakcie.' };
    }
    if (/krytycz|ryzyk|opóźni/.test(s)) {
      const c = criticalSet(p.tasks);
      const l = p.tasks.filter((t) => c.has(t.id) && t.status !== 'done').map((t) => t.name);
      return { say: `Na ścieżce krytycznej (bez zapasu) są: ${l.join(', ')}. Każde opóźnienie przesunie koniec projektu.` };
    }
    if (/budżet|budzet|koszt|pieniądz|wydal/.test(s)) {
      const sum = budgetSum(p);
      const lim = p.budget.limit;
      return { say: `Suma pozycji to ${fmtPLN(sum)} przy limicie ${fmtPLN(lim)}. ${sum <= lim ? `Zostaje ${fmtPLN(lim - sum)}.` : `Przekroczenie o ${fmtPLN(sum - lim)}!`}`, action: /pokaż|otwórz/.test(s) ? () => app.openTopic('budget') : null };
    }
    if (/gant|harmonogram/.test(s)) return { say: 'Otwieram harmonogram.', action: () => app.openTopic('gantt') };
    if (/schemat|elektry|dokument/.test(s)) return { say: 'Otwieram schemat elektryczny.', action: () => app.openTopic('docs') };
    if (/plik|step|cad/.test(s)) return { say: 'Pokazuję pliki 3D projektu.', action: () => app.openTopic('files') };
    if (/animac|ruch|model|maszyn/.test(s)) return { say: 'Uruchamiam animację maszyny.', action: () => app.openTopic('anim') };
    if (/zadani|lista|kanban/.test(s)) return { say: 'Otwieram listę zadań.', action: () => app.openTopic('tasks') };
    return { say: 'W wersji demo rozumiem tylko kilka poleceń. Docelowo to pytanie trafi do modelu AI, który ma dostęp do plików projektu.' };
  }

  listen() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      this.push('ai', 'Ta przeglądarka nie udostępnia rozpoznawania mowy. Użyj przycisków z pytaniami – docelowo mowę obsłuży serwer (np. Whisper).');
      return;
    }
    if (this.listening) return;
    try {
      const r = new SR();
      r.lang = 'pl-PL';
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = (e) => this.ask(e.results[0][0].transcript);
      r.onerror = (e) => this.push('ai', `Błąd rozpoznawania mowy: ${e.error}`);
      r.onend = () => {
        this.listening = false;
        this.drawMic();
        this.drawChat();
      };
      r.start();
      this.listening = true;
      this.drawMic();
      this.drawChat();
    } catch (err) {
      this.push('ai', 'Nie udało się uruchomić mikrofonu: ' + err.message);
    }
  }
}

function speak(t) {
  try {
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'pl-PL';
    window.speechSynthesis?.speak(u);
  } catch { /* brak TTS */ }
}

function wrapWidths(ctx, str, maxWidth) {
  const words = str.split(' ');
  const out = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      out.push(ctx.measureText(line).width);
      line = w;
    } else line = test;
  }
  if (line) out.push(ctx.measureText(line).width);
  return out;
}
function measureLines(ctx, str, maxWidth) {
  return wrapWidths(ctx, str, maxWidth).length;
}
