import { DecimalPipe } from '@angular/common';
import { Component, computed, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SearchSelect, therapistOptions } from '../shared/search-select';
import { ActivatedRoute } from '@angular/router';
import { Api, errorText } from '../core/api';
import { Service, Shift, ShiftAssignment, Therapist } from '../core/models';
import { Bonuses } from './bonuses';

const DETAILS = ['email', 'gender', 'dob', 'address', 'specialities', 'experience_years', 'notes', 'emergency_name',
  'emergency_phone', 'id_proof_type', 'id_proof_number', 'bank_name', 'bank_account_name', 'bank_account_number', 'bank_ifsc',
  'upi_id'] as const;
type Detail = (typeof DETAILS)[number];
const blankT = () => ({ name: '', phone: '', fixed_salary: 0, incentive_percent: 0, hourly_rate: 0, hourly_min_appointments: 0, hourly_min_hours: 0, joined_on: '',
  ...Object.fromEntries(DETAILS.map((k) => [k, ''])) as Record<Detail, string | number> });
/** Show only the last 4 digits of an account or ID number in lists. */
const mask = (v?: string) => (v ? (v.length > 4 ? '•••• ' + v.slice(-4) : v) : '');
const blankS = () => ({ name: '', price: 0, duration_min: 60 });

import { Confirm } from '../shared/confirm';
import { Toast } from '../shared/toast';
import { PaginationComponent } from '../shared/pagination';
@Component({
  selector: 'app-staff', imports: [PaginationComponent, SearchSelect, FormsModule, DecimalPipe, Bonuses],
  styles: [`
    .shift-intro{color:var(--mut);margin:-4px 0 16px;max-width:720px;line-height:1.5}
    .shift-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;align-items:end}
    .shift-day{font-weight:600;color:var(--acc)}
    .shift-subtle{font-size:12px;color:var(--mut)}
    .shift-empty{padding:16px;border:1px dashed var(--line);border-radius:12px;color:var(--mut);background:var(--bg)}
  `],
  template: `
  @if (!svc) {
  <div class="page-head"><div><h1>Therapists</h1><p>Your team, their profiles, shifts and extra incentives.</p></div></div>
  <div class="card"><h2>Therapists</h2>
    <input style="max-width:320px;margin-bottom:10px" placeholder="Search therapists by name, phone or speciality" [ngModel]="tq()" (ngModelChange)="tq.set($event); therapistPage.set(1)">
    <div class="wrap"><table><tr><th>Name</th><th>Phone</th><th>Specialities</th><th class="num">Fixed salary</th><th class="num">Incentive %</th><th>Active</th><th></th></tr>
    @for (t of shownTherapists().slice((therapistPage() - 1) * pageSize(), therapistPage() * pageSize()); track t.id) {
      <tr [class.open]="viewId() === t.id"><td><button class="link" (click)="viewId.set(viewId() === t.id ? null : t.id)">{{ t.name }}</button></td>
        <td>{{ t.phone }}</td><td>{{ t.specialities }}</td>
        <td class="num">{{ t.fixed_salary | number: '1.2-2' }}</td><td class="num">{{ t.incentive_percent }}</td>
        <td><input type="checkbox" style="width:auto" #tc [checked]="!!t.is_active" (change)="toggleT(t, tc)">
          <a [href]="'/audit?ref=therapist:' + t.id" title="Change history" style="margin-left:6px;font-size:12px">history</a></td>
        <td><button class="s" (click)="editT(t)">Edit</button></td></tr>
      @if (viewId() === t.id) {
        <tr class="detail"><td colspan="7"><div class="dl">
          @for (f of view(t); track f[0]) { <div><span>{{ f[0] }}</span><b>{{ f[1] || '—' }}</b></div> }
        </div></td></tr>
      }
    }</table></div>
    <app-pagination [total]="shownTherapists().length" [page]="therapistPage()" [pageSize]="pageSize()" (pageChange)="therapistPage.set($event)" (sizeChange)="pageSize.set($event); therapistPage.set(1); servicePage.set(1)" />
    <h2 style="margin-top:18px" id="tform">{{ tId() ? 'Edit therapist' : 'Add therapist' }}</h2>
    <div class="row">
      <div><label for="staff-f1">Name</label><input id="staff-f1" [(ngModel)]="t.name"></div>
      <div><label for="staff-f2">Phone</label><input id="staff-f2" [(ngModel)]="t.phone"></div>
      <div><label for="staff-f3">Fixed salary / month</label><input id="staff-f3" type="number" min="0" [(ngModel)]="t.fixed_salary"></div>
      <div><label for="staff-f4">Incentive %</label><input id="staff-f4" type="number" min="0" max="100" step="0.5" [(ngModel)]="t.incentive_percent"></div>
      <div><label for="staff-f4a">Hourly incentive (₹ per completed hour)</label><input id="staff-f4a" type="number" min="0" step="any" [(ngModel)]="t.hourly_rate"></div>
      <div><label for="staff-f4b">Min. appointments in the month to earn it</label><input id="staff-f4b" type="number" min="0" step="1" [(ngModel)]="t.hourly_min_appointments"><small class="muted">0 = no minimum</small></div>
      <div><label for="staff-f4c">Min. hours in the month to earn it</label><input id="staff-f4c" type="number" min="0" step="any" [(ngModel)]="t.hourly_min_hours"><small class="muted">0 = no minimum</small></div>
    </div>
    <details class="sec" [open]="tId() !== null"><summary>Personal <small>email, gender, birthday, address</small></summary><div class="grid">
      <div><label for="staff-f5">Email</label><input id="staff-f5" type="email" [(ngModel)]="t.email"></div>
      <div><label for="staff-f6">Gender</label><select id="staff-f6" [(ngModel)]="t.gender"><option value=""></option><option>Female</option><option>Male</option><option>Other</option></select></div>
      <div><label for="staff-f7">Date of birth</label><input id="staff-f7" type="date" [(ngModel)]="t.dob"></div>
      <div><label for="staff-f8">Address</label><input id="staff-f8" [(ngModel)]="t.address"></div>
    </div></details>
    <details class="sec"><summary>Work <small>skills, experience, joining date</small></summary><div class="grid">
      <div><label for="staff-f9">Specialities</label><input id="staff-f9" [(ngModel)]="t.specialities" placeholder="Thai, Deep tissue, Facials"></div>
      <div><label for="staff-f10">Experience (years)</label><input id="staff-f10" type="number" min="0" step="0.5" [(ngModel)]="t.experience_years"></div>
      <div><label for="staff-f11">Joined on</label><input id="staff-f11" type="date" [(ngModel)]="t.joined_on"></div>
      <div><label for="staff-f12">Notes</label><input id="staff-f12" [(ngModel)]="t.notes"></div>
    </div></details>
    <details class="sec"><summary>Emergency contact &amp; ID</summary><div class="grid">
      <div><label for="staff-f13">Emergency contact name</label><input id="staff-f13" [(ngModel)]="t.emergency_name"></div>
      <div><label for="staff-f14">Emergency contact phone</label><input id="staff-f14" [(ngModel)]="t.emergency_phone"></div>
      <div><label for="staff-f15">ID proof</label><select id="staff-f15" [(ngModel)]="t.id_proof_type"><option value=""></option><option>Aadhaar</option><option>PAN</option>
        <option>Driving licence</option><option>Voter ID</option><option>Passport</option></select></div>
      <div><label for="staff-f16">ID number</label><input id="staff-f16" [(ngModel)]="t.id_proof_number" autocomplete="off"></div>
    </div></details>
    <details class="sec"><summary>Salary bank <small>for paying the payslip</small></summary><div class="grid">
      <div><label for="staff-f17">Bank name</label><input id="staff-f17" [(ngModel)]="t.bank_name"></div>
      <div><label for="staff-f18">Account holder</label><input id="staff-f18" [(ngModel)]="t.bank_account_name"></div>
      <div><label for="staff-f19">Account number</label><input id="staff-f19" [(ngModel)]="t.bank_account_number" autocomplete="off" inputmode="numeric"></div>
      <div><label for="staff-f20">IFSC</label><input id="staff-f20" [(ngModel)]="t.bank_ifsc" style="text-transform:uppercase"></div>
      <div><label for="staff-f21">UPI ID</label><input id="staff-f21" [(ngModel)]="t.upi_id" placeholder="name@bank"></div>
    </div></details>
    <p style="font-size:12px;color:var(--mut)">Salary and % changes apply to the whole month's payslip, including services already completed this month.</p>
    <button class="p" (click)="saveT()">{{ tId() ? 'Save changes' : 'Add therapist' }}</button>
    @if (tId()) { <button class="s" style="margin-left:8px" (click)="resetT()">Cancel</button> }
    @if (tm()) { <div class="msg err">{{ tm() }}</div> }
  </div>
  <div class="card">
    <div class="row" style="align-items:center;justify-content:space-between">
      <div><h2 style="margin:0">Shift schedules</h2><p class="shift-intro">Set reusable working hours, then assign each therapist a shift for each weekday. New appointments must fit the assigned shift.</p></div>
      <span class="badge">{{ shifts().length }} shift(s)</span>
    </div>
    <h3>{{ shiftId() ? 'Edit shift' : 'Create shift' }}</h3>
    <div class="shift-form">
      <div><label for="staff-f22">Shift name</label><input id="staff-f22" [(ngModel)]="shiftForm.name" placeholder="e.g. Morning"></div>
      <div><label for="staff-f23">Start time</label><input id="staff-f23" type="time" [(ngModel)]="shiftForm.start_time"></div>
      <div><label for="staff-f24">End time</label><input id="staff-f24" type="time" [(ngModel)]="shiftForm.end_time"></div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="p" (click)="saveShift()">{{ shiftId() ? 'Save shift' : 'Add shift' }}</button>
        @if (shiftId()) { <button class="s" (click)="resetShift()">Cancel</button> }
      </div>
    </div>
    @if (shiftLoadError()) { <div class="msg err">Shift scheduling API is not available yet. Existing therapist and service management remains usable.</div> }
    @if (shiftMsg()) { <div class="msg" [class.err]="shiftErr()">{{ shiftMsg() }}</div> }
    @if (shifts().length) {
      <div class="wrap" style="margin-top:14px"><table>
        <tr><th>Shift</th><th>Working hours</th><th>Status</th><th></th></tr>
        @for (x of shifts(); track x.id) {
          <tr><td><strong>{{ x.name }}</strong></td><td>{{ x.start_time.slice(0,5) }} – {{ x.end_time.slice(0,5) }}</td>
            <td><span class="badge">{{ x.is_active ? 'Active' : 'Inactive' }}</span></td>
            <td><button class="s" (click)="editShift(x)">Edit</button>
              <button class="s" style="margin-left:6px" (click)="toggleShift(x)">{{ x.is_active ? 'Deactivate' : 'Activate' }}</button></td></tr>
        }
      </table></div>
    } @else { <div class="shift-empty">No shifts created yet. Start with a Morning (09:00–17:00) or Evening (13:00–21:00) shift.</div> }

    <h3 style="margin-top:22px">Weekly therapist roster</h3>
    <p class="shift-subtle">Assign one shift per therapist per day. Updating an existing weekday replaces that day's assignment.</p>
    <div class="shift-form">
      <div><label for="staff-f25">Therapist</label><app-search-select id="staff-f25" [options]="tOpts()" [(value)]="assignmentForm.therapist_id" placeholder="Search therapist…" /></div>
      <div><label for="staff-f26">Shift</label><select id="staff-f26" [(ngModel)]="assignmentForm.shift_id">
        <option [ngValue]="null">Choose shift</option>
        @for (x of shifts(); track x.id) { @if (x.is_active) { <option [ngValue]="x.id">{{ x.name }} ({{ x.start_time.slice(0,5) }}–{{ x.end_time.slice(0,5) }})</option> } }
      </select></div>
      <div><label for="staff-f27">Weekday</label><select id="staff-f27" [(ngModel)]="assignmentForm.day_of_week">
        @for (d of weekdays; track d.id) { <option [ngValue]="d.id">{{ d.name }}</option> }
      </select></div>
      <div><button class="p" (click)="assignShift()">Assign / update shift</button></div>
    </div>
    @if (assignmentMsg()) { <div class="msg" [class.err]="assignmentErr()">{{ assignmentMsg() }}</div> }
    @if (assignments().length) {
      <div class="wrap" style="margin-top:14px"><table>
        <tr><th>Therapist</th><th>Day</th><th>Shift</th><th>Working hours</th><th>Status</th><th></th></tr>
        @for (x of assignments(); track x.id) {
          <tr><td><strong>{{ x.therapist }}</strong></td><td class="shift-day">{{ dayName(x.day_of_week) }}</td>
            <td>{{ x.shift_name }}</td><td>{{ x.start_time.slice(0,5) }} – {{ x.end_time.slice(0,5) }}</td>
            <td><span class="badge">{{ x.shift_is_active ? 'Active' : 'Inactive' }}</span></td>
            <td><button class="s" (click)="removeAssignment(x)">Remove</button></td></tr>
        }
      </table></div>
    } @else { <div class="shift-empty">No weekly assignments yet. Therapists without a roster retain the default 09:00–21:00 booking window.</div> }
  </div>
  } @else {
  <div class="page-head"><div><h1>Services</h1><p>The treatments you offer, with price and duration.</p></div></div>
  <div class="card"><h2>Services</h2>
    <div class="wrap"><table><tr><th>Name</th><th class="num">Price</th><th class="num">Minutes</th><th>Active</th><th></th></tr>
    @for (x of services().slice((servicePage() - 1) * pageSize(), servicePage() * pageSize()); track x.id) {
      <tr><td>{{ x.name }}</td><td class="num">{{ x.price | number: '1.2-2' }}</td><td class="num">{{ x.duration_min }}</td>
        <td><input type="checkbox" style="width:auto" #sc [checked]="!!x.is_active" (change)="toggleS(x, sc)"></td>
        <td><button class="s" (click)="editS(x)">Edit</button></td></tr>
    }</table></div>
    <app-pagination [total]="services().length" [page]="servicePage()" [pageSize]="pageSize()" (pageChange)="servicePage.set($event)" (sizeChange)="pageSize.set($event); servicePage.set(1); therapistPage.set(1)" />
    <h2 style="margin-top:14px">{{ sId() ? 'Edit service' : 'Add service' }}</h2>
    <div class="row">
      <div><label for="staff-f28">Name</label><input id="staff-f28" [(ngModel)]="s.name"></div>
      <div><label for="staff-f29">Price</label><input id="staff-f29" type="number" min="0" [(ngModel)]="s.price"></div>
      <div><label for="staff-f30">Minutes</label><input id="staff-f30" type="number" min="1" [(ngModel)]="s.duration_min">
        <div class="chips">@for (m of [30, 60, 90, 120]; track m) {<button type="button" [class.on]="s.duration_min === m" (click)="s.duration_min = m">{{ m }} min</button>}</div></div>
    </div>
    <p style="font-size:12px;color:var(--mut)">A new price applies to future bookings only; existing appointments keep the price they were booked at.</p>
    <button class="p" (click)="saveS()">{{ sId() ? 'Save changes' : 'Add service' }}</button>
    @if (sId()) { <button class="s" style="margin-left:8px" (click)="resetS()">Cancel</button> }
    @if (sm()) { <div class="msg err">{{ sm() }}</div> }
  </div>
  }
  @if (!svc) { <app-bonuses [therapists]="therapists()" /> }`,
})
export class Staff implements OnInit {
  private confirm = inject(Confirm);
  private toast = inject(Toast);
  tOpts = computed(() => therapistOptions(this.therapists()));
  private api = inject(Api);
  /** /services shows only the services card; /staff the therapists side. */
  svc = inject(ActivatedRoute).snapshot.data['section'] === 'services';
  therapists = signal<Therapist[]>([]); services = signal<Service[]>([]); therapistPage = signal(1); servicePage = signal(1); pageSize = signal(10);
  shifts = signal<Shift[]>([]); assignments = signal<ShiftAssignment[]>([]);
  shiftId = signal<number | null>(null);
  shiftMsg = signal(''); shiftErr = signal(false); shiftLoadError = signal(false);
  assignmentMsg = signal(''); assignmentErr = signal(false);
  shiftForm = { name: '', start_time: '09:00', end_time: '17:00', is_active: true };
  assignmentForm: { therapist_id: number | null; shift_id: number | null; day_of_week: number } =
    { therapist_id: null, shift_id: null, day_of_week: 0 };
  weekdays = [{id:0,name:'Monday'},{id:1,name:'Tuesday'},{id:2,name:'Wednesday'},{id:3,name:'Thursday'},
    {id:4,name:'Friday'},{id:5,name:'Saturday'},{id:6,name:'Sunday'}];
  viewId = signal<number | null>(null);
  tq = signal('');
  /** Case-insensitive match on name, phone or specialities. */
  shownTherapists = computed(() => {
    const q = this.tq().trim().toLowerCase();
    return q ? this.therapists().filter((t) => [t.name, t.phone, t.specialities].some((v) => (v ?? '').toLowerCase().includes(q))) : this.therapists();
  });
  tm = signal(''); sm = signal(''); tId = signal<number | null>(null); sId = signal<number | null>(null);
  t = blankT(); s = blankS();
  private tActive = true; private sActive = true;

  async ngOnInit() { await this.reload(); }
  async reload() {
    const [t, s] = await Promise.all([
      this.api.get<Therapist[]>('/therapists'), this.api.get<Service[]>('/services')]);
    this.therapists.set(t); this.services.set(s); this.therapistPage.set(1); this.servicePage.set(1);
    try {
      const [sh, a] = await Promise.all([
        this.api.get<Shift[]>('/shifts'), this.api.get<ShiftAssignment[]>('/shift-assignments')]);
      this.shifts.set(sh); this.assignments.set(a); this.shiftLoadError.set(false);
    } catch {
      this.shifts.set([]); this.assignments.set([]); this.shiftLoadError.set(true);
    }
  }

  editT(x: Therapist) {
    this.tId.set(x.id); this.tActive = !!x.is_active; this.tm.set('');
    this.t = { name: x.name, phone: x.phone ?? '', fixed_salary: x.fixed_salary, incentive_percent: x.incentive_percent,
      hourly_rate: x.hourly_rate ?? 0, hourly_min_appointments: x.hourly_min_appointments ?? 0, hourly_min_hours: x.hourly_min_hours ?? 0,
      joined_on: x.joined_on ?? '', ...Object.fromEntries(DETAILS.map((k) => [k, x[k] ?? ''])) as Record<Detail, string | number> };
    setTimeout(() => document.getElementById('tform')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  view(x: Therapist): [string, unknown][] {
    return [['Email', x.email], ['Gender', x.gender], ['Date of birth', x.dob], ['Address', x.address],
      ['Experience', x.experience_years != null ? `${+x.experience_years} yrs` : ''], ['Joined', x.joined_on], ['Notes', x.notes],
      ['Emergency contact', [x.emergency_name, x.emergency_phone].filter(Boolean).join(' · ')],
      ['ID proof', [x.id_proof_type, mask(x.id_proof_number)].filter(Boolean).join(' ')],
      ['Bank', [x.bank_name, x.bank_ifsc?.toUpperCase()].filter(Boolean).join(' · ')], ['Account holder', x.bank_account_name],
      ['Account', mask(x.bank_account_number)], ['UPI', x.upi_id]];
  }
  resetT() { this.tId.set(null); this.t = blankT(); this.tActive = true; }
  async saveT() {
    if (!(await this.confirm.ask('Save therapist?', '', 'Save', false))) return;
    try {
      const body: Record<string, unknown> = { ...this.t, phone: this.t.phone || null, is_active: this.tActive };
      for (const k of [...DETAILS, 'joined_on']) if (body[k] === '' || body[k] === null) body[k] = null;
      if (body['bank_ifsc']) body['bank_ifsc'] = String(body['bank_ifsc']).toUpperCase();
      const id = this.tId();
      if (id) await this.api.put(`/therapists/${id}`, body); else await this.api.post('/therapists', body);
      this.toast.ok(id ? `Saved ${this.t.name}` : `Added therapist ${this.t.name}`);
      this.resetT(); this.tm.set(''); await this.reload();
    } catch (e) { this.tm.set(errorText(e)); }
  }
  async toggleT(x: Therapist, el?: HTMLInputElement) {
    if (!(await this.confirm.ask(`${x.is_active ? 'Deactivate' : 'Activate'} ${x.name}?`, '', 'Yes', x.is_active))) { if (el) el.checked = !!x.is_active; await this.reload(); return; }
    try {
      await this.api.put(`/therapists/${x.id}`, { ...x, is_active: !x.is_active });
      this.toast.ok(`${x.name} ${x.is_active ? 'deactivated' : 'activated'}`);
    } catch (e) { this.tm.set(errorText(e)); }
    await this.reload();
  }

  dayName(day: number) { return this.weekdays.find((x) => x.id === day)?.name ?? '—'; }
  resetShift() {
    this.shiftId.set(null);
    this.shiftForm = { name: '', start_time: '09:00', end_time: '17:00', is_active: true };
    this.shiftMsg.set('');
  }
  editShift(x: Shift) {
    this.shiftId.set(x.id);
    this.shiftForm = { name: x.name, start_time: x.start_time.slice(0,5), end_time: x.end_time.slice(0,5), is_active: x.is_active };
    this.shiftMsg.set('');
  }
  async saveShift() {
    if (!(await this.confirm.ask('Save shift?', '', 'Save', false))) return;
    if (!this.shiftForm.name.trim() || !this.shiftForm.start_time || !this.shiftForm.end_time
        || this.shiftForm.end_time <= this.shiftForm.start_time) {
      this.shiftErr.set(true); this.shiftMsg.set('Enter a shift name and an end time later than the start time.'); return;
    }
    try {
      const id = this.shiftId();
      if (id) await this.api.put('/shifts/' + id, this.shiftForm);
      else await this.api.post('/shifts', this.shiftForm);
      this.resetShift();
      this.shiftErr.set(false); this.shiftMsg.set(id ? 'Shift updated.' : 'Shift created.');
      await this.reload();
    } catch (e) { this.shiftErr.set(true); this.shiftMsg.set(errorText(e)); }
  }
  async toggleShift(x: Shift) {
    if (!(await this.confirm.ask('Change this shift?', '', 'Yes', false))) { await this.reload(); return; }
    try {
      await this.api.put('/shifts/' + x.id, { name:x.name, start_time:x.start_time.slice(0,5),
        end_time:x.end_time.slice(0,5), is_active:!x.is_active });
      await this.reload();
    } catch (e) { this.shiftErr.set(true); this.shiftMsg.set(errorText(e)); }
  }
  async assignShift() {
    if (!(await this.confirm.ask('Assign this shift?', '', 'Assign', false))) return;
    const a = this.assignmentForm;
    if (!a.therapist_id || !a.shift_id) {
      this.assignmentErr.set(true); this.assignmentMsg.set('Choose a therapist and a shift.'); return;
    }
    try {
      await this.api.post('/shift-assignments', a);
      this.assignmentForm = { ...this.assignmentForm, therapist_id: null, shift_id: null };
      this.assignmentErr.set(false); this.assignmentMsg.set('Weekly shift assigned.');
      await this.reload();
    } catch (e) { this.assignmentErr.set(true); this.assignmentMsg.set(errorText(e)); }
  }
  async removeAssignment(x: ShiftAssignment) {
    if (!(await this.confirm.ask('Remove this shift assignment?', '', 'Remove', true))) return;
    try {
      await this.api.delete('/shift-assignments/' + x.id);
      this.assignmentMsg.set('Shift assignment removed.'); this.assignmentErr.set(false);
      await this.reload();
    } catch (e) { this.assignmentMsg.set(errorText(e)); this.assignmentErr.set(true); }
  }

  editS(x: Service) {
    this.sId.set(x.id); this.sActive = !!x.is_active; this.sm.set('');
    this.s = { name: x.name, price: x.price, duration_min: x.duration_min };
  }
  resetS() { this.sId.set(null); this.s = blankS(); this.sActive = true; }
  async saveS() {
    if (!(await this.confirm.ask('Save service?', '', 'Save', false))) return;
    try {
      const body = { ...this.s, is_active: this.sActive };
      const id = this.sId();
      if (id) await this.api.put(`/services/${id}`, body); else await this.api.post('/services', body);
      this.toast.ok(id ? `Saved ${this.s.name}` : `Added service ${this.s.name}`);
      this.resetS(); this.sm.set(''); await this.reload();
    } catch (e) { this.sm.set(errorText(e)); }
  }
  async toggleS(x: Service, el?: HTMLInputElement) {
    if (!(await this.confirm.ask(`${x.is_active ? 'Hide' : 'Show'} ${x.name}?`, '', 'Yes', false))) { if (el) el.checked = !!x.is_active; await this.reload(); return; }
    try {
      await this.api.put(`/services/${x.id}`, { ...x, is_active: !x.is_active });
      this.toast.ok(`${x.name} is now ${x.is_active ? 'hidden from booking' : 'available for booking'}`);
    } catch (e) { this.sm.set(errorText(e)); }
    await this.reload();
  }
}
