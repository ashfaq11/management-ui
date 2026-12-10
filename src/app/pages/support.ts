import { EmptyState } from '../shared/empty-state';
import { Skeleton } from '../shared/skeleton';
import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Api, errorText } from '../core/api';
import { Auth } from '../core/auth';
import { PaginationComponent } from '../shared/pagination';
import { Confirm } from '../shared/confirm';
import { Toast } from '../shared/toast';

const STATUS_NAME: Record<TicketStatus, string> = {
  open: 'Open', in_progress: 'In progress', waiting_on_user: 'Waiting on user', resolved: 'Resolved', closed: 'Closed',
};

type TicketStatus = 'open' | 'in_progress' | 'waiting_on_user' | 'resolved' | 'closed';
interface TicketMessage { id: number; sender_id: number; sender_role: string; sender: string; message: string; created_at: string; }
interface Ticket {
  id: number; spa_id: number; spa_name?: string; requester?: string; subject: string; category: string;
  priority: string; status: TicketStatus; resolution?: string | null; created_at: string; updated_at: string;
  contact_phone?: string | null; contact_email?: string | null; owner_name?: string | null; owner_phone?: string | null; messages?: TicketMessage[];
}

@Component({
  selector: 'app-support',
  standalone: true,
  imports: [EmptyState, Skeleton, FormsModule, DatePipe, PaginationComponent],
  styles: [`
    .support-grid{display:grid;grid-template-columns:minmax(270px,.85fr) minmax(0,1.5fr);gap:16px;align-items:start}
    .ticket-list{display:grid;gap:8px;max-height:720px;overflow:auto}
    .ticket{display:block;width:100%;text-align:left;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);cursor:pointer}
    .ticket.active{border-color:var(--acc);background:var(--acc-soft)}
    .ticket strong{display:block;font-size:13px;margin:5px 0;overflow-wrap:anywhere}
    .ticket small{font-size:11px;color:var(--mut)}
    .meta{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11px;color:var(--mut)}
    .pill{display:inline-flex;padding:3px 8px;border-radius:99px;background:var(--bg);font-size:11px;font-weight:700;text-transform:capitalize}
    .pill.open{color:var(--bad)}.pill.resolved,.pill.closed{color:var(--acc)}.pill.in_progress{color:var(--gold)}.pill.waiting_on_user{color:var(--mut)}
    .detail-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}
    .detail-head h2{margin:0 0 7px;overflow-wrap:anywhere}
    .messages{display:grid;gap:10px;margin:16px 0}
    .message{padding:12px;border-radius:12px;background:var(--bg);max-width:92%}
    .message.mine{margin-left:auto;background:var(--acc-soft)}
    .message p{margin:7px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.5}
    .message small{color:var(--mut);font-size:11px}
    .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .form-grid .wide{grid-column:1/-1}
    .contact{display:flex;gap:10px;flex-wrap:wrap;font-size:12px}
    .contact a{color:var(--acc);font-weight:700;text-decoration:none}
    .empty{padding:28px 14px;text-align:center;color:var(--mut);font-size:13px}
    @media(max-width:760px){.support-grid{grid-template-columns:1fr}.ticket-list{max-height:360px}.form-grid{grid-template-columns:1fr}.form-grid .wide{grid-column:auto}.message{max-width:100%}}
  `],
  template: `
    <div class="page-head">
      <div><h1>{{ auth.isSuper() ? 'Support desk' : 'Support' }}</h1>
        <p>{{ auth.isSuper() ? 'Review customer requests, contact business teams and manage resolutions.' : 'Raise a request and follow every response from the StudioDesk support team.' }}</p></div>
      @if (!auth.isSuper()) { <button class="p" type="button" (click)="newTicket.set(!newTicket())">{{ newTicket() ? 'Cancel' : '+ Raise ticket' }}</button> }
    </div>

    @if (newTicket() && !auth.isSuper()) {
      <section class="card" style="margin-bottom:16px">
        <h2>Raise a support ticket</h2>
        <div class="form-grid">
          <div class="wide"><label>Subject *</label><input [(ngModel)]="subject" maxlength="160" placeholder="Briefly describe the issue"></div>
          <div><label>Category</label><select [(ngModel)]="category"><option value="technical">Technical issue</option><option value="billing">Billing</option><option value="account">Account access</option><option value="feature_request">Feature request</option><option value="other">Other</option></select></div>
          <div><label>Priority</label><select [(ngModel)]="priority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
          <div class="wide"><label>Description *</label><textarea rows="4" [(ngModel)]="firstMessage" maxlength="5000" placeholder="Explain what happened, what you expected, and any steps to reproduce it"></textarea></div>
        </div>
        @if (error()) { <p class="msg err">{{ error() }}</p> }
        <button class="p" type="button" (click)="create()" [disabled]="saving()">{{ saving() ? 'Submitting…' : 'Submit ticket' }}</button>
      </section>
    }

    <div class="support-grid">
      <section class="card">
        <div class="detail-head"><h2>{{ auth.isSuper() ? 'All support requests' : 'My tickets' }}</h2>
          <select style="width:auto" [ngModel]="filter()" (ngModelChange)="filter.set($event); load()">
            <option value="all">All statuses</option><option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting_on_user">Waiting on user</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
          </select></div>
        @if (loading()) { <app-skeleton [rows]="4" [height]="52" /> }
        @else if (!tickets().length) { <app-empty-state icon="✉" [title]="'No support tickets ' + (auth.isSuper() ? 'raised' : 'yet')" hint="Tickets will show up here once raised." /> }
        @else {
          <div class="ticket-list">
            @for (t of pageTickets(); track t.id) {
              <button type="button" class="ticket" [class.active]="selected()?.id === t.id" (click)="open(t)">
                <div class="meta"><span>#{{ t.id }}</span><span class="pill" [class]=" 'pill ' + t.status">{{ statusLabel(t.status) }}</span><span>{{ t.priority }}</span></div>
                <strong>{{ t.subject }}</strong>
                <small>{{ auth.isSuper() ? t.spa_name : 'Created' }} · {{ t.updated_at | date:'dd MMM yyyy, h:mm a' }}</small>
              </button>
            }
          </div>
          <app-pagination [total]="tickets().length" [page]="page()" [pageSize]="pageSize()" (pageChange)="page.set($event)" (sizeChange)="pageSize.set($event); page.set(1)" />
        }
      </section>

      <section class="card">
        @if (!selected()) { <div class="empty">Select a ticket to view its conversation and updates.</div> }
        @else {
          <div class="detail-head">
            <div><div class="meta"><span>Ticket #{{ selected()!.id }}</span><span class="pill" [class]="'pill ' + selected()!.status">{{ statusLabel(selected()!.status) }}</span></div>
              <h2 style="margin-top:8px">{{ selected()!.subject }}</h2>
              <div class="meta"><span>{{ selected()!.category.replace('_',' ') }}</span><span>Priority: {{ selected()!.priority }}</span><span>Updated {{ selected()!.updated_at | date:'dd MMM, h:mm a' }}</span></div>
            </div>
            @if (auth.isSuper()) {
              <div class="contact">
                @if (selected()!.contact_phone || selected()!.owner_phone) { <a [href]="'tel:' + (selected()!.contact_phone || selected()!.owner_phone)">Call business</a> }
                @if (selected()!.contact_email) { <a [href]="'mailto:' + selected()!.contact_email">Email business</a> }
              </div>
            }
          </div>
          @if (auth.isSuper()) {
            <p class="hint" style="margin:10px 0">Business: <b>{{ selected()!.spa_name }}</b> · Requester: {{ selected()!.requester }}
              @if (selected()!.owner_name) { · Owner: {{ selected()!.owner_name }} }
              @if (selected()!.contact_phone || selected()!.owner_phone) { · {{ selected()!.contact_phone || selected()!.owner_phone }} }
            </p>
            <div class="form-grid" style="margin:12px 0">
              <div><label>Ticket status</label><select [(ngModel)]="editStatus"><option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting_on_user">Waiting on user</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></div>
              <div><label>Priority</label><select [(ngModel)]="editPriority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
              @if (editStatus === 'resolved') { <div class="wide"><label>Resolution summary *</label><textarea rows="2" [(ngModel)]="resolution" placeholder="Explain how the issue was resolved"></textarea></div> }
              <div class="wide"><button class="s" type="button" (click)="updateTicket()" [disabled]="saving()">Save ticket status</button></div>
            </div>
          }
          @if (selected()!.resolution) { <div class="hint" style="padding:10px;background:var(--bg);border-radius:9px"><b>Resolution:</b> {{ selected()!.resolution }}</div> }
          <div class="messages">
            @for (m of selected()!.messages ?? []; track m.id) {
              <div class="message" [class.mine]="(auth.isSuper() && m.sender_role === 'superadmin') || (!auth.isSuper() && m.sender_role !== 'superadmin')">
                <small><b>{{ m.sender }}</b> · {{ m.sender_role === 'superadmin' ? 'StudioDesk support' : 'Business team' }} · {{ m.created_at | date:'dd MMM yyyy, h:mm a' }}</small>
                <p>{{ m.message }}</p>
              </div>
            }
          </div>
          @if (selected()!.status !== 'closed') {
            <label>{{ auth.isSuper() ? 'Reply to business' : 'Reply to support' }}</label>
            <textarea rows="3" [(ngModel)]="reply" maxlength="5000" placeholder="Write your message…"></textarea>
            @if (error()) { <p class="msg err">{{ error() }}</p> }
            <button class="p" type="button" (click)="sendReply()" [disabled]="saving()">{{ saving() ? 'Sending…' : 'Send reply' }}</button>
          }
        }
      </section>
    </div>
  `,
})
export class Support implements OnInit {
  readonly auth = inject(Auth);
  private api = inject(Api);
  private confirm = inject(Confirm);
  private toast = inject(Toast);
  tickets = signal<Ticket[]>([]);
  selected = signal<Ticket | null>(null);
  loading = signal(false); saving = signal(false); error = signal('');
  newTicket = signal(false); filter = signal('all'); page = signal(1); pageSize = signal(10);
  subject = ''; category = 'technical'; priority = 'normal'; firstMessage = ''; reply = '';
  editStatus: TicketStatus = 'open'; editPriority = 'normal'; resolution = '';

  private route = inject(ActivatedRoute);
  ngOnInit() {
    const st = this.route.snapshot.queryParamMap.get('status');
    if (st && ['open', 'in_progress', 'waiting_on_user', 'resolved', 'closed'].includes(st)) this.filter.set(st);
    void this.load();
  }
  pageTickets() { return this.tickets().slice((this.page() - 1) * this.pageSize(), this.page() * this.pageSize()); }
  statusLabel(s: TicketStatus) { return ({open:'Open',in_progress:'In progress',waiting_on_user:'Waiting on user',resolved:'Resolved',closed:'Closed'} as Record<TicketStatus,string>)[s]; }

  async load() {
    this.loading.set(true); this.error.set('');
    try {
      const rows = await this.api.get<Ticket[]>('/support/tickets', { status: this.filter() === 'all' ? undefined : this.filter() });
      this.tickets.set(rows); this.page.set(1);
      const current = this.selected();
      if (current) {
        const refreshed = rows.find(x => x.id === current.id);
        if (refreshed) await this.open(refreshed);
        else this.selected.set(null);
      }
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.loading.set(false); }
  }

  async open(t: Ticket) {
    this.error.set('');
    try {
      this.selected.set(await this.api.get<Ticket>(`/support/tickets/${t.id}`));
      const x = this.selected()!;
      this.editStatus = x.status; this.editPriority = x.priority; this.resolution = x.resolution ?? ''; this.reply = '';
    } catch (e) { this.error.set(errorText(e)); }
  }

  async create() {
    if (this.subject.trim().length < 4 || !this.firstMessage.trim()) { this.error.set('Enter a subject and describe the issue.'); return; }
    this.saving.set(true); this.error.set('');
    try {
      const t = await this.api.post<Ticket>('/support/tickets', {subject:this.subject,category:this.category,priority:this.priority,message:this.firstMessage});
      this.toast.ok(`Ticket #${t.id} created. We'll reply here.`);
      this.subject=''; this.firstMessage=''; this.newTicket.set(false); await this.load(); await this.open(t);
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.saving.set(false); }
  }

  async sendReply() {
    if (!this.selected() || !this.reply.trim()) { this.error.set('Enter a message before sending.'); return; }
    this.saving.set(true); this.error.set('');
    try {
      const t = await this.api.post<Ticket>(`/support/tickets/${this.selected()!.id}/messages`, {message:this.reply});
      this.selected.set(t); this.reply=''; this.editStatus=t.status;
      this.toast.ok('Reply sent');
      await this.load();
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.saving.set(false); }
  }

  async updateTicket() {
    if (!this.selected()) return;
    if (this.editStatus === 'resolved' && !this.resolution.trim()) { this.error.set('Add a resolution summary before resolving.'); return; }
    const cur = this.selected()!;
    if (this.editStatus !== cur.status && (this.editStatus === 'resolved' || this.editStatus === 'closed')
      && !(await this.confirm.ask(`Mark ticket #${cur.id} as ${STATUS_NAME[this.editStatus].toLowerCase()}?`,
        `${cur.subject}\nThe business is told the issue is ${this.editStatus === 'closed' ? 'closed' : 'resolved'}.`,
        this.editStatus === 'closed' ? 'Close ticket' : 'Mark resolved', false))) return;
    this.saving.set(true); this.error.set('');
    try {
      const t = await this.api.patch<Ticket>(`/support/tickets/${this.selected()!.id}`, {status:this.editStatus,priority:this.editPriority,resolution:this.resolution});
      this.selected.set(t); this.toast.ok(`Ticket #${t.id}: ${STATUS_NAME[t.status]}`); await this.load();
    } catch (e) { this.error.set(errorText(e)); }
    finally { this.saving.set(false); }
  }
}
