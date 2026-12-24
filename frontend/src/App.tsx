import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { Layout } from './components/layout/Layout';
import { Skeleton } from './components/common/Feedback';

// Route-level code splitting
const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
const HostelsPage = lazy(() => import('./pages/HostelsPage').then(m => ({ default: m.HostelsPage })));
const HostelDetailPage = lazy(() => import('./pages/HostelDetailPage').then(m => ({ default: m.HostelDetailPage })));
const RoomCatalogPage = lazy(() => import('./pages/RoomCatalogPage').then(m => ({ default: m.RoomCatalogPage })));
const RoommatesPage = lazy(() => import('./pages/RoommatesPage').then(m => ({ default: m.RoommatesPage })));
const ApplyPage = lazy(() => import('./pages/ApplyPage').then(m => ({ default: m.ApplyPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then(m => ({ default: m.ReportsPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));

const PageLoader: React.FC = () => (
  <div className="page">
    <Skeleton label="Loading the page" rows={3} rowClassName="h-28" />
  </div>
);

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: Array<'STUDENT' | 'WARDEN' | 'ADMIN'>;
}> = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <PageLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

const studentsOnly = (page: React.ReactNode) => <ProtectedRoute allowedRoles={['STUDENT']}>{page}</ProtectedRoute>;

const PageErrorBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>
);

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <NotificationsProvider>
              <Layout>
                <PageErrorBoundary>
                  <Suspense fallback={<PageLoader />}>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/hostels" element={<HostelsPage />} />
                      <Route path="/hostels/:id" element={<HostelDetailPage />} />
                      <Route path="/rooms" element={<RoomCatalogPage />} />

                      <Route path="/roommates" element={studentsOnly(<RoommatesPage />)} />
                      <Route path="/apply" element={studentsOnly(<ApplyPage />)} />
                      <Route
                        path="/dashboard"
                        element={
                          <ProtectedRoute>
                            <DashboardPage />
                          </ProtectedRoute>
                        }
                      />

                      <Route
                        path="/reports"
                        element={
                          <ProtectedRoute allowedRoles={['WARDEN', 'ADMIN']}>
                            <ReportsPage />
                          </ProtectedRoute>
                        }
                      />

                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />

                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                  </Suspense>
                </PageErrorBoundary>
              </Layout>
            </NotificationsProvider>
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </MotionConfig>
  );
};

export default App;
