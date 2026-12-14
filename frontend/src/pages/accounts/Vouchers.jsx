import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Check, Ban, Pencil, Eye } from "lucide-react";
import { useAppSelector } from "../../hooks/useAppSelector";
import { useAppDispatch } from "../../hooks/useAppDispatch";
import {
  fetchVouchers, fetchVoucher, voucherAction,
} from "../../features/accounts/accountsSlice";
import VoucherModal from "../../components/accounts/VoucherModal";
import {
  PageHeader, Alert, Badge, Modal, Field, inputCls, btnPrimary, btnGhost, th, td, money, fmtDate, statusTone, monthStart, today, errMsg,
} from "../../components/accounts/common";

const Vouchers = () => {
  const user = useAppSelector((s) => s.auth.user);
  const isAdmin = user?.role === "ADMIN";
  const dispatch = useAppDispatch();
  const { items: rows, total, pages } = useAppSelector((s) => s.accounts.vouchers);
  const loading = useAppSelector((s) => s.accounts.vouchersLoading);
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ type: "", status: "", from: monthStart(), to: today(), search: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // {mode:'new'|'edit', voucher}
  const [detail, setDetail] = useState(null);
  const [voidFor, setVoidFor] = useState(null);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page };
      await dispatch(fetchVouchers(params)).unwrap();
    } catch (e) {
      setError(errMsg(e));
    }
  }, [dispatch, f, page]);

  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  const act = async (fn) => {
    setError("");
    try {
      const data = await fn();
      setMsg(data.message || "Done");
      setDetail(null);
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const open = async (v) => {
    try {
      setDetail(await dispatch(fetchVoucher(v._id)).unwrap());
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const startEdit = async (v) => {
    try {
      const voucher = await dispatch(fetchVoucher(v._id)).unwrap();
      // cashKind তথ্য লাগবে — VoucherModal নিজে অ্যাকাউন্ট লিস্ট থেকে বের করে
      setModal({ mode: "edit", voucher });
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const setFilter = (k) => (e) => { setPage(1); setF((s) => ({ ...s, [k]: e.target.value })); };

  return (
    <div className="space-y-5">
      <PageHeader title="Vouchers" subtitle="Receipts, payments, transfers and journals">
        <button className={btnPrimary} onClick={() => setModal({ mode: "new" })}><Plus size={16} /> New Voucher</button>
      </PageHeader>

      <Alert kind="ok" onClose={() => setMsg("")}>{msg}</Alert>
      <Alert onClose={() => setError("")}>{error}</Alert>

      <div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-3 lg:grid-cols-6">
        <Field label="Type">
          <select className={inputCls} value={f.type} onChange={setFilter("type")}>
            <option value="">All</option>
            {["RECEIPT", "PAYMENT", "TRANSFER", "JOURNAL"].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputCls} value={f.status} onChange={setFilter("status")}>
            <option value="">All</option>
            {["PENDING", "APPROVED", "VOID"].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="From"><input type="date" className={inputCls} value={f.from} onChange={setFilter("from")} /></Field>
        <Field label="To"><input type="date" className={inputCls} value={f.to} onChange={setFilter("to")} /></Field>
        <Field label="Search" className="sm:col-span-2">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${inputCls} pl-9`} placeholder="Voucher no / narration / reference" value={f.search} onChange={setFilter("search")} />
          </div>
        </Field>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>Voucher</th><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Narration / Party</th>
              <th className={`${th} text-right`}>Amount</th><th className={th}>Status</th><th className={th} />
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="p-6 text-center text-slate-500">Loading…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-slate-500">No vouchers</td></tr>}
            {rows.map((v) => (
              <tr key={v._id} className={v.status === "VOID" ? "opacity-50" : ""}>
                <td className={`${td} font-medium`}>{v.voucherNo}</td>
                <td className={td}>{fmtDate(v.date)}</td>
                <td className={td}>{v.type}</td>
                <td className={td}>{v.narration || "—"}{v.party?.name ? <span className="text-slate-500"> · {v.party.name}</span> : null}</td>
                <td className={`${td} text-right tabular-nums`}>{money(v.amount)}</td>
                <td className={td}><Badge tone={statusTone[v.status]}>{v.status}</Badge></td>
                <td className={`${td} text-right whitespace-nowrap`}>
                  <button title="View" className="p-1.5 text-slate-600 hover:bg-slate-100 rounded" onClick={() => open(v)}><Eye size={16} /></button>
                  {v.status === "PENDING" && (v.source?.kind || "MANUAL") === "MANUAL" && (
                    <button title="Edit" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded" onClick={() => startEdit(v)}><Pencil size={16} /></button>
                  )}
                  {v.status === "PENDING" && isAdmin && (
                    <button title="Approve" className="p-1.5 text-brand-600 hover:bg-brand-50 rounded" onClick={() => act(() => dispatch(voucherAction({ id: v._id, action: "approve" })).unwrap())}><Check size={16} /></button>
                  )}
                  {v.status !== "VOID" && (isAdmin || (v.status === "PENDING" && String(v.createdBy) === String(user?._id || user?.id))) && (
                    <button title="Void" className="p-1.5 text-red-600 hover:bg-red-50 rounded" onClick={() => { setVoidFor(v); setReason(""); }}><Ban size={16} /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{total} vouchers</span>
        <div className="flex gap-2">
          <button className={btnGhost} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <span className="px-2 py-2">{page} / {pages}</span>
          <button className={btnGhost} disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      </div>

      {modal && (
        <VoucherModal
          voucher={modal.mode === "edit" ? modal.voucher : null}
          onClose={() => setModal(null)}
          onSaved={(d) => { setModal(null); setMsg(d.message || "Saved"); load(); }}
        />
      )}

      {detail && (
        <Modal title={detail.voucherNo} onClose={() => setDetail(null)} wide>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-x-6 gap-y-1">
              <span><b>Date:</b> {fmtDate(detail.date)}</span>
              <span><b>Type:</b> {detail.type}</span>
              <span><b>Status:</b> <Badge tone={statusTone[detail.status]}>{detail.status}</Badge></span>
              {detail.party?.name && <span><b>Party:</b> {detail.party.name}</span>}
              {detail.reference && <span><b>Ref:</b> {detail.reference}</span>}
            </div>
            {detail.narration && <p>{detail.narration}</p>}
            <table className="w-full">
              <thead><tr><th className={th}>Account</th><th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th></tr></thead>
              <tbody>
                {detail.lines.map((l, i) => (
                  <tr key={i}>
                    <td className={td}>{l.account?.code} — {l.account?.name}</td>
                    <td className={`${td} text-right tabular-nums`}>{l.debit ? money(l.debit) : ""}</td>
                    <td className={`${td} text-right tabular-nums`}>{l.credit ? money(l.credit) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {detail.allocations?.length > 0 && (
              <p className="text-slate-600">Settles: {detail.allocations.map((a) => `${a.invoice?.invoiceNo} (${money(a.amount)})`).join(", ")}</p>
            )}
            <p className="text-xs text-slate-500">
              Created by {detail.createdByName || "—"}
              {detail.approvedByName ? ` · Approved by ${detail.approvedByName}` : ""}
              {detail.status === "VOID" ? ` · Void: ${detail.voidReason}` : ""}
            </p>
          </div>
        </Modal>
      )}

      {voidFor && (
        <Modal title={`Void ${voidFor.voucherNo}`} onClose={() => setVoidFor(null)}>
          <Field label="Reason (required)">
            <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          </Field>
          <div className="mt-4 flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setVoidFor(null)}>Cancel</button>
            <button className={btnPrimary} disabled={!reason.trim()} onClick={() => { const v = voidFor; setVoidFor(null); act(() => dispatch(voucherAction({ id: v._id, action: "void", body: { reason } })).unwrap()); }}>Void voucher</button>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default Vouchers;
