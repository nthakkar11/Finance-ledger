import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import DashboardPage from './pages/DashboardPage'
import TransactionsPage from './pages/TransactionsPage'
import GlobalInsightsPage from './pages/GlobalInsightsPage'
import UsersPage from './pages/UsersPage'

function PrivateRoute({ children, requireAdmin, requireAnalyst }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-page"><div className="spinner spinner-lg" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (requireAdmin && user.role !== 'ADMIN') return <Navigate to="/dashboard" replace />
  if (requireAnalyst && user.role === 'VIEWER') return <Navigate to="/dashboard" replace />
  return children
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-page"><div className="spinner spinner-lg" /></div>
  if (user) return <Navigate to="/dashboard" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            {/* Transactions: VIEWER is blocked — backend returns 403, route hidden in nav */}
            <Route path="transactions" element={
              <PrivateRoute requireAnalyst><TransactionsPage /></PrivateRoute>
            } />
            {/* Global Insights: ANALYST / ADMIN only (deeper per-user breakdown) */}
            <Route path="insights" element={
              <PrivateRoute requireAnalyst><GlobalInsightsPage /></PrivateRoute>
            } />
            <Route path="users" element={
              <PrivateRoute requireAdmin><UsersPage /></PrivateRoute>
            } />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
