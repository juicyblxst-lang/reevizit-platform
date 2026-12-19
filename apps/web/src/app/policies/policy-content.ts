export type PolicySection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type PolicyDocument = {
  slug: string;
  number: string;
  title: string;
  summary: string;
  updated: string;
  sections: PolicySection[];
};

export const policies: PolicyDocument[] = [
  {
    slug: "terms-of-service",
    number: "01",
    title: "Terms of Service",
    summary: "The terms that apply when you use the Reevizit website or engage our services.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Welcome to Reevizit", paragraphs: ["These Terms of Service govern your access to the Reevizit website and your engagement with our services. By using our website, submitting an inquiry, requesting a consultation, or engaging our services, you agree to the terms outlined here."] },
      { heading: "About Reevizit", paragraphs: ["Reevizit is a creative and technology studio providing services to individuals, startups, businesses, and organizations. Our services may include branding, visual identity, graphic design, website design and development, technology solutions, marketing and communications, and other creative or digital services."] },
      { heading: "Engaging our services", bullets: ["You may explore our service catalogue and submit an inquiry for services relevant to your needs.", "A consultation may be required before a project is accepted.", "Submitting an inquiry does not automatically mean that Reevizit has accepted a project.", "A project is confirmed when the required commitment fee and other applicable conditions have been satisfied.", "Project scope, deliverables, pricing, and timelines will be communicated before work begins."] },
      { heading: "Your responsibilities", paragraphs: ["When engaging Reevizit, you agree to provide accurate information and project requirements; supply necessary content, materials, and references; respond to requests for feedback and approvals within reasonable timeframes; ensure that materials you provide are legally authorized for use; make payments according to the agreed schedule; and communicate changes or concerns promptly. Delays caused by missing information, feedback, or approvals may affect project timelines."] },
      { heading: "Scope of services", paragraphs: ["Your services and deliverables are determined by the selected service or package and the project agreement. Requests outside the agreed scope may require additional fees and revised timelines. Reevizit will communicate proposed changes before proceeding."] },
      { heading: "Service availability", paragraphs: ["All services are subject to availability, project suitability, and acceptance by Reevizit. We may decline inquiries or engagements that fall outside our capabilities, capacity, or service requirements."] },
      { heading: "Third-party services", paragraphs: ["Projects may involve third-party platforms, software, hosting providers, plugins, fonts, stock assets, or other external services. Their availability, pricing, licensing, and terms are controlled by their respective providers. Applicable third-party costs will be communicated to you."] },
      { heading: "Limitation of responsibility", paragraphs: ["Reevizit will exercise reasonable professional care in delivering agreed services. We cannot guarantee specific commercial outcomes, sales, revenue, audience growth, search rankings, or business performance resulting from creative or technology services. Nothing in these terms excludes rights or remedies that cannot legally be excluded."] },
      { heading: "Changes and contact", paragraphs: ["We may update these terms from time to time. Updated versions will be published on this website with a revised date. For questions, contact Reevizit through the official communication channels listed on our website."] }
    ]
  },
  {
    slug: "payment-refund-policy",
    number: "02",
    title: "Payment & Refund Policy",
    summary: "What to expect when securing a consultation and paying for a Reevizit project.",
    updated: "December 19, 2026",
    sections: [
      { heading: "General", paragraphs: ["All Reevizit services are subject to the applicable pricing, payment requirements, and commercial terms communicated before engagement. Catalogue prices are starting prices unless explicitly stated otherwise."] },
      { heading: "Consultation commitment fee", paragraphs: ["A consultation commitment fee equal to 10% of the applicable service total is required to secure a consultation and initiate the engagement process."], bullets: ["The fee is calculated using the applicable service total.", "Payment confirms your commitment to the consultation process.", "The commitment fee is non-refundable under Reevizit's stated policy, subject to applicable law.", "Payment does not automatically guarantee project acceptance or commencement.", "Where a project proceeds, the treatment of the commitment fee will be reflected in the applicable project payment arrangement."] },
      { heading: "Project payments", paragraphs: ["Unless otherwise agreed in writing, Reevizit uses a 50/50 project payment structure."], bullets: ["50% upfront: payable before project commencement.", "50% balance: payable according to the agreed project payment terms, ordinarily before final delivery or handover.", "Projects requiring specific milestones or alternative payment arrangements will have those conditions communicated separately."] },
      { heading: "Payment confirmation", paragraphs: ["A payment is considered received when it has been successfully confirmed by the applicable payment provider or verified through Reevizit's designated payment channel. Please retain your payment confirmations and receipts."] },
      { heading: "Processing fees", paragraphs: ["Reevizit absorbs its applicable payment processing fees. Separately disclosed charges imposed by your bank, card issuer, currency conversion provider, or another third party remain your responsibility."] },
      { heading: "Refunds", paragraphs: ["The consultation commitment fee is non-refundable under the stated policy. Payments made toward projects are subject to the agreed project terms, the work already performed, and applicable consumer protection law. Reevizit does not offer discretionary refunds simply because a client changes their mind, changes business direction, or no longer wishes to proceed. This policy does not remove refund rights or other remedies available under applicable law, including where Reevizit fails to fulfil its obligations."] },
      { heading: "Failed, duplicate, or unrecognized payments", paragraphs: ["If you experience a failed transaction, duplicate debit, or payment discrepancy, contact Reevizit with your transaction reference and supporting payment information. Verified payment issues will be investigated and handled appropriately."] },
      { heading: "Outstanding payments", paragraphs: ["Reevizit may pause work, withhold final deliverables, or suspend further project activity where agreed payments remain outstanding, subject to applicable law and your project agreement."] },
      { heading: "Payment questions", paragraphs: ["For payment-related inquiries, contact Reevizit through its official communication channels."] }
    ]
  },
  {
    slug: "project-delivery-policy",
    number: "03",
    title: "Project Delivery Policy",
    summary: "How projects are started, managed, reviewed, and handed over.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Project commencement", paragraphs: ["A project officially commences once its scope has been agreed, required project information and materials have been provided, the applicable upfront payment has been confirmed, and any other agreed commencement requirements have been satisfied."] },
      { heading: "Scope and deliverables", paragraphs: ["Each project is delivered according to its agreed scope. Project documentation will identify the relevant services, deliverables, and applicable limitations. Deliverables not included in the agreed scope may be treated as additional work and priced separately."] },
      { heading: "Timelines", paragraphs: ["Estimated project timelines will be communicated before commencement. Actual delivery may depend on project complexity, availability of required information and materials, client feedback and approvals, third-party services or dependencies, and changes requested during the project. Reevizit will communicate significant delays and relevant updates."] },
      { heading: "Feedback and approvals", paragraphs: ["Clients are expected to review submitted work and provide clear, consolidated feedback within reasonable timeframes. Delays in feedback or approval may affect the delivery schedule. Approval of a project stage may allow Reevizit to proceed to the next stage. Previously approved stages may not be reopened without an agreed revision or additional-scope arrangement."] },
      { heading: "Revisions", paragraphs: ["The number and nature of revisions included in a project will be communicated in the applicable service description or project agreement. A revision means an adjustment within the original agreed direction and scope. A new creative direction, substantially different requirement, additional deliverable, or previously excluded task may attract additional fees."] },
      { heading: "Final delivery", paragraphs: ["Final deliverables will be provided through the agreed delivery method. Where applicable, editable files, source files, technical documentation, access credentials, and other handover materials will be identified in the project agreement. Final handover may be subject to settlement of outstanding payments."] },
      { heading: "Third-party dependencies", paragraphs: ["Where delivery depends on external platforms, hosting providers, software, or other third parties, Reevizit cannot guarantee uninterrupted availability or performance of those services."] },
      { heading: "Project completion", paragraphs: ["A project is considered completed when the agreed deliverables have been supplied and applicable handover requirements have been fulfilled. Post-delivery support, maintenance, or additional work must be covered by a separate agreement unless already included in the original scope."] }
    ]
  },
  {
    slug: "cancellation-termination-policy",
    number: "04",
    title: "Cancellation & Termination Policy",
    summary: "What happens if a client or Reevizit needs to discontinue an engagement.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Client-initiated cancellation", paragraphs: ["If you decide to discontinue a project after engagement, notify Reevizit through an official communication channel. Reevizit will assess the project status, payments received, work completed, outstanding obligations, and applicable contractual terms."] },
      { heading: "Consultation commitment fee", paragraphs: ["The consultation commitment fee is non-refundable under Reevizit's stated policy, subject to applicable law."] },
      { heading: "Projects already in progress", paragraphs: ["Where a client requests cancellation after work has commenced, work may be paused while the request is reviewed; completed work and work already performed will be considered; outstanding payments and contractual obligations will be assessed; and any applicable refund or payment adjustment will be determined in accordance with the project agreement and applicable law."] },
      { heading: "Reevizit-initiated termination", paragraphs: ["Reevizit may discontinue an engagement where a client materially breaches the project agreement, required payments remain outstanding, a client engages in abusive, fraudulent, or unlawful conduct, the project cannot reasonably be delivered under the agreed conditions, or other legitimate circumstances make continued engagement impracticable. Where possible, Reevizit will communicate the reason and consequences."] },
      { heading: "Outstanding deliverables and payments", paragraphs: ["Upon termination, the parties will settle applicable outstanding obligations. Access to unfinished or unpaid deliverables will be governed by the project agreement and applicable intellectual property rights."] },
      { heading: "Rights under applicable law", paragraphs: ["Nothing in this policy is intended to remove cancellation, refund, or other rights that a client may have under applicable law."] }
    ]
  },
  {
    slug: "privacy-policy",
    number: "05",
    title: "Privacy Policy",
    summary: "How Reevizit collects, uses, stores, and protects your personal information.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Introduction", paragraphs: ["Reevizit respects your privacy and is committed to protecting the personal information you share when using our website or engaging our services. This policy explains what information we collect, why we collect it, how it is used, and the choices available to you."] },
      { heading: "Information we collect", paragraphs: ["Depending on how you interact with Reevizit, we may collect:"], bullets: ["Your name and contact information, including email address and telephone number.", "Business or organization information.", "Project requirements, preferences, and submitted materials.", "Payment references and transaction records.", "Website usage and technical information.", "Communications between you and Reevizit.", "We do not intentionally collect payment card security details that should be handled by the payment provider."] },
      { heading: "How we use your information", bullets: ["Respond to inquiries and arrange consultations.", "Prepare proposals and project documentation.", "Deliver requested services and provide customer support.", "Process and verify payments.", "Communicate project updates.", "Maintain transaction and business records.", "Improve our website and services.", "Meet applicable legal obligations."] },
      { heading: "Lawful processing", paragraphs: ["We process personal information on an appropriate lawful basis, including where necessary for contractual performance, compliance with legal obligations, legitimate interests, or consent where required."] },
      { heading: "Sharing your information", paragraphs: ["We may share relevant information with service providers who help us operate our website, process payments, communicate with clients, or deliver services. We may also disclose information where required by law or necessary to establish, exercise, or defend legal claims. We do not sell your personal information."] },
      { heading: "Data security", paragraphs: ["We take reasonable technical and organizational measures to protect personal information against unauthorized access, disclosure, alteration, loss, or misuse. However, no internet transmission or electronic storage method can be guaranteed completely secure."] },
      { heading: "Data retention", paragraphs: ["We retain personal information only for as long as reasonably necessary for the purposes for which it was collected, including contractual, operational, accounting, and legal requirements. Retention periods may vary depending on the nature of the information and applicable obligations."] },
      { heading: "Your privacy rights", paragraphs: ["Subject to applicable law, you may have the right to request access to your personal information; request correction of inaccurate information; request deletion where legally applicable; object to or restrict certain processing; withdraw consent where processing relies on consent; request information about how your data is used; and lodge a complaint with the relevant data protection authority."] },
      { heading: "External websites and contact", paragraphs: ["Our website may contain links to external websites and platforms. Their privacy practices are governed by their own policies. For privacy-related requests or concerns, contact Reevizit through the official contact details published on our website."] }
    ]
  },
  {
    slug: "intellectual-property-policy",
    number: "06",
    title: "Intellectual Property Policy",
    summary: "How ownership and usage rights work for project materials and completed deliverables.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Introduction", paragraphs: ["Reevizit creates original creative, visual, digital, and technological work for clients. This policy explains how ownership and usage rights are handled throughout an engagement."] },
      { heading: "Client-provided materials", paragraphs: ["You retain ownership of materials you provide to Reevizit, including logos, photographs, brand assets, written content, and other intellectual property. By providing these materials, you confirm that you have the necessary rights or authorization for Reevizit to use them for the agreed project."] },
      { heading: "Ownership of completed deliverables", bullets: ["Unless otherwise agreed in writing, Reevizit retains ownership of its original work and intellectual property until the client has completed all required payments.", "Upon full payment, ownership of the specifically agreed transferable deliverables will be assigned or transferred to the client as stated in the project agreement.", "Rights that cannot legally be transferred, or that belong to third-party providers, remain subject to their applicable terms and licenses.", "The specific deliverables covered by an ownership transfer will be identified in the project agreement."] },
      { heading: "Unused concepts and preliminary work", paragraphs: ["Concepts, drafts, proposals, sketches, unused designs, alternative directions, and preliminary materials that are not included in the final approved deliverables remain the property of their respective creators unless otherwise agreed. Payment for a project does not automatically grant ownership of every concept or alternative developed during the engagement."] },
      { heading: "Third-party assets", paragraphs: ["Some deliverables may incorporate third-party materials, including fonts and typefaces, stock photography and illustrations, software, plugins and templates, licensed graphics and media, and open-source software components. These materials remain subject to their respective licensing conditions. You may need to obtain a separate license or subscription to continue using them."] },
      { heading: "Portfolio and promotion", paragraphs: ["Reevizit may wish to display completed projects as examples of its work. We will seek your permission before publicly disclosing confidential project materials or identifying information that has not already been made public. You may communicate portfolio or confidentiality restrictions before project commencement."] },
      { heading: "Client usage and concerns", paragraphs: ["After the relevant rights have been transferred or licensed, you may use the agreed deliverables for the purposes covered by your project agreement. Any restrictions, exclusions, or additional licensing requirements will be communicated separately. If you believe that material used in a Reevizit project infringes your intellectual property rights, contact us with relevant information so the concern can be reviewed."] }
    ]
  },
  {
    slug: "cookies-policy",
    number: "07",
    title: "Cookies Policy",
    summary: "How cookies and similar technologies may be used when you visit our website.",
    updated: "December 19, 2026",
    sections: [
      { heading: "Introduction", paragraphs: ["This Cookies Policy explains how Reevizit may use cookies and similar technologies when you visit our website."] },
      { heading: "What are cookies?", paragraphs: ["Cookies are small text files stored on your device when you visit a website. They help websites remember certain information about your visit and improve how the website functions."] },
      { heading: "How we may use cookies", bullets: ["Essential functionality: supporting website operation, navigation, and security.", "Preferences: remembering certain website settings or preferences.", "Analytics: understanding how visitors interact with our website.", "Performance: identifying technical issues and improving website performance.", "Marketing: supporting relevant marketing or advertising activities, where enabled."] },
      { heading: "Third-party cookies", paragraphs: ["Some website features may rely on third-party services that place their own cookies or similar technologies. These providers operate under their respective privacy and cookie policies."] },
      { heading: "Managing cookies", paragraphs: ["You can manage or disable cookies through your browser settings. Where applicable, Reevizit will provide cookie preference controls for non-essential cookies. Disabling certain cookies may affect some website functionality."] },
      { heading: "Changes and contact", paragraphs: ["We may update this policy when our website features, technologies, or legal requirements change. For questions about cookies or website privacy, contact Reevizit through our official communication channels."] }
    ]
  }
];

export const policyBySlug = Object.fromEntries(policies.map((policy) => [policy.slug, policy])) as Record<string, PolicyDocument>;
