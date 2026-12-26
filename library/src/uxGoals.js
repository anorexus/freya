// One question per screen. A card that does not help answer it belongs on another screen.
// Update an entry in the same change that moves, adds or removes a card on its screen.

/** Free to spend decides yes or no. Going over a budget only adds a warning. */
export const ANSWERS = [
  { free: "Enough", budget: "Has room", tone: "positive", answer: "Yes" },
  { free: "Little left after", budget: "Has room", tone: "warning", answer: "Tight" },
  { free: "Enough", budget: "Goes over", tone: "warning", answer: "Yes, but over budget" },
  { free: "Little left after", budget: "Goes over", tone: "warning", answer: "Tight, and over budget" },
  { free: "Not enough", budget: "Either", tone: "negative", answer: "No" },
];

// Shown as a wiki: [[id]] in any text links to that article, and "answers" is the rules table.
// Grouped by timeframe. `gaps` are known mismatches with the app; `decided` settles a design choice.
export const UX_GOALS = [
  {
    title: "Present",
    note: "What you can do with your money now. It should look ahead at what is coming, and learn from what already happened.",
    screens: [
      {
        id: "dashboard",
        name: "Dashboard",
        question: "Can I still afford this?",
        about: "You open it just before paying, often on a phone with a few seconds to look. It should leave you with one of three choices: buy it, wait, or test it in [[afford]].",
        shows: [
          ["Free to spend", "Cash left after card debt, bills, plans, budgets and allowances. See [[answers]]."],
          ["Budget", "Which categories still have room."],
          ["Upcoming payment", "Which payments are due next. Desktop calls this card Calendar."],
        ],
        avoid: "Balances shown as if they were free to spend. A big balance can look like a yes when it isn't.",
        devices: "Phone shows only these three. Desktop adds overall balance, cashflow, spending, trends and transactions.",
        gaps: [
          "Free to spend shows today's figures when you open a future month.",
          "Free to spend follows your budgets, not how fast you really spend.",
          "Desktop opens with overall balance, not the answer.",
        ],
        decided: [
          "Phone is for deciding. Desktop is for reviewing: the same answer on top, then trends and statistics.",
          "The answer should learn from the past, with a line like \"At your usual pace, you'll have X left by payday.\"",
        ],
      },
      {
        id: "afford",
        name: "Can I afford it?",
        question: "What happens if I buy this?",
        about: "You come here with a price in mind, when the [[dashboard]] didn't settle it. You leave having bought it, dropped it, or decided to add it to the [[planner]].",
        shows: [
          ["Amount, category and Pay with", "The purchase you're testing."],
          ["Result", "Yes, tight or no, with what's left afterwards. It warns you if a budget goes over."],
          ["Breakdown", "What is already set aside, so a no makes sense."],
        ],
        avoid: "Anything that saves a transaction. This screen only tests one.",
      },
      {
        id: "accounts",
        name: "Accounts",
        question: "Where is my money, and how much of it can I use?",
        about: "You open it to move money, or to check a balance against the bank. If a balance looks wrong, open that account and look for the cause in [[transactions]].",
        shows: [
          ["Wealth distribution", "Which accounts hold your liquid money, and how much is left after debt."],
          ["Accounts", "The balance of each account."],
          ["Net worth", "How the total changes over time."],
        ],
        avoid: "Budgets and plans. They aren't tied to an account.",
        gaps: ["Net worth comes first on the screen, above the distribution."],
      },
    ],
  },
  {
    title: "Future",
    note: "What is coming, so the present can hold money for it.",
    screens: [
      {
        id: "planner",
        name: "Monthly planner",
        question: "What is this month's money already promised to?",
        about: "You open it around payday, or when a new bill or plan comes up, to add, change or pay a plan. What you set here is held back from free to spend on the [[dashboard]].",
        shows: [
          ["Monthly plan", "All plans against income, and what's left over."],
          ["Calendar", "When each payment is due."],
          ["Plans", "Every bill, plan, budget and allowance, and how much is used."],
        ],
        avoid: "Past spending habits. Those belong in [[analytics]].",
        decided: ["No bottom tab for now. The phone dashboard already shows upcoming payments, and the planner is mostly for payday. If that changes, merge [[analytics]] into [[transactions]] as one History tab to make room."],
      },
      {
        id: "insights",
        name: "Insights",
        question: "How long would my money last?",
        about: "You read it in a calm moment, about once a month, and pick something to cut.",
        shows: [
          ["Runway", "How many months your money covers."],
          ["Savings rate", "How much of your income you keep."],
          ["Make it last longer", "What each cut would add."],
          ["Your path", "The next goal to reach."],
          ["What you owe and own", "Card debt and net worth."],
        ],
        avoid: "Investments counted in the runway, or advice that depends on having a budget.",
      },
    ],
  },
  {
    title: "Past",
    note: "What already happened, so the next decision is better.",
    screens: [
      {
        id: "transactions",
        name: "Transactions",
        question: "What happened, and is it right?",
        about: "You come here to look for a purchase, or because a number looks off. You find the entry, then fix it or delete it. If it was never logged, try [[import]].",
        shows: [
          ["Search and filters", "Narrow the list to one account, category or person."],
          ["Spending", "What the filtered entries add up to."],
          ["Transactions", "The entries themselves."],
        ],
        avoid: "Forecasts. This screen is only about what is already logged.",
      },
      {
        id: "analytics",
        name: "Analytics",
        question: "Where does my money go, and what changed?",
        about: "You open it when spending feels higher than usual, to find the habit or category behind it. Then check the entries in [[transactions]].",
        shows: [
          ["Net cashflow", "Whether the month is up or down."],
          ["Monthly spending", "How much went out."],
          ["Spending trend and Cashflow trend", "How this month compares with earlier ones."],
        ],
        avoid: "Whether you can afford something. That is the job of the [[dashboard]].",
        devices: "Phone tab only. Desktop shows these cards on the [[dashboard]].",
        decided: ["The charts stay here on a phone. On its dashboard they would slow down the yes or no."],
      },
      {
        id: "budgets",
        name: "Budget report",
        question: "Are my budgets realistic?",
        about: "You read it at the end of a month, before setting the next one, and raise, lower or keep each budget. It opens from the [[planner]].",
        shows: [
          ["Budget", "This month's budgets, including the ones that went over."],
          ["Budget trends", "Each budget against what you spent, month by month."],
        ],
        avoid: "Bills and one-time plans. They are held separately and use up no budget.",
      },
    ],
  },
  {
    title: "Upkeep",
    note: "No timeframe. These keep the numbers on the other screens right.",
    screens: [
      {
        id: "import",
        name: "Import statements",
        question: "Is anything missing from my ledger?",
        about: "You use it when a new bank or wallet statement arrives. Check each row, then save it to [[transactions]].",
        shows: [
          ["Drop area", "Reads the statement."],
          ["Rows", "Every entry, open to correction before it's saved."],
        ],
        avoid: "Saving anything you haven't seen.",
      },
      {
        id: "categories",
        name: "Categories",
        question: "Is my spending sorted the way I think about it?",
        about: "You come here when an entry has no category that fits, to add, rename or remove one.",
        shows: [["Categories", "The full list, with subcategories."]],
        avoid: "Spending totals. Those belong in [[analytics]] and [[transactions]].",
      },
      {
        id: "settings",
        name: "Settings",
        question: "Does Freya count my month correctly?",
        about: "You open it when payday moves or your income changes. It sets when the month starts and what counts as free to spend on the [[dashboard]].",
        shows: [["Preferences", "Savings, month start and projection. Each one changes numbers on other screens."]],
        avoid: "Options that change no number and answer no question.",
      },
    ],
  },
];

const ids = ["answers", ...UX_GOALS.flatMap((group) => group.screens.map((screen) => screen.id))];
if (new Set(ids).size !== ids.length) {
  throw new Error("each screen has one UX goal");
}
for (const [, id] of JSON.stringify(UX_GOALS).matchAll(/\[\[(\w+)\]\]/g)) {
  if (!ids.includes(id)) {throw new Error(`UX goals link to a missing article: ${id}`);}
}
