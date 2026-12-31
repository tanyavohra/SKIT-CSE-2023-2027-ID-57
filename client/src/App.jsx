import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/AppLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import ComingSoon from "./pages/ComingSoon";
import CareerGuidance from "./pages/CareerGuidance";
import Profile from "./pages/Profile";
import Directory from "./pages/Directory";
import Recommendations from "./pages/Recommendations";
import AdminReview from "./pages/AdminReview";
import Notifications from "./pages/Notifications";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Everything below needs a logged-in user and shares the header/footer */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/career-guidance" element={<CareerGuidance />} />
            <Route path="/mentorship" element={<ComingSoon title="Mentorship" />} />
            <Route path="/events" element={<ComingSoon title="Events & Chapters" />} />
            <Route path="/directory" element={<Directory />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/alma-mater" element={<ComingSoon title="Alma Mater" />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute roles={["admin"]}>
                  <AdminReview />
                </ProtectedRoute>
              }
            />
            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/:id" element={<Profile />} />
            <Route path="/messages" element={<ComingSoon title="Messages" />} />
            <Route path="/messages/:id" element={<ComingSoon title="Messages" />} />
            <Route path="/notifications" element={<Notifications />} />
          </Route>

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}