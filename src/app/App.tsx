import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './AppContext';
import { MainLayout } from '../layouts/MainLayout';
import { AiCenterPage } from '../modules/ai-center/AiCenterPage';
import { CustomersPage } from '../modules/customers/CustomersPage';
import { DashboardPage } from '../modules/dashboard/DashboardPage';
import { FinancePage } from '../modules/finance/FinancePage';
import { IntegrationsPage } from '../modules/integrations/IntegrationsPage';
import { OrdersPage } from '../modules/orders/OrdersPage';
import { ProductsPage } from '../modules/products/ProductsPage';
import { ReportsPage } from '../modules/reports/ReportsPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { CustomerOrderFormPage } from '../pages/CustomerOrderFormPage';

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/order" element={<CustomerOrderFormPage />} />
          <Route path="/" element={<MainLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="finance" element={<FinancePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="integrations" element={<IntegrationsPage />} />
            <Route path="ai-center" element={<AiCenterPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
