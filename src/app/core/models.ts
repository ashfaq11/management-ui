export type Status = 'booked' | 'completed' | 'cancelled' | 'no_show';
export const STATUSES: Status[] = ['booked', 'completed', 'cancelled', 'no_show'];

export type Role = 'superadmin' | 'admin' | 'staff';
export interface Me { id: number; username: string; role: Role; spa_id: number | null; spa: number | null; spa_name: string | null; currency?: string | null; timezone?: string | null; phone_code?: string | null; tax_label?: string | null; default_tax_rate?: number | string | null; date_format?: string | null; plan_end?: string | null; is_trial?: boolean; spa_expired?: boolean; }
export interface Spa {
  id: number; name: string; is_active: boolean; created_at: string; plan_start?: string | null; plan_end?: string | null;
  is_trial?: boolean; contact_phone?: string | null; contact_email?: string | null; expired?: boolean; admins: number; staff: number; customers: number;
  revenue_this_month: number; currency?: string | null;
}
export interface PlanPackage {
  id: number; name: string; plan_type: 'hours' | 'rupees'; amount: number; price: number; validity_days: number | null; is_active: boolean;
}
export interface CustomerPlan {
  id: number; customer_id: number; name: string; plan_type: 'hours' | 'rupees';
  purchased_amount: number; balance: number; expires_on?: string | null; notes?: string | null;
  created_at: string; used_amount: number; price_paid?: number | null; paid_at?: string | null;
  pending_topups?: { id: number; amount: number; price_paid: number | null; created_at: string }[];
}
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other';
export interface Payment {
  id: number; payment_id?: number; event_type?: 'payment' | 'refund';
  appointment_id?: number | null; pos_sale_id?: number | null; invoice_number?: string | null;
  customer_id: number; customer?: string; phone?: string;
  amount: number; method: PaymentMethod; reference?: string | null; note?: string | null;
  received_at: string; start_at: string; refunded_amount: number; net_amount: number;
}
export interface PosProduct {
  id: number; name: string; sku?: string | null; category?: string | null; price: number;
  cost_price: number; stock_qty: number; low_stock_qty: number; is_active: boolean; low_stock?: boolean;
}
export interface PosAppointment {
  id: number; customer_id: number; start_at: string; status: Status; price: number; duration_min: number;
  service: string; therapist: string; balance_due: number;
}
export interface PosSale {
  id: number; invoice_number: string; created_at: string; subtotal: number; discount: number;
  tax_amount: number; tip_amount: number; total: number; customer?: string | null; item_count: number;
}

export interface Customer {
  id: number; name: string; phone: string; email?: string; gender?: string; dob?: string;
  address?: string; notes?: string; preferred_payment_method?: PaymentMethod | null;
  created_at: string; appointments?: Appointment[]; plans?: CustomerPlan[]; payments?: Payment[];
}
export interface CustomerPage { items: Customer[]; total: number; page: number; page_size: number; }
export interface DashboardDaily {
  date: string; appointments: number; completed: number; service_value: number; collections: number; new_customers: number;
}
export interface DashboardData {
  date: string;
  today: { total: number; booked: number; completed: number; cancelled: number; no_show: number; completed_value: number };
  collections: { gross: number; refunds: number; net: number };
  yesterday?: { total: number; completed: number; completed_value: number; collections_net: number; new_customers: number };
  customers_today: number; total_customers: number; therapists_on_shift: number;
  monthly: { month: string; completed: number; revenue: number; new_customers: number }[];
  upcoming: Appointment[];
  today_shifts?: { therapist_id: number; therapist: string; phone?: string; shift: string; start_time: string; end_time: string; on_duty: boolean; bookings: number }[];
  daily?: DashboardDaily[];
  team_performance?: { therapist_id: number; therapist: string; booked: number; completed: number; cancelled: number; no_show: number; revenue: number }[];
}
export interface PaymentReport {
  date: string; gross: number; refunds: number; net: number;
  methods: { method: PaymentMethod; count: number; gross: number; refunds: number }[];
}
export interface Therapist {
  id: number; name: string; phone?: string; fixed_salary: number; incentive_percent: number;
  hourly_rate?: number; hourly_min_appointments?: number; hourly_min_hours?: number;
  is_active: boolean; joined_on?: string;
  email?: string; gender?: string; dob?: string; address?: string; specialities?: string; experience_years?: number;
  notes?: string; emergency_name?: string; emergency_phone?: string; id_proof_type?: string; id_proof_number?: string;
  bank_name?: string; bank_account_name?: string; bank_account_number?: string; bank_ifsc?: string; upi_id?: string;
}
export interface Service { id: number; name: string; price: number; duration_min: number; is_active: boolean; }
export interface Shift {
  id: number; name: string; start_time: string; end_time: string; is_active: boolean;
}
export interface ShiftAssignment {
  id: number; therapist_id: number; therapist: string; shift_id: number; shift_name: string;
  start_time: string; end_time: string; shift_is_active: boolean; day_of_week: number;
}
export interface Appointment {
  id: number; customer_id: number; therapist_id: number; service_id: number; start_at: string;
  duration_min: number; price: number; status: Status; notes?: string;
  customer?: string; phone?: string; therapist?: string; service?: string;
  preferred_payment_method?: PaymentMethod | null; paid_amount?: number; balance_due?: number;
  pay_method?: PaymentMethod | null; waived_amount?: number | string; waived_reason?: string | null;
  payment_status?: 'pending' | 'partial' | 'paid' | 'prepaid';
  plan_name?: string | null; plan_deducted?: number | null; plan_unit?: 'hours' | 'rupees' | null;
  plan_deducted_at?: string | null; plan_reversed_at?: string | null;
  membership_id?: number | null; membership_unit?: 'hours' | 'rupees' | null; membership_left?: number | string | null;
}
export interface Payslip {
  therapist_id: number; therapist: string; month: string; fixed_salary: number; services_count: number;
  service_revenue: number; incentive_percent: number; incentive: number; hours?: number; hourly_rate?: number; hourly_min_appointments?: number; hourly_min_hours?: number; hourly_qualified?: boolean; hourly_incentive?: number; deductions_total?: number; extra_incentive: number; net_pay: number;
  /** Attendance for the month, shown for information only (leave never reduces pay). */
  present_days?: number; shift_days?: number; away_days?: number;
}
export interface IncentiveReport { month: string; therapists: Payslip[]; total_incentive: number; total_payroll: number; }
export interface ServiceTotal { service: string; count: number; minutes: number; revenue: number; }
export interface Summary {
  month: string | null; from: string; to: string; therapist_id: number | null; revenue: number; services_count: number; minutes: number; new_customers: number;
  by_method?: { method: string; services: number; pos?: number; plans: number; expenses: number; net: number }[];
  plan_sales?: number; plan_dues?: number; plan_dues_count?: number; paid_by_plan?: number; waived?: number;
  retail_sales?: number; retail_cost?: number; retail_gross_margin?: number; pos_tax?: number; tips?: number;
  product_lines?: { product: string; quantity: number; revenue: number; cost: number; gross_margin: number }[];
  billed?: number; collected?: number; payroll?: number | null; profit?: number | null; expenses?: number;
  plan_lines?: { kind: 'plan' | 'topup'; at: string; customer: string; plan: string; plan_type: 'hours' | 'rupees'; amount: number; price_paid: number }[];
  by_status: { status: string; count: number; amount: number }[];
  by_service: ServiceTotal[];
  /** Completed services per therapist, with a per-service breakdown. */
  by_therapist: { therapist_id: number; therapist: string; count: number; minutes: number; revenue: number; services: ServiceTotal[] }[];
  /** Every completed service in the month: the revenue, line by line. */
  lines: { id: number; start_at: string; duration_min: number; price: number; paid_via?: string | null; customer: string; service: string; therapist_id: number; therapist: string }[];
}

export interface User { id: number; username: string; role: Role; is_active: boolean; spa_id: number | null; spa: string | null; last_login_at?: string | null; login_count?: number; }
