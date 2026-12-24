export const TX_TYPES = ["INCOME", "EXPENSE", "TRANSFER"] as const;

export type TxType = (typeof TX_TYPES)[number];

/** A Transactions-tab row as stored. Amount and type stay raw so dirty cells survive a round trip. */
export type StoredRow = {
  transaction_id: string;
  date: string;
  type: string;
  amount: string;
  category_l1: string;
  category_l2: string;
  item_name: string;
  notes: string;
  wallet_id: string;
  beneficiary: string;
  quantity?: string;
  unit_price?: string;
  discount?: string;
};

export type RawRow = StoredRow & {
  rowNumber: number;
};

export type ParsedRow = {
  rowNumber: number;
  transactionId: string;
  date: string;
  time: string;
  type: TxType;
  amount: number;
  categoryL1: string;
  categoryL2: string;
  itemName: string;
  notes: string;
  walletId: string;
  beneficiary: string;
  quantity?: number;
  unitPrice?: number;
  discount?: number;
};

export type RowIssue = {
  rowNumber: number;
  reasons: Array<string>;
};

export type Receipt = {
  transactionId: string;
  date: string;
  time: string;
  type: TxType;
  notes: string;
  lines: Array<ParsedRow>;
  total: number;
  categories: Array<string>;
};

export type NewLine = {
  amount: number;
  categoryL1: string;
  categoryL2: string;
  itemName: string;
  /** `amount` already has the sheet's sign, so an expense can be positive (money back). */
  signed?: boolean;
  quantity?: string;
  unitPrice?: string;
  discount?: string;
  /** Overrides the receipt's beneficiary for this line. */
  beneficiary?: string;
};

export type NewTransaction = {
  /** Adds the lines to this existing receipt instead of a new id. */
  transactionId?: string;
  date: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  notes: string;
  walletId: string;
  beneficiary: string;
  lines: Array<NewLine>;
};
