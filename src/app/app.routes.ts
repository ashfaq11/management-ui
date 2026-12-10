import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Auth } from './core/auth';
import { adminGuard, authGuard, spaGuard, superGuard } from './core/http';

/** Role-aware landing page: admins see the dashboard, front-desk/therapist staff land on appointments. */
export const homePath = (role: string | undefined) => (role === 'admin' || role === 'superadmin' ? '/dashboard' : '/appointments');
export const homeGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  await auth.restore();
  return inject(Router).parseUrl(homePath(auth.me()?.role));
};

export const routes: Routes = [
  { path: 'legal', loadComponent: () => import('./pages/legal').then((m) => m.Legal) },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'signup', loadComponent: () => import('./pages/signup').then((m) => m.Signup) },
  { path: 'renew', loadComponent: () => import('./pages/renew').then((m) => m.Renew) },
  {
    path: '', canActivate: [authGuard],
    loadComponent: () => import('./pages/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
      { path: 'dashboard', canActivate: [spaGuard], loadComponent: () => import('./pages/dashboard').then((m) => m.Dashboard) },
      { path: 'payments', canActivate: [spaGuard], loadComponent: () => import('./pages/payments').then((m) => m.Payments) },
      { path: 'pos', canActivate: [spaGuard], loadComponent: () => import('./pages/pos').then((m) => m.Pos) },
      { path: 'products', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/product-catalogue').then((m) => m.ProductCatalogue) },
      { path: 'appointments', canActivate: [spaGuard], loadComponent: () => import('./pages/appointments').then((m) => m.Appointments) },
      { path: 'onboarding', canActivate: [spaGuard], loadComponent: () => import('./pages/onboarding').then((m) => m.Onboarding) },
      { path: 'customers', canActivate: [spaGuard], loadComponent: () => import('./pages/customers').then((m) => m.Customers) },
      { path: 'account', loadComponent: () => import('./pages/account').then((m) => m.Account) },
      { path: 'spas', canActivate: [superGuard], loadComponent: () => import('./pages/spas').then((m) => m.Spas) },
      { path: 'support', loadComponent: () => import('./pages/support').then((m) => m.Support) },
      { path: 'users', canActivate: [adminGuard], loadComponent: () => import('./pages/users').then((m) => m.Users) },
      { path: 'services', canActivate: [spaGuard, adminGuard], data: { section: 'services' }, loadComponent: () => import('./pages/staff').then((m) => m.Staff) },
      { path: 'staff', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/staff').then((m) => m.Staff) },
      { path: 'reports', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/reports').then((m) => m.Reports) },
      { path: 'audit', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/audit').then((m) => m.Audit) },
      { path: 'attendance', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/attendance').then((m) => m.Attendance) },
      { path: 'dues', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/dues').then((m) => m.Dues) },
      { path: 'members', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/members').then((m) => m.Members) },
      { path: 'plans', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/plan-packages').then((m) => m.PlanPackages) },
      { path: 'expenses', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/expenses').then((m) => m.Expenses) },
      { path: 'utilisation', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/utilisation').then((m) => m.Utilisation) },
      { path: 'payroll', canActivate: [spaGuard, adminGuard], loadComponent: () => import('./pages/payroll').then((m) => m.Payroll) },
    ],
  },
  { path: '**', redirectTo: '' },
];
