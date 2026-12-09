import { Routes } from '@angular/router';
import { adminGuard, authGuard, managementGuard, superGuard } from './core/http';

export const routes: Routes = [
  { path: 'legal', loadComponent: () => import('./pages/legal').then((m) => m.Legal) },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'signup', loadComponent: () => import('./pages/signup').then((m) => m.Signup) },
  { path: 'renew', loadComponent: () => import('./pages/renew').then((m) => m.Renew) },
  {
    path: '', canActivate: [authGuard],
    loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', canActivate: [managementGuard], loadComponent: () => import('./pages/dashboard').then((m) => m.Dashboard) },
      { path: 'payments', canActivate: [managementGuard], loadComponent: () => import('./pages/payments').then((m) => m.Payments) },
      { path: 'pos', canActivate: [managementGuard], loadComponent: () => import('./pages/pos').then((m) => m.Pos) },
      { path: 'products', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/product-catalogue').then((m) => m.ProductCatalogue) },
      { path: 'appointments', canActivate: [managementGuard], loadComponent: () => import('./pages/appointments').then((m) => m.Appointments) },
      { path: 'onboarding', canActivate: [managementGuard], loadComponent: () => import('./pages/onboarding').then((m) => m.Onboarding) },
      { path: 'customers', canActivate: [managementGuard], loadComponent: () => import('./pages/customers').then((m) => m.Customers) },
      { path: 'account', loadComponent: () => import('./pages/account').then((m) => m.Account) },
      { path: 'managements', canActivate: [superGuard], loadComponent: () => import('./pages/managements').then((m) => m.Managements) },
      { path: 'support', loadComponent: () => import('./pages/support').then((m) => m.Support) },
      { path: 'users', canActivate: [adminGuard], loadComponent: () => import('./pages/users').then((m) => m.Users) },
      { path: 'services', canActivate: [managementGuard, adminGuard], data: { section: 'services' }, loadComponent: () => import('./pages/staff').then((m) => m.Staff) },
      { path: 'staff', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/staff').then((m) => m.Staff) },
      { path: 'reports', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/reports').then((m) => m.Reports) },
      { path: 'audit', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/audit').then((m) => m.Audit) },
      { path: 'attendance', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/attendance').then((m) => m.Attendance) },
      { path: 'members', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/members').then((m) => m.Members) },
      { path: 'plans', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/plan-packages').then((m) => m.PlanPackages) },
      { path: 'expenses', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/expenses').then((m) => m.Expenses) },
      { path: 'payroll', canActivate: [managementGuard, adminGuard], loadComponent: () => import('./pages/payroll').then((m) => m.Payroll) },
    ],
  },
  { path: '**', redirectTo: '' },
];
