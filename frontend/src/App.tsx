import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Masters from './pages/Masters'
import MasterDetail from './pages/MasterDetail'
import MergeTree from './pages/MergeTree'
import Reviews from './pages/Reviews'
import History from './pages/History'
import Merges from './pages/Merges'
import { AddPage, MatchPage } from './pages/RecordForm'
import { KeysPage, UsersPage } from './pages/Admin'
import Audit from './pages/Audit'
import { SessionGate } from './auth'
import Load from './pages/Load'
import { BatchPage, BatchesPage } from './pages/Batches'
import Survivorship from './pages/Survivorship'
import DataQuality from './pages/DataQuality'
import Quality from './pages/Quality'
import Problems from './pages/Problems'
import Nicknames from './pages/Nicknames'
import Schema from './pages/Schema'
import ChangePassword from './pages/ChangePassword'
import { Page } from './components/bits'

export default function App() {
  return (
    <SessionGate>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="masters" element={<Masters />} />
        <Route path="masters/:id" element={<MasterDetail />} />
        <Route path="masters/:id/tree" element={<MergeTree />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="history" element={<History />} />
        <Route path="merges" element={<Merges />} />
        <Route path="match" element={<MatchPage />} />
        <Route path="add" element={<AddPage />} />
        <Route path="load" element={<Load />} />
        <Route path="batches" element={<BatchesPage />} />
        <Route path="batches/:id" element={<BatchPage />} />
        <Route path="survivorship" element={<Survivorship />} />
        <Route path="quality" element={<Quality />} />
        <Route path="quality/problems" element={<Problems />} />
        <Route path="quality/rules" element={<DataQuality />} />
        <Route path="data-quality" element={<Navigate to="/quality/rules" replace />} />
        <Route path="nicknames" element={<Nicknames />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="keys" element={<KeysPage />} />
        <Route path="audit" element={<Audit />} />
        <Route path="schema" element={<Schema />} />
        <Route path="change-password" element={<ChangePassword />} />
        <Route path="*" element={<Page title="Not found" subtitle="There is no page at this address." children={null} />} />
      </Route>
    </Routes>
    </SessionGate>
  )
}
