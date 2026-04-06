import React, { useEffect, useState, useCallback } from 'react'
import { userAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Shield, UserCheck, UserX, Key, RefreshCw, X, Copy, Check } from 'lucide-react'

function RoleModal({ user, onClose, onSave }) {
  const [role, setRole] = useState(user.role)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSave = async () => {
    setLoading(true)
    try {
      await userAPI.updateRole(user.id, role)
      onSave()
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to update role')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 380 }}>
        <div className="modal-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Update Role — {user.username}
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer' }}><X size={16} /></button>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-group">
          <label className="form-label">Role</label>
          <select className="input" value={role} onChange={e => setRole(e.target.value)}>
            <option value="VIEWER">VIEWER</option>
            <option value="ANALYST">ANALYST</option>
            <option value="ADMIN">ADMIN</option>
          </select>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text3)', marginTop: 10, lineHeight: 1.6 }}>
          <strong style={{ color: 'var(--text2)' }}>VIEWER</strong> — Personal dashboard only<br />
          <strong style={{ color: 'var(--blue)' }}>ANALYST</strong> — Personal + Global Insights<br />
          <strong style={{ color: 'var(--red)' }}>ADMIN</strong> — Full access + User management
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={loading}>
            {loading ? <div className="spinner" /> : 'Update Role'}
          </button>
        </div>
      </div>
    </div>
  )
}

function TempPasswordModal({ result, onClose }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(result.temp_password)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 400 }}>
        <div className="modal-title">Temporary Password Generated</div>
        <div className="alert alert-info" style={{ marginBottom: 16 }}>
          Share this password securely. It expires in {result.expires_in_days} days.
        </div>
        <div className="form-group">
          <label className="form-label">User</label>
          <div style={{ color: 'var(--text)', fontSize: '0.85rem' }}>{result.username}</div>
        </div>
        <div className="form-group" style={{ marginTop: 12 }}>
          <label className="form-label">Temporary Password</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input" value={result.temp_password} readOnly
              style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.05em' }} />
            <button className="btn btn-ghost" onClick={copy} style={{ flexShrink: 0, padding: '8px 12px' }}>
              {copied ? <Check size={14} color="var(--accent)" /> : <Copy size={14} />}
            </button>
          </div>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text3)', marginTop: 10 }}>{result.message}</div>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [tempResult, setTempResult] = useState(null)
  const [actionLoading, setActionLoading] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await userAPI.list()
      setUsers(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const handleStatusToggle = async (u) => {
    const newStatus = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    setActionLoading(u.id + '_status')
    try {
      const res = await userAPI.updateStatus(u.id, newStatus)
      if (res.data.least_privilege_reset) {
        setSuccess(`User reactivated with Least-Privilege Reset. Role reset to VIEWER.`)
      } else {
        setSuccess(`User ${newStatus === 'ACTIVE' ? 'activated' : 'deactivated'} successfully`)
      }
      load()
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to update status')
    } finally {
      setActionLoading('')
    }
  }

  const handleTempPassword = async (u) => {
    setActionLoading(u.id + '_temp')
    try {
      const res = await userAPI.generateTempPassword(u.id)
      setTempResult(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to generate password')
    } finally {
      setActionLoading('')
    }
  }

  const isSelf = (u) => u.id === currentUser?.id

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">User Management</div>
          <div className="page-subtitle">{users.length} registered users</div>
        </div>
      </div>

      {error && <div className="alert alert-error" onClick={() => setError('')}>{error}</div>}
      {success && <div className="alert alert-success" onClick={() => setSuccess('')}>{success}</div>}

      <div className="card">
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner spinner-lg" /></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 500, color: 'var(--text)' }}>{u.username}</span>
                        {isSelf(u) && <span style={{ fontSize: '0.68rem', color: 'var(--accent)', border: '1px solid rgba(0,212,170,0.3)', padding: '1px 5px', borderRadius: 3 }}>you</span>}
                      </div>
                    </td>
                    <td style={{ color: 'var(--text3)', fontSize: '0.82rem' }}>{u.email}</td>
                    <td><span className={`badge badge-${u.role.toLowerCase()}`}>{u.role}</span></td>
                    <td><span className={`badge badge-${u.status.toLowerCase()}`}>{u.status}</span></td>
                    <td style={{ color: 'var(--text3)', fontSize: '0.82rem' }}>
                      {new Date(u.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {isSelf(u) ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text3)' }}>self-action blocked</span>
                      ) : (
                        <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                          {/* Role */}
                          <button className="btn btn-ghost btn-sm" title="Change role"
                            onClick={() => setModal({ type: 'role', user: u })}
                            style={{ padding: '4px 8px', gap: 4 }}>
                            <Shield size={12} /> Role
                          </button>

                          {/* Status toggle */}
                          <button
                            className={`btn btn-sm ${u.status === 'ACTIVE' ? 'btn-danger' : 'btn-ghost'}`}
                            title={u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            onClick={() => handleStatusToggle(u)}
                            disabled={actionLoading === u.id + '_status'}
                            style={{ padding: '4px 8px', gap: 4 }}>
                            {actionLoading === u.id + '_status'
                              ? <div className="spinner" style={{ width: 12, height: 12 }} />
                              : u.status === 'ACTIVE'
                              ? <><UserX size={12} /> Deactivate</>
                              : <><UserCheck size={12} /> Activate</>
                            }
                          </button>

                          {/* Temp password */}
                          {u.status === 'ACTIVE' && (
                            <button className="btn btn-ghost btn-sm" title="Generate temp password"
                              onClick={() => handleTempPassword(u)}
                              disabled={actionLoading === u.id + '_temp'}
                              style={{ padding: '4px 8px', gap: 4 }}>
                              {actionLoading === u.id + '_temp'
                                ? <div className="spinner" style={{ width: 12, height: 12 }} />
                                : <><Key size={12} /> Temp PW</>
                              }
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Info box */}
      <div className="card" style={{ marginTop: 16, background: 'rgba(74,158,255,0.04)', borderColor: 'rgba(74,158,255,0.15)' }}>
        <div style={{ fontSize: '0.78rem', color: 'var(--text3)', lineHeight: 1.8 }}>
          <span style={{ color: 'var(--blue)', fontWeight: 600 }}>Least-Privilege Reset</span> — Reactivating an INACTIVE user automatically resets their role to VIEWER and generates a new temporary password (valid 3 days).<br />
          <span style={{ color: 'var(--red)', fontWeight: 600 }}>Self-Action Guard</span> — Admins cannot modify their own account (role or status).
        </div>
      </div>

      {modal?.type === 'role' && (
        <RoleModal user={modal.user} onClose={() => setModal(null)}
          onSave={() => { setModal(null); load(); setSuccess('Role updated') }} />
      )}

      {tempResult && (
        <TempPasswordModal result={tempResult} onClose={() => setTempResult(null)} />
      )}
    </div>
  )
}
