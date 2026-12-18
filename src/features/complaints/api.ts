import type { Tone } from '../../components/ui/Badge';

export type ComplaintStatus = 'OPEN' | 'ACKNOWLEDGED' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'REOPENED';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface ComplaintRow {
  id: string;
  ticketNumber: string;
  title: string;
  category: string;
  priority: Priority;
  status: ComplaintStatus;
  dueAt: string;
  createdAt: string;
  flatNumber: string | null;
  raisedByName: string;
  assigneeName: string | null;
  overdue: boolean;
  escalationLevel: number;
}

export interface ComplaintDetail extends ComplaintRow {
  description: string;
  location: string | null;
  flatId: string | null;
  raisedBy: string;
  assigneeUserId: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  reopenCount: number;
  resolutionNotes: string | null;
  feedbackRating: number | null;
  feedbackComment: string | null;
  comments: { id: string; body: string; isInternal: boolean; createdAt: string; authorName: string; authorUserId: string }[];
  history: { fromStatus: ComplaintStatus | null; toStatus: ComplaintStatus; note: string | null; createdAt: string; changedByName: string | null }[];
  assignments: { assignedAt: string; unassignedAt: string | null; assigneeName: string; assignedByName: string }[];
  attachments: { id: string; title: string; fileName: string; mimeType: string; sizeBytes: number }[];
  actions: Record<'acknowledge' | 'assign' | 'start' | 'resolve' | 'close' | 'reopen' | 'feedback' | 'comment' | 'internalNotes' | 'attach' | 'changePriority', boolean>;
}

export interface ComplaintStats {
  open: number;
  overdue: number;
  avgResolutionHours: number | null;
  onTimeRate: number | null;
  avgRating: number | null;
  ratings: number;
  byCategory: { category: string; count: number; open: number }[];
  byStatus: { status: ComplaintStatus; count: number }[];
  trend: { month: string; raised: number; resolved: number }[];
}

export const CATEGORIES: Record<string, string> = {
  PLUMBING: 'Plumbing', ELECTRICAL: 'Electrical', CLEANING: 'Cleaning', SECURITY: 'Security', LIFT: 'Lift',
  PARKING: 'Parking', NOISE: 'Noise', WATER: 'Water supply', GARDEN: 'Garden', COMMON_AREA: 'Common area', OTHER: 'Other',
};

export const STATUS: Record<ComplaintStatus, { label: string; tone: Tone }> = {
  OPEN: { label: 'Open', tone: 'warn' },
  ACKNOWLEDGED: { label: 'Acknowledged', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'info' },
  IN_PROGRESS: { label: 'In progress', tone: 'info' },
  RESOLVED: { label: 'Resolved', tone: 'good' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  REOPENED: { label: 'Reopened', tone: 'warn' },
};

export const PRIORITY: Record<Priority, { label: string; tone: Tone }> = {
  LOW: { label: 'Low', tone: 'neutral' },
  MEDIUM: { label: 'Medium', tone: 'neutral' },
  HIGH: { label: 'High', tone: 'warn' },
  URGENT: { label: 'Urgent', tone: 'bad' },
};

/** "in 5 hours" / "3 hours late", for the SLA clock. */
export function dueLabel(dueAt: string, now = Date.now()): string {
  const h = Math.round((new Date(dueAt).getTime() - now) / 3600_000);
  if (h >= 48) return `due in ${Math.round(h / 24)} days`;
  if (h > 0) return `due in ${h} hour${h === 1 ? '' : 's'}`;
  if (h === 0) return 'due now';
  if (-h >= 48) return `${Math.round(-h / 24)} days late`;
  return `${-h} hour${h === -1 ? '' : 's'} late`;
}
