import { getSessionState, setSessionState, withSessionLock } from "./session-store";
import {
  AccountSnapshot,
  CardActionSuccessResponse,
  CardCredentialsPayload,
  ChaosConfig,
  DigitalAccount,
  GreiasCard,
  GreiasSessionState,
  LedgerEntry,
  PixKeyType,
  TransferLimitsSummary,
  TransferReceipt,
  TransferSuccessResponse,
} from "./types";
import { formatDocumentId, toCardHolderName } from "./validation";

export const PER_TX_LIMIT_CENTS = 500_000; // $5,000.00
export const DAILY_LIMIT_CENTS = 1_000_000; // $10,000.00
export const WIRE_FEE_CENTS = 250; // $2.50

const DEFAULT_ACCOUNT_ID = "acc_perseu_b";

function createSeedState(): GreiasSessionState {
  const seedAccount: DigitalAccount = {
    id: DEFAULT_ACCOUNT_ID,
    fullName: "Perseu B.",
    cardHolderName: "PERSEU B.",
    email: "perseu.b@greias.fintech.test",
    documentId: "394.812.059-42",
    branchCode: "0001-9",
    accountNumber: "48210-7",
    balanceCents: 1_250_000, // $12,500.00
    currency: "USD",
    tier: "BLACK_QA",
    createdAt: "2026-01-15T09:00:00.000Z",
    isDefaultSeed: true,
  };

  const seedCard: GreiasCard = {
    id: "card_greias_4821",
    accountId: DEFAULT_ACCOUNT_ID,
    holderName: "PERSEU B.",
    last4: "4821",
    validThru: "08/30",
    status: "ACTIVE",
    invoiceLimitCents: 500_000, // $5,000.00
    currentInvoiceCents: 124_000, // $1,240.00
  };

  const seedEntries: LedgerEntry[] = [
    {
      id: "tx_seed_003",
      accountId: DEFAULT_ACCOUNT_ID,
      type: "CARD_PURCHASE",
      description: "Cloud Infrastructure Lab (Card •••• 4821)",
      amountCents: -42_000,
      balanceAfterCents: 1_250_000,
      recipientName: "Cloud Infrastructure Lab",
      recipientTarget: "Card •••• 4821",
      status: "COMPLETED",
      createdAt: "2026-02-10T16:40:00.000Z",
    },
    {
      id: "tx_seed_002",
      accountId: DEFAULT_ACCOUNT_ID,
      type: "PIX_OUT",
      description: "Instant Transfer — Kinetic Sandbox",
      amountCents: -108_000,
      balanceAfterCents: 1_292_000,
      recipientName: "Kinetic Sandbox",
      recipientTarget: "kinetic@sandbox.greias.test",
      status: "COMPLETED",
      createdAt: "2026-02-09T11:15:00.000Z",
    },
    {
      id: "tx_seed_001",
      accountId: DEFAULT_ACCOUNT_ID,
      type: "DEPOSIT",
      description: "Initial QA Seed Balance",
      amountCents: 1_400_000,
      balanceAfterCents: 1_400_000,
      status: "COMPLETED",
      createdAt: "2026-01-15T09:05:00.000Z",
    },
  ];

  return {
    activeAccountId: DEFAULT_ACCOUNT_ID,
    accounts: { [DEFAULT_ACCOUNT_ID]: seedAccount },
    cardsByAccountId: { [DEFAULT_ACCOUNT_ID]: seedCard },
    cardSecretsByAccountId: {
      [DEFAULT_ACCOUNT_ID]: {
        fullPan: "5489 3201 9940 4821",
        cvv: "842",
      },
    },
    ledgerByAccountId: { [DEFAULT_ACCOUNT_ID]: seedEntries },
    idempotencyCache: {},
    transferIdempotencyCache: {},
    cardActionIdempotencyCache: {},
    chaos: {
      enabled: false,
      latencyMs: 0,
      forceServerError: false,
      forceGatewayTimeout: false,
      forceRateLimit: false,
      bypassClientValidation: false,
      staleBalanceDesync: false,
      disableIdempotency: false,
    },
  };
}

async function readOrSeedState(sessionId: string): Promise<GreiasSessionState> {
  const existing = await getSessionState(sessionId);
  return existing ?? createSeedState();
}

function isIdempotencyActive(store: GreiasSessionState): boolean {
  return !(store.chaos.enabled && store.chaos.disableIdempotency);
}

function computeDailyLimits(
  entries: LedgerEntry[],
  todayPrefix: string
): TransferLimitsSummary {
  const dailyUsedCents = entries.reduce((sum, entry) => {
    if (
      entry.status === "COMPLETED" &&
      (entry.type === "PIX_OUT" || entry.type === "WIRE_OUT") &&
      entry.createdAt.startsWith(todayPrefix)
    ) {
      return sum + Math.abs(entry.amountCents);
    }
    return sum;
  }, 0);

  return {
    perTxLimitCents: PER_TX_LIMIT_CENTS,
    dailyLimitCents: DAILY_LIMIT_CENTS,
    dailyUsedCents,
    dailyRemainingCents: Math.max(0, DAILY_LIMIT_CENTS - dailyUsedCents),
    wireFeeCents: WIRE_FEE_CENTS,
  };
}

function buildSnapshot(store: GreiasSessionState): AccountSnapshot {
  const account =
    store.accounts[store.activeAccountId] ?? store.accounts[DEFAULT_ACCOUNT_ID];
  const card = store.cardsByAccountId[account.id];
  const allEntries = store.ledgerByAccountId[account.id] ?? [];
  const todayPrefix = new Date().toISOString().slice(0, 10);

  return {
    account: { ...account },
    card: { ...card },
    recentEntries: allEntries.slice(0, 10).map((entry) => ({ ...entry })),
    limits: computeDailyLimits(allEntries, todayPrefix),
    chaos: { ...store.chaos },
  };
}

export function getReadOnlyBaselineHealth(): {
  activeAccountHolder: string;
  chaosEnabled: boolean;
} {
  return {
    activeAccountHolder: "Perseu B.",
    chaosEnabled: false,
  };
}

export async function getExistingSessionHealth(sessionId: string): Promise<{
  activeAccountHolder: string;
  chaosEnabled: boolean;
}> {
  const existing = await getSessionState(sessionId);
  if (!existing) {
    return getReadOnlyBaselineHealth();
  }

  const account =
    existing.accounts[existing.activeAccountId] ??
    existing.accounts[DEFAULT_ACCOUNT_ID];

  return {
    activeAccountHolder: account.fullName,
    chaosEnabled: existing.chaos.enabled,
  };
}

export async function getActiveSnapshot(
  sessionId: string
): Promise<AccountSnapshot> {
  const store = await readOrSeedState(sessionId);
  return buildSnapshot(store);
}

export async function getStatementEntries(
  sessionId: string,
  filters?: {
    type?: string;
    status?: string;
    q?: string;
  }
): Promise<{
  account: DigitalAccount;
  entries: LedgerEntry[];
  totalCount: number;
  limits: TransferLimitsSummary;
}> {
  const store = await readOrSeedState(sessionId);
  const account =
    store.accounts[store.activeAccountId] ?? store.accounts[DEFAULT_ACCOUNT_ID];
  const allEntries = store.ledgerByAccountId[account.id] ?? [];
  const todayPrefix = new Date().toISOString().slice(0, 10);

  const typeFilter = filters?.type?.trim().toUpperCase();
  const statusFilter = filters?.status?.trim().toUpperCase();
  const query = filters?.q?.trim().toLowerCase();

  const filtered = allEntries.filter((entry) => {
    if (typeFilter && typeFilter !== "ALL" && entry.type !== typeFilter) {
      return false;
    }
    if (
      statusFilter &&
      statusFilter !== "ALL" &&
      entry.status !== statusFilter
    ) {
      return false;
    }
    if (query) {
      const haystack = [
        entry.id,
        entry.description,
        entry.recipientName ?? "",
        entry.recipientTarget ?? "",
        entry.type,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return {
    account: { ...account },
    entries: filtered.map((entry) => ({ ...entry })),
    totalCount: allEntries.length,
    limits: computeDailyLimits(allEntries, todayPrefix),
  };
}

export async function getChaosConfig(sessionId: string): Promise<ChaosConfig> {
  const store = await readOrSeedState(sessionId);
  return { ...store.chaos };
}

export async function updateChaosConfig(
  sessionId: string,
  next: Partial<ChaosConfig>
): Promise<ChaosConfig> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);
    const updated: ChaosConfig = {
      enabled: next.enabled ?? store.chaos.enabled,
      latencyMs: next.latencyMs ?? store.chaos.latencyMs,
      forceServerError: next.forceServerError ?? store.chaos.forceServerError,
      forceGatewayTimeout:
        next.forceGatewayTimeout ?? store.chaos.forceGatewayTimeout,
      forceRateLimit: next.forceRateLimit ?? store.chaos.forceRateLimit,
      bypassClientValidation:
        next.bypassClientValidation ?? store.chaos.bypassClientValidation,
      staleBalanceDesync:
        next.staleBalanceDesync ?? store.chaos.staleBalanceDesync,
      disableIdempotency:
        next.disableIdempotency ?? store.chaos.disableIdempotency,
    };

    if (
      next.enabled === undefined &&
      (updated.latencyMs > 0 ||
        updated.forceServerError ||
        updated.forceGatewayTimeout ||
        updated.forceRateLimit ||
        updated.bypassClientValidation ||
        updated.staleBalanceDesync ||
        updated.disableIdempotency)
    ) {
      updated.enabled = true;
    }

    store.chaos = updated;
    await setSessionState(sessionId, store);
    return { ...store.chaos };
  });
}

export async function resetEnvironment(
  sessionId: string,
  resetChaos = false
): Promise<AccountSnapshot> {
  return withSessionLock(sessionId, async () => {
    const existing = await readOrSeedState(sessionId);
    const fresh = createSeedState();
    if (!resetChaos) {
      fresh.chaos = { ...existing.chaos };
    }
    await setSessionState(sessionId, fresh);
    return buildSnapshot(fresh);
  });
}

export async function getCachedIdempotentAccount(
  sessionId: string,
  key: string
): Promise<AccountSnapshot | null> {
  const store = await readOrSeedState(sessionId);
  if (!isIdempotencyActive(store)) return null;
  return store.idempotencyCache[key] ?? null;
}

export async function createDigitalAccount(
  sessionId: string,
  params: {
    fullName: string;
    email: string;
    documentId: string;
    initialDepositCents: number;
    idempotencyKey?: string | null;
  }
): Promise<{ snapshot: AccountSnapshot; idempotentReplay: boolean }> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);

    if (
      isIdempotencyActive(store) &&
      params.idempotencyKey &&
      store.idempotencyCache[params.idempotencyKey]
    ) {
      return {
        snapshot: store.idempotencyCache[params.idempotencyKey],
        idempotentReplay: true,
      };
    }

    const accountCount = Object.keys(store.accounts).length;
    const suffix = String(10000 + accountCount * 137).slice(-5);
    const accountId = `acc_${Date.now()}_${accountCount}`;
    const cardLast4 = String(4821 + accountCount).slice(-4);
    const nowIso = new Date().toISOString();

    const newAccount: DigitalAccount = {
      id: accountId,
      fullName: params.fullName.trim(),
      cardHolderName: toCardHolderName(params.fullName),
      email: params.email.trim().toLowerCase(),
      documentId: formatDocumentId(params.documentId),
      branchCode: "0001-9",
      accountNumber: `${suffix}-3`,
      balanceCents: params.initialDepositCents,
      currency: "USD",
      tier: "BLACK_QA",
      createdAt: nowIso,
      isDefaultSeed: false,
    };

    const newCard: GreiasCard = {
      id: `card_${accountId}`,
      accountId,
      holderName: newAccount.cardHolderName,
      last4: cardLast4,
      validThru: "08/30",
      status: "ACTIVE",
      invoiceLimitCents: 500_000,
      currentInvoiceCents: 0,
    };

    const fullPan = `5489 3201 ${String(9940 + accountCount).slice(-4)} ${cardLast4}`;
    const cvv = String(217 + accountCount * 17).slice(-3);

    const entries: LedgerEntry[] =
      params.initialDepositCents > 0
        ? [
            {
              id: `tx_open_${Date.now()}`,
              accountId,
              type: "DEPOSIT",
              description: "Opening Deposit (Fictional)",
              amountCents: params.initialDepositCents,
              balanceAfterCents: params.initialDepositCents,
              status: "COMPLETED",
              createdAt: nowIso,
            },
          ]
        : [];

    store.accounts[accountId] = newAccount;
    store.cardsByAccountId[accountId] = newCard;
    store.cardSecretsByAccountId[accountId] = { fullPan, cvv };
    store.ledgerByAccountId[accountId] = entries;
    store.activeAccountId = accountId;

    const snapshot = buildSnapshot(store);
    if (isIdempotencyActive(store) && params.idempotencyKey) {
      store.idempotencyCache[params.idempotencyKey] = snapshot;
    }

    await setSessionState(sessionId, store);
    return { snapshot, idempotentReplay: false };
  });
}

export type TransferDomainResult =
  | { ok: true; data: TransferSuccessResponse }
  | { ok: false; status: number; code: string; message: string };

export async function executePixTransfer(
  sessionId: string,
  params: {
    keyType: PixKeyType;
    pixKey: string;
    recipientName: string;
    amountCents: number;
    memo?: string;
    idempotencyKey?: string | null;
  }
): Promise<TransferDomainResult> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);

    if (
      isIdempotencyActive(store) &&
      params.idempotencyKey &&
      store.transferIdempotencyCache[params.idempotencyKey]
    ) {
      return {
        ok: true,
        data: {
          ...store.transferIdempotencyCache[params.idempotencyKey],
          idempotentReplay: true,
        },
      };
    }

    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const entries = store.ledgerByAccountId[account.id] ?? [];
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const limits = computeDailyLimits(entries, todayPrefix);

    const normalizedKey = params.pixKey.trim().toLowerCase();
    if (
      params.keyType === "EMAIL" &&
      normalizedKey === account.email.toLowerCase()
    ) {
      return {
        ok: false,
        status: 422,
        code: "SELF_TRANSFER_NOT_ALLOWED",
        message: "Cannot send a Pix transfer to your own account email.",
      };
    }

    if (
      params.keyType === "TAX_ID" &&
      params.pixKey.replace(/\D/g, "") === account.documentId.replace(/\D/g, "")
    ) {
      return {
        ok: false,
        status: 422,
        code: "SELF_TRANSFER_NOT_ALLOWED",
        message: "Cannot send a Pix transfer to your own Tax ID.",
      };
    }

    if (params.amountCents > limits.perTxLimitCents) {
      return {
        ok: false,
        status: 422,
        code: "LIMIT_EXCEEDED",
        message: "Transfer exceeds the $5,000.00 per-transaction limit.",
      };
    }

    if (params.amountCents > limits.dailyRemainingCents) {
      return {
        ok: false,
        status: 422,
        code: "LIMIT_EXCEEDED",
        message:
          "Transfer exceeds your $10,000.00 daily cumulative transfer limit.",
      };
    }

    if (params.amountCents > account.balanceCents) {
      return {
        ok: false,
        status: 422,
        code: "INSUFFICIENT_FUNDS",
        message: "Insufficient balance to complete this Pix transfer.",
      };
    }

    const newBalance = account.balanceCents - params.amountCents;
    account.balanceCents = newBalance;

    const nowIso = new Date().toISOString();
    const txId = `E2E-PIX-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const formattedTarget =
      params.keyType === "TAX_ID"
        ? formatDocumentId(params.pixKey)
        : params.pixKey.trim();
    const cleanMemo = params.memo?.trim();

    const newEntry: LedgerEntry = {
      id: txId,
      accountId: account.id,
      type: "PIX_OUT",
      description: cleanMemo
        ? `Pix to ${params.recipientName.trim()} — ${cleanMemo}`
        : `Pix to ${params.recipientName.trim()}`,
      amountCents: -params.amountCents,
      feeCents: 0,
      balanceAfterCents: newBalance,
      recipientName: params.recipientName.trim(),
      recipientTarget: formattedTarget,
      status: "COMPLETED",
      createdAt: nowIso,
    };

    store.ledgerByAccountId[account.id] = [newEntry, ...entries];

    const receipt: TransferReceipt = {
      transactionId: txId,
      rail: "PIX",
      recipientName: params.recipientName.trim(),
      recipientTarget: formattedTarget,
      amountCents: params.amountCents,
      feeCents: 0,
      totalDebitedCents: params.amountCents,
      balanceAfterCents: newBalance,
      memo: cleanMemo || undefined,
      createdAt: nowIso,
    };

    const responseData: TransferSuccessResponse = {
      receipt,
      snapshot: buildSnapshot(store),
    };

    if (isIdempotencyActive(store) && params.idempotencyKey) {
      store.transferIdempotencyCache[params.idempotencyKey] = responseData;
    }

    await setSessionState(sessionId, store);
    return { ok: true, data: responseData };
  });
}

export async function executeWireTransfer(
  sessionId: string,
  params: {
    bankCode: string;
    branchCode: string;
    accountNumber: string;
    beneficiaryName: string;
    beneficiaryDocumentId: string;
    amountCents: number;
    memo?: string;
    idempotencyKey?: string | null;
  }
): Promise<TransferDomainResult> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);

    if (
      isIdempotencyActive(store) &&
      params.idempotencyKey &&
      store.transferIdempotencyCache[params.idempotencyKey]
    ) {
      return {
        ok: true,
        data: {
          ...store.transferIdempotencyCache[params.idempotencyKey],
          idempotentReplay: true,
        },
      };
    }

    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const entries = store.ledgerByAccountId[account.id] ?? [];
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const limits = computeDailyLimits(entries, todayPrefix);

    const normBranch = params.branchCode.replace(/\D/g, "");
    const normSelfBranch = account.branchCode.replace(/\D/g, "");
    const normAcct = params.accountNumber.replace(/\D/g, "");
    const normSelfAcct = account.accountNumber.replace(/\D/g, "");

    if (normBranch === normSelfBranch && normAcct === normSelfAcct) {
      return {
        ok: false,
        status: 422,
        code: "SELF_TRANSFER_NOT_ALLOWED",
        message: "Cannot wire funds to the same source branch and account number.",
      };
    }

    if (params.amountCents > limits.perTxLimitCents) {
      return {
        ok: false,
        status: 422,
        code: "LIMIT_EXCEEDED",
        message: "Transfer exceeds the $5,000.00 per-transaction limit.",
      };
    }

    if (params.amountCents > limits.dailyRemainingCents) {
      return {
        ok: false,
        status: 422,
        code: "LIMIT_EXCEEDED",
        message:
          "Transfer exceeds your $10,000.00 daily cumulative transfer limit.",
      };
    }

    const totalDebit = params.amountCents + WIRE_FEE_CENTS;
    if (totalDebit > account.balanceCents) {
      return {
        ok: false,
        status: 422,
        code: "INSUFFICIENT_FUNDS",
        message:
          "Insufficient balance for transfer amount plus $2.50 Wire fee.",
      };
    }

    const newBalance = account.balanceCents - totalDebit;
    account.balanceCents = newBalance;

    const nowIso = new Date().toISOString();
    const txId = `WIRE-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const targetLabel = `Bank ${params.bankCode.trim()} • ${params.branchCode.trim()} / ${params.accountNumber.trim()}`;
    const cleanMemo = params.memo?.trim();

    const newEntry: LedgerEntry = {
      id: txId,
      accountId: account.id,
      type: "WIRE_OUT",
      description: cleanMemo
        ? `Wire to ${params.beneficiaryName.trim()} — ${cleanMemo}`
        : `Wire to ${params.beneficiaryName.trim()}`,
      amountCents: -params.amountCents,
      feeCents: WIRE_FEE_CENTS,
      balanceAfterCents: newBalance,
      recipientName: params.beneficiaryName.trim(),
      recipientTarget: targetLabel,
      status: "COMPLETED",
      createdAt: nowIso,
    };

    store.ledgerByAccountId[account.id] = [newEntry, ...entries];

    const receipt: TransferReceipt = {
      transactionId: txId,
      rail: "WIRE",
      recipientName: params.beneficiaryName.trim(),
      recipientTarget: targetLabel,
      amountCents: params.amountCents,
      feeCents: WIRE_FEE_CENTS,
      totalDebitedCents: totalDebit,
      balanceAfterCents: newBalance,
      memo: cleanMemo || undefined,
      createdAt: nowIso,
    };

    const responseData: TransferSuccessResponse = {
      receipt,
      snapshot: buildSnapshot(store),
    };

    if (isIdempotencyActive(store) && params.idempotencyKey) {
      store.transferIdempotencyCache[params.idempotencyKey] = responseData;
    }

    await setSessionState(sessionId, store);
    return { ok: true, data: responseData };
  });
}

export async function getActiveCardCredentials(
  sessionId: string
): Promise<CardCredentialsPayload> {
  const store = await readOrSeedState(sessionId);
  const account =
    store.accounts[store.activeAccountId] ?? store.accounts[DEFAULT_ACCOUNT_ID];
  const card = store.cardsByAccountId[account.id];
  const secret = store.cardSecretsByAccountId[account.id];

  return {
    cardId: card.id,
    holderName: card.holderName,
    pan: secret.fullPan,
    last4: card.last4,
    validThru: card.validThru,
    cvv: secret.cvv,
  };
}

export async function setCardStatus(
  sessionId: string,
  status: "ACTIVE" | "FROZEN"
): Promise<AccountSnapshot> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);
    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const card = store.cardsByAccountId[account.id];
    card.status = status;

    await setSessionState(sessionId, store);
    return buildSnapshot(store);
  });
}

export async function setCardInvoiceLimit(
  sessionId: string,
  newLimitCents: number
): Promise<AccountSnapshot> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);
    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const card = store.cardsByAccountId[account.id];
    card.invoiceLimitCents = newLimitCents;

    await setSessionState(sessionId, store);
    return buildSnapshot(store);
  });
}

export type CardActionDomainResult =
  | { ok: true; data: CardActionSuccessResponse }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
      snapshot?: AccountSnapshot;
    };

export async function executeCardPurchase(
  sessionId: string,
  params: {
    merchantName: string;
    amountCents: number;
    idempotencyKey?: string | null;
  }
): Promise<CardActionDomainResult> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);

    if (
      isIdempotencyActive(store) &&
      params.idempotencyKey &&
      store.cardActionIdempotencyCache[params.idempotencyKey]
    ) {
      return {
        ok: true,
        data: {
          ...store.cardActionIdempotencyCache[params.idempotencyKey],
          idempotentReplay: true,
        },
      };
    }

    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const card = store.cardsByAccountId[account.id];
    const entries = store.ledgerByAccountId[account.id] ?? [];
    const nowIso = new Date().toISOString();
    const cleanMerchant = params.merchantName.trim();

    if (card.status === "FROZEN") {
      const declinedEntry: LedgerEntry = {
        id: `CARD-DEC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        accountId: account.id,
        type: "CARD_PURCHASE",
        description: `${cleanMerchant} — Declined (Card Frozen)`,
        amountCents: -params.amountCents,
        balanceAfterCents: account.balanceCents,
        recipientName: cleanMerchant,
        recipientTarget: `Card •••• ${card.last4}`,
        status: "DECLINED",
        createdAt: nowIso,
      };
      store.ledgerByAccountId[account.id] = [declinedEntry, ...entries];
      await setSessionState(sessionId, store);

      return {
        ok: false,
        status: 422,
        code: "CARD_FROZEN",
        message:
          "Purchase declined because the card is currently frozen. Unfreeze the card to authorize purchases.",
        snapshot: buildSnapshot(store),
      };
    }

    const availableInvoiceCents = Math.max(
      0,
      card.invoiceLimitCents - card.currentInvoiceCents
    );

    if (params.amountCents > availableInvoiceCents) {
      const declinedEntry: LedgerEntry = {
        id: `CARD-DEC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        accountId: account.id,
        type: "CARD_PURCHASE",
        description: `${cleanMerchant} — Declined (Invoice Limit Exceeded)`,
        amountCents: -params.amountCents,
        balanceAfterCents: account.balanceCents,
        recipientName: cleanMerchant,
        recipientTarget: `Card •••• ${card.last4}`,
        status: "DECLINED",
        createdAt: nowIso,
      };
      store.ledgerByAccountId[account.id] = [declinedEntry, ...entries];
      await setSessionState(sessionId, store);

      return {
        ok: false,
        status: 422,
        code: "INVOICE_LIMIT_EXCEEDED",
        message:
          "Purchase declined because it exceeds your available card invoice limit.",
        snapshot: buildSnapshot(store),
      };
    }

    card.currentInvoiceCents += params.amountCents;

    const completedEntry: LedgerEntry = {
      id: `CARD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      accountId: account.id,
      type: "CARD_PURCHASE",
      description: `${cleanMerchant} (Card •••• ${card.last4})`,
      amountCents: -params.amountCents,
      balanceAfterCents: account.balanceCents,
      recipientName: cleanMerchant,
      recipientTarget: `Card •••• ${card.last4}`,
      status: "COMPLETED",
      createdAt: nowIso,
    };

    store.ledgerByAccountId[account.id] = [completedEntry, ...entries];

    const responseData: CardActionSuccessResponse = {
      entry: completedEntry,
      snapshot: buildSnapshot(store),
    };

    if (isIdempotencyActive(store) && params.idempotencyKey) {
      store.cardActionIdempotencyCache[params.idempotencyKey] = responseData;
    }

    await setSessionState(sessionId, store);
    return { ok: true, data: responseData };
  });
}

export async function payCurrentCardInvoice(
  sessionId: string,
  params?: {
    idempotencyKey?: string | null;
  }
): Promise<CardActionDomainResult> {
  return withSessionLock(sessionId, async () => {
    const store = await readOrSeedState(sessionId);

    if (
      isIdempotencyActive(store) &&
      params?.idempotencyKey &&
      store.cardActionIdempotencyCache[params.idempotencyKey]
    ) {
      return {
        ok: true,
        data: {
          ...store.cardActionIdempotencyCache[params.idempotencyKey],
          idempotentReplay: true,
        },
      };
    }

    const account =
      store.accounts[store.activeAccountId] ??
      store.accounts[DEFAULT_ACCOUNT_ID];
    const card = store.cardsByAccountId[account.id];
    const entries = store.ledgerByAccountId[account.id] ?? [];

    if (card.currentInvoiceCents <= 0) {
      return {
        ok: false,
        status: 422,
        code: "NO_INVOICE_DUE",
        message: "Current card invoice is already $0.00.",
      };
    }

    if (account.balanceCents < card.currentInvoiceCents) {
      return {
        ok: false,
        status: 422,
        code: "INSUFFICIENT_FUNDS",
        message:
          "Insufficient checking balance to pay the current card invoice.",
      };
    }

    const paidCents = card.currentInvoiceCents;
    account.balanceCents -= paidCents;
    card.currentInvoiceCents = 0;

    const nowIso = new Date().toISOString();
    const paymentEntry: LedgerEntry = {
      id: `INV-PAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      accountId: account.id,
      type: "INVOICE_PAYMENT",
      description: `Card Invoice Payment (•••• ${card.last4})`,
      amountCents: -paidCents,
      balanceAfterCents: account.balanceCents,
      status: "COMPLETED",
      createdAt: nowIso,
    };

    store.ledgerByAccountId[account.id] = [paymentEntry, ...entries];

    const responseData: CardActionSuccessResponse = {
      paidCents,
      entry: paymentEntry,
      snapshot: buildSnapshot(store),
    };

    if (isIdempotencyActive(store) && params?.idempotencyKey) {
      store.cardActionIdempotencyCache[params.idempotencyKey] = responseData;
    }

    await setSessionState(sessionId, store);
    return { ok: true, data: responseData };
  });
}