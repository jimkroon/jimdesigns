export type RevenueRow = {id: string; type: 'campaign' | 'flow'; name: string; cents: number; orders: number};
export type RevenueSelection = {campaigns: boolean; flows: boolean; welcome: boolean; welcomeIds: string[]; excluded: string[]};
export type RevenueMetadata = {accountId: string; timezone: string; currency: string; metricId: string; welcomeIds: string[]; welcomeConfigured: boolean; flows: {id: string; name: string}[]};
type DateRange = {start: string; end: string};
export type RevenueMonth = DateRange & {rows: RevenueRow[]};
export type RevenueReport = DateRange & {fetchedAt: string; metadata: RevenueMetadata; rows: RevenueRow[]; months?: RevenueMonth[]};
export type RevenueResult = {groupings: Record<string, string>; statistics: {conversion_value: number; conversions: number}};
export function validRevenueDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function nextRevenueDate(value: string, amount = 1) {
  const date = new Date(value + 'T12:00:00Z'); date.setUTCDate(date.getUTCDate() + amount); return date.toISOString().slice(0, 10);
}
export function validateRevenueRange(start: string, end: string) {
  if (!validRevenueDate(start) || !validRevenueDate(end) || start > end) throw new Error('Kies een geldige begin- en einddatum.');
  if ((Date.parse(end) - Date.parse(start)) / 86400000 > 3660) throw new Error('Kies maximaal tien jaar tegelijk.');
}
export function completedRevenueMonths(start: string, end: string, timezone: string, asOf: string): DateRange[] {
  validateRevenueRange(start, end);
  const today = new Intl.DateTimeFormat('en-CA', {timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(asOf));
  if (!start.endsWith('-01') || end >= today || !nextRevenueDate(end).endsWith('-01')) return [];
  const months: DateRange[] = [];
  for (let cursor = start; cursor <= end;) {
    const next = nextRevenueDate(cursor, 31).slice(0, 7) + '-01';
    months.push({start: cursor, end: nextRevenueDate(next, -1)});
    cursor = next;
  }
  return months;
}
function localInstant(date: string, time: string, timezone: string) {
  const target = Date.parse(`${date}T${time}Z`); let guess = target;
  const formatter = new Intl.DateTimeFormat('en-CA', {timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'});
  for (let i = 0; i < 4; i++) {
    const p = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(part => [part.type, part.value]));
    const delta = target - Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`); guess += delta; if (!delta) break;
  }
  return new Date(guess).toISOString();
}
export function revenueTimeframes(start: string, end: string, timezone: string) {
  validateRevenueRange(start, end); const chunks: {start: string; end: string}[] = [];
  for (let cursor = start; cursor <= end;) {
    const last = nextRevenueDate(cursor, 363) < end ? nextRevenueDate(cursor, 363) : end;
    chunks.push({start: localInstant(cursor, '00:00:00', timezone), end: localInstant(last, '23:59:59', timezone)}); cursor = nextRevenueDate(last);
  }
  return chunks;
}
export function aggregateRevenue(results: RevenueResult[], type: RevenueRow['type'], names: Record<string, string> = {}): RevenueRow[] {
  const rows = new Map<string, RevenueRow>(); const seen = new Set<string>();
  for (const result of results) {
    const g = result.groupings, s = result.statistics;
    if (!g || g.send_channel !== 'email' || !g[`${type}_id`] || !g[`${type}_message_id`]) throw new Error('Klaviyo gaf onvolledige berichtgegevens terug.');
    const id = g[`${type}_id`], message = `${id}:${g[`${type}_message_id`]}`;
    if (seen.has(message)) throw new Error('Een bericht staat dubbel in het rapport. Het totaal is niet berekend.'); seen.add(message);
    if (!s || !Number.isFinite(s.conversion_value) || !Number.isInteger(s.conversions) || s.conversions < 0) throw new Error('Klaviyo gaf onvolledige omzet terug. Probeer opnieuw.');
    const row = rows.get(id) || {id, type, name: names[id] || g.flow_name || g.campaign_message_name || id, cents: 0, orders: 0};
    row.cents += Math.round(s.conversion_value * 100); row.orders += s.conversions; rows.set(id, row);
  }
  return [...rows.values()];
}
export function mergeRevenue(groups: RevenueRow[][]) {
  const rows = new Map<string, RevenueRow>();
  for (const row of groups.flat()) { const key = `${row.type}:${row.id}`; const previous = rows.get(key); rows.set(key, previous ? {...previous, cents: previous.cents + row.cents, orders: previous.orders + row.orders} : {...row}); }
  return [...rows.values()];
}
export function selectRevenue(rows: RevenueRow[], selection: RevenueSelection) {
  return rows.filter(row => !selection.excluded.includes(`${row.type}:${row.id}`) && (row.type === 'campaign' ? selection.campaigns : selection.flows && (selection.welcome || !selection.welcomeIds.includes(row.id))));
}
export function revenueTotal(rows: RevenueRow[]) { return rows.reduce((sum, r) => ({cents: sum.cents + r.cents, orders: sum.orders + r.orders}), {cents: 0, orders: 0}); }
export type CutScope = 'selection' | 'campaign' | 'flow' | 'custom';
export type RevenueCut = {basisPoints: number; baseCents: number; cents: number; rows: RevenueRow[]; scope: CutScope};
export function percentageBasisPoints(percentage: string) {
  const match = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(percentage.trim());
  if (!match) throw new Error('Vul een percentage van 0 tot 100 in, met maximaal twee decimalen.');
  const basisPoints = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  if (basisPoints > 10000) throw new Error('Je percentage moet tussen 0 en 100 liggen.');
  return basisPoints;
}
export function calculateRevenueCut(rows: RevenueRow[], percentage: string, scope: CutScope = 'selection', ids: string[] = []): RevenueCut {
  const basisPoints = percentageBasisPoints(percentage);
  const included = rows.filter(row => scope === 'selection' || (scope === 'custom' ? ids.includes(`${row.type}:${row.id}`) : row.type === scope));
  const baseCents = revenueTotal(included).cents, product = baseCents * basisPoints;
  if (!Number.isSafeInteger(baseCents) || !Number.isSafeInteger(product)) throw new Error('Dit bedrag is te groot om je cut nauwkeurig te berekenen.');
  // Round once on the selected total, to whole cents, including negative adjustments.
  const cents = Math.sign(product) * Math.floor((Math.abs(product) + 5000) / 10000);
  return {basisPoints, baseCents, cents: cents || 0, rows: included, scope};
}
export function revenueInvoiceAmount(cutCents: number, minimumCents = 25000) {
  if (!Number.isSafeInteger(cutCents) || !Number.isSafeInteger(minimumCents) || minimumCents < 0) throw new Error('Het notabedrag is ongeldig.');
  const amountCents = Math.max(cutCents, minimumCents);
  if (amountCents < 1 || amountCents > 99999999) throw new Error('Het notabedrag moet tussen €0,01 en €999.999,99 liggen.');
  return {amountCents, minimumApplied: cutCents < minimumCents};
}
type InvoiceMonth = DateRange & {amountCents: number; cutCents: number; baseCents: number; minimumApplied: boolean};
export type RevenueInvoiceDraft = InvoiceMonth & {basisPoints: number; description: string; months: InvoiceMonth[]};
export function prepareRevenueInvoice(report: RevenueReport, cut: RevenueCut, selection: RevenueSelection): RevenueInvoiceDraft {
  if (report.metadata.currency !== 'EUR') throw new Error('Je notafunctie ondersteunt alleen bedragen in euro’s.');
  const periods = completedRevenueMonths(report.start, report.end, report.metadata.timezone, report.fetchedAt);
  if (!periods.length) throw new Error('Kies voor een nota één of meer volledige, afgelopen kalendermaanden. Voor een deel van een maand kun je de omzet bekijken en exporteren.');
  const unfiltered = cut.scope === 'selection' && selection.campaigns && selection.flows && selection.welcome && !selection.excluded.length;
  if (!cut.rows.length && (report.rows.length || !unfiltered)) throw new Error('Er valt niets binnen je selectie. Controleer welke omzet meetelt en waarover je de cut berekent.');
  const source = report.months || (periods.length === 1 ? [report] : []);
  if (source.length !== periods.length) throw new Error('Haal de omzet per maand op om de minimumvergoeding te berekenen.');
  // Match by type and ID, even when the same flow occurs in several months.
  const eligible = new Set(cut.rows.map(row => `${row.type}:${row.id}`));
  const months = periods.map(({start, end}, index) => {
    const month = source[index];
    if (month.start !== start || month.end !== end) throw new Error('De maandrapporten sluiten niet aan. Haal het rapport opnieuw op.');
    const rows = month.rows.filter(row => eligible.has(`${row.type}:${row.id}`));
    if (!rows.length && (month.rows.length || !unfiltered)) throw new Error('In minstens één maand valt niets binnen je selectie. Controleer je filters of kies een kortere periode.');
    const monthly = calculateRevenueCut(rows, String(cut.basisPoints / 100));
    return {start, end, baseCents: monthly.baseCents, cutCents: monthly.cents, ...revenueInvoiceAmount(monthly.cents)};
  });
  if (months.reduce((sum, month) => sum + month.baseCents, 0) !== cut.baseCents) throw new Error('De maandbedragen komen niet overeen met de selectie. Haal het rapport opnieuw op.');
  const amountCents = months.reduce((sum, month) => sum + month.amountCents, 0);
  if (amountCents > 99999999) throw new Error('Het totale notabedrag is hoger dan €999.999,99. Kies een kortere periode.');
  const minimumApplied = months.some(month => month.minimumApplied);
  const date = (value: string) => value.split('-').reverse().join('-');
  const percent = (cut.basisPoints / 100).toLocaleString('nl-NL');
  const description = `E-mailmarketing ${date(report.start)} t/m ${date(report.end)} (${percent}%)${minimumApplied ? ' - minimumvergoeding €250,00 per maand' : ''}`;
  return {months, amountCents, minimumApplied, cutCents: cut.cents, baseCents: cut.baseCents, basisPoints: cut.basisPoints, start: report.start, end: report.end, description};
}
export function revenueCsv(report: RevenueReport, rows: RevenueRow[], cut?: RevenueCut, draft?: RevenueInvoiceDraft) {
  const cell = (value: unknown) => '"' + String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""') + '"';
  const amount = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
  const sum = revenueTotal(rows);
  return '\uFEFF' + [
    ['Bron', 'Klaviyo Reporting API'], ['Van', report.start], ['Tot en met', report.end], ['Datumbasis', 'Verzenddatum'], ['Tijdzone', report.metadata.timezone], ['Valuta', report.metadata.currency], ['Opgehaald', report.fetchedAt], [],
    ['Naam', 'Type', 'ID', 'Omzet', 'Bestellingen'], ...rows.map(r => [r.name, r.type === 'flow' ? 'Flow' : 'Campagne', r.id, (r.cents / 100).toFixed(2).replace('.', ','), r.orders]), ['Totaal', '', '', (sum.cents / 100).toFixed(2).replace('.', ','), sum.orders],
    ...(cut ? [[], ['Jouw cut (%)', (cut.basisPoints / 100).toFixed(2).replace('.', ',')], ['Cut berekend over', (cut.baseCents / 100).toFixed(2).replace('.', ',')], ['Onderdelen voor cut', cut.rows.map(row => `${row.type}:${row.id}`).join(', ')], ['Jouw cut', (cut.cents / 100).toFixed(2).replace('.', ',')]] : []),
    ...(draft ? [[], ['Maand', 'Grondslag', 'Cut', 'Minimum toegepast', 'Notabedrag'],
      ...draft.months.map(month => [month.start.slice(0, 7), amount(month.baseCents), amount(month.cutCents), month.minimumApplied ? 'Ja' : 'Nee', amount(month.amountCents)]),
      ['Notatotaal', '', '', '', amount(draft.amountCents)]] : []),
  ].map(row => row.map(cell).join(';')).join('\r\n');
}
