import { supabase } from '../lib/supabase';
import type {
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from '../types';

interface SupportTicketRow {
  id: string;
  user_id: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  device_info: string;
  status: SupportTicketStatus;
  admin_reply: string;
  created_at: string;
  updated_at: string;
  profiles?:
    | { display_name: string; username: string }
    | Array<{ display_name: string; username: string }>
    | null;
}

function mapTicketRow(row: SupportTicketRow): SupportTicket {
  const author = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return {
    id: row.id,
    userId: row.user_id,
    authorName: author?.display_name,
    authorUsername: author?.username,
    category: row.category,
    subject: row.subject,
    description: row.description,
    deviceInfo: row.device_info,
    status: row.status,
    adminReply: row.admin_reply,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function detectBrowserDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Unknown device';
  const ua = navigator.userAgent;
  const platform = navigator.platform || 'Unknown OS';
  const screenSize =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
  const isStandalone =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(display-mode: standalone)').matches
      ? 'PWA Standalone'
      : 'Browser Tab';

  return `${platform} | Viewport ${screenSize} | ${isStandalone} | ${ua.slice(0, 120)}`;
}

export async function fetchMySupportTickets(userId: string): Promise<SupportTicket[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('support_tickets')
    .select(
      'id, user_id, category, subject, description, device_info, status, admin_reply, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .returns<SupportTicketRow[]>();

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapTicketRow);
}

export async function fetchAllSupportTicketsAdmin(): Promise<SupportTicket[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('support_tickets')
    .select(
      'id, user_id, category, subject, description, device_info, status, admin_reply, created_at, updated_at, profiles(display_name, username)'
    )
    .order('created_at', { ascending: false })
    .returns<SupportTicketRow[]>();

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapTicketRow);
}

export async function createSupportTicketInDb(params: {
  userId: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  deviceInfo: string;
}): Promise<SupportTicket> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('support_tickets')
    .insert({
      user_id: params.userId,
      category: params.category,
      subject: params.subject.trim(),
      description: params.description.trim(),
      device_info: params.deviceInfo,
    })
    .select(
      'id, user_id, category, subject, description, device_info, status, admin_reply, created_at, updated_at'
    )
    .single<SupportTicketRow>();

  if (error) throw new Error(error.message);
  return mapTicketRow(data);
}

export async function updateSupportTicketAdminInDb(params: {
  ticketId: string;
  status: SupportTicketStatus;
  adminReply: string;
}): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('support_tickets')
    .update({
      status: params.status,
      admin_reply: params.adminReply.trim(),
    })
    .eq('id', params.ticketId);

  if (error) throw new Error(error.message);
}
