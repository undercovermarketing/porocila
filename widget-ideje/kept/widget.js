const M = Modifier, P = ColorProvider, { Normal, SemiBold, Bold } = FontWeight;
const K = { ground: P("#03642B", "#01421A"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#C8DDD0", "#B8CABF"), muted: P("#C0D8CA", "#9EB7A8"), accent: P("#EFDD71", "#EFDD71"), onAccent: P("#01421A", "#01421A"), track: P("#2E7E4F", "#3E6F51") };

// What the ideas are about: the person's own niche and methods.
const NICHE = "Meta oglasi (Facebook + Instagram) za podjetnice, podjetnike, mala podjetja in spletne trgovine z manjšimi budgeti. Metoda 2 €/dan (testiranje, validacija, scaling), pristop 'Tvoje objave = tvoji oglasi', boost obstoječih objav, lead magneti, več povpraševanj in prodaje brez kompliciranja. Ciljna skupina ima strah ali odpor do oglasov.";
const SEED = { topic: "Tvoje objave = tvoji oglasi", ideas: [
  { hook: "Ne rabiš 500 €. Rabiš 2 € na dan.", format: "Reel" },
  { hook: "3 objave, ki jih boostaš že danes", format: "Karusel" },
  { hook: "Zakaj tvoj boost ne prodaja", format: "Reel" },
  { hook: "Tvoja top objava je tvoj oglas", format: "Story" },
  { hook: "Test, validacija, scaling v 60 s", format: "Reel" },
  { hook: "Strah pred oglasi? En korak.", format: "Objava" },
] };

// SYSTEM
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
const label = (text, icon, m = M) => Row(m, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(6) }, icon ? Icon(icon, M.size(20), { tint: K.ink }) : null, say(text, 15, Normal, K.soft, M.weight(1)));
const tick = (done, says) => Box((done ? M.size(22).background(K.accent, CircleShape) : M.size(22).border(2, K.soft, CircleShape)).semantics({ contentDescription: says }), { contentAlignment: Alignment.Center }, done ? Icon("check", M.size(14), { tint: K.onAccent, bold: true }) : null);
const clean = (v, most) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, most) : "");

// Ask Claude for today's ideas. One call a day, more only by the refresh.
async function fresh(ctx) {
  const s = ctx.state, today = dayOf(ctx.now, ctx.timeZone);
  const prompt = "Danes je " + sayDay(today, "sl-SI", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + ".\nNiša: " + NICHE +
    "\nNe ponavljaj teh hookov: " + (s.past.join(" | ") || "nič") +
    "\nVrni SAMO JSON: {\"topic\": \"tema ali trend dneva, do 30 znakov\", \"ideas\": [6 x {\"hook\": \"udaren hook za objavo ali oglas, do 60 znakov\", \"format\": \"Reel | Karusel | Story | Objava\"}]}";
  const answer = await claude.ask(prompt, { maxTokens: 900, system: "Si strateginja za Meta oglase in vsebino. Piši v slovenščini, direktno, rahlo provokativno, samozavestno, praktično. Brez dolgih pomišljajev. Vsak hook vodi v povpraševanje ali prodajo. Odgovori samo z veljavnim JSON, brez drugega besedila." });
  let json = null;
  try { json = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)); } catch (e) { json = null; }
  const ideas = (json && Array.isArray(json.ideas) ? json.ideas : []).map(i => ({ hook: clean(i?.hook, 90), format: clean(i?.format, 12) || "Objava" })).filter(i => i.hook).slice(0, 6);
  if (ideas.length < 3) { s.tries = (s.tryDay === today ? s.tries : 0) + 1; s.tryDay = today; if (s.tries >= 2) s.day = today; return; }
  s.seq += 1;
  s.ideas = ideas.map((i, n) => ({ id: s.seq * 10 + n, ...i }));
  s.topic = clean(json.topic, 40) || "Ideje za danes";
  s.done = [];
  s.day = today;
  s.past = [...ideas.map(i => i.hook), ...s.past].slice(0, 12);
}

widget = {
  initialState: { day: -1, seq: 0, tries: 0, tryDay: -1, topic: SEED.topic, ideas: SEED.ideas.map((i, n) => ({ id: n, ...i })), done: [], past: [], log: {} },
  refreshMinutes: 60,
  async load(ctx) { if (ctx.state.day !== dayOf(ctx.now, ctx.timeZone)) await fresh(ctx); },
  actions: {
    async refresh(ctx) { await fresh(ctx); },
    film(ctx, a) {
      const s = ctx.state, on = a.value ?? !s.done.includes(a.id);
      s.done = on ? [...new Set([...s.done, a.id])] : s.done.filter(id => id !== a.id);
      const today = dayOf(ctx.now, ctx.timeZone), log = { ...s.log, [today]: s.done.length };
      s.log = Object.fromEntries(Object.entries(log).filter(([d]) => +d > today - 30));
    },
  },
  render(ctx) {
    const s = ctx.state, W = ctx.width, H = ctx.height, f = ctx.size, E = edge(ctx), small = f === "small", wide = f === "wide", large = f === "large";
    const total = s.ideas.length, n = s.ideas.filter(i => s.done.includes(i.id)).length, all = total > 0 && n === total;
    const nextIdx = s.ideas.findIndex(i => !s.done.includes(i.id)), today = dayOf(ctx.now, ctx.timeZone);
    const refresh = IconButton(M.size(20).requiredSize(32), { onClick: action("refresh") }, Icon("arrowClockwise", M.size(20), { tint: K.ink, contentDescription: "Nove ideje" }));
    const head = (m, icon) => Row(m.fillMaxWidth().heightIn({ min: 32 }), { verticalAlignment: Alignment.CenterVertically }, label("Ideje dneva", icon && W >= 200 ? "lightbulb" : null, M.weight(1)), refresh);
    const smallHead = () => Row(M.fillMaxWidth(), { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(6) }, say(n + "/" + total, 28, Bold, all ? K.accent : K.ink), W >= 160 ? say("posneto", 13, Normal, K.soft, M.weight(1)) : Spacer(M.weight(1)), refresh);
    // The tiles: 1 for each idea, filmed in the accent, the next one framed.
    const tiles = th => Row(M.fillMaxWidth().height(th), { horizontalArrangement: Arrangement.spacedBy(th >= 24 ? 6 : 4) }, s.ideas.map((idea, i) => {
      const done = s.done.includes(idea.id), r = RoundedCornerShape(Math.min(12, th / 2));
      const m = M.weight(1).fillMaxHeight().background(done ? K.accent : K.track, r);
      return Box(i === nextIdx && th >= 24 ? m.border(2, K.ink, r) : m);
    }));
    const heroBlock = (z, sub) => Column(M, say(n + "/" + total, z, Bold, all ? K.accent : K.ink), sub ? say(all ? "vse" : "posnetih", 15, Normal, K.soft, M.padding({ top: 4 })) : null);
    const topic = () => say("Tema: " + s.topic, 15, Normal, K.soft, M.padding({ top: 8 }), { maxLines: 2 });
    // A week of filmed ideas, in large from 480 high.
    const week = () => {
      const days = Array.from({ length: 7 }, (_, i) => today - 6 + i), most = Math.max(6, ...days.map(d => s.log[d] ?? 0)), bh = 36;
      return Column(M.fillMaxWidth().padding({ top: 16 }),
        say("Posneto zadnjih 7 dni", 13, Normal, K.soft, M.padding({ bottom: 6 })),
        Row(M.fillMaxWidth().height(bh), { verticalAlignment: Alignment.Bottom, horizontalArrangement: Arrangement.SpaceBetween }, days.map(d => {
          const v = s.log[d] ?? 0;
          return Box(M.size(12, Math.max(12, v / most * bh)).background(d === today || v > 0 ? K.accent : K.track, CircleShape));
        })),
        Row(M.fillMaxWidth().padding({ top: 4 }), { horizontalArrangement: Arrangement.SpaceBetween }, days.map(d => Box(M.width(12), { contentAlignment: Alignment.Center }, say(sayDay(d, "sl-SI", { weekday: "narrow" }), 13, Normal, K.muted, M.requiredWidth(20), { textAlign: TextAlign.Center })))));
    };
    // The ideas, 1 lazy list. Tap a row: filmed or not.
    const meta = !small && !(wide && H < 180);
    const list = (m, room, rw) => {
      const cols = rw >= 520 ? 2 : 1, cw = (rw - (cols - 1) * 12) / cols - 32;
      const longest = Math.max(1, ...s.ideas.map(i => i.hook.length)), lines = Math.min(6, Math.ceil(longest * 0.6 * 13 * ctx.fontScale / cw));
      const k = fits(room, lines * 17 + (meta ? 20 : 0) + 10, ctx);
      return LazyVerticalGrid(m, { columns: GridCells.Fixed(cols), horizontalArrangement: Arrangement.spacedBy(12) }, itemsIndexed(s.ideas, { key: (i, idea) => idea.id }, (i, idea) => {
        const done = s.done.includes(idea.id);
        return Row(M.fillMaxWidth().fillParentMaxHeight(1 / k).toggleable(done, action("film", { id: idea.id }), { role: Role.Checkbox }), { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(10) },
          tick(done, (done ? "Posneto, " : "Ni posneto, ") + "ideja " + (i + 1)),
          Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) },
            say(idea.hook, 13, SemiBold, K.ink, M, { maxLines: lines + 1 }),
            meta ? say(idea.format, 13, Normal, K.soft) : null));
      }));
    };
    if (wide) {
      const low = H < 160, lw = W >= 500 ? 0.3 : 0.38, rw = (W - 2 * E - 16) * (1 - lw);
      if (low) return Surface({ color: K.ground, contentColor: K.ink }, Row(M.fillMaxSize().padding({ horizontal: E, vertical: 12 }), { horizontalArrangement: Arrangement.spacedBy(12), verticalAlignment: Alignment.CenterVertically },
        Column(M.weight(lw), heroBlock(28, false), Spacer(M.height(8)), tiles(8)), list(M.weight(1 - lw).fillMaxHeight(), H - 24, rw - 44), refresh));
      return Surface({ color: K.ground, contentColor: K.ink }, Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 12 }), head(M, true), Spacer(M.height(4)),
        Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(16) },
          Column(M.weight(lw).fillMaxHeight(), heroBlock(34, true), Spacer(M.weight(1)), tiles(12)),
          list(M.weight(1 - lw).fillMaxHeight(), H - E - 48, rw))));
    }
    const th = large ? 32 : small ? 8 : 12, showTopic = large, showWeek = large && H >= 480, gap = small ? 8 : 12;
    const used = (small ? 34 : 32 + 64) + (showTopic ? 46 : 0) + 2 * gap + th + (showWeek ? 90 : 0);
    return Surface({ color: K.ground, contentColor: K.ink }, Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 8 }),
      small ? smallHead() : [head(M, true), heroBlock(34, true)], showTopic ? topic() : null, Spacer(M.height(gap)), tiles(th), showWeek ? week() : null, Spacer(M.height(gap)),
      list(M.weight(1).fillMaxWidth(), H - used - E, W - 2 * E)));
  },
};
