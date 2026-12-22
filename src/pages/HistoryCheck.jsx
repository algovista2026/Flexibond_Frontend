// TEMPORARY "Kuber History Check" (2026-12-06). Branches are re-pushing their full history from
// 1-Apr-2026; the dashboards still start at 1-Aug until every branch is reconciled. This page lets the
// client check a branch's full push: month totals, bill series, every bill, skipped documents, and
// bills of ANOTHER branch that came inside the push (e.g. Pune bills in Mumbai's push), and bills sent
// earlier but LEFT OUT of the full push (= cancelled, 2026-12-14 — see BRANCH_FULL_PUSH in ingest_build).
// Read-only — backed by routes/historyCheck.js. Same access list as Accounting 2 · Guwahati.
// Remove (page + route + sidebar entry) once the start date moves to 1-Apr.
import React, { useEffect, useMemo, useState } from 'react';
import { FiRefreshCw, FiDownload, FiAlertTriangle, FiCheckCircle } from 'react-icons/fi';
import { getHistoryCheckBranches, getHistoryCheck } from '../services/api';
import { branchLabel } from '../utils/branchConfig';

const card = { background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '16px', marginBottom: '18px' };
const inr = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const inr0 = (v) => '₹' + Math.round(Number(v || 0)).toLocaleString('en-IN');
const n = (v) => Number(v || 0).toLocaleString('en-IN');
const monthName = (m) => { const [y, mo] = m.split('-'); return new Date(+y, +mo - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' }); };
const dmy = (d) => (d ? d.split('-').reverse().join('-') : '');
const nameOf = (b) => (b === 'unknown' ? 'another branch' : branchLabel(b));

const STATUS = {
  'on-site': { label: 'On dashboard', color: '#16a34a' },
  held: { label: 'Before 1-Aug (held)', color: '#64748b' },
  pending: { label: 'Not on dashboard yet', color: '#d97706' },
  differs: { label: 'Differs from dashboard', color: '#dc2626' },
  'match-other': { label: 'Same as own branch copy', color: '#16a34a' },
  'differs-other': { label: 'Differs from own branch copy', color: '#dc2626' },
  'missing-other': { label: 'Not in own branch feed', color: '#d97706' },
  'cancel-removed': { label: 'Removed from dashboards', color: '#16a34a' },
  'cancel-still-live': { label: 'Still on dashboard — removed at next refresh', color: '#d97706' },
  'cancel-held': { label: 'Will stay off when branch goes live', color: '#64748b' },
  'cancel-pending': { label: 'Not on dashboard', color: '#64748b' },
};

function Kpi({ label, value, sub }) {
  return (
    <div style={{ ...card, marginBottom: 0, padding: '14px' }}>
      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: '1.3rem', fontWeight: 700, marginTop: 4 }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

const Badge = ({ s }) => {
  const x = STATUS[s] || { label: s, color: '#64748b' };
  return <span style={{ fontSize: '0.72rem', fontWeight: 600, color: x.color, border: `1px solid ${x.color}55`, background: `${x.color}14`, borderRadius: 6, padding: '2px 6px', whiteSpace: 'nowrap' }}>{x.label}</span>;
};

const th = { textAlign: 'left', padding: '8px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap' };
const td = { padding: '7px 10px', fontSize: '0.82rem', borderTop: '1px solid var(--border-color)' };
const tdr = { ...td, textAlign: 'right', whiteSpace: 'nowrap' };

function exportXlsx(rows, sheet, file) {
  if (!window.XLSX) { alert('Excel export is still loading — try again in a moment.'); return; }
  const ws = window.XLSX.utils.json_to_sheet(rows);
  const wb = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(wb, ws, sheet.slice(0, 31));
  window.XLSX.writeFile(wb, file);
}

const billRow = (b) => ({
  'Bill No': b.invoiceNo, Date: dmy(b.date), Type: b.type, Customer: b.customer, City: b.city, State: b.state,
  Salesperson: b.salesperson, Lines: b.lines, 'Amount Excl. Tax': b.excl, 'Amount Incl. Tax': b.incl,
  ...(b.foreignOwner ? { 'Belongs to': nameOf(b.foreignOwner) } : {}),
  Status: (STATUS[b.status] || {}).label || b.status,
});

export default function HistoryCheck() {
  const [branches, setBranches] = useState(null);
  const [sel, setSel] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [month, setMonth] = useState('');

  const loadBranches = () => {
    setError('');
    getHistoryCheckBranches()
      .then((r) => { const list = r.data.branches || []; setBranches(list); if (!sel && list.length) setSel(list[0].branch); })
      .catch(() => setError('Could not load branches.'));
  };
  useEffect(loadBranches, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sel) return;
    setLoading(true); setData(null); setQ(''); setMonth('');
    getHistoryCheck(sel)
      .then((r) => setData(r.data))
      .catch(() => setError('Could not load this branch.'))
      .finally(() => setLoading(false));
  }, [sel]);

  const own = useMemo(() => (data ? data.bills.filter((b) => !b.foreignOwner) : []), [data]);
  const foreign = useMemo(() => (data ? data.bills.filter((b) => b.foreignOwner) : []), [data]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return own.filter((b) => (!month || b.date.startsWith(month)) &&
      (!s || [b.invoiceNo, b.customer, b.city, b.salesperson].some((v) => String(v || '').toLowerCase().includes(s))));
  }, [own, q, month]);

  const label = sel ? branchLabel(sel) : '';
  const t = data?.totals;

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1>Kuber History Check <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#d97706', verticalAlign: 'middle', marginLeft: 6 }}>TEMPORARY</span></h1>
          <p>Branches re-sending their full data from 01-04-2026. Check the numbers here — the dashboards still start at 01-08-2026 until every branch is confirmed.</p>
        </div>
        <div className="page-controls">
          <button onClick={() => { loadBranches(); if (sel) { const s = sel; setSel(''); setTimeout(() => setSel(s), 0); } }} title="Refresh"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>
            <FiRefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {error && <div style={{ ...card, color: '#dc2626' }}>{error}</div>}

      {/* Branch strip */}
      {branches && branches.length === 0 && <div style={card}>No branch has sent its full history yet.</div>}
      {branches && branches.length > 0 && (
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', marginBottom: 18, paddingBottom: 4 }}>
          {branches.map((b) => (
            <button key={b.branch} onClick={() => setSel(b.branch)}
              style={{ ...card, marginBottom: 0, minWidth: 220, textAlign: 'left', cursor: 'pointer', color: 'var(--text-primary)',
                borderColor: sel === b.branch ? 'var(--primary-600)' : 'var(--border-color)', boxShadow: sel === b.branch ? '0 0 0 2px var(--primary-600) inset' : 'none' }}>
              <div style={{ fontWeight: 700 }}>{branchLabel(b.branch)}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 4 }}>{b.company} · {dmy(b.earliest)} → {dmy(b.latest)}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Last push {new Date(b.lastPush).toLocaleString('en-IN')}</div>
            </button>
          ))}
        </div>
      )}

      {loading && <div style={card}>Building {label} from the pushed data…</div>}

      {data && t && (
        <>
          {/* Verdict */}
          <div style={{ ...card, display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: t.differs || t.pending ? '#d9770655' : '#16a34a55' }}>
            {t.differs || t.pending ? <FiAlertTriangle color="#d97706" size={20} /> : <FiCheckCircle color="#16a34a" size={20} />}
            <div style={{ fontSize: '0.88rem', lineHeight: 1.55 }}>
              <b>{label}</b>: {n(t.bills)} bills from {dmy(data.earliest)} to {dmy(data.latest)} ({n(t.sales)} sales, {n(t.returns)} returns),
              {' '}{inr0(t.incl)} incl. tax. Series <b>{data.ownSeries}</b>{' '}
              {data.series[0] && data.series[0].missing.length === 0 ? 'is complete (no numbers missing).' : `has ${data.series[0]?.missing.length} missing number(s) — see below.`}
              {' '}{t.differs ? `${t.differs} bill(s) differ from the dashboard. ` : ''}
              {t.pending ? `${t.pending} recent bill(s) will appear on the dashboard at the next refresh. ` : ''}
              {t.absentCancelled ? `${t.absentCancelled} bill(s) sent earlier were left out of this push and are treated as cancelled (${inr0(t.absentIncl)}, see below). ` : ''}
              {t.foreignBills ? `The push also contained ${n(t.foreignBills)} bills of another branch (${inr0(t.foreignIncl)}); ${n(t.foreignMatch)} of them are identical to that branch's own copy and are counted only once.` : ''}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 18 }}>
            <Kpi label="Bills" value={n(t.bills)} sub={`${n(t.sales)} sales · ${n(t.returns)} returns`} />
            <Kpi label="Amount Incl. Tax" value={inr0(t.incl)} />
            <Kpi label="Amount Excl. Tax" value={inr0(t.excl)} />
            <Kpi label="Line Items" value={n(t.lines)} />
            <Kpi label="Before 01-08 (held)" value={n(t.held)} sub="not on dashboards yet" />
            <Kpi label="Other-branch bills" value={n(t.foreignBills)} sub={t.foreignBills ? `${n(t.foreignMatch)} identical to own copy` : ''} />
            <Kpi label="Not counted as sales" value={n(t.skippedDocs)} sub="credit/debit notes, orders" />
            <Kpi label="Cancelled (left out of push)" value={n(t.absentCancelled)} sub={t.absentCancelled ? inr0(t.absentIncl) + ' incl. tax' : 'none'} />
          </div>

          {/* Months */}
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Month-wise — {label}</h3>
              <button onClick={() => exportXlsx(data.months.map((m) => ({ Month: monthName(m.month), Sales: m.sales, Returns: m.returns, Bills: m.sales + m.returns, 'Amount Excl. Tax': m.excl, 'Amount Incl. Tax': m.incl, 'Dashboard Bills': m.onSite ? m.siteBills : '', 'Dashboard Incl. Tax': m.onSite ? m.siteIncl : '' })), 'Months', `${label}_monthwise.xlsx`)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                <FiDownload size={14} /> Excel
              </button>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>
                  <th style={th}>Month</th><th style={{ ...th, textAlign: 'right' }}>Sales</th><th style={{ ...th, textAlign: 'right' }}>Returns</th>
                  <th style={{ ...th, textAlign: 'right' }}>Amount Excl. Tax</th><th style={{ ...th, textAlign: 'right' }}>Amount Incl. Tax</th>
                  <th style={{ ...th, textAlign: 'right' }}>On dashboard</th><th style={th}>Check</th>
                </tr></thead>
                <tbody>
                  {data.months.map((m) => {
                    const ok = m.onSite && m.siteBills === m.sales + m.returns && Math.abs(m.siteIncl - m.incl) < 1;
                    return (
                      <tr key={m.month} onClick={() => setMonth(month === m.month ? '' : m.month)} style={{ cursor: 'pointer', background: month === m.month ? 'var(--bg-hover, rgba(37,99,235,0.08))' : undefined }}>
                        <td style={td}>{monthName(m.month)}</td><td style={tdr}>{n(m.sales)}</td><td style={tdr}>{n(m.returns)}</td>
                        <td style={tdr}>{inr(m.excl)}</td><td style={tdr}>{inr(m.incl)}</td>
                        <td style={tdr}>{m.onSite ? `${n(m.siteBills)} · ${inr0(m.siteIncl)}` : '—'}</td>
                        <td style={td}>{!m.onSite ? <Badge s="held" /> : ok ? <Badge s="on-site" /> : <Badge s={m.siteBills < m.sales + m.returns ? 'pending' : 'differs'} />}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ fontWeight: 700 }}>
                    <td style={td}>Total</td><td style={tdr}>{n(t.sales)}</td><td style={tdr}>{n(t.returns)}</td>
                    <td style={tdr}>{inr(t.excl)}</td><td style={tdr}>{inr(t.incl)}</td><td style={td} /><td style={td} />
                  </tr>
                </tbody>
              </table>
            </div>
            <div style={{ padding: '8px 16px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Click a month to filter the bill list below. Returns are counted as negative amounts.</div>
          </div>

          {/* Series */}
          <div style={card}>
            <h3 style={{ margin: '0 0 10px', fontSize: '1rem' }}>Bill-number series</h3>
            {data.series.map((s) => (
              <div key={s.prefix} style={{ fontSize: '0.85rem', marginBottom: 8 }}>
                <b>{s.prefix}</b> — {n(s.count)} bills, {s.first} to {s.last}.{' '}
                {s.missing.length === 0 ? <span style={{ color: '#16a34a', fontWeight: 600 }}>No numbers missing.</span> : (
                  <span>Missing {s.missing.length}:{' '}
                    {s.missing.map((m, i) => (
                      <span key={m.no}>{i ? ', ' : ''}<span style={{ color: m.note ? 'var(--text-secondary)' : '#dc2626' }}>{m.no}{m.note ? ` (${m.note} — not a sale)` : ''}</span></span>
                    ))}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Bill register */}
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 16px', display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', flex: '1 1 auto' }}>
                All bills — {label}{month ? ` · ${monthName(month)}` : ''} <span style={{ fontWeight: 400, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>({n(shown.length)} of {n(own.length)})</span>
              </h3>
              {month && <button onClick={() => setMonth('')} style={{ fontSize: '0.78rem', padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer' }}>Clear month ✕</button>}
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bill no, customer, city, salesperson"
                style={{ flex: '0 1 300px', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)' }} />
              <button onClick={() => exportXlsx(shown.map(billRow), 'Bills', `${label}_bills${month ? '_' + month : ''}.xlsx`)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                <FiDownload size={14} /> Excel
              </button>
            </div>
            <div style={{ maxHeight: 520, overflow: 'auto' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1 }}><tr>
                  <th style={th}>Bill No</th><th style={th}>Date</th><th style={th}>Type</th><th style={th}>Customer</th><th style={th}>City</th>
                  <th style={th}>Salesperson</th><th style={{ ...th, textAlign: 'right' }}>Excl. Tax</th><th style={{ ...th, textAlign: 'right' }}>Incl. Tax</th><th style={th}>Status</th>
                </tr></thead>
                <tbody>
                  {shown.map((b) => (
                    <tr key={b.invoiceNo}>
                      <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 600 }}>{b.invoiceNo}</td><td style={{ ...td, whiteSpace: 'nowrap' }}>{dmy(b.date)}</td>
                      <td style={{ ...td, color: b.type === 'Return' || b.type === 'Credit note' ? '#dc2626' : undefined }}>{b.type}</td>
                      <td style={td}>{b.customer}</td><td style={td}>{b.city}</td><td style={td}>{b.salesperson}</td>
                      <td style={tdr}>{inr(b.excl)}</td><td style={tdr}>{inr(b.incl)}</td><td style={td}><Badge s={b.status} /></td>
                    </tr>
                  ))}
                  {shown.length === 0 && <tr><td colSpan={9} style={{ ...td, textAlign: 'center', color: 'var(--text-secondary)' }}>No bills match.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* Other-branch bills */}
          {foreign.length > 0 && (
            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>Bills of other branches inside {label}'s push ({n(foreign.length)} · {inr0(t.foreignIncl)})</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                    These were sent by {label}'s Kuber but belong to {[...new Set(foreign.map((b) => nameOf(b.foreignOwner)))].join(', ')}. They are NOT included in {label}'s totals above; where identical to that branch's own copy they are counted once, under that branch.
                  </div>
                </div>
                <button onClick={() => exportXlsx(foreign.map(billRow), 'Other branch bills', `${label}_other_branch_bills.xlsx`)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                  <FiDownload size={14} /> Excel
                </button>
              </div>
              <div style={{ maxHeight: 420, overflow: 'auto' }}>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1 }}><tr>
                    <th style={th}>Bill No</th><th style={th}>Date</th><th style={th}>Type</th><th style={th}>Customer</th><th style={th}>Belongs to</th>
                    <th style={{ ...th, textAlign: 'right' }}>Incl. Tax</th><th style={th}>Status</th>
                  </tr></thead>
                  <tbody>
                    {foreign.map((b) => (
                      <tr key={b.invoiceNo}>
                        <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 600 }}>{b.invoiceNo}</td><td style={{ ...td, whiteSpace: 'nowrap' }}>{dmy(b.date)}</td>
                        <td style={td}>{b.type}</td><td style={td}>{b.customer}</td><td style={td}>{nameOf(b.foreignOwner)}</td>
                        <td style={tdr}>{inr(b.incl)}</td><td style={td}><Badge s={b.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Cancelled — sent earlier, left out of the full push */}
          <div style={{ ...card, padding: 0, overflow: 'hidden', borderColor: data.cancelled.length ? '#dc262655' : 'var(--border-color)' }}>
            <div style={{ padding: '14px 16px', display: 'flex', gap: 10, alignItems: 'center', borderBottom: '1px solid var(--border-color)' }}>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: '1rem' }}>Cancelled bills — sent earlier, left out of the full push ({n(data.cancelled.length)}{data.cancelled.length ? ` · ${inr0(t.absentIncl)}` : ''})</h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                  {label}'s Kuber sent these bills before, but did not include them in the full push that began {dmy(data.pushSince)}. Kuber leaves cancelled bills out of a full push,
                  so they are treated as cancelled and kept off the dashboards. They are NOT included in the totals above.{' '}
                  {data.cancelRuleLive
                    ? <b>This rule is switched on for {label}.</b>
                    : <b style={{ color: '#d97706' }}>Preview only — this rule is switched on for {label} once its full push is confirmed.</b>}
                </div>
                {data.cancelRefused && (
                  <div style={{ fontSize: '0.8rem', color: '#dc2626', marginTop: 6, fontWeight: 600 }}>
                    ⚠ {n(data.cancelRefused.absent)} bills are missing — more than the safety limit of {n(data.cancelRefused.cap)}. The push may be incomplete, so none of them have been removed. Check before going further.
                  </div>
                )}
              </div>
              {data.cancelled.length > 0 && (
                <button onClick={() => exportXlsx(data.cancelled.map((c) => ({ 'Bill No': c.invoiceNo, Date: dmy(c.date), Type: c.type, Customer: c.customer, City: c.city, Salesperson: c.salesperson, 'Amount Excl. Tax': c.excl, 'Amount Incl. Tax': c.incl, 'Last received': dmy(c.lastReceived), Status: (STATUS[c.status] || {}).label || c.status })), 'Cancelled bills', `${label}_cancelled_bills.xlsx`)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
                  <FiDownload size={14} /> Excel
                </button>
              )}
            </div>
            {data.cancelled.length === 0 ? (
              <div style={{ padding: '12px 16px', fontSize: '0.85rem', color: '#16a34a', fontWeight: 600 }}>Every bill sent before the full push was sent again — nothing cancelled.</div>
            ) : (
              <div style={{ maxHeight: 420, overflow: 'auto' }}>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1 }}><tr>
                    <th style={th}>Bill No</th><th style={th}>Date</th><th style={th}>Type</th><th style={th}>Customer</th><th style={th}>City</th><th style={th}>Salesperson</th>
                    <th style={{ ...th, textAlign: 'right' }}>Excl. Tax</th><th style={{ ...th, textAlign: 'right' }}>Incl. Tax</th><th style={th}>Last received</th><th style={th}>Status</th>
                  </tr></thead>
                  <tbody>
                    {data.cancelled.map((c) => (
                      <tr key={c.invoiceNo}>
                        <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 600 }}>{c.invoiceNo}</td><td style={{ ...td, whiteSpace: 'nowrap' }}>{dmy(c.date)}</td>
                        <td style={td}>{c.type}</td><td style={td}>{c.customer}</td><td style={td}>{c.city}</td><td style={td}>{c.salesperson}</td>
                        <td style={tdr}>{inr(c.excl)}</td><td style={tdr}>{inr(c.incl)}</td><td style={{ ...td, whiteSpace: 'nowrap' }}>{dmy(c.lastReceived)}</td><td style={td}><Badge s={c.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Skipped docs */}
          {data.skipped.length > 0 && (
            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-color)' }}>
                <h3 style={{ margin: 0, fontSize: '1rem' }}>Documents not counted as sales ({n(data.skipped.length)})</h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>Credit notes, debit notes, sales orders and proforma invoices — received, but kept out of revenue (same rule as the dashboards).</div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr><th style={th}>Doc No</th><th style={th}>Date</th><th style={th}>Type</th><th style={th}>Customer</th><th style={{ ...th, textAlign: 'right' }}>Amount</th></tr></thead>
                  <tbody>
                    {data.skipped.map((d) => (
                      <tr key={d.invoiceNo}>
                        <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 600 }}>{d.invoiceNo}</td><td style={{ ...td, whiteSpace: 'nowrap' }}>{dmy(d.date)}</td>
                        <td style={td}>{d.type}</td><td style={td}>{d.customer}</td><td style={tdr}>{inr(d.incl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: 24 }}>
            Built {new Date(data.builtAt).toLocaleString('en-IN')} from {n(data.captures)} pushes (refreshes every 10 minutes). Window 01-04-2026 onward.
          </div>
        </>
      )}
    </div>
  );
}
