import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Auth } from './core/auth';
import { adminGuard, authGuard, spaGuard, superGuard } from './core/http';

/** Role-aware landing page: admins see the dashboard, front-desk/therapist staff land on appointments. */
export const homePath = (role: string | undefined) => (role === 'admin' || role === 'superadmin' ? '/dashboard' : '/appointments');
export const homeGuard: CanActivateFn = async () => {
  // inject() only works before the first await, so take everything needed up front.
  const auth = inject(Auth);
  const router = inject(Router);
  await auth.restore();
  return router.parseUrl(homePath(auth.me()?.role));
};

/** Query keys the old single appointments page understood for booking; they now belong to the Book page. */
export const BOOKING_QUERY_KEYS = ['customer', 'therapist', 'service', 'plan', 'past', 'at'];
/** /appointments goes to the Calendar, or to Book when an old link carries booking parameters (query is kept). */
export const appointmentsIndexGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const q = router.parseUrl(state.url).queryParams;
  const booking = BOOKING_QUERY_KEYS.some((k) => q[k] !== undefined);
  return router.createUrlTree(['/appointments', booking ? 'new' : 'calendar'], { queryParams: q });
};
const loadAppointments = () => import('./pages/appointments').then((m) => m.Appointments);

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
      { path: 'appointments', canActivate: [spaGuard], children: [
        { path: '', pathMatch: 'full', canActivate: [appointmentsIndexGuard], children: [] },
        { path: 'calendar', data: { mode: 'calendar' }, loadComponent: loadAppointments },
        { path: 'new', data: { mode: 'new' }, loadComponent: loadAppointments },
        { path: 'list', data: { mode: 'list' }, loadComponent: loadAppointments },
        { path: ':id', data: { mode: 'edit' }, loadComponent: loadAppointments },
      ] },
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
