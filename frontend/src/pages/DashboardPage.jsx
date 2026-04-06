/**
 * DashboardPage — single /dashboard route, role-based content.
 *
 * VIEWER  → personal balance + last 5 own transactions
 * ANALYST → platform totals + recent ledger (read-only, all users)
 * ADMIN   → user counts + platform totals + ledger + user activity feed
 */
import React, { useEffect, useState } from 'react'
import { dashboardAPI } from '../services/api'
import { useAuth } from '../context/AuthContext'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Activity, Wallet,
  Users, UserCheck, UserX, ArrowLeftRight, User,
} from 'lucide-react'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function fmt(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0,
  }).format(val)
}

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background:'var(--bg2)', border:'1px solid var(--border2)', borderRadius:6, padding:'10px 14px', fontSize:'0.78rem' }}>
      <div style={{ color:'var(--text2)', marginBottom:6 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color:p.color, display:'flex', gap:8, justifyContent:'space-between' }}>
          <span>{p.name}</span><span style={{ fontWeight:600 }}>{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

function TrendsChart({ trends }) {
  const data = (trends || []).slice(-6).map(m => ({
    name: `${MONTHS[m.month - 1]} ${String(m.year).slice(2)}`,
    Credits: parseFloat(m.total_credits),
    Debits:  parseFloat(m.total_debits),
    Net:     parseFloat(m.net),
  }))
  if (!data.length) return (
    <div className="empty-state" style={{ padding:'40px 0' }}>
      <Wallet size={28}/><p>No trend data yet</p>
    </div>
  )
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false}/>
        <XAxis dataKey="name" tick={{ fill:'var(--text3)', fontSize:11 }} axisLine={false} tickLine={false}/>
        <YAxis tick={{ fill:'var(--text3)', fontSize:11 }} axisLine={false} tickLine={false}
          tickFormatter={v => `₹${(v/1000).toFixed(0)}k`}/>
        <Tooltip content={<ChartTooltip/>}/>
        <Legend wrapperStyle={{ fontSize:11, color:'var(--text2)' }}/>
        <Line type="monotone" dataKey="Credits" stroke="#00d4aa" strokeWidth={2} dot={false}/>
        <Line type="monotone" dataKey="Debits"  stroke="#ff5c6c" strokeWidth={2} dot={false}/>
        <Line type="monotone" dataKey="Net"     stroke="#4a9eff" strokeWidth={2} dot={false} strokeDasharray="4 4"/>
      </LineChart>
    </ResponsiveContainer>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// VIEWER — personal balance + last 5 own transactions only
// ─────────────────────────────────────────────────────────────────────────────
function ViewerDashboard({ data }) {
  const netPos = parseFloat(data.net_balance) >= 0
  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">Personal summary — {data.username}</div>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom:24 }}>
        <div className={`stat-card ${netPos ? 'green' : 'red'}`}>
          <div className="stat-label">Net Balance</div>
          <div className={`stat-value ${netPos ? 'green' : 'red'}`}>{fmt(data.net_balance)}</div>
          <div className="stat-sub">{data.transaction_count} transactions</div>
        </div>
        <div className="stat-card green">
          <div className="stat-label">Total Credits</div>
          <div className="stat-value green">{fmt(data.total_credits)}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <TrendingUp size={11} color="var(--accent)"/> Income
          </div>
        </div>
        <div className="stat-card red">
          <div className="stat-label">Total Debits</div>
          <div className="stat-value red">{fmt(data.total_debits)}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <TrendingDown size={11} color="var(--red)"/> Expenses
          </div>
        </div>
        <div className="stat-card blue">
          <div className="stat-label">Transactions</div>
          <div className="stat-value blue">{data.transaction_count}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <Activity size={11} color="var(--blue)"/> All time
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>
          Recent Transactions
          <span style={{ marginLeft:8, fontSize:'0.72rem', fontWeight:400, color:'var(--text3)' }}>your last 5</span>
        </div>
        {!data.recent_transactions?.length ? (
          <div className="empty-state"><Activity size={24}/><p>No transactions yet</p></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Type</th><th>Status</th><th style={{ textAlign:'right' }}>Amount</th></tr></thead>
              <tbody>
                {data.recent_transactions.map(tx => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace:'nowrap' }}>{tx.date}</td>
                    <td><span className="tag">{tx.category}</span></td>
                    <td><span className={`badge badge-${tx.type?.toLowerCase()}`}>{tx.type}</span></td>
                    <td><span className={`badge badge-${tx.status?.toLowerCase()}`}>{tx.status}</span></td>
                    <td style={{ textAlign:'right', whiteSpace:'nowrap' }}>
                      <span className={tx.type === 'CREDIT' ? 'amount-credit' : 'amount-debit'}>
                        {tx.type === 'CREDIT' ? '+' : '-'}{fmt(tx.amount)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// ANALYST — platform totals + recent transactions (all users, read-only)
// ─────────────────────────────────────────────────────────────────────────────
function AnalystDashboard({ data }) {
  const netPos = parseFloat(data.platform_net_balance) >= 0
  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">Platform overview — read-only</div>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom:24 }}>
        <div className="stat-card blue">
          <div className="stat-label">Total Transactions</div>
          <div className="stat-value blue">{data.total_transactions}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <ArrowLeftRight size={11} color="var(--blue)"/> Entire ledger
          </div>
        </div>
        <div className="stat-card green">
          <div className="stat-label">Platform Credits</div>
          <div className="stat-value green">{fmt(data.platform_total_credits)}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <TrendingUp size={11} color="var(--accent)"/> All income
          </div>
        </div>
        <div className="stat-card red">
          <div className="stat-label">Platform Debits</div>
          <div className="stat-value red">{fmt(data.platform_total_debits)}</div>
          <div className="stat-sub" style={{ display:'flex', alignItems:'center', gap:4 }}>
            <TrendingDown size={11} color="var(--red)"/> All expenses
          </div>
        </div>
        <div className={`stat-card ${netPos ? 'green' : 'red'}`}>
          <div className="stat-label">Net Balance</div>
          <div className={`stat-value ${netPos ? 'green' : 'red'}`}>{fmt(data.platform_net_balance)}</div>
          <div className="stat-sub">Platform-wide</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom:24 }}>
        <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>Monthly Trends</div>
        <TrendsChart trends={data.monthly_platform_trends}/>
      </div>

      <div className="card">
        <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>
          Recent Transactions
          <span style={{ marginLeft:8, fontSize:'0.72rem', fontWeight:400, color:'var(--text3)' }}>all users · last 10</span>
        </div>
        {!data.recent_transactions?.length ? (
          <div className="empty-state"><Activity size={24}/><p>No transactions yet</p></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>User</th><th>Category</th><th>Type</th><th>Status</th><th style={{ textAlign:'right' }}>Amount</th></tr></thead>
              <tbody>
                {data.recent_transactions.map(tx => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace:'nowrap' }}>{tx.date}</td>
                    <td>
                      <span style={{ display:'flex', alignItems:'center', gap:5, fontSize:'0.8rem' }}>
                        <User size={11} color="var(--text3)"/>{tx.username}
                      </span>
                    </td>
                    <td><span className="tag">{tx.category}</span></td>
                    <td><span className={`badge badge-${tx.type?.toLowerCase()}`}>{tx.type}</span></td>
                    <td><span className={`badge badge-${tx.status?.toLowerCase()}`}>{tx.status}</span></td>
                    <td style={{ textAlign:'right', whiteSpace:'nowrap' }}>
                      <span className={tx.type === 'CREDIT' ? 'amount-credit' : 'amount-debit'}>
                        {tx.type === 'CREDIT' ? '+' : '-'}{fmt(tx.amount)}
                      </span>
                      {tx.reference_txn_id && <span style={{ marginLeft:5, fontSize:'0.7rem', color:'var(--purple)' }}>↩</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN — user counts + platform financials + ledger + user activity feed
// ─────────────────────────────────────────────────────────────────────────────
function AdminDashboard({ data }) {
  const netPos = parseFloat(data.platform_net_balance) >= 0
  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Dashboard</div>
          <div className="page-subtitle">Full platform overview</div>
        </div>
      </div>

      {/* User + transaction counts */}
      <div className="grid-4" style={{ marginBottom:16 }}>
        <div className="stat-card blue">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><Users size={12} color="var(--blue)"/>Total Users</div>
          <div className="stat-value blue">{data.total_users}</div>
          <div className="stat-sub">All accounts</div>
        </div>
        <div className="stat-card green">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><UserCheck size={12} color="var(--accent)"/>Active Users</div>
          <div className="stat-value green">{data.active_users}</div>
          <div className="stat-sub">ACTIVE status</div>
        </div>
        <div className="stat-card red">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><UserX size={12} color="var(--red)"/>Inactive Users</div>
          <div className="stat-value red">{data.inactive_users}</div>
          <div className="stat-sub">INACTIVE status</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><ArrowLeftRight size={12} color="var(--blue)"/>Total Transactions</div>
          <div className="stat-value blue">{data.total_transactions}</div>
          <div className="stat-sub">Entire ledger</div>
        </div>
      </div>

      {/* Financial aggregates */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:16, marginBottom:24 }}>
        <div className="stat-card green">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><TrendingUp size={12} color="var(--accent)"/>Platform Credits</div>
          <div className="stat-value green">{fmt(data.platform_total_credits)}</div>
          <div className="stat-sub">All income</div>
        </div>
        <div className="stat-card red">
          <div className="stat-label" style={{ display:'flex', alignItems:'center', gap:5 }}><TrendingDown size={12} color="var(--red)"/>Platform Debits</div>
          <div className="stat-value red">{fmt(data.platform_total_debits)}</div>
          <div className="stat-sub">All expenses</div>
        </div>
        <div className={`stat-card ${netPos ? 'green' : 'red'}`}>
          <div className="stat-label">Net Balance</div>
          <div className={`stat-value ${netPos ? 'green' : 'red'}`}>{fmt(data.platform_net_balance)}</div>
          <div className="stat-sub">Platform-wide</div>
        </div>
      </div>

      {/* Monthly trends */}
      <div className="card" style={{ marginBottom:24 }}>
        <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>Monthly Trends</div>
        <TrendsChart trends={data.monthly_platform_trends}/>
      </div>

      {/* Recent transactions — all users */}
      <div className="card" style={{ marginBottom:24 }}>
        <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>
          Recent Transactions
          <span style={{ marginLeft:8, fontSize:'0.72rem', fontWeight:400, color:'var(--text3)' }}>all users · last 10</span>
        </div>
        {!data.recent_transactions?.length ? (
          <div className="empty-state"><Activity size={24}/><p>No transactions yet</p></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>User</th><th>Category</th><th>Type</th><th>Status</th><th style={{ textAlign:'right' }}>Amount</th></tr></thead>
              <tbody>
                {data.recent_transactions.map(tx => (
                  <tr key={tx.id}>
                    <td style={{ whiteSpace:'nowrap' }}>{tx.date}</td>
                    <td>
                      <span style={{ display:'flex', alignItems:'center', gap:5, fontSize:'0.8rem' }}>
                        <User size={11} color="var(--text3)"/>{tx.username}
                      </span>
                    </td>
                    <td><span className="tag">{tx.category}</span></td>
                    <td><span className={`badge badge-${tx.type?.toLowerCase()}`}>{tx.type}</span></td>
                    <td><span className={`badge badge-${tx.status?.toLowerCase()}`}>{tx.status}</span></td>
                    <td style={{ textAlign:'right', whiteSpace:'nowrap' }}>
                      <span className={tx.type === 'CREDIT' ? 'amount-credit' : 'amount-debit'}>
                        {tx.type === 'CREDIT' ? '+' : '-'}{fmt(tx.amount)}
                      </span>
                      {tx.reference_txn_id && <span style={{ marginLeft:5, fontSize:'0.7rem', color:'var(--purple)' }}>↩</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User activity feed — new registrations + recently deactivated */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:20 }}>
        {/* New users */}
        <div className="card">
          <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>
            Recently Registered
            <span style={{ marginLeft:8, fontSize:'0.72rem', fontWeight:400, color:'var(--text3)' }}>last 5</span>
          </div>
          {!data.recent_new_users?.length ? (
            <div className="empty-state" style={{ padding:'20px 0' }}><Users size={22}/><p>No new users</p></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>User</th><th>Role</th><th>Joined</th></tr></thead>
                <tbody>
                  {data.recent_new_users.map(u => (
                    <tr key={u.user_id}>
                      <td>
                        <div style={{ fontWeight:500, fontSize:'0.82rem' }}>{u.username}</div>
                        <div style={{ fontSize:'0.7rem', color:'var(--text3)' }}>{u.email}</div>
                      </td>
                      <td><span className={`badge badge-${u.role?.toLowerCase()}`}>{u.role}</span></td>
                      <td style={{ fontSize:'0.78rem', color:'var(--text3)', whiteSpace:'nowrap' }}>{u.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Deactivated users */}
        <div className="card">
          <div style={{ fontFamily:'var(--font-head)', fontWeight:700, marginBottom:16, fontSize:'0.9rem' }}>
            Recently Deactivated
            <span style={{ marginLeft:8, fontSize:'0.72rem', fontWeight:400, color:'var(--text3)' }}>last 5</span>
          </div>
          {!data.recently_deactivated?.length ? (
            <div className="empty-state" style={{ padding:'20px 0' }}><UserX size={22}/><p>No deactivated users</p></div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>User</th><th>Role</th><th>Deactivated</th></tr></thead>
                <tbody>
                  {data.recently_deactivated.map(u => (
                    <tr key={u.user_id}>
                      <td>
                        <div style={{ fontWeight:500, fontSize:'0.82rem' }}>{u.username}</div>
                        <div style={{ fontSize:'0.7rem', color:'var(--text3)' }}>{u.email}</div>
                      </td>
                      <td><span className={`badge badge-${u.role?.toLowerCase()}`}>{u.role}</span></td>
                      <td style={{ fontSize:'0.78rem', color:'var(--text3)', whiteSpace:'nowrap' }}>{u.updated_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// SINGLE /dashboard ROUTE — calls different endpoint per role, renders accordingly
// ─────────────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { user } = useAuth()
  const role = user?.role  // 'VIEWER' | 'ANALYST' | 'ADMIN'

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!role) return
    setLoading(true)
    setError('')

    const request =
      role === 'VIEWER'  ? dashboardAPI.viewer()  :
      role === 'ANALYST' ? dashboardAPI.analyst() :
      /* ADMIN */          dashboardAPI.admin()

    request
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.detail || 'Failed to load dashboard'))
      .finally(() => setLoading(false))
  }, [role])

  if (loading) return <div className="loading-page"><div className="spinner spinner-lg"/></div>
  if (error)   return <div className="alert alert-error">{error}</div>
  if (!data)   return null

  return (
    <div>
      {role === 'VIEWER'  && <ViewerDashboard  data={data}/>}
      {role === 'ANALYST' && <AnalystDashboard data={data}/>}
      {role === 'ADMIN'   && <AdminDashboard   data={data}/>}
    </div>
  )
}
