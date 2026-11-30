import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-legal',
  imports: [RouterLink],
  styles: [`
    .legal{max-width:980px;margin:28px auto;padding:0 16px 48px}
    .legal-head{padding:26px 28px;border-radius:18px;background:linear-gradient(120deg,var(--hdr1),var(--hdr3));color:#fff;margin-bottom:16px}
    .legal-head h1{font-size:27px;margin:0 0 6px}.legal-head p{margin:0;color:#d7e7e8}
    .legal-nav{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 18px}
    .legal-nav a{padding:8px 12px;border:1px solid var(--line);border-radius:99px;text-decoration:none;background:var(--card);font-size:13px;font-weight:600}
    .legal article{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:20px 22px;margin:12px 0;scroll-margin-top:20px}
    .legal h2{font-size:19px;margin:0 0 12px}.legal h3{margin:18px 0 7px}
    .legal p,.legal li{font-size:14px;line-height:1.65;color:var(--ink)}
    .legal li{margin:5px 0}.legal .notice{padding:12px 14px;background:var(--gold-soft);border-radius:10px;color:var(--ink);font-size:13px}
    .legal .muted{color:var(--mut);font-size:12px}
    .legal .back{display:inline-block;margin:10px 0 0}
    @media(max-width:600px){.legal-head{padding:20px}.legal-head h1{font-size:22px}.legal article{padding:16px}}
  `],
  template: `
  <div class="legal">
    <header class="legal-head">
      <h1>StudioDesk · Legal &amp; Privacy</h1>
      <p>Policies for using the StudioDesk spa and wellness business management platform.</p>
      <p class="muted" style="color:#d7e7e8;margin-top:8px">Last reviewed: 30 November 2026 · India</p>
    </header>
    <div class="notice"><strong>Important:</strong> These are platform policy drafts for operational use, not a legal opinion or a certification of compliance. Before public launch, replace every [bracketed] field, confirm actual vendors, hosting locations, retention settings and business practices, and obtain review by an Indian technology/privacy lawyer.</div>
    <nav class="legal-nav" aria-label="Legal documents">
      <a href="#terms">Terms of Service</a><a href="#privacy">Privacy Policy</a><a href="#acceptable-use">Acceptable Use</a>
      <a href="#data-processing">Data Processing</a><a href="#payments">Payments &amp; Refunds</a><a href="#security">Security</a><a href="#grievance">Grievance</a>
    </nav>

    <article id="terms">
      <h2>1. Terms of Service</h2>
      <p>These terms govern access to StudioDesk, a software platform for spa, salon, wellness and appointment-based businesses. The service operator is <strong>[LEGAL ENTITY NAME]</strong>, having its registered office at <strong>[REGISTERED ADDRESS]</strong> (“StudioDesk”, “we”, “us”). “Customer” means the business or individual subscribing to the platform. “Authorised User” means an owner, administrator or staff member whom the Customer permits to use its account.</p>
      <h3>Account and access</h3>
      <ul>
        <li>The Customer must provide accurate business and account information, keep login credentials confidential, promptly remove access for former staff and notify us of suspected account compromise.</li>
        <li>The Customer is responsible for activity performed through its accounts and for selecting role-based permissions appropriate to each user.</li>
        <li>Do not share accounts, bypass access controls, probe or disrupt the service, upload malware, scrape data without permission, or attempt to access another spa's tenant data.</li>
      </ul>
      <h3>Platform use and availability</h3>
      <p>StudioDesk provides operational tools such as appointments, customer records, staff management, inventory, POS, memberships, receipts and reports. We may maintain, update or temporarily suspend features for security, maintenance or legal reasons. Unless a separate signed SLA says otherwise, the service is provided on an “as available” basis. We do not guarantee uninterrupted availability, error-free operation or a particular business outcome.</p>
      <h3>Customer responsibilities</h3>
      <ul>
        <li>The Customer must have a lawful basis and provide required notices/consents before entering personal data of customers, employees or other individuals.</li>
        <li>The Customer must ensure service descriptions, prices, taxes, product claims, appointment terms, refund rules and receipts are accurate and lawful.</li>
        <li>The Customer remains responsible for professional qualifications, treatment safety, hygiene, consumer complaints, employment obligations, licences and regulatory approvals applicable to its business.</li>
      </ul>
      <h3>Fees, suspension and termination</h3>
      <p>Subscription price, billing cycle, trial period, renewal, taxes and plan limits are those displayed at purchase or agreed in writing. We will provide notice of material price changes before the next affected renewal where reasonably practicable. We may suspend access for non-payment, serious security risk, unlawful use or material breach, giving notice and an opportunity to remedy where appropriate. On termination, the Customer should export required records before access ends; statutory records may need to be retained for the applicable period.</p>
      <h3>Intellectual property and liability</h3>
      <p>StudioDesk and its software, design and documentation remain our property or that of our licensors. The Customer retains rights in its business data and grants us a limited licence to host and process it to provide and secure the service. Nothing in these terms excludes liability that cannot lawfully be excluded. To the extent permitted by law, neither party is liable for indirect or consequential loss. Any monetary liability cap must be agreed in the applicable order form and cannot override mandatory law.</p>
      <h3>Governing law</h3>
      <p>These terms are governed by the laws of India. Courts at [CITY, STATE] shall have jurisdiction, subject to mandatory consumer and statutory jurisdiction rules. Disputes should first be raised through the grievance contact below.</p>
    </article>

    <article id="privacy">
      <h2>2. Privacy Policy</h2>
      <p>This notice explains how StudioDesk handles personal data in connection with the platform. It applies to website visitors, account owners, authorised users and, where StudioDesk determines the purpose of processing, other individuals who contact us. A spa using StudioDesk is normally responsible for its own customer-facing privacy notice and lawful collection of its customers' information.</p>
      <h3>Data we may process</h3>
      <ul>
        <li><strong>Account and business data:</strong> owner/admin name, username, contact details, spa name, address, business profile and subscription records.</li>
        <li><strong>Customer records entered by a spa:</strong> name, phone/email, appointments, services purchased, membership, POS transactions, receipts, preferences and customer notes.</li>
        <li><strong>Staff records:</strong> name, contact details, role, shifts, attendance and payroll information entered by the spa.</li>
        <li><strong>Transaction data:</strong> invoice identifiers, payment status, amounts, payment method references and refund records. Full card numbers, CVV and online banking passwords should not be entered into StudioDesk.</li>
        <li><strong>Technical data:</strong> IP address, device/browser information, access logs, timestamps, error diagnostics and security events.</li>
        <li><strong>Support communications:</strong> information included in support requests and correspondence.</li>
      </ul>
      <h3>Purposes and permitted grounds</h3>
      <p>We use data to create and administer accounts, provide bookings/POS/reporting features, process subscriptions, respond to support requests, maintain security, prevent fraud, meet legal obligations and enforce contracts. Where consent is the applicable ground, the relevant Data Fiduciary must give a clear notice and obtain valid consent before processing, and provide a practical way to withdraw it. We do not treat acceptance of these platform terms as blanket consent for every use of a spa customer's data.</p>
      <h3>Roles: StudioDesk and the spa</h3>
      <p>For account administration, subscription billing, platform security and our own support operations, StudioDesk may determine the purposes and means of processing. For customer, appointment, membership, POS and staff data that a spa uploads, the spa generally decides why the data is collected and how it is used; the spa is typically the Data Fiduciary and StudioDesk acts as its service provider/data processor under its instructions. The actual role depends on the facts and applicable law, not merely this label.</p>
      <h3>Sharing and transfers</h3>
      <p>We may disclose limited data to hosting/infrastructure providers, payment processors, email/SMS providers, support vendors and professional advisers only as needed to provide, secure or administer the service. We may disclose information when required by law or valid legal process, or to protect users and the platform. We do not sell personal data. Data may be processed in locations used by our service providers; the operator must publish the actual hosting/transfer locations and assess applicable Indian transfer restrictions before launch.</p>
      <h3>Retention and deletion</h3>
      <p>We retain personal data only for the purpose and period justified by the service, contract, security needs and applicable law. On account closure, data should be returned or deleted according to the subscription agreement, subject to backups, dispute holds and statutory retention duties. Financial, tax, employment and security records may need to be retained for legally required periods. The operator must configure and document a data-retention schedule; this policy does not promise immediate deletion from immutable backups.</p>
      <h3>Your privacy choices and rights</h3>
      <p>Depending on the applicable law and commencement of the relevant provisions, individuals may have rights to access information, correction, erasure, grievance redressal, withdraw consent and nominate another person. Requests about spa customer records should first be sent to the relevant spa, which controls those records. Requests about StudioDesk account data can be sent to the grievance contact below. We may verify identity before acting and may retain information where law requires it.</p>
      <h3>Children's data</h3>
      <p>The platform is intended for business use by adults. Spa operators must not knowingly enter a child's personal data unless they have assessed the applicable law and obtained any verifiable parental consent and safeguards required when the relevant provisions take effect. Do not use the platform to profile or target children.</p>
      <h3>Cookies and local storage</h3>
      <p>The application may use session storage or similar technologies to keep a user signed in and remember interface preferences. The operator must update this section if analytics, advertising or additional tracking technologies are enabled, and provide any notice or choice required by law.</p>
    </article>

    <article id="acceptable-use">
      <h2>3. Acceptable Use Policy</h2>
      <p>Users must use StudioDesk only for lawful business operations. You must not:</p>
      <ul>
        <li>enter personal data without authority, impersonate another person or misuse customer/staff records;</li>
        <li>upload unlawful, defamatory, obscene, harassing, discriminatory, infringing or deceptive content;</li>
        <li>use the service for fraud, money laundering, prohibited goods/services, unlawful medical claims or deceptive marketing;</li>
        <li>attempt unauthorised access, exploit vulnerabilities, interfere with other tenants, reverse engineer except where law permits, or introduce malicious code;</li>
        <li>misuse receipts, tax fields, reports or payment records to conceal transactions or evade statutory obligations;</li>
        <li>send unsolicited bulk messages or use contact details for marketing without the permissions and compliance required by law;</li>
        <li>export, disclose or sell another person's data without lawful authority.</li>
      </ul>
      <p>We may investigate credible reports, restrict access, preserve relevant records and cooperate with lawful authorities. We will take proportionate action and follow applicable legal process.</p>
    </article>

    <article id="data-processing">
      <h2>4. Data Processing Addendum (DPA) – operational terms</h2>
      <p>Where a spa is the Data Fiduciary and StudioDesk processes personal data on its behalf, the parties should execute a written DPA before production use. At minimum it should record:</p>
      <ul>
        <li>subject matter, duration, nature and purpose of processing, categories of data and data principals;</li>
        <li>documented instructions, confidentiality duties and least-privilege access for personnel;</li>
        <li>technical and organisational safeguards, encryption, access logging, backup and vulnerability management;</li>
        <li>approved sub-processors, hosting locations, change notification and flow-down obligations;</li>
        <li>assistance with data-principal requests, security incidents, impact assessments and regulatory inquiries;</li>
        <li>return/deletion of data at end of service, subject to statutory retention and secure backup expiry;</li>
        <li>audit information, cooperation, and allocation of incident response responsibilities.</li>
      </ul>
      <p class="notice">This page is not a signed DPA. A separate DPA with named sub-processors, hosting regions, service levels and incident contacts must be completed for each enterprise/customer contract where required.</p>
    </article>

    <article id="payments">
      <h2>5. Payments, cancellations, refunds and consumer terms</h2>
      <ul>
        <li>Subscription fees, taxes, billing frequency, trial expiry and renewal conditions must be shown before purchase. The customer should be able to identify the contracting entity and support contact.</li>
        <li>For spa services, products and memberships, the spa is the seller/service provider and is responsible for displaying its own prices, availability, validity, exclusions, cancellation/no-show rules, refund policy and complaint contact before payment.</li>
        <li>Refund eligibility is governed by the terms disclosed at purchase and mandatory consumer law. Nothing here removes statutory consumer rights or remedies for defective goods, deficient services, unfair trade practices or misleading representations.</li>
        <li>Refunds should be returned through the original payment route where practicable and processed within the time stated by the responsible seller/payment provider. StudioDesk is not the merchant of record for a spa's sale unless a separate written agreement expressly says so.</li>
        <li>Each spa is responsible for determining its GST registration and tax treatment, issuing legally compliant invoices/bills of supply, maintaining books and filing returns. StudioDesk is a recordkeeping tool and does not provide tax advice.</li>
      </ul>
      <p>For GST-registered sellers, tax invoices must contain the particulars required by the CGST Act and Rules, including supplier details/GSTIN, serial number, date, description, quantity where applicable, taxable value and tax particulars. Configure the receipt/invoice only after review by the seller's tax adviser.</p>
    </article>

    <article id="security">
      <h2>6. Security and incident response</h2>
      <p>StudioDesk should apply security controls proportionate to the data and risk, including tenant isolation, role-based access, strong password handling, encrypted transport, protected secrets, access/audit logs, backups, patching and controlled production access. Customers must use unique credentials, restrict staff permissions and report suspected compromise promptly.</p>
      <p>Where a security incident affects customer data, the parties will cooperate to contain, investigate, preserve evidence and make notifications required by applicable law. The operator must maintain an incident-response plan, a CERT-In point of contact and procedures for statutory reporting. CERT-In's 2022 directions include six-hour reporting for specified cyber incidents and a rolling 180-day log-retention requirement for covered entities; applicability and operational implementation must be confirmed for the actual operator and infrastructure.</p>
      <p>Do not send passwords, OTPs, CVVs or full payment-card data to support. Never use production customer data in test environments unless appropriately authorised and protected.</p>
    </article>

    <article id="grievance">
      <h2>7. Grievance redressal and legal contact</h2>
      <p>For privacy requests, complaints, account concerns or policy questions, contact the designated grievance/privacy contact:</p>
      <ul>
        <li><strong>Legal entity:</strong> [LEGAL ENTITY NAME]</li>
        <li><strong>Grievance Officer / Privacy Contact:</strong> [NAME / DESIGNATION]</li>
        <li><strong>Email:</strong> [PRIVACY OR GRIEVANCE EMAIL]</li>
        <li><strong>Postal address:</strong> [REGISTERED OFFICE ADDRESS]</li>
        <li><strong>Complaint reference:</strong> Include your account/spa identifier, a description of the issue and the remedy requested. Do not include passwords or OTPs.</li>
      </ul>
      <p>We will acknowledge and handle complaints within the period required by applicable law and publish the operational response target once the contact owner and process are assigned. If a complaint concerns a spa's use of your data, contact that spa first; StudioDesk will assist the spa where it acts as processor.</p>
    </article>

    <article id="law">
      <h2>8. Indian legal framework and commencement note</h2>
      <p>These policies are designed with reference to applicable Indian law, including the Information Technology Act, 2000 and applicable rules/directions, the Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025, the Consumer Protection Act, 2019 and, where online selling applies, the Consumer Protection (E-Commerce) Rules, 2020, the CGST Act, 2017 and Rules, and other laws relevant to the operator and spa business.</p>
      <p>The DPDP Act and Rules have staggered commencement under Gazette notifications dated 13 November 2025. As at 30 November 2026, the one-year commencement tranche has begun; the main processing, notice, consent, security and data-principal-rights provisions in the eighteen-month tranche are scheduled to commence on 13 May 2027. The operator should implement these controls ahead of commencement and verify any later amendments/notifications before relying on this date.</p>
      <p class="muted">Official references: <a href="https://egazette.gov.in/WriteReadData/2025/267647.pdf" target="_blank" rel="noopener">DPDP Act commencement notification G.S.R. 843(E)</a> · <a href="https://egazette.gov.in/WriteReadData/2025/267650.pdf" target="_blank" rel="noopener">DPDP Rules, 2025 G.S.R. 846(E)</a> · <a href="https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf" target="_blank" rel="noopener">CERT-In Directions</a> · <a href="https://cbic-gst.gov.in/gst-invoice-rules.html" target="_blank" rel="noopener">CBIC GST Invoice Rules</a> · <a href="https://consumeraffairs.gov.in/public/upload/files/E%20commerce%20rules_1732703966.pdf" target="_blank" rel="noopener">Consumer Protection (E-Commerce) Rules</a>.</p>
    </article>
    <a class="back" routerLink="/login">← Back to sign in</a>
  </div>`
})
export class Legal {}
