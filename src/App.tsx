import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { I18nProvider } from './lib/i18n';
import { SettingsProvider } from './context/SettingsContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import Layout from './components/layout/Layout';
import { LoadingBlock } from './components/ui/Feedback';

// Public / account surfaces
import Home from './pages/Home';
import Browse from './pages/Browse';
import Categories from './pages/Categories';
import ProductDetail from './pages/ProductDetail';
import SellerProfile from './pages/SellerProfile';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import CheckoutCallback from './pages/CheckoutCallback';
import MyOrders from './pages/MyOrders';
import OrderDetail from './pages/OrderDetail';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ForgotPassword from './pages/auth/ForgotPassword';
import AuthCallback from './pages/auth/AuthCallback';
import Account from './pages/account/Account';
import Messages from './pages/Messages';
import Sell from './pages/Sell';
import Help from './pages/Help';
import Terms from './pages/Terms';
import Privacy from './pages/Privacy';
import NotFound from './pages/NotFound';

// Dashboards (heavier, loaded on demand)
const SellerArea = lazy(() => import('./pages/seller/SellerArea'));
const AdminArea = lazy(() => import('./pages/admin/AdminArea'));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  return <>{children}</>;
}

function RequireSeller({ children }: { children: React.ReactNode }) {
  const { user, loading, canSell, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!canSell && !isAdmin) return <Navigate to="/sell" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingBlock />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <I18nProvider>
      <SettingsProvider>
        <ToastProvider>
          <AuthProvider>
            <CartProvider>
              <BrowserRouter>
                <Analytics />
                <Routes>
                  {/* Storefront + account (with shared chrome) */}
                  <Route
                    path="/*"
                    element={
                      <Layout>
                        <Suspense fallback={<LoadingBlock />}>
                          <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/browse" element={<Browse />} />
                            <Route path="/categories" element={<Categories />} />
                            <Route path="/product/:slug" element={<ProductDetail />} />
                            <Route path="/seller/:username" element={<SellerProfile />} />
                            <Route path="/cart" element={<Cart />} />
                            <Route path="/checkout" element={<Checkout />} />
                            <Route path="/checkout/callback" element={<CheckoutCallback />} />
                            <Route path="/sell" element={<Sell />} />
                            <Route path="/help" element={<Help />} />
                            <Route path="/terms" element={<Terms />} />
                            <Route path="/privacy" element={<Privacy />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                            <Route path="/forgot-password" element={<ForgotPassword />} />
                            {/* Supabase Auth email links land here (confirm + recovery) */}
                            <Route path="/auth/callback" element={<AuthCallback />} />
                            <Route
                              path="/orders"
                              element={
                                <RequireAuth>
                                  <MyOrders />
                                </RequireAuth>
                              }
                            />
                            <Route
                              path="/orders/:id"
                              element={
                                <RequireAuth>
                                  <OrderDetail />
                                </RequireAuth>
                              }
                            />
                            <Route
                              path="/account"
                              element={
                                <RequireAuth>
                                  <Account />
                                </RequireAuth>
                              }
                            />
                            <Route
                              path="/messages"
                              element={
                                <RequireAuth>
                                  <Messages />
                                </RequireAuth>
                              }
                            />
                            <Route path="*" element={<NotFound />} />
                          </Routes>
                        </Suspense>
                      </Layout>
                    }
                  />

                  {/* Seller dashboard */}
                  <Route
                    path="/seller/*"
                    element={
                      <RequireSeller>
                        <Suspense fallback={<LoadingBlock />}>
                          <SellerArea />
                        </Suspense>
                      </RequireSeller>
                    }
                  />

                  {/* Administrator dashboard */}
                  <Route
                    path="/admin/*"
                    element={
                      <RequireAdmin>
                        <Suspense fallback={<LoadingBlock />}>
                          <AdminArea />
                        </Suspense>
                      </RequireAdmin>
                    }
                  />
                </Routes>
              </BrowserRouter>
            </CartProvider>
          </AuthProvider>
        </ToastProvider>
      </SettingsProvider>
    </I18nProvider>
  );
}
