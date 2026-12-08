export type RiskLevel = "high" | "medium" | "low";

export type ClauseStatus = "unreviewed" | "redlined" | "accepted";

export interface ContractClause {
  id: string;
  number: string;
  title: string;
  originalText: string;
  proposedText: string;
  baseRisk: RiskLevel;
  currentRisk: RiskLevel;
  /** 0 (worst) to 100 (completely fair) */
  baseScore: number;
  currentScore: number;
  trapSummary: string;
  changeSummary?: string;
  status: ClauseStatus;
}

export interface ContractDocument {
  id: string;
  title: string;
  category: string;
  parties: string;
  jurisdiction: string;
  counterpartyRole: string;
  yourRole: string;
  clauses: ContractClause[];
}

export const SAMPLE_CONTRACTS: ContractDocument[] = [
  {
    id: "freelance-dev",
    title: "Independent Software Contractor Agreement",
    category: "Freelance / Consulting",
    parties: "Northstar Labs Inc. (Client) & Independent Contractor (You)",
    jurisdiction: "Delaware, USA",
    counterpartyRole: "Client",
    yourRole: "Independent Contractor",
    clauses: [
      {
        id: "ip-assignment",
        number: "1.1",
        title: "Intellectual Property & Prior Inventions",
        originalText:
          "Contractor hereby irrevocably assigns to Client all right, title, and interest worldwide in and to any and all code, ideas, tools, libraries, designs, and inventions conceived, developed, or reduced to practice by Contractor during the term of this Agreement, whether or not created using Client resources or during working hours, including all pre-existing frameworks incorporated into deliverables. Contractor waives all moral rights and may not display any portion of the work in a public or private portfolio.",
        proposedText:
          "Contractor hereby irrevocably assigns to Client all right, title, and interest worldwide in and to any and all code, ideas, tools, libraries, designs, and inventions conceived, developed, or reduced to practice by Contractor during the term of this Agreement, whether or not created using Client resources or during working hours, including all pre-existing frameworks incorporated into deliverables. Contractor waives all moral rights and may not display any portion of the work in a public or private portfolio.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 18,
        currentScore: 18,
        trapSummary: "Claims your side projects, pre-existing toolkit, and bans portfolio display.",
        status: "unreviewed",
      },
      {
        id: "liability-cap",
        number: "2.4",
        title: "Limitation of Liability & Indemnification",
        originalText:
          "Contractor shall indemnify, defend, and hold harmless Client from any and all claims, damages, lost profits, indirect or consequential losses, and legal fees arising out of or related to the Services, with no maximum monetary limit on Contractor's aggregate liability. Client's total liability to Contractor under this Agreement shall not exceed $500.",
        proposedText:
          "Contractor shall indemnify, defend, and hold harmless Client from any and all claims, damages, lost profits, indirect or consequential losses, and legal fees arising out of or related to the Services, with no maximum monetary limit on Contractor's aggregate liability. Client's total liability to Contractor under this Agreement shall not exceed $500.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 12,
        currentScore: 12,
        trapSummary: "Unlimited personal liability for you while Client caps itself at $500.",
        status: "unreviewed",
      },
      {
        id: "payment-terms",
        number: "3.2",
        title: "Invoicing & Payment Terms",
        originalText:
          "Client shall pay undisputed invoices within ninety (90) days after Client receives final payment from its end customer (pay-when-paid). Client may withhold payment indefinitely if Client determines in its sole subjective discretion that any deliverable requires revision, with no late payment interest.",
        proposedText:
          "Client shall pay undisputed invoices within ninety (90) days after Client receives final payment from its end customer (pay-when-paid). Client may withhold payment indefinitely if Client determines in its sole subjective discretion that any deliverable requires revision, with no late payment interest.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 22,
        currentScore: 22,
        trapSummary: "Net-90 pay-when-paid with subjective withholding and zero late fee.",
        status: "unreviewed",
      },
      {
        id: "non-compete",
        number: "4.1",
        title: "Non-Competition & Exclusivity",
        originalText:
          "During the term of this Agreement and for twenty-four (24) months thereafter, Contractor shall not directly or indirectly provide software engineering, consulting, or product services to any business worldwide that operates in technology, artificial intelligence, financial software, or enterprise SaaS.",
        proposedText:
          "During the term of this Agreement and for twenty-four (24) months thereafter, Contractor shall not directly or indirectly provide software engineering, consulting, or product services to any business worldwide that operates in technology, artificial intelligence, financial software, or enterprise SaaS.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 15,
        currentScore: 15,
        trapSummary: "24-month worldwide ban across almost the entire software industry.",
        status: "unreviewed",
      },
      {
        id: "termination",
        number: "5.3",
        title: "Termination for Convenience",
        originalText:
          "Client may terminate this Agreement immediately at any time without cause upon written notice, with no obligation to pay for partially completed milestones or reserved schedule capacity. Contractor may not terminate this Agreement prior to completion of all milestones.",
        proposedText:
          "Client may terminate this Agreement immediately at any time without cause upon written notice, with no obligation to pay for partially completed milestones or reserved schedule capacity. Contractor may not terminate this Agreement prior to completion of all milestones.",
        baseRisk: "medium",
        currentRisk: "medium",
        baseScore: 38,
        currentScore: 38,
        trapSummary: "Instant zero-pay cancellation by Client; Contractor locked in.",
        status: "unreviewed",
      },
      {
        id: "confidentiality",
        number: "6.1",
        title: "Confidentiality",
        originalText:
          "Contractor agrees to maintain Client's proprietary business information in strict confidence during the term of this Agreement and for three (3) years following termination, excluding information that is publicly available or independently developed without reference to Client's Confidential Information.",
        proposedText:
          "Contractor agrees to maintain Client's proprietary business information in strict confidence during the term of this Agreement and for three (3) years following termination, excluding information that is publicly available or independently developed without reference to Client's Confidential Information.",
        baseRisk: "low",
        currentRisk: "low",
        baseScore: 88,
        currentScore: 88,
        trapSummary: "Standard 3-year confidentiality with reasonable carve-outs.",
        status: "unreviewed",
      },
    ],
  },
  {
    id: "apartment-lease",
    title: "Residential Apartment Lease Agreement",
    category: "Housing / Real Estate",
    parties: "Meridian Properties LLC (Landlord) & Resident (You)",
    jurisdiction: "California, USA",
    counterpartyRole: "Landlord",
    yourRole: "Tenant",
    clauses: [
      {
        id: "auto-renewal",
        number: "2.1",
        title: "Term, Automatic Renewal & Rent Escalation",
        originalText:
          "Upon expiration of the initial 12-month term, this Lease shall automatically renew for a successive 12-month fixed term unless Tenant delivers written notice via certified mail at least ninety (90) days prior to expiration. Landlord may increase monthly rent by up to 15% upon each renewal without prior tenant consent.",
        proposedText:
          "Upon expiration of the initial 12-month term, this Lease shall automatically renew for a successive 12-month fixed term unless Tenant delivers written notice via certified mail at least ninety (90) days prior to expiration. Landlord may increase monthly rent by up to 15% upon each renewal without prior tenant consent.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 20,
        currentScore: 20,
        trapSummary: "Locks you into another full year with 90-day certified mail trap and 15% hike.",
        status: "unreviewed",
      },
      {
        id: "security-deposit",
        number: "3.3",
        title: "Security Deposit & Move-Out Fees",
        originalText:
          "Tenant shall pay a security deposit equal to two (2) months' rent. Upon move-out, Landlord will automatically deduct a mandatory $650 professional cleaning and repainting fee regardless of unit condition, and shall return any remaining balance within sixty (60) days.",
        proposedText:
          "Tenant shall pay a security deposit equal to two (2) months' rent. Upon move-out, Landlord will automatically deduct a mandatory $650 professional cleaning and repainting fee regardless of unit condition, and shall return any remaining balance within sixty (60) days.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 24,
        currentScore: 24,
        trapSummary: "Automatic $650 deduction even if spotless, plus 60-day refund delay.",
        status: "unreviewed",
      },
      {
        id: "landlord-entry",
        number: "4.2",
        title: "Right of Entry & Inspection",
        originalText:
          "Landlord and its agents may enter the Premises at any time, day or night, with or without prior notice to Tenant, to conduct routine inspections, photography for marketing, or showings to prospective renters.",
        proposedText:
          "Landlord and its agents may enter the Premises at any time, day or night, with or without prior notice to Tenant, to conduct routine inspections, photography for marketing, or showings to prospective renters.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 15,
        currentScore: 15,
        trapSummary: "Allows unannounced entry at any hour for non-emergencies.",
        status: "unreviewed",
      },
      {
        id: "repairs",
        number: "5.1",
        title: "Maintenance & Appliance Repairs",
        originalText:
          "Tenant accepts the Premises strictly as-is and shall be financially responsible for the first $400 of every plumbing, HVAC, electrical, or major appliance repair, regardless of whether the failure resulted from normal wear and tear or pre-existing age.",
        proposedText:
          "Tenant accepts the Premises strictly as-is and shall be financially responsible for the first $400 of every plumbing, HVAC, electrical, or major appliance repair, regardless of whether the failure resulted from normal wear and tear or pre-existing age.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 25,
        currentScore: 25,
        trapSummary: "Shifts landlord structural and appliance wear-and-tear costs onto you.",
        status: "unreviewed",
      },
      {
        id: "guests-sublease",
        number: "6.4",
        title: "Guests, Remote Work & Subleasing",
        originalText:
          "No overnight guest may stay in the Premises for more than two (2) consecutive nights in any calendar month without Landlord's prior written approval and a $75 per night guest surcharge. Subleasing or early lease transfer is strictly prohibited under all circumstances.",
        proposedText:
          "No overnight guest may stay in the Premises for more than two (2) consecutive nights in any calendar month without Landlord's prior written approval and a $75 per night guest surcharge. Subleasing or early lease transfer is strictly prohibited under all circumstances.",
        baseRisk: "medium",
        currentRisk: "medium",
        baseScore: 40,
        currentScore: 40,
        trapSummary: "Strict 2-night guest cap with $75/night penalty and total sublease ban.",
        status: "unreviewed",
      },
      {
        id: "utilities",
        number: "7.1",
        title: "Utilities & Renter's Insurance",
        originalText:
          "Tenant shall maintain renter's liability insurance with minimum coverage of $100,000 and pay directly for electricity and internet service. Water, trash collection, and common-area maintenance are paid by Landlord.",
        proposedText:
          "Tenant shall maintain renter's liability insurance with minimum coverage of $100,000 and pay directly for electricity and internet service. Water, trash collection, and common-area maintenance are paid by Landlord.",
        baseRisk: "low",
        currentRisk: "low",
        baseScore: 90,
        currentScore: 90,
        trapSummary: "Balanced utility split and standard renter's insurance requirement.",
        status: "unreviewed",
      },
    ],
  },
  {
    id: "saas-msa",
    title: "Enterprise SaaS Master Subscription Agreement",
    category: "B2B Software / Vendor",
    parties: "ApexCloud Analytics Corp. (Vendor) & Customer (You)",
    jurisdiction: "New York, USA",
    counterpartyRole: "Vendor",
    yourRole: "Customer",
    clauses: [
      {
        id: "ai-training",
        number: "2.3",
        title: "Customer Data & AI Model Training License",
        originalText:
          "Customer grants Vendor a perpetual, irrevocable, royalty-free, worldwide license to use, reproduce, and process all Customer Data, prompts, uploaded documents, and usage logs to train, fine-tune, and commercialize Vendor's machine learning models across all Vendor customers.",
        proposedText:
          "Customer grants Vendor a perpetual, irrevocable, royalty-free, worldwide license to use, reproduce, and process all Customer Data, prompts, uploaded documents, and usage logs to train, fine-tune, and commercialize Vendor's machine learning models across all Vendor customers.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 14,
        currentScore: 14,
        trapSummary: "Perpetual right to train commercial AI models on your private data.",
        status: "unreviewed",
      },
      {
        id: "saas-renewal",
        number: "4.1",
        title: "Subscription Auto-Renewal & Price Uplift",
        originalText:
          "Each annual Subscription Term automatically renews for an additional twelve (12) months unless Customer gives written notice at least sixty (60) days before renewal. Vendor may adjust pricing at renewal by any amount upon fifteen (15) days notice.",
        proposedText:
          "Each annual Subscription Term automatically renews for an additional twelve (12) months unless Customer gives written notice at least sixty (60) days before renewal. Vendor may adjust pricing at renewal by any amount upon fifteen (15) days notice.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 22,
        currentScore: 22,
        trapSummary: "Uncapped price hikes announced only 15 days before a 60-day opt-out deadline.",
        status: "unreviewed",
      },
      {
        id: "saas-liability",
        number: "7.2",
        title: "Vendor Liability Cap & Data Breach Exclusion",
        originalText:
          "Vendor's aggregate cumulative liability for any claim under this Agreement, including security incidents or unauthorized disclosure of Customer Data, shall not exceed the fees paid by Customer in the one (1) month preceding the claim.",
        proposedText:
          "Vendor's aggregate cumulative liability for any claim under this Agreement, including security incidents or unauthorized disclosure of Customer Data, shall not exceed the fees paid by Customer in the one (1) month preceding the claim.",
        baseRisk: "high",
        currentRisk: "high",
        baseScore: 18,
        currentScore: 18,
        trapSummary: "Caps data-breach liability at just 1 month of subscription fees.",
        status: "unreviewed",
      },
      {
        id: "sla-credits",
        number: "5.4",
        title: "Service Availability & Remedies",
        originalText:
          "Vendor uses commercially reasonable efforts to keep the Service available, with no guaranteed uptime SLA. Scheduled or unscheduled downtime does not entitle Customer to service credits or termination rights.",
        proposedText:
          "Vendor uses commercially reasonable efforts to keep the Service available, with no guaranteed uptime SLA. Scheduled or unscheduled downtime does not entitle Customer to service credits or termination rights.",
        baseRisk: "medium",
        currentRisk: "medium",
        baseScore: 36,
        currentScore: 36,
        trapSummary: "Zero uptime commitment and no exit ramp during chronic outages.",
        status: "unreviewed",
      },
      {
        id: "publicity",
        number: "8.1",
        title: "Publicity & Logo Rights",
        originalText:
          "Vendor may use Customer's name, trademarks, and logo on Vendor's website, press releases, investor decks, and paid advertising without Customer's prior review or approval.",
        proposedText:
          "Vendor may use Customer's name, trademarks, and logo on Vendor's website, press releases, investor decks, and paid advertising without Customer's prior review or approval.",
        baseRisk: "medium",
        currentRisk: "medium",
        baseScore: 48,
        currentScore: 48,
        trapSummary: "Unrestricted right to use your brand in paid ads without approval.",
        status: "unreviewed",
      },
      {
        id: "data-export",
        number: "9.2",
        title: "Post-Termination Data Retrieval",
        originalText:
          "For thirty (30) days following expiration or termination, Vendor will make Customer Data available for self-service export in standard JSON and CSV formats at no additional charge, after which Vendor will securely delete all production copies.",
        proposedText:
          "For thirty (30) days following expiration or termination, Vendor will make Customer Data available for self-service export in standard JSON and CSV formats at no additional charge, after which Vendor will securely delete all production copies.",
        baseRisk: "low",
        currentRisk: "low",
        baseScore: 92,
        currentScore: 92,
        trapSummary: "Clean 30-day open-format data export and deletion commitment.",
        status: "unreviewed",
      },
    ],
  },
];

export function computeFairnessScore(clauses: ContractClause[]): number {
  if (clauses.length === 0) return 100;
  const sum = clauses.reduce((acc, c) => acc + c.currentScore, 0);
  return Math.round(sum / clauses.length);
}

export function computeBaseScore(clauses: ContractClause[]): number {
  if (clauses.length === 0) return 100;
  const sum = clauses.reduce((acc, c) => acc + c.baseScore, 0);
  return Math.round(sum / clauses.length);
}

export function riskFromScore(score: number): RiskLevel {
  if (score < 42) return "high";
  if (score < 72) return "medium";
  return "low";
}

/**
 * Splits raw pasted contract text into structured clauses cleanly on the client
 * before optional AI risk scanning.
 */
export function parseRawContract(rawText: string, customTitle?: string): ContractDocument {
  const cleaned = rawText.trim().replace(/\r\n/g, "\n");
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 25);

  const clauses: ContractClause[] = (blocks.length > 0 ? blocks : [cleaned])
    .slice(0, 12)
    .map((block, index) => {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      const firstLine = lines[0] ?? `Clause ${index + 1}`;
      const numMatch = firstLine.match(/^(\d+(?:\.\d+)?)\s*[\.\):-]?\s*(.*)$/);

      let number = `${index + 1}.0`;
      let title = `Clause ${index + 1}`;
      let body = block;

      if (lines.length > 1 && firstLine.length < 90) {
        number = numMatch ? numMatch[1] : `${index + 1}.0`;
        title = (numMatch ? numMatch[2] : firstLine) || `Clause ${index + 1}`;
        body = lines.slice(1).join(" ");
      } else if (numMatch && numMatch[2]) {
        number = numMatch[1];
        const sentenceSplit = numMatch[2].split(/[:.\-—]\s+/);
        if (sentenceSplit.length > 1 && sentenceSplit[0].length < 65) {
          title = sentenceSplit[0].trim();
          body = sentenceSplit.slice(1).join(". ").trim();
        } else {
          title = numMatch[2].slice(0, 48).trim() + (numMatch[2].length > 48 ? "…" : "");
          body = numMatch[2];
        }
      }

      return {
        id: `custom-${index + 1}`,
        number,
        title,
        originalText: body,
        proposedText: body,
        baseRisk: "medium",
        currentRisk: "medium",
        baseScore: 50,
        currentScore: 50,
        trapSummary: "Click to analyze risk and generate interactive redline controls.",
        status: "unreviewed",
      };
    });

  return {
    id: `custom-${Date.now()}`,
    title: customTitle?.trim() || "Custom Uploaded Contract",
    category: "Custom Agreement",
    parties: "Counterparty & You",
    jurisdiction: "User-Provided",
    counterpartyRole: "Counterparty",
    yourRole: "You",
    clauses,
  };
}
