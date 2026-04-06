import React, { useEffect, useState, useCallback } from 'react'
import { transactionAPI, userAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Plus, Filter, RotateCcw, Edit2, X, ChevronLeft, ChevronRight, User } from 'lucide-react'

function fmt(val) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(val)
}

const EMPTY_FORM = {
  amount: '',
  type: 'CREDIT',
  category: '',
  date: new Date().toISOString().slice(0, 10),
  notes: '',
  status: 'SUCCESS',
  target_user_id: '',  // Admin-Proxy: required for ADMIN on create
}

// ── Create / Edit Modal ───────────────────────────────────────────────────────
function TransactionModal({ mode, tx, onClose, onSave, isAdmin, activeUsers }) {
  const [form, setForm] = useState(
    mode === 'edit'
      ? { amount: tx.amount, type: tx.type, category: tx.category, date: tx.date, notes: tx.notes || '', status: tx.status }
      : EMPTY_FORM
  )
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    // Validate Admin-Proxy field on create
    if (mode === 'create' && isAdmin && !form.target_user_id) {
      setError('Please select a target user account for this transaction.')
      return
    }

    setLoading(true)
    try {
      const payload = { ...form, amount: parseFloat(form.amount) }
      // Non-ADMIN: strip target_user_id so it's never sent
      if (!isAdmin) delete payload.target_user_id
      // On edit: target_user_id is never part of the update payload
      if (mode === 'edit') delete payload.target_user_id

      if (mode === 'edit') await transactionAPI.update(tx.id, payload)
      else await transactionAPI.create(payload)
      onSave()
    } catch (err) {
      const detail = err.response?.data?.detail
      if (Array.isArray(detail)) setError(detail.map(d => d.msg).join(', '))
      else setError(detail || 'Operation failed')
    } finally {
      setLoading(false)
    }
  }

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }))

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {mode === 'edit' ? 'Edit Transaction' : 'New Transaction'}
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text3)', cursor: 'pointer' }}><X size={16} /></button>
        </div>

        {/* Admin-Proxy banner */}
        {mode === 'create' && isAdmin && (
          <div style={{
            marginBottom: 4,
            padding: '8px 12px',
            borderRadius: 'var(--radius)',
            background: 'rgba(155,109,255,0.08)',
            border: '1px solid rgba(155,109,255,0.2)',
            fontSize: '0.75rem',
            color: 'var(--purple)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}>
            <User size={11} />
            Admin-Proxy mode — this entry will be booked against the selected user's account.
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Target user dropdown — ADMIN create only */}
          {mode === 'create' && isAdmin && (
            <div className="form-group">
              <label className="form-label">
                Target User Account <span style={{ color: 'var(--red)' }}>*</span>
              </label>
              <select
                className="input"
                value={form.target_user_id}
                onChange={e => f('target_user_id', e.target.value)}
                required
              >
                <option value="">— Select user —</option>
                {activeUsers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.username} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Amount (₹)</label>
              <input className="input" type="number" step="0.01" min="0.01" value={form.amount}
                onChange={e => f('amount', e.target.value)} required placeholder="0.00" />
            </div>
            <div className="form-group">
              <label className="form-label">Type</label>
              <select className="input" value={form.type} onChange={e => f('type', e.target.value)}>
                <option value="CREDIT">CREDIT</option>
                <option value="DEBIT">DEBIT</option>
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Category</label>
              <input className="input" value={form.category} onChange={e => f('category', e.target.value)}
                required placeholder="e.g. Salary, Rent" />
            </div>
            <div className="form-group">
              <label className="form-label">Date</label>
              <input className="input" type="date" value={form.date} onChange={e => f('date', e.target.value)}
                required max={new Date().toISOString().slice(0, 10)} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="input" value={form.status} onChange={e => f('status', e.target.value)}>
              <option value="SUCCESS">SUCCESS</option>
              <option value="PENDING">PENDING</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Notes (optional)</label>
            <textarea className="input" value={form.notes} onChange={e => f('notes', e.target.value)}
              rows={2} placeholder="Additional details..." style={{ resize: 'vertical' }} />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? <div className="spinner" /> : (mode === 'edit' ? 'Save Changes' : 'Create')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Reversal Confirmation Modal ───────────────────────────────────────────────
function ReversalModal({ tx, onClose, onConfirm, loading }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal-title">Reverse Transaction</div>
        <div style={{ fontSize: '0.85rem', color: 'var(--text2)', lineHeight: 1.7 }}>
          <p>This will create a <strong style={{ color: 'var(--purple)' }}>REVERSAL</strong> entry — a counter-transaction of the opposite type and equal amount.</p>
          <br />
          <div style={{ background: 'var(--bg3)', border: '1px solid var(--border2)', borderRadius: 6, padding: '12px 14px', fontSize: '0.82rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ color: 'var(--text3)' }}>Original</span>
              <span className={`badge badge-${tx.type.toLowerCase()}`}>{tx.type}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ color: 'var(--text3)' }}>Amount</span>
              <span style={{ fontWeight: 600 }}>{fmt(tx.amount)}</span>
            </div>
            {tx.username && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text3)' }}>Owner</span>
                <span style={{ fontWeight: 500 }}>{tx.username}</span>
              </div>
            )}
          </div>
          <br />
          <p style={{ color: 'var(--text3)', fontSize: '0.78rem' }}>The original record is never deleted. Both entries remain in the ledger.</p>
        </div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading ? <div className="spinner" /> : <><RotateCcw size={13} /> Confirm Reversal</>}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function TransactionsPage() {
  const { isAdmin, isAnalyst } = useAuth()
  const [data, setData] = useState({ items: [], total: 0, page: 1, page_size: 20 })
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState({ type: '', category: '', date_from: '', date_to: '', status: '', page: 1, page_size: 20 })
  const [showFilters, setShowFilters] = useState(false)
  const [modal, setModal] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [activeUsers, setActiveUsers] = useState([])  // Admin-Proxy dropdown data

  // Fetch active users for ADMIN create modal
  useEffect(() => {
    if (isAdmin) {
      userAPI.listActive()
        .then(r => setActiveUsers(r.data))
        .catch(() => {}) // non-critical
    }
  }, [isAdmin])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = {}
      Object.entries(filters).forEach(([k, v]) => { if (v !== '') params[k] = v })
      const res = await transactionAPI.list(params)
      setData(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { load() }, [load])

  const handleReverse = async () => {
    setActionLoading(true)
    try {
      await transactionAPI.reverse(modal.tx.id)
      setSuccess('Reversal entry created successfully')
      setModal(null)
      load()
    } catch (e) {
      setError(e.response?.data?.detail || 'Reversal failed')
      setModal(null)
    } finally {
      setActionLoading(false)
    }
  }

  const setFilter = (k, v) => setFilters(p => ({ ...p, [k]: v, page: 1 }))
  const totalPages = Math.ceil(data.total / data.page_size)

  // ANALYST and ADMIN both see the username column (backend includes it for both)
  const showUserColumn = isAnalyst  // isAnalyst is true for ANALYST + ADMIN

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Transactions</div>
          <div className="page-subtitle">{data.total} records in ledger</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowFilters(!showFilters)}>
            <Filter size={13} /> Filters
          </button>
          {isAdmin && (
            <button className="btn btn-primary btn-sm" onClick={() => setModal({ mode: 'create' })}>
              <Plus size={13} /> New Transaction
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error" onClick={() => setError('')}>{error}</div>}
      {success && <div className="alert alert-success" onClick={() => setSuccess('')}>{success}</div>}

      {/* Filters */}
      {showFilters && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Type</label>
              <select className="input" value={filters.type} onChange={e => setFilter('type', e.target.value)}>
                <option value="">All</option>
                <option value="CREDIT">CREDIT</option>
                <option value="DEBIT">DEBIT</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="input" value={filters.status} onChange={e => setFilter('status', e.target.value)}>
                <option value="">All</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="PENDING">PENDING</option>
                <option value="REVERSAL">REVERSAL</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <input className="input" value={filters.category} onChange={e => setFilter('category', e.target.value)} placeholder="Filter by category" />
            </div>
            <div className="form-group">
              <label className="form-label">From</label>
              <input className="input" type="date" value={filters.date_from} onChange={e => setFilter('date_from', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">To</label>
              <input className="input" type="date" value={filters.date_to} onChange={e => setFilter('date_to', e.target.value)} />
            </div>
            <div className="form-group" style={{ justifyContent: 'flex-end' }}>
              <label className="form-label">&nbsp;</label>
              <button className="btn btn-ghost btn-sm" onClick={() => setFilters({ type: '', category: '', date_from: '', date_to: '', status: '', page: 1, page_size: 20 })}>
                Clear Filters
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="card">
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner spinner-lg" /></div>
        ) : data.items.length === 0 ? (
          <div className="empty-state"><p>No transactions found</p></div>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    {showUserColumn && <th>User</th>}
                    <th>Category</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Notes</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    {isAdmin && <th style={{ textAlign: 'right' }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(tx => (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{tx.date}</td>
                      {showUserColumn && (
                        <td>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', color: 'var(--text2)' }}>
                            <User size={11} color="var(--text3)" />
                            {tx.username || tx.user_id.slice(0, 8)}
                          </span>
                        </td>
                      )}
                      <td><span className="tag">{tx.category}</span></td>
                      <td><span className={`badge badge-${tx.type.toLowerCase()}`}>{tx.type}</span></td>
                      <td><span className={`badge badge-${tx.status.toLowerCase()}`}>{tx.status}</span></td>
                      <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {tx.notes || <span style={{ color: 'var(--text3)' }}>—</span>}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span className={tx.type === 'CREDIT' ? 'amount-credit' : 'amount-debit'}>
                          {tx.type === 'CREDIT' ? '+' : '-'}{fmt(tx.amount)}
                        </span>
                        {tx.reference_txn_id && (
                          <span style={{ marginLeft: 6, fontSize: '0.7rem', color: 'var(--purple)' }}>↩</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                            <button className="btn btn-ghost btn-sm" onClick={() => setModal({ mode: 'edit', tx })}
                              title="Edit" style={{ padding: '4px 7px' }}>
                              <Edit2 size={12} />
                            </button>
                            {tx.status !== 'REVERSAL' && (
                              <button className="btn btn-danger btn-sm" onClick={() => setModal({ mode: 'reverse', tx })}
                                title="Reverse" style={{ padding: '4px 7px' }}>
                                <RotateCcw size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="pagination">
              <span style={{ color: 'var(--text3)' }}>
                {(filters.page - 1) * filters.page_size + 1}–{Math.min(filters.page * filters.page_size, data.total)} of {data.total}
              </span>
              <button className="page-btn" disabled={filters.page <= 1}
                onClick={() => setFilter('page', filters.page - 1)}><ChevronLeft size={13} /></button>
              <button className="page-btn" disabled={filters.page >= totalPages}
                onClick={() => setFilter('page', filters.page + 1)}><ChevronRight size={13} /></button>
            </div>
          </>
        )}
      </div>

      {/* Modals */}
      {modal?.mode === 'create' && (
        <TransactionModal
          mode="create"
          isAdmin={isAdmin}
          activeUsers={activeUsers}
          onClose={() => setModal(null)}
          onSave={() => { setModal(null); load(); setSuccess('Transaction created') }}
        />
      )}
      {modal?.mode === 'edit' && (
        <TransactionModal
          mode="edit"
          tx={modal.tx}
          isAdmin={isAdmin}
          activeUsers={activeUsers}
          onClose={() => setModal(null)}
          onSave={() => { setModal(null); load(); setSuccess('Transaction updated') }}
        />
      )}
      {modal?.mode === 'reverse' && (
        <ReversalModal
          tx={modal.tx}
          loading={actionLoading}
          onClose={() => setModal(null)}
          onConfirm={handleReverse}
        />
      )}
    </div>
  )
}
