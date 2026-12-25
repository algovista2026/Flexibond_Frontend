import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { FiHome, FiUploadCloud, FiUsers, FiLogOut, FiBox, FiBarChart2, FiDollarSign, FiGitBranch, FiMap, FiMapPin, FiLayers, FiBriefcase, FiDatabase, FiUserCheck, FiBookOpen, FiBook, FiZap, FiCheckSquare, FiXCircle, FiList } from 'react-icons/fi';
import { MANUAL_UPLOAD_ENABLED } from '../config';
import NotificationPanel from './NotificationPanel';
import { clearGlobalFilters } from '../utils/globalFilters';
import './Sidebar.css';
import { isAnyAdmin, canSeeAccounting, canSeeAccounting2, canSeeAccountingTest } from '../utils/roles';

const Sidebar = ({ isOpen, onClose, user: propUser }) => {
  const navigate = useNavigate();
  const localUser = JSON.parse(sessionStorage.getItem('flexibond_user') || '{}');
  const user = propUser || localUser;

  const handleLogout = () => {
    sessionStorage.removeItem('flexibond_token');
    sessionStorage.removeItem('flexibond_user');
    clearGlobalFilters(); // fresh session → next login starts with no filters applied
    if (onClose) onClose();
    navigate('/login');
  };

  // Tiers: 'admin' = SUPER admin (Flexibond) · 'subadmin' = SUB ADMIN, same admin surface but
  // depot-blind (2026-09-08) · 'companyadmin' = master control over ONE company. A company admin
  // gets the admin section too, minus System Logs (the global audit trail).
  const isAdmin = isAnyAdmin(user); // "sees everything its scope allows"
  const permissions = user.permissions || [
    'overview', 'products', 'salesperson', 'comparison', 'clients', 'branch', 'geographic',
    'financials', 'channel',
  ];

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="sidebar-header">
        <img src="/newnewlogobro.png" alt="Flexibond — An Attachment" className="sidebar-logo" />
      </div>

      <nav className="sidebar-nav">
        {(isAdmin || permissions.includes('overview')) && (
          <NavLink to="/dashboard" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiHome className="nav-icon" />
            <span>Dashboard</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('products')) && (
          <>
            <NavLink to="/products" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiBox className="nav-icon" />
              <span>Products</span>
            </NavLink>
            <NavLink to="/product-comparison" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiLayers className="nav-icon" />
              <span>Product Comparison</span>
            </NavLink>
          </>
        )}
        {(isAdmin || permissions.includes('salesperson')) && (
          <NavLink to="/salesperson" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiUsers className="nav-icon" />
            <span>Salesperson</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('comparison')) && (
          <NavLink to="/comparison" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiBarChart2 className="nav-icon" />
            <span>Salesperson Comparison</span>
          </NavLink>
        )}
        {/* Branch Analytics has its own permission since 2026-09-01 (it used to ride on `overview`,
            so it could not be withheld). Same for Geographic below (used to ride on `salesperson`). */}
        {(isAdmin || permissions.includes('branch')) && (
          <NavLink to="/branch" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiMapPin className="nav-icon" />
            <span>Branch Analytics</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('clients')) && (
          <NavLink to="/clients" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiBriefcase className="nav-icon" />
            <span>Clients</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('geographic')) && (
          <NavLink to="/geographic" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiMap className="nav-icon" />
            <span>Geographic</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('financials')) && (
          <NavLink to="/financial" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiDollarSign className="nav-icon" />
            <span>Financials</span>
          </NavLink>
        )}
        {(isAdmin || permissions.includes('channel')) && (
          <NavLink to="/channel" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiGitBranch className="nav-icon" />
            <span>Channel</span>
          </NavLink>
        )}
        {/* Accounting (demo skeleton, 2026-10-01) — named logins only, see utils/roles.js. */}
        {canSeeAccounting(user) && (
          <NavLink to="/accounting" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiBookOpen className="nav-icon" />
            <span>Accounting</span>
          </NavLink>
        )}
        {/* Accounting 2 (2026-10-01) — real Tally data, Guwahati only. Own allowlist (+ accufpl). */}
        {canSeeAccounting2(user) && (
          <NavLink to="/accounting-2" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiBook className="nav-icon" />
            <span>Accounting 2 · Guwahati</span>
          </NavLink>
        )}
        {/* Accounting · Tally API (2026-10-14) — the book the Tally vendor's pushes build. Test. */}
        {canSeeAccountingTest(user) && (
          <NavLink to="/accounting-tally" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiZap className="nav-icon" />
            <span>Accounting · Tally API</span>
          </NavLink>
        )}
        {/* TEMPORARY Kuber History Check (2026-12-06) — full-history re-pushes; Accounting 2 allowlist. */}
        {canSeeAccounting2(user) && (
          <NavLink to="/history-check" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiCheckSquare className="nav-icon" />
            <span>Kuber History Check</span>
          </NavLink>
        )}
        
        {/* Admin + Upload access. Company accounts get a VIEW-ONLY Upload section (2026-08-06),
            regardless of the upload permission. */}
        {MANUAL_UPLOAD_ENABLED && (isAdmin || permissions.includes('upload') || user.scopeType === 'company') && (
          <NavLink to="/upload" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <FiUploadCloud className="nav-icon" />
            <span>Data Upload</span>
          </NavLink>
        )}

        {isAdmin && (
          <>
            <div style={{ padding: '16px 20px 8px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Admin Only</div>
            <NavLink to="/admin" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiUsers className="nav-icon" />
              <span>User Management</span>
            </NavLink>
            {/* System Logs is open to EVERY admin tier (2026-09-08), but each sees a different
                slice — you never see the logins or changes of a tier above you, and a company admin
                additionally sees only its own company's accounts. Enforced server-side in
                `utils/logVisibility.js`; this nav entry is just discoverability. */}
            <NavLink to="/logs" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiBarChart2 className="nav-icon" />
              <span>System Logs</span>
            </NavLink>
            <NavLink to="/data-logs" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiDatabase className="nav-icon" />
              <span>Data Logs</span>
            </NavLink>
            <NavLink to="/salesperson-change" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiUserCheck className="nav-icon" />
              <span>Salesperson Change</span>
            </NavLink>
            {/* Bill Cancellation (2026-12-09) — remove a bill Kuber never re-sent as cancelled. */}
            <NavLink to="/bill-cancellation" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiXCircle className="nav-icon" />
              <span>Bill Cancellation</span>
            </NavLink>
            {/* Cancelled Bills (2026-12-25) — read-only list of every cancelled bill and why. */}
            <NavLink to="/cancelled-bills" onClick={onClose} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <FiList className="nav-icon" />
              <span>Cancelled Bills</span>
            </NavLink>
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="user-info">
          <div className="avatar">{user.username ? user.username.charAt(0).toUpperCase() : 'U'}</div>
          <div className="details">
            <span className="name">{user.username || 'User'}</span>
            <span className="role">{user.role || 'Admin'}</span>
          </div>
        </div>
        <button className="btn-logout" onClick={handleLogout}>
          <FiLogOut />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
