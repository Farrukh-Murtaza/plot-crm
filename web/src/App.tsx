import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import { Dashboard } from './pages/dashboard/Dashboard';
import { NotFound } from './pages/NotFound404';
import { ForgotPassword } from './pages/ForgotPassword';
import { VerifyOTP } from './pages/VerifyOTP';
import PropertiesMap from './pages/properties/PropertiesMap';
import PropertiesDetail from './pages/properties/PropertiesDetail';
import Customers from './pages/customers/Customers';
import Reports from './pages/reports/Reports';
import Settings from './pages/settings/Settings';


interface PrivateRouteProps {
  children: React.ReactNode;
}


// Protected Route wrapper
const PrivateRoute = ({ children }: PrivateRouteProps) => {
  const user = localStorage.getItem('user');
  return user ? children : <Navigate to="/" />;
};

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Login />} />

        <Route
          path="/forgot-password"
          element={<ForgotPassword />}
        />

        <Route path="/verify-otp" element={<VerifyOTP />} />


        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              <Dashboard />
            </PrivateRoute>
          }
        />

        <Route
          path="/properties"
          element={
            <PrivateRoute>
              <PropertiesMap />
            </PrivateRoute>
          }
        />

        <Route
          path="/properties/:id"
          element={
            <PrivateRoute>
              <PropertiesDetail />
            </PrivateRoute>
          }
        />

        <Route
          path="/customers"
          element={
            <PrivateRoute>
              <Customers />
            </PrivateRoute>
          }
        />

        <Route
          path="/reports"
          element={
            <PrivateRoute>
              <Reports />
            </PrivateRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <PrivateRoute>
              <Settings />
            </PrivateRoute>
          }
        />


        <Route
          path="*"
          element={<NotFound />}
        />
      </Routes>
    </Router>
  );
}

export default App;