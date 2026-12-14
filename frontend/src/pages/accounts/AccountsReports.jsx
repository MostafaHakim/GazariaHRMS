import { Component, useEffect, useRef, useState } from "react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchChart,
  fetchBudget,
  fetchAccountReport,
  saveAccountBudget,
} from "../../features/accounts/accountsSlice";
import {
  Alert,
  Field,
  ReportBox,
  exportExcel,
  inputCls,
  btnPrimary,
  th,
  td,
  money,
  fmtDate,
  monthStart,
  today,
  errMsg,
} from "../../components/accounts/common";

const TABS = [
  ["cash-book", "Cash Book"],
  ["ledger", "Ledger"],
  ["trial-balance", "Trial Balance"],
  ["profit-loss", "Profit & Loss"],
  ["balance-sheet", "Balance Sheet"],
  ["cash-flow", "Cash Flow"],
  ["aging", "Receivable / Payable Aging"],
  ["budget", "Budget vs Actual"],
];

const A = (v) => (Array.isArray(v) ? v : []);
const SEC = (s) => ({ items: [], inflow: 0, outflow: 0, net: 0, ...(s || {}) });

// রিপোর্ট রেন্ডারে কিছু ভুল হলেও পুরো পেজ সাদা হবে না
class Boundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) {
    return { err };
  }
  render() {
    if (this.state.err)
      return (
        <Alert>
          Could not display this report:{" "}
          {String(this.state.err.message || this.state.err)}
        </Alert>
      );
    return this.props.children;
  }
}
const Safe = ({ render }) => render();

const R = ({ children }) => (
  <td className={`${td} text-right tabular-nums`}>{children}</td>
);
const Row = ({ label, v, bold }) => (
  <tr className={bold ? "bg-slate-50 font-bold" : ""}>
    <td className={td}>{label}</td>
    <R>{money(v)}</R>
  </tr>
);

const AccountsReports = () => {
  const company = useAppSelector(
    (s) =>
      s.company.companies.find(
        (c) => String(c._id) === s.company.activeCompanyId,
      )?.name || "",
  );
  const dispatch = useAppDispatch();
  const [tab, setTab] = useState("cash-book");
  const [accounts, setAccounts] = useState([]);
  const [f, setF] = useState({
    from: monthStart(),
    to: today(),
    asOf: today(),
    account: "ALL",
    agingType: "SALE",
    month: today().slice(0, 7),
  });
  const [rawData, setRaw] = useState(null);
  const [dataTab, setDataTab] = useState(null);
  const reqId = useRef(0);
  const data = rawData && dataTab === tab ? rawData : null;
  const setData = (d) => {
    setRaw(d);
    setDataTab(d ? tab : null);
  };
  const [budgetEdit, setBudgetEdit] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    (async () => {
      try {
        const d = await dispatch(fetchChart()).unwrap();
        const list = d.filter((a) => a.isActive);
        setAccounts(list);
        setF((s) => ({ ...s, ledgerAccount: list[0]?._id || "" }));
      } catch (e) {
        setError(errMsg(e));
      }
    })();
  }, [dispatch]);

  const load = async () => {
    const my = ++reqId.current;
    const loadTab = tab;
    const setData = (d) => {
      if (my === reqId.current) {
        setRaw(d);
        setDataTab(d ? loadTab : null);
      }
    };
    setLoading(true);
    setError("");
    setRaw(null);
    setDataTab(null);
    try {
      let url, params;
      if (tab === "cash-book") {
        url = "cash-book";
        params = { account: f.account, from: f.from, to: f.to };
      } else if (tab === "ledger") {
        url = "ledger";
        params = { account: f.ledgerAccount, from: f.from, to: f.to };
      } else if (tab === "trial-balance" || tab === "balance-sheet") {
        url = tab;
        params = { asOf: f.asOf };
      } else if (tab === "profit-loss" || tab === "cash-flow") {
        url = tab;
        params = { from: f.from, to: f.to };
      } else if (tab === "aging") {
        url = "aging";
        params = { type: f.agingType, asOf: f.asOf };
      }
      if (tab === "budget") {
        const d = await dispatch(fetchBudget({ month: f.month })).unwrap();
        setData(d);
        setBudgetEdit(
          Object.fromEntries(A(d.rows).map((r) => [r.account, r.budget || ""])),
        );
      } else {
        const d = await dispatch(fetchAccountReport({ url, params })).unwrap();
        setData(d);
      }
    } catch (e) {
      if (my === reqId.current) setError(errMsg(e));
    } finally {
      if (my === reqId.current) setLoading(false);
    }
  };
  useEffect(() => {
    if (accounts.length || tab === "aging")
      load(); /* eslint-disable-next-line */
  }, [tab, accounts.length]);

  const saveBudget = async () => {
    try {
      await dispatch(
        saveAccountBudget({
          month: f.month,
          items: Object.entries(budgetEdit).map(([account, amount]) => ({
            account,
            amount: Number(amount) || 0,
          })),
        }),
      ).unwrap();
      setMsg("Budget saved");
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const range = `${f.from} to ${f.to}`;
  const showRange = [
    "cash-book",
    "ledger",
    "profit-loss",
    "cash-flow",
  ].includes(tab);
  const showAsOf = ["trial-balance", "balance-sheet", "aging"].includes(tab);

  const body = () => {
    if (!data) return null;
    if (tab === "cash-book") {
      return (
        <ReportBox
          title="Cash Book"
          subtitle={`${A(data.accounts)
            .map((a) => a.name)
            .join(", ")} · ${range}`}
          company={company}
          landscape
          onExcel={() =>
            exportExcel("cash-book", [
              {
                name: "Cash Book",
                rows: [
                  [
                    "Date",
                    "Voucher",
                    "Particulars",
                    "Party",
                    "Reference",
                    "Receipt",
                    "Payment",
                    "Balance",
                  ],
                  ["", "", "Opening balance", "", "", "", "", data.opening],
                  ...A(data.rows).map((r) => [
                    fmtDate(r.date),
                    r.voucherNo,
                    `${r.account}${r.narration ? " — " + r.narration : ""}`,
                    r.party,
                    r.reference,
                    r.receipt || "",
                    r.payment || "",
                    r.balance,
                  ]),
                  [
                    "",
                    "",
                    "Total",
                    "",
                    "",
                    data.totalIn,
                    data.totalOut,
                    data.closing,
                  ],
                ],
              },
            ])
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Voucher</th>
                <th className={th}>Particulars</th>
                <th className={`${th} text-right`}>Receipt</th>
                <th className={`${th} text-right`}>Payment</th>
                <th className={`${th} text-right`}>Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50">
                <td className={td} colSpan={5}>
                  Opening balance
                </td>
                <R>{money(data.opening)}</R>
              </tr>
              {A(data.rows).map((r, i) => (
                <tr key={i}>
                  <td className={td}>{fmtDate(r.date)}</td>
                  <td className={td}>{r.voucherNo}</td>
                  <td className={td}>
                    {r.account}
                    {r.party ? ` · ${r.party}` : ""}
                    {r.narration ? (
                      <span className="text-slate-500"> — {r.narration}</span>
                    ) : null}
                  </td>
                  <R>{r.receipt ? money(r.receipt) : ""}</R>
                  <R>{r.payment ? money(r.payment) : ""}</R>
                  <R>{money(r.balance)}</R>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className={td} colSpan={3}>
                  Total / Closing
                </td>
                <R>{money(data.totalIn)}</R>
                <R>{money(data.totalOut)}</R>
                <R>{money(data.closing)}</R>
              </tr>
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "ledger") {
      return (
        <ReportBox
          title={`Ledger — ${data.account?.code} ${data.account?.name}`}
          subtitle={range}
          company={company}
          landscape
          onExcel={() =>
            exportExcel("ledger", [
              {
                name: "Ledger",
                rows: [
                  [
                    "Date",
                    "Voucher",
                    "Narration",
                    "Party",
                    "Debit",
                    "Credit",
                    "Balance",
                  ],
                  ["", "", "Opening", "", "", "", data.opening],
                  ...A(data.rows).map((r) => [
                    fmtDate(r.date),
                    r.voucherNo,
                    r.narration,
                    r.party,
                    r.debit || "",
                    r.credit || "",
                    r.balance,
                  ]),
                  [
                    "",
                    "",
                    "Closing",
                    "",
                    data.totalDebit,
                    data.totalCredit,
                    data.closing,
                  ],
                ],
              },
            ])
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Voucher</th>
                <th className={th}>Narration</th>
                <th className={`${th} text-right`}>Debit</th>
                <th className={`${th} text-right`}>Credit</th>
                <th className={`${th} text-right`}>Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50">
                <td className={td} colSpan={5}>
                  Opening balance
                </td>
                <R>{money(data.opening)}</R>
              </tr>
              {A(data.rows).map((r, i) => (
                <tr key={i}>
                  <td className={td}>{fmtDate(r.date)}</td>
                  <td className={td}>{r.voucherNo}</td>
                  <td className={td}>
                    {r.narration}
                    {r.party ? ` · ${r.party}` : ""}
                  </td>
                  <R>{r.debit ? money(r.debit) : ""}</R>
                  <R>{r.credit ? money(r.credit) : ""}</R>
                  <R>{money(r.balance)}</R>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className={td} colSpan={3}>
                  Closing
                </td>
                <R>{money(data.totalDebit)}</R>
                <R>{money(data.totalCredit)}</R>
                <R>{money(data.closing)}</R>
              </tr>
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "trial-balance") {
      return (
        <ReportBox
          title="Trial Balance"
          subtitle={`As of ${f.asOf}`}
          company={company}
          onExcel={() =>
            exportExcel("trial-balance", [
              {
                name: "Trial Balance",
                rows: [
                  ["Code", "Account", "Type", "Debit", "Credit"],
                  ...A(data.rows).map((r) => [
                    r.code,
                    r.name,
                    r.type,
                    r.debit || "",
                    r.credit || "",
                  ]),
                  ["", "Total", "", data.totalDebit, data.totalCredit],
                ],
              },
            ])
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Code</th>
                <th className={th}>Account</th>
                <th className={`${th} text-right`}>Debit</th>
                <th className={`${th} text-right`}>Credit</th>
              </tr>
            </thead>
            <tbody>
              {A(data.rows).map((r) => (
                <tr key={r._id}>
                  <td className={td}>{r.code}</td>
                  <td className={td}>{r.name}</td>
                  <R>{r.debit ? money(r.debit) : ""}</R>
                  <R>{r.credit ? money(r.credit) : ""}</R>
                </tr>
              ))}
              <tr className="bg-slate-100 font-bold">
                <td className={td} colSpan={2}>
                  Total {data.balanced ? "" : "— NOT BALANCED"}
                </td>
                <R>{money(data.totalDebit)}</R>
                <R>{money(data.totalCredit)}</R>
              </tr>
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "profit-loss") {
      const rows = [
        ["Income", ""],
        ...A(data.income).map((r) => [r.name, r.amount]),
        ["Total income", data.totalIncome],
        ["Expenses", ""],
        ...A(data.expense).map((r) => [r.name, r.amount]),
        ["Total expenses", data.totalExpense],
        ["NET PROFIT / (LOSS)", data.netProfit],
      ];
      return (
        <ReportBox
          title="Profit & Loss Statement"
          subtitle={range}
          company={company}
          onExcel={() =>
            exportExcel("profit-loss", [
              { name: "P&L", rows: [["Particulars", "Amount"], ...rows] },
            ])
          }
        >
          <table className="w-full">
            <tbody>
              <tr>
                <td className={`${td} font-bold`} colSpan={2}>
                  Income
                </td>
              </tr>
              {A(data.income).map((r) => (
                <Row key={r._id} label={r.name} v={r.amount} />
              ))}
              <Row label="Total income" v={data.totalIncome} bold />
              <tr>
                <td className={`${td} font-bold`} colSpan={2}>
                  Expenses
                </td>
              </tr>
              {A(data.expense).map((r) => (
                <Row key={r._id} label={r.name} v={r.amount} />
              ))}
              <Row label="Total expenses" v={data.totalExpense} bold />
              <tr className="bg-emerald-50 font-bold">
                <td className={td}>NET PROFIT / (LOSS)</td>
                <td
                  className={`${td} text-right tabular-nums ${data.netProfit < 0 ? "text-red-600" : ""}`}
                >
                  {money(data.netProfit)}
                </td>
              </tr>
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "balance-sheet") {
      const sec = (title, list, total) => (
        <>
          <tr>
            <td className={`${td} font-bold`} colSpan={2}>
              {title}
            </td>
          </tr>
          {A(list).map((r, i) => (
            <Row key={i} label={r.name} v={r.amount} />
          ))}
          <Row label={`Total ${title.toLowerCase()}`} v={total} bold />
        </>
      );
      const xl = [
        ["ASSETS", ""],
        ...A(data.assets).map((r) => [r.name, r.amount]),
        ["Total assets", data.totalAssets],
        ["LIABILITIES", ""],
        ...A(data.liabilities).map((r) => [r.name, r.amount]),
        ["Total liabilities", data.totalLiabilities],
        ["EQUITY", ""],
        ...A(data.equity).map((r) => [r.name, r.amount]),
        ["Total equity", data.totalEquity],
        ["Total liabilities + equity", data.totalLiabilitiesAndEquity],
      ];
      return (
        <ReportBox
          title="Balance Sheet"
          subtitle={`As of ${f.asOf}`}
          company={company}
          onExcel={() =>
            exportExcel("balance-sheet", [
              {
                name: "Balance Sheet",
                rows: [["Particulars", "Amount"], ...xl],
              },
            ])
          }
        >
          <table className="w-full">
            <tbody>
              {sec("Assets", data.assets, data.totalAssets)}
              {sec("Liabilities", data.liabilities, data.totalLiabilities)}
              {sec("Equity", data.equity, data.totalEquity)}
              <Row
                label="Total liabilities + equity"
                v={data.totalLiabilitiesAndEquity}
                bold
              />
            </tbody>
          </table>
          {Math.abs(data.openingDifference) >= 0.01 && (
            <p className="mt-2 text-xs text-amber-700">
              Opening balances do not balance; the difference is shown under
              Equity. Check opening balances in Chart of Accounts.
            </p>
          )}
        </ReportBox>
      );
    }
    if (tab === "cash-flow") {
      const part = (title, raw) => {
        const s = SEC(raw);
        return (
          <>
            <tr>
              <td className={`${td} font-bold`} colSpan={2}>
                {title}
              </td>
            </tr>
            {A(s.items).map((i, k) => (
              <Row
                key={k}
                label={`${i.net >= 0 ? "Received" : "Paid"}: ${i.account}`}
                v={i.net}
              />
            ))}
            <Row
              label={`Net cash from ${title.toLowerCase()}`}
              v={s.net}
              bold
            />
          </>
        );
      };
      const xl = [["Opening cash & bank", data.opening]];
      [
        ["Operating", data.operating],
        ["Investing", data.investing],
        ["Financing", data.financing],
      ].forEach(([t, raw]) => {
        const s = SEC(raw);
        xl.push([t.toUpperCase(), ""]);
        A(s.items).forEach((i) =>
          xl.push([`${i.net >= 0 ? "Received" : "Paid"}: ${i.account}`, i.net]),
        );
        xl.push([`Net ${t}`, s.net]);
      });
      xl.push(
        ["Net change in cash", data.net],
        ["Closing cash & bank", data.closing],
      );
      return (
        <ReportBox
          title="Cash Flow Statement"
          subtitle={range}
          company={company}
          onExcel={() =>
            exportExcel("cash-flow", [
              { name: "Cash Flow", rows: [["Particulars", "Amount"], ...xl] },
            ])
          }
        >
          <table className="w-full">
            <tbody>
              <Row label="Opening cash & bank" v={data.opening} bold />
              {part("Operating activities", data.operating)}
              {part("Investing activities", data.investing)}
              {part("Financing activities", data.financing)}
              <Row label="Net change in cash" v={data.net} bold />
              <Row label="Closing cash & bank" v={data.closing} bold />
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "aging") {
      const cols = [
        ["current", "Not due"],
        ["d1_30", "1-30"],
        ["d31_60", "31-60"],
        ["d61_90", "61-90"],
        ["d90p", "90+"],
      ];
      return (
        <ReportBox
          title={data.type === "SALE" ? "Receivable Aging" : "Payable Aging"}
          subtitle={`As of ${f.asOf}`}
          company={company}
          landscape
          onExcel={() =>
            exportExcel("aging", [
              {
                name: "Aging",
                rows: [
                  ["Party", ...cols.map((c) => c[1]), "Total"],
                  ...A(data.rows).map((r) => [
                    r.party,
                    ...cols.map((c) => r[c[0]]),
                    r.total,
                  ]),
                  [
                    "Total",
                    ...cols.map((c) => (data.totals || {})[c[0]] || 0),
                    (data.totals || {}).total || 0,
                  ],
                ],
              },
              {
                name: "Invoices",
                rows: [
                  [
                    "Party",
                    "Invoice",
                    "Date",
                    "Due",
                    "Total",
                    "Paid",
                    "Outstanding",
                    "Overdue days",
                  ],
                  ...A(data.rows).flatMap((r) =>
                    A(r.invoices).map((i) => [
                      r.party,
                      i.invoiceNo,
                      fmtDate(i.date),
                      fmtDate(i.dueDate),
                      i.total,
                      i.paid,
                      i.outstanding,
                      i.overdueDays,
                    ]),
                  ),
                ],
              },
            ])
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Party</th>
                {cols.map(([k, l]) => (
                  <th key={k} className={`${th} text-right`}>
                    {l}
                  </th>
                ))}
                <th className={`${th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {A(data.rows).length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-500">
                    Nothing outstanding
                  </td>
                </tr>
              )}
              {A(data.rows).map((r) => (
                <tr key={r.party}>
                  <td className={td}>{r.party}</td>
                  {cols.map(([k]) => (
                    <R key={k}>{r[k] ? money(r[k]) : ""}</R>
                  ))}
                  <R>{money(r.total)}</R>
                </tr>
              ))}
              {A(data.rows).length > 0 && (
                <tr className="bg-slate-100 font-bold">
                  <td className={td}>Total</td>
                  {cols.map(([k]) => (
                    <R key={k}>{money((data.totals || {})[k] || 0)}</R>
                  ))}
                  <R>{money((data.totals || {}).total || 0)}</R>
                </tr>
              )}
            </tbody>
          </table>
        </ReportBox>
      );
    }
    if (tab === "budget") {
      return (
        <ReportBox
          title="Budget vs Actual"
          subtitle={data.month}
          company={company}
          landscape
          onExcel={() =>
            exportExcel("budget", [
              {
                name: "Budget",
                rows: [
                  [
                    "Code",
                    "Account",
                    "Type",
                    "Budget",
                    "Actual",
                    "Variance (+ good)",
                  ],
                  ...A(data.rows).map((r) => [
                    r.code,
                    r.name,
                    r.type,
                    Number(budgetEdit[r.account]) || 0,
                    r.actual,
                    r.variance,
                  ]),
                ],
              },
            ])
          }
        >
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Account</th>
                <th className={th}>Type</th>
                <th className={`${th} text-right`}>Budget</th>
                <th className={`${th} text-right`}>Actual</th>
                <th className={`${th} text-right`}>Variance</th>
              </tr>
            </thead>
            <tbody>
              {A(data.rows).map((r) => (
                <tr key={r.account}>
                  <td className={td}>
                    {r.code} — {r.name}
                  </td>
                  <td className={td}>{r.type}</td>
                  <td className={`${td} text-right`}>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={`${inputCls} !w-32 text-right`}
                      value={budgetEdit[r.account] ?? ""}
                      onChange={(e) =>
                        setBudgetEdit((b) => ({
                          ...b,
                          [r.account]: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <R>{money(r.actual)}</R>
                  <td
                    className={`${td} text-right tabular-nums ${r.variance < 0 ? "text-red-600" : "text-brand-700"}`}
                  >
                    {money(r.variance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex justify-end print:hidden">
            <button className={btnPrimary} onClick={saveBudget}>
              Save budget
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Variance: for expenses budget − actual, for income actual − budget.
            Negative (red) = worse than budget. Variance updates after saving.
          </p>
        </ReportBox>
      );
    }
    return null;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Accounts Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Only approved vouchers are counted.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium ${tab === k ? "tab-on border-brand-600 bg-brand-600 text-white" : "bg-white hover:bg-slate-50"}`}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        {tab === "cash-book" && (
          <Field label="Account">
            <select
              className={inputCls}
              value={f.account}
              onChange={set("account")}
            >
              <option value="ALL">All cash & bank</option>
              {accounts
                .filter((a) => a.cashKind)
                .map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        {tab === "ledger" && (
          <Field label="Account">
            <select
              className={inputCls}
              value={f.ledgerAccount || ""}
              onChange={set("ledgerAccount")}
            >
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {tab === "aging" && (
          <Field label="Type">
            <select
              className={inputCls}
              value={f.agingType}
              onChange={set("agingType")}
            >
              <option value="SALE">Receivable (sales)</option>
              <option value="PURCHASE">Payable (purchase)</option>
            </select>
          </Field>
        )}
        {showRange && (
          <>
            <Field label="From">
              <input
                type="date"
                className={inputCls}
                value={f.from}
                onChange={set("from")}
              />
            </Field>
            <Field label="To">
              <input
                type="date"
                className={inputCls}
                value={f.to}
                onChange={set("to")}
              />
            </Field>
          </>
        )}
        {showAsOf && (
          <Field label="As of">
            <input
              type="date"
              className={inputCls}
              value={f.asOf}
              onChange={set("asOf")}
            />
          </Field>
        )}
        {tab === "budget" && (
          <Field label="Month">
            <input
              type="month"
              className={inputCls}
              value={f.month}
              onChange={set("month")}
            />
          </Field>
        )}
        <button className={btnPrimary} onClick={load} disabled={loading}>
          {loading ? "Loading…" : "Show"}
        </button>
      </div>

      <Alert onClose={() => setError("")}>{error}</Alert>
      <Alert kind="ok" onClose={() => setMsg("")}>
        {msg}
      </Alert>
      <Boundary key={tab}>
        <Safe render={body} />
      </Boundary>
    </div>
  );
};

export default AccountsReports;
