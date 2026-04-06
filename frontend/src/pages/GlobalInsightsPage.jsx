import React, { useEffect, useState } from 'react'
import { dashboardAPI } from '../services/api'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, LineChart, Line, Legend
} from 'recharts'
import { Users, TrendingUp, TrendingDown, Globe } from 'lucide-react'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function fmt(val) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val)
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--bg2)', border: '1px solid var(--border2)', borderRadius: 6, padding: '10px 14px', fontSize: '0.78rem' }}>
      <div style={{ color: 'var(--text2)', marginBottom: 6 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, display: 'flex', gap: 8, justifyContent: 'space-between' }}>
          <span>{p.name}</span><span style={{ fontWeight: 600 }}>{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

export default function GlobalInsightsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    dashboardAPI.global()
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.detail || 'Failed to load'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading-page"><div className="spinner spinner-lg" /></div>
  if (error) return <div className="alert alert-error">{error}</div>

  const monthlyData = (data.monthly_platform_trends || []).map(m => ({
    name: `${MONTHS[m.month - 1]} ${m.year}`,
    Credits: parseFloat(m.total_credits),
    Debits: parseFloat(m.total_debits),
    Net: parseFloat(m.net),
  })).slice(-6)

  const categoryData = (data.top_spending_categories || []).slice(0, 8).map(c => ({
    name: c.category,
    Total: parseFloat(c.total),
    count: c.transaction_count,
  }))

  const userSummaries = data.user_summaries || []

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Global Insights</div>
          <div className="page-subtitle">Platform-wide analytics across all active users</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--text3)' }}>
          <Globe size={13} />
          {data.total_active_users_analyzed} users analyzed
        </div>
      </div>

      {/* Stats */}
      <div className="grid-4" style={{ marginBottom: 24 }}>
        <div className="stat-card blue">
          <div className="stat-label">Active Users</div>
          <div className="stat-value blue">{data.total_active_users_analyzed}</div>
          <div className="stat-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Users size={11} color="var(--blue)" /> Analyzed
          </div>
        </div>
        <div className="stat-card green">
          <div className="stat-label">Platform Credits</div>
          <div className="stat-value green">{fmt(data.platform_total_credits)}</div>
          <div className="stat-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <TrendingUp size={11} color="var(--accent)" />
          </div>
        </div>
        <div className="stat-card red">
          <div className="stat-label">Platform Debits</div>
          <div className="stat-value red">{fmt(data.platform_total_debits)}</div>
          <div className="stat-sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <TrendingDown size={11} color="var(--red)" />
          </div>
        </div>
        <div className={`stat-card ${parseFloat(data.platform_net_balance) >= 0 ? 'green' : 'red'}`}>
          <div className="stat-label">Net Balance</div>
          <div className={`stat-value ${parseFloat(data.platform_net_balance) >= 0 ? 'green' : 'red'}`}>
            {fmt(data.platform_net_balance)}
          </div>
          <div className="stat-sub">Platform-wide</div>
        </div>
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* Monthly trends */}
        <div className="card">
          <div style={{ fontFamily: 'var(--font-head)', fontWeight: 700, marginBottom: 16, fontSize: '0.9rem' }}>
            Platform Monthly Trends
          </div>
          {monthlyData.length === 0 ? (
            <div className="empty-state" style={{ padding: '40px 0' }}><p>No trend data</p></div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, color: 'var(--text2)' }} />
                <Line type="monotone" dataKey="Credits" stroke="#00d4aa" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Debits" stroke="#ff5c6c" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Net" stroke="#4a9eff" strokeWidth={2} dot={false} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top categories */}
        <div className="card">
          <div style={{ fontFamily: 'var(--font-head)', fontWeight: 700, marginBottom: 16, fontSize: '0.9rem' }}>
            Top Spending Categories
          </div>
          {categoryData.length === 0 ? (
            <div className="empty-state" style={{ padding: '40px 0' }}><p>No category data</p></div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={categoryData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" tick={{ fill: 'var(--text3)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fill: 'var(--text2)', fontSize: 11 }} axisLine={false} tickLine={false} width={80} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="Total" radius={[0, 4, 4, 0]}>
                  {categoryData.map((_, i) => (
                    <Cell key={i} fill={i === 0 ? '#ff5c6c' : i === 1 ? '#f0a500' : '#4a9eff'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* User summaries */}
      <div className="card">
        <div style={{ fontFamily: 'var(--font-head)', fontWeight: 700, marginBottom: 16, fontSize: '0.9rem' }}>
          User Summaries
        </div>
        {userSummaries.length === 0 ? (
          <div className="empty-state"><p>No user data available</p></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th style={{ textAlign: 'right' }}>Transactions</th>
                  <th style={{ textAlign: 'right' }}>Credits</th>
                  <th style={{ textAlign: 'right' }}>Debits</th>
                  <th style={{ textAlign: 'right' }}>Net Balance</th>
                </tr>
              </thead>
              <tbody>
                {userSummaries.map(u => {
                  const net = parseFloat(u.net_balance)
                  return (
                    <tr key={u.user_id}>
                      <td style={{ fontWeight: 500, color: 'var(--text)' }}>{u.username}</td>
                      <td style={{ textAlign: 'right' }}>{u.transaction_count}</td>
                      <td style={{ textAlign: 'right' }} className="amount-credit">+{fmt(u.total_credits)}</td>
                      <td style={{ textAlign: 'right' }} className="amount-debit">-{fmt(u.total_debits)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <span className={net >= 0 ? 'amount-credit' : 'amount-debit'}>{fmt(net)}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
