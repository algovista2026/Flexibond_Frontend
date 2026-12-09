import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FiSearch, FiRefreshCw, FiXCircle, FiRotateCcw, FiAlertTriangle } from 'react-icons/fi';
import { billCancelLookup, billCancelApply, billCancelHistory, billCancelUndo } from '../services/api';
import { branchLabel } from '../utils/branchConfig';

/**
 * Bill Cancellation (admin, 2026-12-09) — remove ONE bill that was cancelled in Kuber but that
 * Kuber never re-sent (its 72-hour re-push isn't arriving). Find the bill → confirm → give a
 * reason → cancel. Every cancellation is logged below and can be undone.
 *
 * Stored as an OVERRIDE server-side (routes/billCancellation.js): the dashboards are rebuilt from
 * the Kuber data every ~10 minutes, and the rebuild drops every active cancellation each time.
 */
const BillCancellation = () => {
  const [billNo, setBillNo] = useState('');
  const [result, setResult] = useState(null);
  const [looking, setLooking] = useState(false);
  const [notFound, setNotFound] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [history, setHistory] = useState([]);
  const [histLoading, setHistLoading] = useState(true);

  const fmtINR = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN') : '—');
  const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

  const loadHistory = () => {
    setHistLoading(true);
    billCancelHistory()
      .then((res) => setHistory(res.data.data || []))
      .catch(() => setHistory([]))
      .finally(() => setHistLoading(false));
  };
  useEffect(loadHistory, []);

  const lookup = async (e, no = billNo) => {
    e?.preventDefault();
    const q = String(no).trim();
    if (!q) return;
    setLooking(true); setNotFound(''); setResult(null);
    try {
      const res = await billCancelLookup(q);
      setResult(res.data.data);
    } catch (err) {
      setNotFound(err.response?.data?.message || 'Lookup failed');
    } finally {
      setLooking(false);
    }
  };

  const cancel = async (m) => {
    if (!reason.trim()) { toast.error('Please enter a reason (e.g. "Cancelled in Kuber on 6-Dec")'); return; }
    if (!window.confirm(`Cancel ${m.invoiceNo}?\n\n${m.customerName} · ${fmtINR(m.billAmount)} incl. tax · ${branchLabel(m.branch)}\n\nIt will be removed from every dashboard. You can undo this later.`)) return;
    setBusy(m.branch);
    try {
      const res = await billCancelApply(m.invoiceNo, m.branch, reason.trim());
      toast.success(res.data.message || 'Bill cancelled');
      setReason('');
      loadHistory();
      lookup(null, m.invoiceNo);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not cancel the bill');
    } finally {
      setBusy('');
    }
  };

  const undo = async (row) => {
    if (!window.confirm(`Undo this cancellation?\n\n${row.invoiceNo} (${row.customerName}) will come back on the dashboards.`)) return;
    try {
      const res = await billCancelUndo(row._id);
      toast.success(res.data.message || 'Cancellation undone');
      loadHistory();
      if (result && (result.matches.concat(result.cancelled)).some((m) => m.invoiceNo === row.invoiceNo)) lookup(null, row.invoiceNo);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not undo');
    }
  };

  const card = { background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)' };
  const labelSty = { display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '6px' };
  const inputSty = { width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: '#fff', fontSize: '0.92rem', color: 'var(--text-primary)' };

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1>Bill Cancellation</h1>
          <p>Remove a bill that was cancelled in Kuber but still shows on the dashboards. It stays removed after every data refresh, and can be undone.</p>
        </div>
        <div className="page-controls">
          <button onClick={loadHistory} title="Refresh history"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>
            <FiRefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>

      {/* Step 1: find the bill */}
      <div style={{ ...card, padding: '22px', marginBottom: '20px' }}>
        <form onSubmit={lookup} style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <label style={labelSty}>Bill Number</label>
            <input value={billNo} onChange={(e) => setBillNo(e.target.value)} placeholder="e.g. UFPL/M/1100" style={inputSty} />
          </div>
          <button type="submit" disabled={looking || !billNo.trim()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 18px', borderRadius: '8px', border: 'none', background: 'var(--primary-600)', color: '#fff', fontWeight: 600, cursor: looking || !billNo.trim() ? 'not-allowed' : 'pointer', opacity: looking || !billNo.trim() ? 0.6 : 1 }}>
            <FiSearch size={15} /> {looking ? 'Searching…' : 'Find Bill'}
          </button>
        </form>
        {notFound && (
          <div style={{ marginTop: '14px', display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '0.88rem' }}>
            <FiAlertTriangle size={15} /> {notFound}
          </div>
        )}
      </div>

      {/* Step 2: confirm + cancel */}
      {result && result.cancelled.map((c) => (
        <div key={c._id} style={{ ...card, padding: '16px 22px', marginBottom: '14px', borderColor: '#fecaca', background: '#fff7f7' }}>
          <strong>{c.invoiceNo}</strong> ({branchLabel(c.branch)}) is already cancelled — by {c.cancelledBy || '—'} on {fmtDateTime(c.cancelledAt)}{c.reason ? ` · “${c.reason}”` : ''}. Use Undo below to bring it back.
        </div>
      ))}
      {result && result.matches.map((m) => (
        <div key={m.branch + m.invoiceNo} style={{ ...card, padding: '22px', marginBottom: '20px' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '1rem' }}>Bill {m.invoiceNo}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '16px', marginBottom: '22px' }}>
            <Field label="Date" value={fmtDate(m.date)} />
            <Field label="Customer" value={m.customerName || '—'} strong />
            <Field label="Branch" value={branchLabel(m.branch)} />
            <Field label="Salesperson" value={m.salesperson || '—'} />
            <Field label="Amount (Incl. Taxes)" value={fmtINR(m.billAmount)} />
            <Field label="Amount (Excl. Taxes)" value={fmtINR(m.assessableAmount)} />
            <Field label="Type" value={m.crDr === 'Credit' ? 'Sales Return' : 'Sale'} />
            <Field label="Line Items" value={m.lineCount} />
          </div>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', paddingTop: '18px', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <label style={labelSty}>Reason</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder='e.g. "Cancelled in Kuber on 6-Dec"' style={inputSty} />
            </div>
            <button onClick={() => cancel(m)} disabled={!!busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 18px', borderRadius: '8px', border: 'none', background: busy ? 'var(--border-color)' : '#dc2626', color: busy ? 'var(--text-muted)' : '#fff', fontWeight: 600, cursor: busy ? 'not-allowed' : 'pointer' }}>
              <FiXCircle size={15} /> {busy === m.branch ? 'Cancelling…' : 'Cancel This Bill'}
            </button>
          </div>
          <p style={{ margin: '14px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Removes {fmtINR(m.billAmount)} (incl. taxes) and {m.lineCount} line item{m.lineCount === 1 ? '' : 's'} from every dashboard.
          </p>
        </div>
      ))}

      {/* Step 3: log */}
      <div className="data-table-wrapper" style={card}>
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--border-color)' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>Cancelled Bills {history.length ? `(${history.length})` : ''}</h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>Newest first. Undo puts the bill back exactly as Kuber sent it.</p>
        </div>
        <div style={{ maxHeight: '460px', overflowY: 'auto' }}>
          <table className="data-table">
            <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr>
                <th>Bill No</th><th>Date</th><th>Customer</th><th>Branch</th>
                <th style={{ textAlign: 'right' }}>Incl. Taxes</th><th>Reason</th><th>Cancelled By</th><th>Cancelled At</th>
                <th style={{ textAlign: 'right' }}>Undo</th>
              </tr>
            </thead>
            <tbody>
              {histLoading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading…</td></tr>
              ) : history.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No bills cancelled yet.</td></tr>
              ) : history.map((r) => (
                <tr key={r._id} style={{ opacity: r.undoneAt ? 0.55 : 1 }}>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.invoiceNo}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.invoiceDate)}</td>
                  <td>{r.customerName || '—'}</td>
                  <td>{branchLabel(r.branch)}</td>
                  <td style={{ textAlign: 'right' }}>{fmtINR(r.billAmount)}</td>
                  <td>{r.reason || '—'}</td>
                  <td>{r.cancelledBy || '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.cancelledAt)}</td>
                  <td style={{ textAlign: 'right' }}>
                    {r.undoneAt ? (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Undone by {r.undoneBy || '—'}<br />{fmtDateTime(r.undoneAt)}</span>
                    ) : (
                      <button onClick={() => undo(r)} title="Bring this bill back"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 10px', borderRadius: '6px', border: '1px solid var(--border-color)', background: '#fff', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}>
                        <FiRotateCcw size={13} /> Undo
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const Field = ({ label, value, strong }) => (
  <div>
    <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '4px' }}>{label}</div>
    <div style={{ fontSize: strong ? '1rem' : '0.92rem', fontWeight: strong ? 700 : 500, color: strong ? 'var(--primary-600)' : 'var(--text-primary)', wordBreak: 'break-word' }}>{value}</div>
  </div>
);

export default BillCancellation;
