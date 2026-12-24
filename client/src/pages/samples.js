/**
 * Built-in sample documents for the free lane.
 *
 * These let a first-time visitor (or a recruiter!) try the product in one
 * click without having a file handy. Each is plain text that we turn into a
 * File and push through the exact same upload pipeline as a real document.
 *
 * Content is fictional and self-contained on purpose.
 */

export const SAMPLES = [
  {
    id: "lease",
    label: "Apartment lease",
    filename: "Maple Street Lease.txt",
    icon: "home",
    questions: [
      "How much is the security deposit?",
      "Who pays for repairs?",
      "Can I sublet the apartment?",
    ],
    text: `MAPLE STREET RESIDENTIAL LEASE AGREEMENT

This Residential Lease Agreement ("Agreement") is made between Maple Street Holdings LLC ("Landlord") and the Tenant for the property at 14 Maple Street, Apartment 3B.

1. TERM
The lease runs for a fixed term of twelve (12) months, beginning on the move-in date. After the fixed term, the lease continues month to month unless either party gives thirty (30) days written notice.

2. RENT
Monthly rent is $2,400, due on the first day of each month. A late fee of $50 applies if rent is not received by the fifth day of the month. Rent may be paid by bank transfer or check.

3. SECURITY DEPOSIT
The Tenant shall pay a security deposit of $2,400, equal to one month's rent, due on signing. The deposit is returned within 21 days after move-out, less any deductions for damage beyond normal wear and tear. The deposit may not be used as the last month's rent.

4. UTILITIES
The Tenant is responsible for electricity, gas, and internet. The Landlord covers water, sewer, and trash collection.

5. MAINTENANCE AND REPAIRS
The Landlord is responsible for structural repairs, plumbing, heating, and the appliances provided with the unit. The Tenant must report problems promptly. Repairs caused by the Tenant's negligence are billed to the Tenant. Any alteration to the unit over $200 requires the Landlord's written approval before work begins.

6. SUBLETTING
The Tenant may not sublet the apartment or assign the lease without the Landlord's prior written consent. Unauthorized subletting is grounds for termination.

7. PETS
One cat or one dog under 30 pounds is permitted with a non-refundable pet fee of $300. No other animals are allowed without written consent.

8. ENTRY
The Landlord may enter the unit with 24 hours notice for inspections and repairs, except in emergencies, when no notice is required.

9. TERMINATION
Either party may end a month-to-month tenancy with 30 days written notice. Breaking the fixed-term lease early requires payment of two months rent as an early-termination fee.`,
  },
  {
    id: "saas",
    label: "SaaS terms",
    filename: "Acme Cloud Service Terms.txt",
    icon: "cloud",
    questions: [
      "What is the refund policy?",
      "What uptime does the SLA guarantee?",
      "How is my data protected?",
    ],
    text: `ACME CLOUD — SERVICE TERMS & PLAN GUIDE

Acme Cloud is a hosted analytics platform. These terms describe the plans, billing, service levels, and data handling for all customers.

PLANS
Starter is $19 per user each month and includes up to 5 projects and 10 GB of storage. Team is $49 per user each month and adds unlimited projects, 200 GB of storage, and role-based access control. Enterprise is custom-priced and adds single sign-on, audit logs, and a dedicated success manager.

BILLING
Plans are billed monthly or annually. Annual plans receive two months free. Upgrades take effect immediately and are prorated. Downgrades take effect at the start of the next billing cycle.

REFUND POLICY
New customers may request a full refund within 30 days of their first payment, no questions asked. After 30 days, payments are non-refundable, but customers may cancel at any time to stop future charges. Annual plans canceled mid-term are refunded on a prorated basis for unused full months.

SERVICE LEVEL AGREEMENT
Acme Cloud guarantees 99.9% monthly uptime for Team and Enterprise plans. If uptime falls below that in a given month, affected customers receive service credits: 10% of the monthly fee for uptime between 99.0% and 99.9%, and 25% for uptime below 99.0%. Scheduled maintenance is announced at least 48 hours in advance and does not count against uptime.

SUPPORT
Starter includes email support with a 48-hour response target. Team includes priority email and chat support with an 8-hour target. Enterprise includes 24/7 support with a 1-hour target for critical issues.

DATA PROTECTION
All data is encrypted in transit with TLS 1.2 or higher and at rest with AES-256. Backups run every 24 hours and are retained for 30 days. Acme Cloud is SOC 2 Type II certified. Customers own their data and can export it at any time in CSV or JSON. On account closure, data is deleted within 60 days.

ACCEPTABLE USE
Customers may not use the service to store unlawful content, send spam, or attempt to breach the security of the platform. Acme Cloud may suspend accounts that violate these terms after written notice.`,
  },
  {
    id: "handbook",
    label: "Employee handbook",
    filename: "Northwind Employee Handbook.txt",
    icon: "briefcase",
    questions: [
      "How much paid time off do employees get?",
      "What is the remote work policy?",
      "How does the referral bonus work?",
    ],
    text: `NORTHWIND LABS — EMPLOYEE HANDBOOK (EXCERPT)

This handbook summarizes the main policies for full-time employees at Northwind Labs. It is a guide, not a contract, and policies may be updated.

PAID TIME OFF
Full-time employees receive 20 days of paid time off (PTO) each year, accrued monthly. Up to 5 unused days may be carried over into the next year; anything beyond that is forfeited. PTO requests should be submitted at least two weeks in advance for stretches longer than three days.

SICK LEAVE
Employees receive 10 paid sick days per year, separate from PTO. Sick days do not carry over. A doctor's note is required for absences of more than three consecutive days.

HOLIDAYS
Northwind observes 11 paid company holidays, plus two floating holidays that employees may use for any day of personal or religious significance.

REMOTE WORK
Northwind is remote-friendly. Employees may work from home up to three days per week by default. Fully remote arrangements are available with manager approval and are reviewed annually. All employees are expected to be reachable during core hours of 10am to 3pm in their team's primary time zone.

PARENTAL LEAVE
Birth parents receive 16 weeks of paid parental leave. Non-birth parents and adoptive parents receive 12 weeks. Leave must be taken within the first year of the child's arrival.

REFERRAL BONUS
Employees who refer a candidate that is hired and stays for 90 days receive a referral bonus of $3,000, paid in the next pay cycle after the 90-day mark. There is no limit on the number of referrals.

PROFESSIONAL DEVELOPMENT
Each employee has an annual learning budget of $1,500 for courses, books, and conferences. Unused budget does not carry over. Conference travel is reimbursed separately from this budget.

EQUIPMENT
Northwind provides a laptop and a $500 home-office stipend for new hires. Equipment is returned when employment ends.`,
  },
];