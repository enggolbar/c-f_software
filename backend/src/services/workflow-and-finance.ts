import { round2 } from '../../../src/server/services/erp-logic.ts';

// Bangladesh NBR / ASYCUDA World aligned 10-Step Import Job Workflow
export const IMPORT_WORKFLOW_STEPS = [
  { step: 1, code: 'IMP_01', label: 'Job Opening & Client Authorization', labelBn: 'জব ওপেনিং ও ক্লায়েন্ট অনুমোদন' },
  { step: 2, code: 'IMP_02', label: 'LC, Invoice, Packing List, B/L Collection', labelBn: 'এলসি, ইনভয়েস, প্যাকিং লিস্ট ও বি/এল সংগ্রহ' },
  { step: 3, code: 'IMP_03', label: 'IGM & Manifest Reference', labelBn: 'আইজিএম ও ম্যানিফেস্ট রেফারেন্স' },
  { step: 4, code: 'IMP_04', label: 'Bill of Entry Preparation', labelBn: 'বিল অব এন্ট্রি প্রস্তুতকরণ' },
  { step: 5, code: 'IMP_05', label: 'Customs Assessment & Duty', labelBn: 'কাস্টমস অ্যাসেসমেন্ট ও শুল্ক' },
  { step: 6, code: 'IMP_06', label: 'Examination & Customs Release', labelBn: 'পরীক্ষণ ও কাস্টমস রিলিজ' },
  { step: 7, code: 'IMP_07', label: 'Port Charges & Delivery Order', labelBn: 'বন্দর চার্জ ও ডেলিভারি অর্ডার' },
  { step: 8, code: 'IMP_08', label: 'Container Delivery', labelBn: 'কন্টেইনার ডেলিভারি' },
  { step: 9, code: 'IMP_09', label: 'Client Billing & Payment', labelBn: 'ক্লায়েন্ট বিলিং ও পেমেন্ট' },
  { step: 10, code: 'IMP_10', label: 'Job Closing & Profit/Loss', labelBn: 'জব ক্লোজিং ও লাভ-ক্ষতি' },
] as const;

// Bangladesh NBR / ASYCUDA World aligned 9-Step Export Job Workflow
export const EXPORT_WORKFLOW_STEPS = [
  { step: 1, code: 'EXP_01', label: 'Export Job Opening', labelBn: 'রপ্তানি জব ওপেনিং' },
  { step: 2, code: 'EXP_02', label: 'Export Authorization & LC/Contract', labelBn: 'রপ্তানি অনুমোদন ও এলসি/চুক্তি' },
  { step: 3, code: 'EXP_03', label: 'Invoice & Packing List', labelBn: 'ইনভয়েস ও প্যাকিং লিস্ট' },
  { step: 4, code: 'EXP_04', label: 'Shipping Bill / Export Declaration', labelBn: 'শিপিং বিল / বিল অব এক্সপোর্ট' },
  { step: 5, code: 'EXP_05', label: 'Customs Examination & Approval', labelBn: 'কাস্টমস পরীক্ষণ ও অনুমোদন' },
  { step: 6, code: 'EXP_06', label: 'Stuffing & Shipment', labelBn: 'স্টাফিং ও শিপমেন্ট' },
  { step: 7, code: 'EXP_07', label: 'Export Document Completion', labelBn: 'রপ্তানি ডকুমেন্ট সম্পন্ন' },
  { step: 8, code: 'EXP_08', label: 'Client Billing & Payment', labelBn: 'ক্লায়েন্ট বিলিং ও পেমেন্ট' },
  { step: 9, code: 'EXP_09', label: 'Job Closing & Profit/Loss', labelBn: 'জব ক্লোজিং ও লাভ-ক্ষতি' },
] as const;

export function getWorkflowSteps(jobType: 'Import' | 'Export') {
  return jobType === 'Export' ? EXPORT_WORKFLOW_STEPS : IMPORT_WORKFLOW_STEPS;
}

export interface JournalLineInput {
  accountCode: string;
  accountName: string;
  debitBdt: number;
  creditBdt: number;
  lineMemo?: string;
}

export interface DoubleEntryValidation {
  balanced: boolean;
  totalDebitBdt: number;
  totalCreditBdt: number;
  differenceBdt: number;
  error?: string;
}

/**
 * Enforces Financial Rules 1 & 2 (Section 15):
 * Every posted voucher MUST have at least 2 lines, positive totals,
 * and Total Debit MUST strictly equal Total Credit (0.00 variance).
 */
export function validateDoubleEntryVoucher(lines: JournalLineInput[]): DoubleEntryValidation {
  if (!Array.isArray(lines) || lines.length < 2) {
    return {
      balanced: false,
      totalDebitBdt: 0,
      totalCreditBdt: 0,
      differenceBdt: 0,
      error: 'A double-entry voucher requires at least two ledger lines.',
    };
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of lines) {
    const dr = round2(Number(line.debitBdt) || 0);
    const cr = round2(Number(line.creditBdt) || 0);
    if (dr < 0 || cr < 0) {
      return {
        balanced: false,
        totalDebitBdt: 0,
        totalCreditBdt: 0,
        differenceBdt: 0,
        error: 'Debit and Credit amounts cannot be negative.',
      };
    }
    if (dr > 0 && cr > 0) {
      return {
        balanced: false,
        totalDebitBdt: 0,
        totalCreditBdt: 0,
        differenceBdt: 0,
        error: `Line "${line.accountName}" cannot have both Debit and Credit simultaneously.`,
      };
    }
    totalDebit = round2(totalDebit + dr);
    totalCredit = round2(totalCredit + cr);
  }

  if (totalDebit <= 0 || totalCredit <= 0) {
    return {
      balanced: false,
      totalDebitBdt: totalDebit,
      totalCreditBdt: totalCredit,
      differenceBdt: round2(totalDebit - totalCredit),
      error: 'Voucher total amount must be greater than zero.',
    };
  }

  const differenceBdt = round2(totalDebit - totalCredit);
  if (differenceBdt !== 0) {
    return {
      balanced: false,
      totalDebitBdt: totalDebit,
      totalCreditBdt: totalCredit,
      differenceBdt,
      error: `Voucher is unbalanced: Total Debit (${totalDebit.toFixed(2)}) ≠ Total Credit (${totalCredit.toFixed(2)}).`,
    };
  }

  return {
    balanced: true,
    totalDebitBdt: totalDebit,
    totalCreditBdt: totalCredit,
    differenceBdt: 0,
  };
}

export function calculateCustomsTotalDuty(input: {
  customsDutyBdt: number;
  regulatoryDutyBdt: number;
  supplementaryDutyBdt: number;
  vatBdt: number;
  advanceTaxBdt: number;
  aitBdt: number;
}): number {
  return round2(
    (Number(input.customsDutyBdt) || 0) +
      (Number(input.regulatoryDutyBdt) || 0) +
      (Number(input.supplementaryDutyBdt) || 0) +
      (Number(input.vatBdt) || 0) +
      (Number(input.advanceTaxBdt) || 0) +
      (Number(input.aitBdt) || 0)
  );
}
