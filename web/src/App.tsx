import { BrowserRouter as Router, Navigate, Routes, Route } from 'react-router-dom';
import Login from './pages/Login';
import LandingPage from './pages/landing/LandingPage';
import WebsiteAdmin from './pages/website/WebsiteAdmin';
import { Dashboard } from './pages/dashboard/Dashboard';
import { NotFound } from './pages/NotFound404';
import { ForgotPassword } from './pages/ForgotPassword';
import { VerifyOTP } from './pages/VerifyOTP';
import ChangePassword from './pages/auth/ChangePassword';
import ResetPassword from './pages/auth/ResetPassword';
import PropertiesMap from './pages/properties/PropertiesMap';
import PropertiesDetail from './pages/properties/PropertiesDetail';
import Customers from './pages/customers/Customers';
import DuplicateCustomers from './pages/customers/DuplicateCustomers';
import Reports from './pages/reports/Reports';
import Settings from './pages/settings/Settings';
import MyPlots from './pages/portal/MyPlots';
import MyPlotDetail from './pages/portal/MyPlotDetail';
import MyProfile from './pages/portal/MyProfile';
import StatementPage from './pages/receipts/StatementPage';
import ReceiptPage from './pages/receipts/ReceiptPage';
import ChartOfAccounts from './pages/accounting/ChartOfAccounts';
import AccountLedger from './pages/accounting/AccountLedger';
import Vouchers from './pages/accounting/Vouchers';
import VoucherForm from './pages/accounting/VoucherForm';
import VoucherDetail from './pages/accounting/VoucherDetail';
import FinancialStatements from './pages/accounting/FinancialStatements';
import FiscalPeriods from './pages/accounting/FiscalPeriods';
import Projects from './pages/society/Projects';
import ProjectDetail from './pages/society/ProjectDetail';
import Expenses from './pages/society/Expenses';
import VendorLedger from './pages/society/VendorLedger';
import BulkCashBook from './pages/accounting/BulkCashBook';
import BulkExpenses from './pages/society/BulkExpenses';
import BulkReceipts from './pages/receipts/BulkReceipts';
import MonthlyDues from './pages/society/MonthlyDues';
import { RequireAuth } from './auth/RequireAuth';
import { STATEMENT_PERMISSIONS } from './auth/AuthContext';
import { BrandHead } from './components/brand/Brand';

/**
 * Each private route names the permission it needs. The menu hides what a
 * user can't open, and the server refuses it anyway: these guards are for a
 * clear UI, not for security.
 */
function App() {
  return (
    <Router>
      <BrandHead />
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-otp" element={<VerifyOTP />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Signed in, including users who must change a temporary password */}
        <Route path="/change-password" element={<ChangePassword />} />

        {/* Staff */}
        <Route path="/dashboard" element={<RequireAuth permission="dashboard:view"><Dashboard /></RequireAuth>} />
        <Route path="/properties" element={<RequireAuth permission="properties:read"><PropertiesMap /></RequireAuth>} />
        <Route path="/properties/:id" element={<RequireAuth permission="properties:read"><PropertiesDetail /></RequireAuth>} />
        <Route path="/customers" element={<RequireAuth permission="customers:read"><Customers /></RequireAuth>} />
        <Route path="/customers/duplicates" element={<RequireAuth permission="customers:read"><DuplicateCustomers /></RequireAuth>} />
        <Route path="/activity" element={<Navigate to="/settings?tab=activity" replace />} />
        <Route path="/reports" element={<RequireAuth permission="reports:portfolio"><Reports /></RequireAuth>} />
        {/* Every staff member: "My account" tab; the other tabs check their own permissions. */}
        <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="/payments/bulk" element={<RequireAuth permission="payments:write"><BulkReceipts /></RequireAuth>} />
        <Route path="/payments/:id/receipt" element={<RequireAuth permission="payments:read"><ReceiptPage /></RequireAuth>} />
        <Route path="/properties/:id/statement" element={<RequireAuth permission="payments:read"><StatementPage /></RequireAuth>} />
        <Route path="/users" element={<Navigate to="/settings?tab=users" replace />} />
        <Route path="/website" element={<RequireAuth permission="enquiries:manage"><WebsiteAdmin /></RequireAuth>} />

        {/* Society */}
        <Route path="/projects" element={<RequireAuth permission="properties:read"><Projects /></RequireAuth>} />
        <Route path="/projects/:id" element={<RequireAuth permission="properties:read"><ProjectDetail /></RequireAuth>} />
        <Route path="/expenses/bulk" element={<RequireAuth permission="expenses:write"><BulkExpenses /></RequireAuth>} />
        <Route path="/expenses" element={<RequireAuth anyOf={['expenses:read', 'accounts:read']}><Expenses /></RequireAuth>} />
        <Route path="/vendors/:id" element={<RequireAuth anyOf={['expenses:read', 'accounts:read']}><VendorLedger /></RequireAuth>} />
        <Route path="/dues" element={<RequireAuth permission="payments:read"><MonthlyDues /></RequireAuth>} />

        {/* Accounts */}
        <Route path="/accounts" element={<RequireAuth permission="accounts:read"><ChartOfAccounts /></RequireAuth>} />
        <Route path="/accounts/:id" element={<RequireAuth permission="accounts:read"><AccountLedger /></RequireAuth>} />
        <Route path="/vouchers" element={<RequireAuth permission="journal:read"><Vouchers /></RequireAuth>} />
        <Route path="/vouchers/new" element={<RequireAuth permission="journal:write"><VoucherForm /></RequireAuth>} />
        <Route path="/vouchers/:id/edit" element={<RequireAuth permission="journal:edit"><VoucherForm /></RequireAuth>} />
        <Route path="/vouchers/bulk" element={<RequireAuth permission="journal:write"><BulkCashBook /></RequireAuth>} />
        <Route path="/vouchers/:id" element={<RequireAuth permission="journal:read"><VoucherDetail /></RequireAuth>} />
        <Route path="/statements" element={<RequireAuth anyOf={STATEMENT_PERMISSIONS}><FinancialStatements /></RequireAuth>} />
        <Route path="/fiscal-periods" element={<RequireAuth permission="accounts:read"><FiscalPeriods /></RequireAuth>} />

        {/* Customer portal */}
        <Route path="/portal" element={<RequireAuth permission="portal:self"><MyPlots /></RequireAuth>} />
        <Route path="/portal/payments/:id/receipt" element={<RequireAuth permission="portal:self"><ReceiptPage asCustomer /></RequireAuth>} />
        <Route path="/portal/plots/:id" element={<RequireAuth permission="portal:self"><MyPlotDetail /></RequireAuth>} />
        <Route path="/portal/plots/:id/statement" element={<RequireAuth permission="portal:self"><StatementPage asCustomer /></RequireAuth>} />
        <Route path="/portal/profile" element={<RequireAuth permission="portal:self"><MyProfile /></RequireAuth>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
