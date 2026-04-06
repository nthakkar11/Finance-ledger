import React, { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { authAPI } from '../services/api'
import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, Users,
  LogOut, ChevronLeft, ChevronRight, Activity, KeyRound, X, Eye, EyeOff,
} from 'lucide-react'

// ── Change Password Modal ─────────────────────────────────────────────────────
function ChangePasswordModal({ onClose }) {
  const [form, setForm]       = useState({ current_password: '', new_password: '', confirm: '' })
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew]         = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (form.new_password !== form.confirm) {
      setError('New passwords do not match.')
      return
    }
    if (form.new_password.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }

    setLoading(true)
    try {
      const res = await authAPI.changePassword({
        current_password: form.current_password,
        new_password: form.new_password,
      })
      setSuccess(res.data?.message || 'Password changed successfully.')
      setForm({ current_password: '', new_password: '', confirm: '' })
    } catch (err) {
      const detail = err.response?.data?.detail
      setError(Array.isArray(detail) ? detail.map(d => d.msg).join(', ') : (detail || 'Failed to change password.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="modal" style={{ maxWidth: 400 }}>
        {/* Header */}
        <div className="modal-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={16} color="var(--accent)" /> Change Password
          </span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ fontSize: '0.78rem', color: 'var(--text3)', marginBottom: 16, lineHeight: 1.6 }}>
          Enter your current password (or the temporary password given by an admin) and choose a new permanent password.
        </div>

        {error   && <div className="alert alert-error">{error}</div>}
        {success && (
          <div className="alert alert-success" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {success}
            <button className="btn btn-primary btn-sm" onClick={onClose} style={{ alignSelf: 'flex-start' }}>
              Done
            </button>
          </div>
        )}

        {!success && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Current password */}
            <div className="form-group">
              <label className="form-label">Current Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showCurrent ? 'text' : 'password'}
                  value={form.current_password}
                  onChange={e => f('current_password', e.target.value)}
                  required
                  placeholder="Your current or temporary password"
                  style={{ paddingRight: 36 }}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent(p => !p)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer', padding: 0 }}
                >
                  {showCurrent ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {/* New password */}
            <div className="form-group">
              <label className="form-label">New Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showNew ? 'text' : 'password'}
                  value={form.new_password}
                  onChange={e => f('new_password', e.target.value)}
                  required
                  placeholder="Min. 8 characters"
                  style={{ paddingRight: 36 }}
                />
                <button
                  type="button"
                  onClick={() => setShowNew(p => !p)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer', padding: 0 }}
                >
                  {showNew ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            {/* Confirm */}
            <div className="form-group">
              <label className="form-label">Confirm New Password</label>
              <input
                className="input"
                type="password"
                value={form.confirm}
                onChange={e => f('confirm', e.target.value)}
                required
                placeholder="Repeat new password"
              />
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? <div className="spinner" /> : 'Change Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Layout ────────────────────────────────────────────────────────────────────
export default function Layout() {
  const { user, logout, isAdmin, isAnalyst, isViewer } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed]         = useState(false)
  const [showChangePass, setShowChangePass] = useState(false)

  const handleLogout = () => { logout(); navigate('/login') }

  const navItems = [
    { to: '/dashboard',    icon: LayoutDashboard, label: 'Dashboard' },
    ...(!isViewer ? [{ to: '/transactions', icon: ArrowLeftRight, label: 'Transactions' }] : []),
    ...(isAnalyst ? [{ to: '/insights',     icon: TrendingUp,     label: 'Global Insights' }] : []),
    ...(isAdmin   ? [{ to: '/users',        icon: Users,          label: 'User Management' }] : []),
  ]

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <aside style={{
        width: collapsed ? 60 : 220,
        background: 'var(--bg2)',
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        position: 'fixed',
        top: 0, left: 0, bottom: 0,
        transition: 'width 0.2s ease',
        zIndex: 100,
        overflow: 'hidden',
      }}>
        {/* Logo */}
        <div style={{
          padding: collapsed ? '20px 0' : '20px 18px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          minHeight: 64,
        }}>
          {!collapsed && (
            <div>
              <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: '1rem', color: 'var(--accent)', letterSpacing: '-0.02em' }}>
                LEDGER
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text3)', letterSpacing: '0.1em' }}>FINANCE SYSTEM</div>
            </div>
          )}
          {collapsed && <Activity size={18} color="var(--accent)" />}
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} style={({ isActive }) => ({
              display: 'flex', alignItems: 'center',
              gap: 10, padding: collapsed ? '10px 0' : '9px 12px',
              justifyContent: collapsed ? 'center' : 'flex-start',
              borderRadius: 'var(--radius)',
              color: isActive ? 'var(--accent)' : 'var(--text2)',
              background: isActive ? 'rgba(0,212,170,0.08)' : 'transparent',
              fontSize: '0.85rem',
              transition: 'all 0.15s',
              fontWeight: isActive ? 500 : 400,
              textDecoration: 'none',
              border: isActive ? '1px solid rgba(0,212,170,0.15)' : '1px solid transparent',
            })}>
              <Icon size={16} style={{ flexShrink: 0 }} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* User card + actions */}
        <div style={{
          padding: collapsed ? '12px 0' : '12px 10px',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}>
          {/* User info */}
          {!collapsed && (
            <div style={{ padding: '8px 10px', borderRadius: 'var(--radius)', background: 'var(--bg3)', marginBottom: 2 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text)', marginBottom: 2 }}>
                {user?.username}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className={`badge badge-${user?.role?.toLowerCase()}`}>{user?.role}</span>
                <span className={`badge badge-${user?.status?.toLowerCase()}`}>{user?.status}</span>
              </div>
            </div>
          )}

          {/* Change Password */}
          <button
            onClick={() => setShowChangePass(true)}
            title="Change Password"
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: collapsed ? '10px 0' : '7px 10px',
              justifyContent: collapsed ? 'center' : 'flex-start',
              background: 'transparent', border: 'none',
              color: 'var(--text3)', fontSize: '0.82rem', cursor: 'pointer',
              borderRadius: 'var(--radius)', transition: 'all 0.15s',
              width: '100%',
            }}
            onMouseOver={e => { e.currentTarget.style.color = 'var(--accent)'; e.currentTarget.style.background = 'rgba(0,212,170,0.07)' }}
            onMouseOut={e => { e.currentTarget.style.color = 'var(--text3)'; e.currentTarget.style.background = 'transparent' }}
          >
            <KeyRound size={14} style={{ flexShrink: 0 }} />
            {!collapsed && 'Change Password'}
          </button>

          {/* Logout */}
          <button
            onClick={handleLogout}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: collapsed ? '10px 0' : '7px 10px',
              justifyContent: collapsed ? 'center' : 'flex-start',
              background: 'transparent', border: 'none',
              color: 'var(--text3)', fontSize: '0.82rem', cursor: 'pointer',
              borderRadius: 'var(--radius)', transition: 'all 0.15s',
              width: '100%',
            }}
            onMouseOver={e => { e.currentTarget.style.color = 'var(--red)'; e.currentTarget.style.background = 'rgba(255,92,108,0.08)' }}
            onMouseOut={e => { e.currentTarget.style.color = 'var(--text3)'; e.currentTarget.style.background = 'transparent' }}
          >
            <LogOut size={14} style={{ flexShrink: 0 }} />
            {!collapsed && 'Logout'}
          </button>
        </div>

        {/* Collapse toggle */}
        <button
          onClick={() => setCollapsed(!collapsed)}
          style={{
            position: 'absolute', top: 20, right: -12,
            width: 24, height: 24,
            background: 'var(--bg2)', border: '1px solid var(--border2)',
            borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'var(--text3)', zIndex: 101,
          }}
        >
          {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
        </button>
      </aside>

      {/* Main content */}
      <main style={{
        flex: 1,
        marginLeft: collapsed ? 60 : 220,
        transition: 'margin-left 0.2s ease',
        minHeight: '100vh',
        padding: '32px',
        maxWidth: '100%',
      }}>
        <Outlet />
      </main>

      {/* Change Password Modal — rendered at root level so it's always on top */}
      {showChangePass && <ChangePasswordModal onClose={() => setShowChangePass(false)} />}
    </div>
  )
}
