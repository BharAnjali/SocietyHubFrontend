import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Tone } from '../../components/ui/Badge';
import { api, type Page } from '../../services/api';

export interface Bill {
  id: string;
  billNumber: string;
  flatId: string;
  flatNumber: string;
  periodStart: string;
  periodEnd: string;
  issueDate: string;
  dueDate: string;
  totalPaise: number;
  paidPaise: number;
  outstandingPaise: number;
  lateFeePaise: number;
  discountPaise: number;
  arrearsPaise: number;
  status: 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'CANCELLED';
  overdue: boolean;
}
export interface BillDetail extends Bill {
  ruleName: string;
  towerName: string;
  cancelledReason: string | null;
  items: { label: string; kind: string; amountPaise: number }[];
  payments: { id: string; receiptNumber: string; paidOn: string; method: string; amountPaise: number }[];
}
export interface Payment {
  id: string;
  flatId: string;
  flatNumber: string;
  amountPaise: number;
  method: string;
  reference: string | null;
  paidOn: string;
  status: 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'REFUNDED';
  receiptNumber: string | null;
  rejectionReason: string | null;
  hasProof: boolean;
  submittedByName: string;
  createdAt: string;
}
export interface LedgerEntry {
  id: string;
  entryType: string;
  memo: string | null;
  createdAt: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
}

export const billTone = (b: Pick<Bill, 'status' | 'overdue'>): { label: string; tone: Tone } =>
  b.status === 'PAID' ? { label: 'Paid', tone: 'good' }
  : b.status === 'CANCELLED' ? { label: 'Cancelled', tone: 'neutral' }
  : b.overdue ? { label: 'Overdue', tone: 'bad' }
  : b.status === 'PARTIALLY_PAID' ? { label: 'Part paid', tone: 'warn' }
  : { label: 'Due', tone: 'info' };

export const PAYMENT_STATUS: Record<Payment['status'], { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Awaiting verification', tone: 'warn' },
  VERIFIED: { label: 'Verified', tone: 'good' },
  REJECTED: { label: 'Not accepted', tone: 'bad' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
};
export const METHOD_LABEL: Record<string, string> = { CASH: 'Cash', BANK_TRANSFER: 'Bank transfer', UPI: 'UPI', CHEQUE: 'Cheque', GATEWAY: 'Online', OTHER: 'Other' };

export const useBills = (societyId: string, params: Record<string, unknown>, enabled = true) =>
  useQuery({
    queryKey: ['finance', societyId, 'bills', params],
    queryFn: async () => (await api.get<Page<Bill> & { totals: { billedPaise: number; paidPaise: number } }>(`/societies/${societyId}/maintenance/bills`, { params })).data,
    placeholderData: (prev) => prev,
    enabled,
  });

export const usePayments = (societyId: string, params: Record<string, unknown>, enabled = true) =>
  useQuery({
    queryKey: ['finance', societyId, 'payments', params],
    queryFn: async () => (await api.get<Page<Payment>>(`/societies/${societyId}/payments`, { params })).data,
    placeholderData: (prev) => prev,
    enabled,
  });

export const useLedger = (societyId: string, flatId: string, enabled = true) =>
  useQuery({
    queryKey: ['finance', societyId, 'ledger', flatId],
    queryFn: async () => (await api.get<{ flatNumber: string; balancePaise: number; entries: LedgerEntry[] }>(`/societies/${societyId}/maintenance/flats/${flatId}/ledger`)).data,
    enabled,
  });

export const fileUrl = (societyId: string, path: string) => `/api/v1/societies/${societyId}/${path}`;

/** Every finance view refetches after a money change. */
export function invalidateFinance(qc: QueryClient, societyId: string) {
  void qc.invalidateQueries({ queryKey: ['finance', societyId] });
}
