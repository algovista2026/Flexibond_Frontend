import React, { useEffect, useMemo, useState } from 'react';
import { FiRefreshCw, FiSearch, FiDownload } from 'react-icons/fi';
import { getCancelledBills } from '../services/api';
import { branchLabel } from '../utils/branchConfig';

/**
 * Cancelled Bills (admin, READ-ONLY, 2026-12-25) — every bill removed from the dashboards as
 * cancelled, in one place, whatever removed it:
 *   Kuber     — sent by Kuber on the /cancelled feed
 *   Full push — left out of the branch's full-history re-send
 *   Flagged   — Kuber's newest copy of the bill came through zeroed / flagged cancelled
 *   Manual    — marked on the Bill Cancellation page
 * Nothing on this page can change data. Backend: routes/cancelledBills.js.
 */
const SOURCES = {
  kuber: { label: 'Sent by Kuber', color: '#2563eb', bg: '#dbeafe' },
  absent: { label: 'Missing from full push', color: '#7c3aed', bg: '#ede9fe' },
  flagged: { label: 'Flagged by Kuber', color: '#0891b2', bg: '#cffafe' },
  manual: { label: 'Manual', color: '#b45309', bg: '#fef3c7' },
};
const STATUS = {
  removed: { label: 'Removed from dashboard', color: '#166534', bg: '#dcfce7' },
  pending: { label: 'Removed at next refresh', color: '#854d0e', bg: '#fef9c3' },
  'not-found': { label: 'Bill not on dashboard', color: '#475569', bg: '#f1f5f9' },
  held: { label: 'Held back (safety limit)', color: '#991b1b', bg: '#fee2e2' },
};

const fmtINR = (v) => (v === null || v === undefined ? '—'
  : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v));
const fmtDate = (d) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN') : '—');
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const Pill = ({ def }) => (
  <span style={{ display: 'inline-block', padding: '2px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 600, color: def.color, background: def.bg, whiteSpace: 'nowrap' }}>
    {def.label}
  </span>
);

const card = { background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)' };
const selSty = { padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-color)', background: '#fff', fontSize: '0.88rem', color: 'var(--text-primary)' };

const CancelledBills = () => {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [source, setSource] = useState('');
  const [branch, setBranch] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    getCancelledBills()
      .then((res) => { setRows(res.data.rows || []); setMeta({ lastFinishedAt: res.data.lastFinishedAt }); })
      .catch((e) => { setRows([]); setError(e?.response?.data?.message || 'Could not load cancelled bills'); })
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const branches = useMemo(() => [...new Set(rows.map((r) => r.branch))].sort(), [rows]);
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (!source || r.source === source) && (!branch || r.branch === branch)
      && (!t || `${r.invoiceNo} ${r.customer} ${r.city}`.toLowerCase().includes(t)));
  }, [rows, q, source, branch]);

  const removedRows = shown.filter((r) => r.status === 'removed');
  const removedValue = removedRows.reduce((s, r) => s + (r.incl || 0), 0);
  const bySource = Object.keys(SOURCES).map((k) => [k, shown.filter((r) => r.source === k).length]);

  const exportXlsx = () => {
    if (!window.XLSX) return;
    const data = shown.map((r) => ({
      'Bill No': r.invoiceNo, 'Bill Date': r.date || '', Branch: branchLabel(r.branch), Company: r.company,
      Customer: r.customer, City: r.city, Type: r.type, 'Amount (Incl. Taxes)': r.incl ?? '',
      'Amount (Excl. Taxes)': r.excl ?? '', 'Cancelled By': SOURCES[r.source]?.label || r.source,
      Status: STATUS[r.status]?.label || r.status, 'Received / Cancelled At': r.source === 'absent' ? `Full push of ${fmtDate(r.fullPush)}` : (r.at ? fmtDateTime(r.at) : ''),
      Reason: r.reason || '',
    }));
    const ws = window.XLSX.utils.json_to_sheet(data);
    const wb = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(wb, ws, 'Cancelled Bills');
    window.XLSX.writeFile(wb, `Cancelled_Bills_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const btn = { display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 };

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1>Cancelled Bills</h1>
          <p>Every bill taken off the dashboards as cancelled, and why. View only.
            {meta.lastFinishedAt ? ` Last data refresh: ${fmtDateTime(meta.lastFinishedAt)}.` : ''}</p>
        </div>
        <div className="page-controls" style={{ display: 'flex', gap: '8px' }}>
          <button onClick={exportXlsx} style={btn} title="Download the rows shown as Excel" disabled={!shown.length}><FiDownload size={15} /> Excel</button>
          <button onClick={load} style={btn} title="Refresh"><FiRefreshCw size={15} /> Refresh</button>
        </div>
      </div>

      <div className="kpi-grid" style={{ marginBottom: '20px' }}>
        <div className="kpi-card"><div className="kpi-content">
          <span className="kpi-label">Bills removed</span>
          <span className="kpi-value">{removedRows.length}</span>
          <span className="kpi-sub">{fmtINR(removedValue)} incl. taxes</span>
        </div></div>
        {bySource.map(([k, n]) => (
          <div className="kpi-card" key={k}><div className="kpi-content">
            <span className="kpi-label">{SOURCES[k].label}</span>
            <span className="kpi-value">{n}</span>
          </div></div>
        ))}
      </div>

      <div className="data-table-wrapper" style={card}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
            <FiSearch size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bill no, customer, city"
              style={{ ...selSty, width: '100%', paddingLeft: '32px' }} />
          </div>
          <select value={source} onChange={(e) => setSource(e.target.value)} style={selSty}>
            <option value="">All reasons</option>
            {Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select value={branch} onChange={(e) => setBranch(e.target.value)} style={selSty}>
            <option value="">All branches</option>
            {branches.map((b) => <option key={b} value={b}>{branchLabel(b)}</option>)}
          </select>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{shown.length} of {rows.length}</span>
        </div>
        <div style={{ maxHeight: '600px', overflow: 'auto' }}>
          <table className="data-table">
            <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
              <tr>
                <th>Bill No</th><th>Bill Date</th><th>Branch</th><th>Customer</th><th>Type</th>
                <th style={{ textAlign: 'right' }}>Incl. Taxes</th><th>Cancelled By</th><th>Status</th><th>Received / Cancelled</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading…</td></tr>
              ) : error ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: 'var(--danger, #dc2626)' }}>{error}</td></tr>
              ) : shown.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No cancelled bills{rows.length ? ' match these filters' : ''}.</td></tr>
              ) : shown.map((r, i) => (
                <tr key={`${r.source}-${r.branch}-${r.invoiceNo}-${r.date}-${i}`}>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.invoiceNo}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.date)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{branchLabel(r.branch)}</td>
                  <td title={r.city ? `${r.customer} · ${r.city}` : r.customer}>{r.customer || '—'}{r.city ? <span style={{ color: 'var(--text-muted)' }}> · {r.city}</span> : null}</td>
                  <td>{r.type || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{fmtINR(r.incl)}</td>
                  <td title={r.reason ? `Reason: ${r.reason}${r.by ? ` · by ${r.by}` : ''}` : undefined}><Pill def={SOURCES[r.source] || { label: r.source, color: '#334155', bg: '#f1f5f9' }} /></td>
                  <td><Pill def={STATUS[r.status] || { label: r.status, color: '#334155', bg: '#f1f5f9' }} /></td>
                  <td style={{ whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>{r.source === 'absent' ? `Full push of ${fmtDate(r.fullPush)}` : fmtDateTime(r.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CancelledBills;
