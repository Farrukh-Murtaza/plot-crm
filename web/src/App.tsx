import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Login from './pages/Login';
import { Dashboard } from './pages/dashboard/Dashboard';
import { NotFound } from './pages/NotFound404';
import { ForgotPassword } from './pages/ForgotPassword';
import { VerifyOTP } from './pages/VerifyOTP';
import ChangePassword from './pages/auth/ChangePassword';
import ResetPassword from './pages/auth/ResetPassword';
import PropertiesMap from './pages/properties/PropertiesMap';
import PropertiesDetail from './pages/properties/PropertiesDetail';
import Customers from './pages/customers/Customers';
import Reports from './pages/reports/Reports';
import Settings from './pages/settings/Settings';
import MyPlots from './pages/portal/MyPlots';
import ReceiptPage from './pages/receipts/ReceiptPage';
import { RequireAuth } from './auth/RequireAuth';

/**
 * Each private route names the permission it needs. The menu hides what a
 * user can't open, and the server refuses it anyway: these guards are for a
 * clear UI, not for security.
 */
function App() {
  return (
    <Router>
      <Routes>
        {/* Public */}
        <Route path="/" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-otp" element={<VerifyOTP />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Signed in, including users who must change a temporary password */}
        <Route path="/change-password" element={<ChangePassword />} />

        {/* Staff */}
        <Route path="/dashboard" element={<RequireAuth permission="properties:read"><Dashboard /></RequireAuth>} />
        <Route path="/properties" element={<RequireAuth permission="properties:read"><PropertiesMap /></RequireAuth>} />
        <Route path="/properties/:id" element={<RequireAuth permission="properties:read"><PropertiesDetail /></RequireAuth>} />
        <Route path="/customers" element={<RequireAuth permission="customers:read"><Customers /></RequireAuth>} />
        <Route path="/reports" element={<RequireAuth permission="reports:read"><Reports /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth permission="settings:manage"><Settings /></RequireAuth>} />
        <Route path="/payments/:id/receipt" element={<RequireAuth permission="payments:read"><ReceiptPage /></RequireAuth>} />

        {/* Customer portal */}
        <Route path="/portal" element={<RequireAuth permission="portal:self"><MyPlots /></RequireAuth>} />
        <Route path="/portal/payments/:id/receipt" element={<RequireAuth permission="portal:self"><ReceiptPage asCustomer /></RequireAuth>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
