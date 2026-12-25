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

export const UX_GOALS = [
  {
    title: "Decide",
    screens: [
      {
        id: "dashboard",
        name: "Dashboard",
        question: "Can I still afford this?",
        when: "Just before paying, often on a phone with a few seconds to look.",
        decision: "Buy it, wait, or check it in Can I afford it?",
        shows: [
          ["Free to spend", "The answer: cash left after card debt, bills, plans, budgets and allowances."],
          ["Budget", "Which categories still have room."],
          ["Upcoming payment", "Which payments are due next. Desktop calls this card Calendar."],
        ],
        avoid: "Balances shown as if they were free to spend. A big balance can look like a yes when it isn't.",
        devices: "Phone shows only these three. Desktop adds overall balance, cashflow, spending, trends and transactions, to explain the answer.",
        gaps: ["Free to spend shows today's figures when you open a future month."],
      },
      {
        id: "afford",
        name: "Can I afford it?",
        question: "What happens if I buy this?",
        when: "You have a price in mind and the dashboard didn't settle it.",
        decision: "Buy it, drop it, or add it to the plan.",
        shows: [
          ["Amount, category and Pay with", "The purchase you're testing."],
          ["Result", "Yes, tight or no, with what's left afterwards. It warns you if a budget goes over."],
          ["Breakdown", "What is already set aside, so a no makes sense."],
        ],
        avoid: "Anything that saves a transaction. This screen only tests one.",
      },
    ],
  },
  {
    title: "Plan",
    screens: [
      {
        id: "planner",
        name: "Monthly planner",
        question: "What is this month's money already promised to?",
        when: "Around payday, or when a new bill or plan comes up.",
        decision: "Add, change or pay a plan.",
        shows: [
          ["Monthly plan", "All plans against income, and what's left over."],
          ["Calendar", "When each payment is due."],
          ["Plans", "Every bill, plan, budget and allowance, and how much is used."],
        ],
        avoid: "Past spending habits. Those belong in Analytics.",
      },
      {
        id: "budgets",
        name: "Budget report",
        question: "Are my budgets realistic?",
        when: "At the end of a month, before setting the next one.",
        decision: "Raise, lower or keep a budget.",
        shows: [
          ["Budget", "This month's budgets, including the ones that went over."],
          ["Budget trends", "Each budget against what you spent, month by month."],
        ],
        avoid: "Bills and one-time plans. They are held separately and use up no budget.",
      },
    ],
  },
  {
    title: "Understand",
    screens: [
      {
        id: "insights",
        name: "Insights",
        question: "How long would my money last?",
        when: "A calm moment, about once a month.",
        decision: "Pick something to cut.",
        shows: [
          ["Runway", "How many months your money covers."],
          ["Savings rate", "How much of your income you keep."],
          ["Make it last longer", "What each cut would add."],
          ["Your path", "The next goal to reach."],
          ["What you owe and own", "Card debt and net worth."],
        ],
        avoid: "Investments counted in the runway, or advice that depends on having a budget.",
      },
      {
        id: "analytics",
        name: "Analytics",
        question: "Where does my money go, and what changed?",
        when: "Spending feels higher than usual.",
        decision: "Find the habit or category behind it.",
        shows: [
          ["Net cashflow", "Whether the month is up or down."],
          ["Monthly spending", "How much went out."],
          ["Spending trend and Cashflow trend", "How this month compares with earlier ones."],
        ],
        avoid: "Whether you can afford something. That is the dashboard's job.",
        devices: "Phone tab only. Desktop shows these cards on the dashboard.",
      },
      {
        id: "accounts",
        name: "Accounts",
        question: "Where is my money, and is it growing?",
        when: "Moving money, or checking a balance against the bank.",
        decision: "Move money, or open an account to find what's wrong.",
        shows: [
          ["Net worth", "How the total changes over time."],
          ["Wealth distribution", "How the total is split."],
          ["Accounts", "The balance of each account."],
        ],
        avoid: "Budgets and plans. They aren't tied to an account.",
      },
    ],
  },
  {
    title: "Keep it right",
    screens: [
      {
        id: "transactions",
        name: "Transactions",
        question: "What happened, and is it right?",
        when: "Looking for a purchase, or a number looks off.",
        decision: "Find, fix or delete an entry.",
        shows: [
          ["Search and filters", "Narrow the list to one account, category or person."],
          ["Spending", "What the filtered entries add up to."],
          ["Transactions", "The entries themselves."],
        ],
        avoid: "Forecasts. This screen is only about what is already logged.",
      },
      {
        id: "import",
        name: "Import statements",
        question: "Is anything missing from my ledger?",
        when: "A new bank or wallet statement arrives.",
        decision: "Check each row, then save it.",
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
        when: "An entry has no category that fits.",
        decision: "Add, rename or remove a category.",
        shows: [["Categories", "The full list, with subcategories."]],
        avoid: "Spending totals. Those belong in Analytics and Transactions.",
      },
      {
        id: "settings",
        name: "Settings",
        question: "Does Freya count my month correctly?",
        when: "Payday moves, or your income changes.",
        decision: "Set when the month starts and what counts as free to spend.",
        shows: [["Preferences", "Savings, month start and projection. Each one changes numbers on other screens."]],
        avoid: "Options that change no number and answer no question.",
      },
    ],
  },
];

const ids = UX_GOALS.flatMap((group) => group.screens.map((screen) => screen.id));
if (new Set(ids).size !== ids.length) {
  throw new Error("each screen has one UX goal");
}
