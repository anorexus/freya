/** Statement text → rows. A page is a list of lines; a line is its cells left to right with x positions. */
export type Cell = { x: number; s: string };
export type Line = { y: number; c: Array<Cell> };
export type Pages = Array<Array<Line>>;

export type Bank = "GoPay" | "BCA" | "BSI" | "Jago" | "Jenius" | "Jenius card";

export type Entry = {
  date: string; // YYYY-MM-DD HH:mm
  amount: number; // signed
  name: string;
  notes: string;
  wallet: string; // wallet hint, matched to the ledger's asset_id later
  split?: boolean; // GoPay: paid with coins and a card, so the card was charged less than amount
};

export type Statement = { bank: Bank; entries: Array<Entry>; problems: Array<string> };

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", mei: "05", jun: "06", jul: "07", aug: "08", agu: "08", sep: "09", oct: "10", okt: "10", nov: "11", dec: "12", des: "12" };
const WORD_DATE = /^(\d{2}) ([A-Za-z]{3}) (\d{4})$/;

function wordDate(raw: string): string | null {
  const m = WORD_DATE.exec(raw);
  const month = m && MONTHS[m[2].toLowerCase()];
  return m && month ? `${m[3]}-${month}-${m[1]}` : null;
}

/** `1,234.50` (en) or `1.234,50` (id), with optional sign and Rp. */
export function amountOf(raw: string, style: "en" | "id"): number {
  const bare = raw.replaceAll(/Rp\.?|\s|\+/g, "");
  const plain = style === "en" ? bare.replaceAll(",", "") : bare.replaceAll(".", "").replace(",", ".");
  return Number(plain);
}

const between = (line: Line, from: number, to: number) => line.c.filter((cell) => cell.x >= from && cell.x < to).map((cell) => cell.s).join(" ");
const text = (line: Line) => line.c.map((cell) => cell.s).join(" ");

/** Splits a page into blocks that each start at a row matching `starts`. */
function blocks(lines: Array<Line>, starts: (line: Line) => boolean, depth = 40): Array<Array<Line>> {
  const out: Array<Array<Line>> = [];
  for (const line of lines) {
    if (starts(line)) {out.push([line]); continue;}
    const current = out.at(-1);
    if (current && current[0].y - line.y <= depth) {current.push(line);}
  }
  return out;
}

const cents = (value: number) => Math.round(value * 100);

function mismatch(label: string, got: number, want: number): Array<string> {
  return cents(got) === cents(want) ? [] : [`${label}: read ${got.toLocaleString("en-US")}, statement says ${want.toLocaleString("en-US")}.`];
}

const sum = (values: Array<number>) => values.reduce((total, value) => total + value, 0);

export function parseStatement(pages: Pages): Statement {
  const all = pages.flat().map(text).join("\n");
  if (/gopay/i.test(all) && all.includes("Metode pembayaran")) {return gopay(pages);}
  if (all.includes("REKENING TAHAPAN")) {return bca(pages);}
  if (all.includes("LAPORAN REKENING") && /BYOND|BSI/.test(all)) {return bsi(pages);}
  if (all.includes("Pocket Transactions History")) {return jago(pages);}
  if (all.includes("BILLING STATEMENT") && /jenius/i.test(all)) {return jeniusCard(pages);}
  if (all.includes("E-STATEMENT") && /jenius/i.test(all)) {return jenius(pages);}
  throw new Error("This isn't a statement Freya can read. Use GoPay, BCA, BSI, Jago or Jenius.");
}

function gopayWallet(method: string): string {
  if (method.includes("4407") || method.includes("Credit and Debit")) {return "BSI 4407";}
  if (method.includes("4607")) {return "Jenius 4607";}
  if (method.includes("Deposito")) {return "Deposito";}
  if (method.includes("Simpanan")) {return "Simpanan";}
  return "GoPay";
}

function gopay(pages: Pages): Statement {
  const entries: Array<Entry> = [];
  let income = 0;
  let spent = 0;
  const day = /^(\d{2})\/(\d{2})\/(\d{4})$/;
  for (const page of pages) {
    for (const block of blocks(page, (line) => day.test(line.c[0]?.s ?? ""), 30)) {
      const [head] = block;
      const raw = head.c.at(-1)?.s ?? "";
      if (!raw.includes("Rp")) {continue;} // coins earned
      const amount = amountOf(raw, "id");
      if (amount < 0) {spent -= amount;} else {income += amount;}
      const method = block.map((line) => between(line, 370, 480)).join(" ");
      const coins = method.includes("GoPay Coins");
      const rest = method.replaceAll("GoPay Coins", "").trim();
      if (coins && !rest) {continue;}
      const [, dd, mm, yyyy] = day.exec(head.c[0].s)!;
      const time = block.map((line) => between(line, 0, 80)).join(" ").match(/\b\d{2}:\d{2}\b/)?.[0] ?? "00:00";
      entries.push({
        date: `${yyyy}-${mm}-${dd} ${time}`,
        amount,
        name: block.map((line) => between(line, 90, 260)).filter(Boolean).join(" "),
        notes: "",
        wallet: gopayWallet(rest),
        split: coins,
      });
    }
  }
  // Header totals sit on one line: coins, coins, income, spending.
  const totals = pages[0]?.find((line) => line.c.filter((cell) => cell.s.startsWith("Rp")).length === 2)?.c.filter((cell) => cell.s.startsWith("Rp"));
  const problems = totals
    ? [...mismatch("Money in", income, amountOf(totals[0].s, "id")), ...mismatch("Money out", spent, amountOf(totals[1].s, "id"))]
    : ["Couldn't find the statement totals."];
  return { bank: "GoPay", entries, problems };
}

function bcaName(block: Array<Line>): string {
  const kind = between(block[0], 80, 190);
  const details = block.map((line) => between(line, 190, 300)).filter(Boolean);
  const qr = details.find((item) => item.startsWith("00000.00"));
  if (qr) {return qr.slice(8).trim();}
  const virtual = details.map((item) => /^\d{5}\/(.+)$/.exec(item)?.[1]).find(Boolean);
  if (virtual) {return virtual;}
  const named = details.filter((item) => /[A-Za-z]{3}/.test(item) && !/\/|TGL|TOPUP|BIF /.test(item));
  return named.length ? `${kind} ${named.join(" ")}` : kind;
}

function bca(pages: Pages): Statement {
  const all = pages.flat();
  const year = all.map(text).join("\n").match(/PERIODE[^\n]*?(\d{4})/)?.[1] ?? "";
  const dated = /^(\d{2})\/(\d{2})$/;
  const entries: Array<Entry> = [];
  for (const page of pages) {
    const end = page.findIndex((line) => /Bersambung|SALDO AWAL :/.test(text(line)));
    for (const block of blocks(end < 0 ? page : page.slice(0, end), (line) => dated.test(line.c[0]?.s ?? ""), 90)) {
      const [head] = block;
      const raw = between(head, 370, 440);
      if (!raw) {continue;} // SALDO AWAL
      const [, dd, mm] = dated.exec(head.c[0].s)!;
      const size = amountOf(raw, "en");
      entries.push({
        date: `${year}-${mm}-${dd} 00:00`,
        amount: between(head, 440, 470) === "DB" ? -size : size,
        name: bcaName(block),
        notes: "",
        wallet: "BCA",
      });
    }
  }
  const summary = (label: string) => {
    const line = all.find((item) => text(item).startsWith(`${label} :`));
    const value = line?.c.find((cell) => /\.\d{2}$/.test(cell.s))?.s;
    return value ? amountOf(value, "en") : Number.NaN;
  };
  const problems = [
    ...mismatch("Money in", sum(entries.filter((e) => e.amount > 0).map((e) => e.amount)), summary("MUTASI CR")),
    ...mismatch("Money out", -sum(entries.filter((e) => e.amount < 0).map((e) => e.amount)), summary("MUTASI DB")),
  ];
  return { bank: "BCA", entries, problems };
}

function bsi(pages: Pages): Statement {
  const entries: Array<Entry> = [];
  const starts = (line: Line) => WORD_DATE.test(line.c[0]?.s ?? "");
  for (const page of pages) {
    const end = page.findIndex((line) => text(line).includes("Saldo Awal"));
    for (const block of blocks(end < 0 ? page : page.slice(0, end), starts, 60)) {
      const [head] = block;
      // "8.500.000" and ",00" arrive as two cells.
      const numbers = head.c.filter((cell) => cell.x > 340).map((cell) => cell.s).join(" ").replaceAll(" ,", ",").split(" ");
      const [debit, credit] = numbers.map((item) => amountOf(item, "id"));
      const detail = block.map((line) => between(line, 100, 240)).filter(Boolean);
      const time = block.map((line) => between(line, 0, 100)).join(" ").match(/\b\d{2}:\d{2}\b/)?.[0] ?? "00:00";
      entries.push({
        date: `${wordDate(head.c[0].s)} ${time}`,
        amount: credit - debit,
        name: detail[0]?.replace(/\s*\|.*$/, "") ?? "",
        notes: detail.join(" "),
        wallet: "BSI",
      });
    }
  }
  const total = (label: string) => {
    const line = pages.flat().find((item) => text(item).includes(label));
    return line ? amountOf(line.c.slice(1).map((cell) => cell.s).join(""), "id") : Number.NaN;
  };
  const problems = [
    ...mismatch("Money in", sum(entries.filter((e) => e.amount > 0).map((e) => e.amount)), total("Mutasi Kredit")),
    ...mismatch("Money out", -sum(entries.filter((e) => e.amount < 0).map((e) => e.amount)), total("Mutasi Debit")),
  ];
  return { bank: "BSI", entries, problems };
}

function jago(pages: Pages): Statement {
  const entries: Array<Entry> = [];
  let balance: number | null = null;
  let broken = 0;
  for (const page of pages) {
    for (const block of blocks(page, (line) => WORD_DATE.test(line.c[0]?.s ?? ""), 55)) {
      const [head] = block;
      const signed = head.c.find((cell) => cell.x > 400 && /^[+-]/.test(cell.s));
      if (!signed) {continue;}
      const amount = amountOf(signed.s, "id");
      const after = amountOf(head.c.at(-1)!.s, "id");
      // Whole-rupiah transfers drop the cents from the running balance.
      if (balance != null && Math.abs(balance + amount - after) >= 1) {broken += 1;}
      balance = after;
      const who = block.map((line) => between(line, 80, 180)).filter(Boolean);
      const kind = between(head, 180, 280);
      const named = who.filter((item) => !/^(G\d+|MAIN_ACCOUNT|Main Pocket|\d{10,}|.* \d{8,})$/.test(item)).join(" ");
      const time = block.map((line) => between(line, 0, 80)).join(" ").match(/\b\d{2}:\d{2}\b/)?.[0] ?? "00:00";
      entries.push({
        date: `${wordDate(head.c[0].s)} ${time}`,
        amount,
        name: /^(Interest|Tax on Interest)$/.test(kind) ? kind : named.replace(/(ARMAS BELLA NURBAHARI).*/, "$1"),
        notes: [kind, between(head, 280, 420)].filter(Boolean).join(" · "),
        wallet: "Jago",
      });
    }
  }
  return { bank: "Jago", entries, problems: broken ? [`${broken} rows don't match the running balance.`] : [] };
}

function jeniusCard(pages: Pages): Statement {
  const entries: Array<Entry> = [];
  const lines = pages.flat();
  const subtotalAt = lines.findIndex((line) => line.c[0]?.s === "Subtotal");
  const subtotal = subtotalAt < 0 ? Number.NaN : amountOf(lines[subtotalAt].c.at(-1)!.s, "en");
  let charged = 0;
  let index = -1;
  for (const page of pages) {
    for (const line of page) {
      index += 1;
      const date = wordDate(line.c[0]?.s ?? "");
      const booked = wordDate(line.c[1]?.s ?? "");
      const last = line.c.at(-1)!;
      // The installment table also has two dates, but its amounts end in "/bulan".
      if (!date || !booked || last.x < 480 || !/^[\d,]+\.\d{2}( CR)?$/.test(last.s)) {continue;}
      const payment = index > subtotalAt && /Pembayaran/.test(text(line));
      if (index > subtotalAt && !payment) {continue;}
      const credit = payment || last.s.endsWith("CR");
      const size = amountOf(last.s.replace(" CR", ""), "en");
      if (!payment) {charged += credit ? -size : size;}
      // Long descriptions wrap above and below the row.
      const name = page.filter((other) => Math.abs(other.y - line.y) <= 8).map((other) => between(other, 240, 480)).filter(Boolean).join(" ");
      entries.push({ date: `${date} 00:00`, amount: credit ? size : -size, name, notes: "", wallet: "Jenius CC" });
    }
  }
  return { bank: "Jenius card", entries, problems: mismatch("Card subtotal", charged, subtotal) };
}

function jenius(pages: Pages): Statement {
  const entries: Array<Entry> = [];
  const problems: Array<string> = [];
  let wallet = "";
  let want: Array<number> = [];
  let got = [0, 0];
  let section = "";
  const close = () => {
    if (!section || want.length < 2) {return;}
    problems.push(...mismatch(`${section} in`, got[0], want[0]), ...mismatch(`${section} out`, got[1], want[1]));
  };
  for (const page of pages) {
    const found = blocks(page, (line) => wordDate(line.c[0]?.s ?? "") != null, 30);
    const byHead = new Map(found.map((block) => [block[0], block]));
    for (const line of page) {
      const first = line.c[0]?.s ?? "";
      const title = /^(Active Balance [A-Z]{3}|FLEXI SAVER - .+|Cash Cow|e-Card)$/.exec(first)?.[1];
      // "Cash Cow" also appears in the summary tables, without Incoming.
      if (title && line.c.some((cell) => cell.s === "Incoming:")) {
        close();
        section = title;
        wallet = title.startsWith("FLEXI") ? "Flexi Saver" : title === "Cash Cow" ? "Cash Cow" : "Jenius";
        want = [];
        got = [0, 0];
      }
      if (section && /Incoming:|Outgoing:/.test(text(line))) {want.push(Math.abs(amountOf(line.c.at(-1)!.s, "en")));}
      const block = section && byHead.get(line);
      if (!block) {continue;}
      const signed = line.c.find((cell) => cell.x > 400 && /^[+-][\d,]+(\.\d+)?$/.test(cell.s));
      if (!signed) {continue;}
      const amount = amountOf(signed.s, "en");
      got[amount > 0 ? 0 : 1] += Math.abs(amount);
      const detail = block.map((item) => between(item, 100, 280)).filter((item) => item && !/^\d{8}\|/.test(item));
      const time = block.map((item) => between(item, 0, 90)).join(" ").match(/\b\d{2}:\d{2}\b/)?.[0] ?? "00:00";
      entries.push({
        date: `${wordDate(first)} ${time}`,
        amount,
        name: detail[0] ?? "",
        notes: detail.slice(1).join(" "),
        wallet,
      });
    }
  }
  close();
  return { bank: "Jenius", entries, problems };
}

if (import.meta.env?.DEV) {
  const line = (y: number, ...c: Array<[number, string]>): Line => ({ y, c: c.map(([x, s]) => ({ x, s })) });
  const sample = parseStatement([[
    line(700, [100, "E-statement"], [193, "gopay"], [381, "Metode pembayaran"]),
    line(690, [435, "Rp0"], [508, "Rp130.500"]),
    line(563, [21, "28/01/2026"], [95, "Warung"], [409, "xx-4407"], [531, "-Rp130.500"]),
    line(552, [21, "15:44"]),
    line(548, [381, "GoPay Coins"]),
  ]]);
  const [row] = sample.entries;
  if (sample.problems.length || row?.amount !== -130500 || !row.split || row.wallet !== "BSI 4407" || row.date !== "2026-01-28 15:44" || amountOf("1.698,28", "id") !== 1698.28) {
    throw new Error("statement parse");
  }
}
