import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { clearSession, readSession, refreshProfile, signInWithGoogle, tokenIncludesDriveFile } from '../auth/google';
import type { GoogleSession } from '../auth/google';
import { parseLedger, withRowNumbers } from "../domain/parse";
import { matchPayslips, type PayslipLine } from "../domain/payslip";
import { buildSeed } from "../domain/seed";
import { todayISO } from "../domain/money";
import type { NewTransaction, RowIssue, StoredRow } from "../domain/types";
import type { SchemaCheck } from "../domain/contract";
import { appendTransactions, clearSheetLink, createFreyaSheet, deletePlan as deleteSheetPlan, deleteSheetRows, ledgerFileOpen, listFreyaLedgers, readFreyaSheet, readSheetLink, stampFreyaLedger, transactionRows, updateSheetRows, writePayment, writePlan, writeCategory, writeSettings, writeSheetLink } from '../data/googleSheet';
import { newPlanId, newTransactionId } from '../domain/money';
import { placeRows } from '../domain/placeRows';
import { monthKey, newBudgetId } from '../data/budgets';
import { NO_INVESTMENTS, SIMULATION_INVESTMENTS, investmentsFromSheet, type Investments } from '../data/investments';
import { applySheetSettings, loadSalaryDates, monthStartDay, onSettingChange, setCalendarMonth } from '../data/localLedger';
import { budgetFrom, upsertPayment, type PaymentRecord, type PlanRecord } from '../data/plans';
import type { LedgerCandidate, SheetLink } from '../data/googleSheet';
import { appendTransaction, dropTransaction, loadSnapshot, readSimulation, readStored, replaceLedger, replaceTransaction, saveTransaction, snapshotFrom, snapshotFromGrid, writeCategoryCache, writeSimulation } from '../data/localLedger';
import type { LedgerSnapshot } from '../data/localLedger';
import { SIMULATION_REVISION, SIMULATION_ROWS, readSimulationPlans, resetSimulationPlans, simulationSnapshot, writeSimulationPlans, saveSimulationCategory } from "../data/simulationLedger";
import type { CategoryDraft } from "../data/categoryEdits";
import type { CategoryOption } from "../data/categories";

export type AppView = "dashboard" | "transactions" | "categories" | "system" | "accounts" | "analytics" | "planner" | "budgets" | "import" | "settings" | "ux" | "investments";
export type Gate = "login" | "simulation" | "opening" | "create" | "choose" | "app";

type LedgerState = LedgerSnapshot & {
  /** Salary breakdowns by transaction id. */
  payslips: Map<string, Array<PayslipLine>>;
  /** Positions, trades and past prices. Never part of liquidity. */
  investments: Investments;
  storedCount: number;
  query: string;
  view: AppView;
  logOpen: boolean;
  busy: boolean;
  authError: string | null;
  session: GoogleSession | null;
  sheet: SheetLink | null;
  gate: Gate;
  choices: Array<LedgerCandidate>;
  setQuery: (query: string) => void;
  setView: (view: AppView) => void;
  setLogOpen: (open: boolean) => void;
  sync: () => void;
  addTransaction: (input: NewTransaction | Array<NewTransaction>) => Promise<void>;
  importRows: (rows: Array<StoredRow>) => Promise<void>;
  /** With a payment, only that Payments row is written; the plan stays as it is. */
  savePlan: (plan: PlanRecord, payment?: PaymentRecord) => Promise<void>;
  deletePlan: (plan: PlanRecord) => Promise<void>;
  deleteTransaction: (transactionId: string) => Promise<void>;
  /** Adds (`previous` null), changes, or deletes (`next` null) a category. */
  saveCategory: (previous: CategoryOption | null, next: CategoryDraft | null) => Promise<void>;
  /** Adds installment receipts, and removes the receipts they replace (none for a new plan, whose purchase stays). New rows are written before the old ones are removed. */
  convertTransaction: (transactionIds: Array<string>, inputs: Array<NewTransaction>) => Promise<void>;
  updateTransaction: (transactionId: string, input: NewTransaction | Array<NewTransaction>, rowNumber?: number) => Promise<void>;
  clearLedger: () => void;
  loadSample: () => void;
  resetSimulation: () => void;
  signIn: () => void;
  signOut: () => void;
  enterSimulation: () => void;
  createSheet: () => void;
  openChoice: (id: string) => void;
};

const LedgerContext = createContext<LedgerState | null>(null);

function initialGate(): Gate {
  return readSession() ? "opening" : "login";
}

export function isLibraryPath() {
  const path = window.location.pathname.replace(/\/$/, "");
  return path === "/library" || path.endsWith("/library");
}

function sheetGone(error: unknown): boolean {
  const status = (error as { status?: number }).status;
  return status === 403 || status === 404;
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetLink | null>(null);
  const [session, setSession] = useState<GoogleSession | null>(() => readSession());
  const [snapshot, setSnapshot] = useState<LedgerSnapshot>(() => loadSnapshot());
  const [payslipLines, setPayslipLines] = useState<Array<Array<string>>>([]);
  const [investments, setInvestments] = useState<Investments>(NO_INVESTMENTS);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<AppView>(() => (isLibraryPath() ? "system" : "dashboard"));
  const [logOpen, setLogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate>(initialGate);
  // Set while rendering, so every page below already reads the right month.
  setCalendarMonth(gate === "simulation");
  loadSalaryDates(snapshot.rows);
  const [choices, setChoices] = useState<Array<LedgerCandidate>>([]);
  const writeEpoch = useRef(0);
  const pullNotBefore = useRef(0);

  async function pullSheet(accessToken: string, link: SheetLink) {
    const started = Date.now();
    const epoch = writeEpoch.current;
    const grid = await readFreyaSheet(accessToken, link.id);
    // shortcut: a read that started just after a save can still be the pre-edit sheet, revisit if edits need to show in under 3s from the network
    if (epoch !== writeEpoch.current || started < pullNotBefore.current) {return;}
    const nextLink = { id: link.id, title: grid.title };
    writeSheetLink(nextLink);
    setSheet((current) => (current?.id === nextLink.id && current.title === nextLink.title ? current : nextLink));
    writeCategoryCache(grid.categoryHeaders, grid.categoryRows);
    // Before the snapshot, so the render it causes reads the new settings.
    applySheetSettings(grid.settingsGrid);
    void writeSettings(accessToken, link.id).catch((error: unknown) => console.warn("Settings not saved to the ledger.", error));
    setSnapshot(snapshotFromGrid(grid.headers, grid.dataRows, grid.tabs, false, grid.categoryHeaders, grid.categoryRows, grid.walletHeaders, grid.walletRows, grid.beneficiaryHeaders, grid.beneficiaryRows, grid.dataRowNumbers, grid.planHeaders, grid.planRows, grid.recurringHeaders, grid.recurringRows, grid.paymentHeaders, grid.paymentRows, grid.budgetHeaders, grid.budgetRows, grid.budgetMonthHeaders, grid.budgetMonthRows));
    setPayslipLines(grid.lineGrid);
    setInvestments(investmentsFromSheet(grid.investmentGrid, grid.tradeGrid, grid.priceGrid));
    void stampFreyaLedger(accessToken, link.id).catch(() => undefined);
  }

  async function discoverLedgers(accessToken: string) {
    const found = await listFreyaLedgers(accessToken);
    if (found.length === 1) {
      await pullSheet(accessToken, found[0]);
      setView("dashboard");
      setGate("app");
      return;
    }
    setChoices(found);
    setGate(found.length === 0 ? "create" : "choose");
  }

  async function resumeLedger(accessToken: string) {
    const linked = readSheetLink();
    if (linked) {
      const open = await ledgerFileOpen(accessToken, linked.id);
      if (open) {
        try {
          await pullSheet(accessToken, linked);
          setView("dashboard");
          setGate("app");
          return;
        } catch (error: unknown) {
          if (!sheetGone(error)) {throw error;}
        }
      }
      clearSheetLink();
      setSheet(null);
    }
    await discoverLedgers(accessToken);
  }

  useEffect(() => {
    const existing = readSession();
    if (!existing) {return;}
    let cancelled = false;
    setBusy(true);
    setGate("opening");
    refreshProfile(existing)
      .then((next) => {
        if (!cancelled) {setSession(next);}
      })
      .catch(() => {});
    resumeLedger(existing.accessToken)
      .catch((error: unknown) => {
        if (!cancelled) {setAuthError(error instanceof Error ? error.message : "Couldn't read your ledger. Sync to try again.");}
      })
      .finally(() => {
        if (!cancelled) {setBusy(false);}
      });
    return () => {
      cancelled = true;
    };
    // Resume a tab session before any dashboard render. Closing the tab drops sessionStorage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (gate !== "app" || !sheet || !session) {return;}
    const accessToken = session.accessToken;
    const link = sheet;
    let pending = false;
    const refresh = () => {
      if (document.visibilityState === "hidden" || pending) {return;}
      pending = true;
      pullSheet(accessToken, link)
        .catch(() => undefined)
        .finally(() => {
          pending = false;
        });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {refresh();}
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refresh);
    refresh();
    // Each pull is 5 Sheets reads; Google allows 60 reads/min/user. 4s polling hit 429 and blocked saves.
    const timer = window.setInterval(refresh, 30000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
    // Re-read the linked sheet while the app is open. pullSheet only writes state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate, sheet, session]);

  useEffect(() => {
    if (gate !== "app" || !sheet || !session) {return;}
    onSettingChange(() => {
      writeEpoch.current += 1;
      writeSettings(session.accessToken, sheet.id)
        .catch(() => setAuthError("Your setting is saved on this device, but not in your ledger yet. Sync to try again."))
        .finally(() => {
          writeEpoch.current += 1;
        });
    });
    return () => onSettingChange(null);
  }, [gate, sheet, session]);

  useEffect(() => {
    if (gate !== "simulation") {return;}
    let day = todayISO();
    const refresh = () => {
      if (day === todayISO()) {return;}
      day = todayISO();
      setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
    };
    // A new day reveals that day's sample rows.
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [gate]);

  const api = useMemo<LedgerState>(() => {
    return {
      ...snapshot,
      // Only beside a real sheet, so sample salaries never borrow its lines.
      payslips: sheet ? matchPayslips(snapshot.rows, payslipLines) : new Map(),
      investments: gate === "simulation" ? SIMULATION_INVESTMENTS : sheet ? investments : NO_INVESTMENTS,
      storedCount: sheet ? snapshot.rows.length + snapshot.issues.length : readStored().rows.length,
      query,
      view,
      logOpen,
      busy,
      authError,
      session,
      sheet,
      gate,
      choices,
      setQuery,
      setView,
      setLogOpen,
      sync: () => {
        if (sheet) {
          if (!session) {
            setAuthError("Sign in again to sync the sheet.");
            return;
          }
          setBusy(true);
          setAuthError(null);
          const accessToken = session.accessToken;
          const current = sheet;
          ledgerFileOpen(accessToken, current.id)
            .then((open) => {
              if (!open) {
                clearSheetLink();
                setSheet(null);
                return discoverLedgers(accessToken);
              }
              return pullSheet(accessToken, current);
            })
            .catch((error: unknown) => setAuthError(error instanceof Error ? error.message : "Couldn't sync your ledger. Try again."))
            .finally(() => setBusy(false));
          return;
        }
        if (gate === "simulation") {
          setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
          return;
        }
        const stored = readStored();
        setSnapshot(snapshotFrom(stored.rows, stored.sample));
      },
      savePlan: async (plan: PlanRecord, payment?: PaymentRecord) => {
        if (gate === "simulation") {
          const current = readSimulationPlans();
          if (payment) {
            // Fake a slow save, so "Marking as paid" shows.
            await new Promise((resolve) => window.setTimeout(resolve, 5000));
            writeSimulationPlans(current.map((item) => item.id === plan.id
              ? { ...item, payments: upsertPayment(item.payments ?? [], payment, item.kind === "once") }
              : item));
            setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
            return;
          }
          if (plan.kind === "budget") {
            const found = current.find((item) => item.kind === "budget" && item.id === plan.id)
              ?? current.find((item) => item.kind === "budget" && item.active !== false && item.category === plan.category && item.categoryL2 === plan.categoryL2);
            const month = plan.fromMonth || monthKey(new Date(), monthStartDay());
            const base: PlanRecord = found
              ? { ...plan, id: found.id, history: found.history, amount: found.amount, active: true }
              : { ...plan, id: newBudgetId(new Set(current.map((item) => item.id))), history: [], active: true };
            const saved = budgetFrom(base, month, plan.amount);
            writeSimulationPlans(found ? current.map((item) => item.id === found.id ? saved : item) : [saved, ...current]);
            setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
            return;
          }
          const kept = current.filter((item) => {
            if (item.id === plan.id) {return false;}
            if (plan.kind === "allowance" && item.kind === "allowance" && item.personId === plan.personId) {return false;}
            return true;
          });
          const previous = current.find((item) => item.id === plan.id);
          const planId = previous?.planId || (plan.kind === "once" || plan.kind === "recurring" ? newPlanId(new Set(current.map((item) => item.planId ?? ""))) : undefined);
          const payments = (previous?.payments ?? []).map((item) => plan.kind === "once" ? { ...item, period: plan.date, dueDate: plan.date } : item);
          writeSimulationPlans([{ ...plan, planId, payments }, ...kept]);
          setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
          return;
        }
        if (sheet) {
          if (!session) {
            setAuthError("Your sign-in expired. Sign in again to save.");
            throw new Error("Your sign-in expired. Sign in again to save.");
          }
          setBusy(true);
          setAuthError(null);
          try {
            const previous = snapshot.plans.find((item) => item.id === plan.id) ?? null;
            if (payment) {await writePayment(session.accessToken, sheet.id, plan, payment);}
            else {await writePlan(session.accessToken, sheet.id, plan, previous);}
            await pullSheet(session.accessToken, sheet);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Couldn't save the plan. Try again.";
            setAuthError(message);
            throw error instanceof Error ? error : new Error(message);
          } finally {
            setBusy(false);
          }
          return;
        }
        throw new Error("Choose a ledger first.");
      },
      deletePlan: async (plan: PlanRecord) => {
        if (gate === "simulation") {
          const current = readSimulationPlans();
          // A stopped budget stays, so past months keep their amount.
          const left = plan.kind === "budget"
            ? current.map((item) => item.id === plan.id ? { ...budgetFrom(item, monthKey(new Date(), monthStartDay()), 0), active: false } : item)
            : current.filter((item) => item.id !== plan.id);
          writeSimulationPlans(left);
          setSnapshot(simulationSnapshot(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS)));
          return;
        }
        if (sheet) {
          if (!session) {
            setAuthError("Your sign-in expired. Sign in again to delete.");
            throw new Error("Your sign-in expired. Sign in again to delete.");
          }
          setBusy(true);
          setAuthError(null);
          try {
            await deleteSheetPlan(session.accessToken, sheet.id, plan);
            await pullSheet(session.accessToken, sheet);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Couldn't delete the plan. Try again.";
            setAuthError(message);
            throw error instanceof Error ? error : new Error(message);
          } finally {
            setBusy(false);
          }
          return;
        }
        throw new Error("Choose a ledger first.");
      },
      addTransaction: async (input: NewTransaction | Array<NewTransaction>) => {
        const inputs = Array.isArray(input) ? input : [input];
        // Both sides of a transfer arrive together and share one id.
        const transactionId = newTransactionId(inputs[0].date);
        if (gate === "simulation") {
          // Fake a slow save, so the processing button shows.
          await new Promise((resolve) => window.setTimeout(resolve, 5000));
          const next = inputs.reduce((rows, item) => appendTransaction(rows, item, transactionId), readSimulation(SIMULATION_REVISION, SIMULATION_ROWS));
          writeSimulation(SIMULATION_REVISION, next);
          setSnapshot(simulationSnapshot(next));
          return;
        }
        if (sheet) {
          if (!snapshot.schema.ok) {throw new Error("Fix your Google Sheet before adding transactions.");}
          if (!session) {
            setAuthError("Your sign-in expired. Sign in again to add this.");
            throw new Error("Your sign-in expired. Sign in again to add this.");
          }
          setBusy(true);
          setAuthError(null);
          try {
            await appendTransactions(session.accessToken, sheet.id, inputs.flatMap((item) => transactionRows(item, transactionId)));
            await pullSheet(session.accessToken, sheet);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : "Couldn't add the transaction. Try again.";
            setAuthError(message);
            throw error instanceof Error ? error : new Error(message);
          } finally {
            setBusy(false);
          }
          return;
        }
        const stored = readStored();
        const next = inputs.reduce((rows, item) => saveTransaction(rows, item, transactionId), stored.rows);
        setSnapshot(snapshotFrom(next, false));
      },
      saveCategory: async (previous: CategoryOption | null, next: CategoryDraft | null) => {
        if (gate === "simulation") {
          const rows = saveSimulationCategory(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS), previous, next);
          writeSimulation(SIMULATION_REVISION, rows);
          setSnapshot(simulationSnapshot(rows));
          return;
        }
        if (!sheet) {throw new Error("Choose a ledger first.");}
        if (!session) {throw new Error("Your sign-in expired. Sign in again to save.");}
        writeEpoch.current += 1;
        setBusy(true);
        try {
          await writeCategory(session.accessToken, sheet.id, previous, next);
        } finally {
          writeEpoch.current += 1;
          setBusy(false);
        }
        // The change is saved; a failed re-read must not invite a second write.
        await pullSheet(session.accessToken, sheet).catch(() => setAuthError("Your category is saved, but Freya couldn't refresh. Sync to see it."));
      },
      // Imported rows already carry their ids, so they are written as they are.
      importRows: async (rows: Array<StoredRow>) => {
        if (gate === "simulation") {
          const next = [...readSimulation(SIMULATION_REVISION, SIMULATION_ROWS), ...rows];
          writeSimulation(SIMULATION_REVISION, next);
          setSnapshot(simulationSnapshot(next));
          return;
        }
        if (!sheet) {throw new Error("Choose a ledger first.");}
        if (!snapshot.schema.ok) {throw new Error("Fix your Google Sheet before adding transactions.");}
        if (!session) {throw new Error("Your sign-in expired. Sign in again to add these.");}
        writeEpoch.current += 1;
        setBusy(true);
        try {
          await appendTransactions(session.accessToken, sheet.id, rows);
        } finally {
          writeEpoch.current += 1;
          setBusy(false);
        }
        // The rows are saved; a failed re-read must not invite a second write.
        await pullSheet(session.accessToken, sheet).catch(() => undefined);
      },
      convertTransaction: async (transactionIds: Array<string>, inputs: Array<NewTransaction>) => {
        const swap = (rows: Array<StoredRow>) => inputs.reduce((current, item) => appendTransaction(current, item), transactionIds.reduce(dropTransaction, rows));
        if (gate === "simulation") {
          const next = swap(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS));
          writeSimulation(SIMULATION_REVISION, next);
          setSnapshot(simulationSnapshot(next));
          return;
        }
        if (sheet) {
          if (!snapshot.schema.ok) {throw new Error("This ledger cannot take a new line yet.");}
          if (!session) {
            setAuthError("Sign in again before converting.");
            throw new Error("Sign in again before converting.");
          }
          const old = snapshot.rows.filter((row) => transactionIds.includes(row.transactionId));
          const needed = [...transactionIds, ...inputs.flatMap((item) => item.transactionId ?? [])];
          if (needed.some((id) => !snapshot.rows.some((row) => row.transactionId === id))) {throw new Error("That transaction is not on the sheet.");}
          const rowNumbers = old.map((row) => row.rowNumber);
          writeEpoch.current += 1;
          setBusy(true);
          setAuthError(null);
          try {
            await appendTransactions(session.accessToken, sheet.id, inputs.flatMap((item) => transactionRows(item)));
            try {
              await deleteSheetRows(session.accessToken, sheet.id, rowNumbers);
            } catch {
              throw new Error("The new installments were added, but the old rows were not removed. Delete the old rows by hand.");
            }
          } catch (error: unknown) {
            setAuthError(error instanceof Error ? error.message : "Could not convert the transaction.");
            throw error;
          } finally {
            writeEpoch.current += 1;
            setBusy(false);
          }
          await pullSheet(session.accessToken, sheet);
          return;
        }
        const stored = readStored();
        const next = swap(stored.rows);
        replaceLedger(next, false);
        setSnapshot(snapshotFrom(next, false));
      },
      deleteTransaction: async (transactionId: string) => {
        if (gate === "simulation") {
          await new Promise((resolve) => window.setTimeout(resolve, 5000));
          const next = dropTransaction(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS), transactionId);
          writeSimulation(SIMULATION_REVISION, next);
          setSnapshot(simulationSnapshot(next));
          return;
        }
        if (sheet) {
          if (!session) {
            setAuthError("Your sign-in expired. Sign in again to delete.");
            throw new Error("Your sign-in expired. Sign in again to delete.");
          }
          const rowNumbers = snapshot.rows.filter((row) => row.transactionId === transactionId).map((row) => row.rowNumber);
          writeEpoch.current += 1;
          setBusy(true);
          setAuthError(null);
          try {
            if (!rowNumbers.length) {throw new Error("This transaction isn't in your ledger anymore. Sync and try again.");}
            await deleteSheetRows(session.accessToken, sheet.id, rowNumbers);
          } catch (error: unknown) {
            setAuthError(error instanceof Error ? error.message : "Couldn't delete the transaction. Try again.");
            throw error;
          } finally {
            writeEpoch.current += 1;
            setBusy(false);
          }
          await pullSheet(session.accessToken, sheet);
          return;
        }
        const stored = readStored();
        const next = dropTransaction(stored.rows, transactionId);
        replaceLedger(next, false);
        setSnapshot(snapshotFrom(next, false));
      },
      updateTransaction: async (transactionId: string, input: NewTransaction | Array<NewTransaction>, rowNumber?: number) => {
        const inputs = Array.isArray(input) ? input : [input];
        const rows = inputs.flatMap((item) => transactionRows(item, transactionId));
        if (gate === "simulation") {
          const next = replaceTransaction(readSimulation(SIMULATION_REVISION, SIMULATION_ROWS), transactionId, rows, rowNumber);
          writeSimulation(SIMULATION_REVISION, next);
          setSnapshot(simulationSnapshot(next));
          return;
        }
        if (sheet) {
          if (!session) {
            setAuthError("Your sign-in expired. Sign in again to save.");
            return;
          }
          let moved = false;
          writeEpoch.current += 1;
          setBusy(true);
          setAuthError(null);
          try {
            const place = placeRows(snapshot.rows, transactionId, rows.map((row) => ({ type: row.type, amount: Number(row.amount) })), rowNumber);
            moved = place.added.length > 0 || place.removed.length > 0;
            await updateSheetRows(session.accessToken, sheet.id, place.updates.map((item) => ({ rowNumber: item.rowNumber, row: rows[item.index] })));
            await appendTransactions(session.accessToken, sheet.id, place.added.map((index) => rows[index]));
            await deleteSheetRows(session.accessToken, sheet.id, place.removed);
            if (!moved) {
              const placed = new Map(parseLedger(withRowNumbers(place.updates.map((item) => rows[item.index]), place.updates.map((item) => item.rowNumber))).rows.map((row) => [row.rowNumber, row]));
              pullNotBefore.current = Date.now() + 3000;
              setSnapshot((current) => ({
                ...current,
                rows: current.rows.map((row) => placed.get(row.rowNumber) ?? row),
                syncedAt: new Date(),
              }));
            }
          } catch (error: unknown) {
            setAuthError(error instanceof Error ? error.message : "Couldn't save your changes. Try again.");
            throw error;
          } finally {
            writeEpoch.current += 1;
            setBusy(false);
          }
          // Added or removed rows shift the row numbers, so read them back. The save itself is done:
          // a failed read must not look like a failed save, or saving again would add the row twice.
          if (moved) {
            pullNotBefore.current = 0;
            await pullSheet(session.accessToken, sheet).catch(() => setAuthError("Your changes are saved, but Freya couldn't refresh. Sync to see them."));
          }
          return;
        }
        const next = replaceTransaction(readStored().rows, transactionId, rows, rowNumber);
        replaceLedger(next, false);
        setSnapshot(snapshotFrom(next, false));
      },
      clearLedger: () => {
        if (sheet) {return;}
        if (gate === "simulation") {
          writeSimulation(SIMULATION_REVISION, []);
          setSnapshot(simulationSnapshot([]));
          return;
        }
        replaceLedger([], false);
        setSnapshot(snapshotFrom([], false));
      },
      resetSimulation: () => {
        if (gate !== "simulation") {return;}
        writeSimulation(SIMULATION_REVISION, SIMULATION_ROWS);
        resetSimulationPlans();
        setSnapshot(simulationSnapshot(SIMULATION_ROWS));
      },
      loadSample: () => {
        if (sheet) {return;}
        if (gate === "simulation") {
          writeSimulation(SIMULATION_REVISION, SIMULATION_ROWS);
          setSnapshot(simulationSnapshot(SIMULATION_ROWS));
          setView("dashboard");
          return;
        }
        const seeded = buildSeed(todayISO());
        replaceLedger(seeded, true);
        setSnapshot(snapshotFrom(seeded, true));
        setView("dashboard");
      },
      signIn: () => {
        setBusy(true);
        setAuthError(null);
        signInWithGoogle()
          .then(async (next) => {
            setSession(next);
            setGate("opening");
            await resumeLedger(next.accessToken);
          })
          .catch((error: unknown) => setAuthError(error instanceof Error ? error.message : "Google sign-in didn't finish. Try again."))
          .finally(() => setBusy(false));
      },
      signOut: () => {
        clearSession();
        setSession(null);
        setSheet(null);
        setAuthError(null);
        setLogOpen(false);
        setSnapshot(loadSnapshot());
        setGate("login");
      },
      enterSimulation: () => {
        const rows = readSimulation(SIMULATION_REVISION, SIMULATION_ROWS);
        writeSimulation(SIMULATION_REVISION, rows);
        setSheet(null);
        setAuthError(null);
        setSnapshot(simulationSnapshot(rows));
        setView("dashboard");
        setGate("simulation");
      },
      openChoice: (id: string) => {
        if (!session) {
          setAuthError("Sign in again to open the ledger.");
          return;
        }
        const choice = choices.find((item) => item.id === id);
        if (!choice) {return;}
        const current = session;
        setBusy(true);
        setAuthError(null);
        setGate("opening");
        pullSheet(current.accessToken, choice)
          .then(() => {
            setView("dashboard");
            setGate("app");
          })
          .catch((error: unknown) => {
            setAuthError(error instanceof Error ? error.message : "Couldn't open the ledger. Try again.");
            setGate("choose");
          })
          .finally(() => setBusy(false));
      },
      createSheet: () => {
        if (!session) {
          setAuthError("Sign in before creating a sheet.");
          return;
        }
        const current = session;
        setBusy(true);
        setAuthError(null);
        void (async () => {
          try {
            let accessToken = current.accessToken;
            if (!(await tokenIncludesDriveFile(accessToken))) {
              const next = await signInWithGoogle("consent");
              setSession(next);
              accessToken = next.accessToken;
            }
            const link = await createFreyaSheet(accessToken);
            setSheet(link);
            await pullSheet(accessToken, link);
            setView("dashboard");
            setGate("app");
          } catch (error: unknown) {
            setAuthError(error instanceof Error ? error.message : "Couldn't create the ledger. Try again.");
          } finally {
            setBusy(false);
          }
        })();
      },
    };
  }, [snapshot, investments, query, view, logOpen, busy, authError, session, sheet, gate, choices]);

  return <LedgerContext.Provider value={api}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerState {
  const value = useContext(LedgerContext);
  if (!value) {throw new Error("useLedger must be used inside LedgerProvider");}
  return value;
}

export function issueSummary(issues: Array<RowIssue>): { title: string; detail: string } | null {
  if (issues.length === 0) {return null;}
  if (issues.length === 1) {
    const issue = issues[0];
    const reason = issue.reasons.includes("invalid amount") ? "The amount can't be read." : `The ${issue.reasons[0].replace(/^invalid /, "")} can't be read.`;
    return {
      title: `Row ${issue.rowNumber} skipped.`,
      detail: `${reason} Fix it in the sheet, then sync. You can still add transactions.`,
    };
  }
  const listed = issues
    .slice(0, 3)
    .map((issue) => issue.rowNumber)
    .join(", ");
  return {
    title: `${issues.length} rows skipped.`,
    detail: `Rows ${listed} were left out of totals. Fix them in the sheet, then sync. You can still add transactions.`,
  };
}

export function schemaBanner(schema: SchemaCheck): string | null {
  return schema.ok ? null : schema.message;
}

