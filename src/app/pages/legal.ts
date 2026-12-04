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
      <h1>StudioDesk · Terms &amp; Privacy</h1>
      <p>Basic terms for using the StudioDesk business management application.</p>
      <p class="muted" style="color:#d7e7e8;margin-top:8px">India · Effective 30 November 2026</p>
    </header>
    <div class="notice"><strong>About the operator:</strong> StudioDesk is currently an early-stage project and is not represented as a registered company, LLP or other incorporated entity. These basic policies identify the service and its intended use; they do not replace legal advice or any registration, tax, consumer-protection or privacy obligations that may apply to the person operating the service.</div>
    <nav class="legal-nav" aria-label="Policies">
      <a href="#terms">Terms of Use</a><a href="#privacy">Privacy</a><a href="#use">Acceptable Use</a><a href="#contact">Contact</a>
    </nav>

    <article id="terms">
      <h2>1. Basic Terms of Use</h2>
      <p>StudioDesk provides software tools to help salons, studios, clinics and other service businesses manage appointments, customers, staff, memberships, products, point-of-sale transactions and reports. By accessing the application, you agree to use it lawfully and responsibly.</p>
      <ul>
        <li>Keep your login credentials private and give access only to people who need it for their work.</li>
        <li>You are responsible for activity performed using your account and for keeping business records you enter accurate.</li>
        <li>The business using StudioDesk is responsible for its services, staff, prices, customer communications, invoices, taxes, refunds, licences and compliance with laws applicable to its business.</li>
        <li>Do not misuse the application, access another business's data, interfere with the service or upload unlawful, harmful or malicious content.</li>
        <li>Features may be updated, unavailable or changed during maintenance. We will take reasonable steps to protect service availability but do not promise uninterrupted or error-free operation.</li>
        <li>Access may be restricted where necessary for security, unlawful use, non-payment (if applicable) or a serious breach of these terms.</li>
      </ul>
      <p>StudioDesk software and branding remain the property of their respective owner. The business retains its rights in the business information it enters. The business permits StudioDesk to host and use that information only as reasonably needed to provide, maintain and secure the application.</p>
      <p>These terms are governed by the laws of India, subject to rights and remedies that cannot legally be restricted. Nothing here excludes mandatory consumer rights or liability that cannot be excluded by law.</p>
    </article>

    <article id="privacy">
      <h2>2. Short Privacy Notice</h2>
      <p>We aim to collect only information reasonably needed to operate StudioDesk. Depending on how the application is used, this may include:</p>
      <ul>
        <li>Account details such as username, name and contact information.</li>
        <li>Business details such as business name, address and service information.</li>
        <li>Records entered by a business, such as customer contact details, appointments, memberships, sales, receipts, staff details and attendance.</li>
        <li>Basic technical and security information such as login times, device/browser details, error logs and access activity.</li>
      </ul>
      <p>We use this information to provide the application, maintain accounts, display business records and reports, provide support, protect the service, prevent misuse and meet applicable legal requirements.</p>
      <p><strong>Business/customer records:</strong> The business using StudioDesk decides what customer and staff information it collects and why. That business is responsible for informing the people concerned and obtaining any consent or other lawful permission required. StudioDesk processes those records to provide the service and should not use them for unrelated purposes.</p>
      <p><strong>Sharing:</strong> We do not sell personal information. Information may be handled by infrastructure or service providers needed to run the application, or disclosed where required by law. The operator should keep access limited and use service providers with appropriate safeguards.</p>
      <p><strong>Security:</strong> Reasonable safeguards are intended to protect information from unauthorised access, loss or misuse. No internet service can guarantee absolute security. Users should use strong passwords, protect devices and report suspected account compromise promptly.</p>
      <p><strong>Retention and deletion:</strong> Information is kept while needed to provide the service, support the business or meet legal/security requirements. A business should export records it needs before closing its account. Requests to access, correct or delete information can be made to the business that entered the information or to the StudioDesk operator for account information. Some records may need to be retained where law requires it.</p>
      <p><strong>Payment information:</strong> Do not enter card numbers, CVV, UPI PINs, passwords or OTPs into notes or customer fields. Where an external payment provider is used, its own privacy and security terms also apply.</p>
      <p><strong>Children:</strong> The service is intended for business use. Businesses should avoid entering children's personal information unless they have confirmed the legal requirements and obtained any required parent/guardian permission.</p>
      <p>We may update this notice when the application or applicable law changes. The latest version will be displayed on this page.</p>
    </article>

    <article id="use">
      <h2>3. Acceptable Use</h2>
      <p>Users must not use StudioDesk to commit fraud, evade taxes, send unlawful marketing, misuse personal data, impersonate others, infringe intellectual property, upload malware, probe security controls or access another account or business's information without permission. We may restrict access where there is a reasonable security or legal concern.</p>
    </article>

    <article id="contact">
      <h2>4. Privacy Requests and Contact</h2>
      <p>For a privacy question, correction/deletion request or complaint about StudioDesk account information, contact the person or business that provided you access to the application, or use the support/contact channel through which you received the service. Do not send passwords, OTPs, CVVs or other authentication secrets in a support request.</p>
      <p>For information entered by a business about its customers or staff, please contact that business first because it controls those business records. StudioDesk will assist the business as appropriate for records processed on its behalf.</p>
    </article>

    <p class="muted">This is a deliberately short, interim notice for an early-stage service. Indian privacy, information-technology, consumer, tax and other laws may apply even if the operator has not incorporated or registered a company. The operator should confirm the applicable requirements and update this notice as the service, data practices and legal status develop. In particular, check the commencement and requirements of the Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025 before relying on this notice.</p>
    <a class="back" routerLink="/login">← Back to sign in</a>
  </div>`

})
export class Legal {}
