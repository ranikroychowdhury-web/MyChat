import { supabase } from '../lib/supabase';
import type { Poll, PollOption, PollVote } from '../types';

interface PollRow {
  id: string;
  channel_id: string | null;
  dm_conversation_id: string | null;
  created_by: string;
  question: string;
  options: PollOption[];
  allow_multiple: boolean | null;
  created_at: string | null;
}

interface PollVoteRow {
  id: string;
  poll_id: string;
  user_id: string;
  option_id: string;
}

export function formatPollMessageToken(pollId: string): string {
  return `[POLL:${pollId}]`;
}

export function formatBotPollMessageToken(pollId: string): string {
  return `[BOT_POLL:${pollId}]`;
}

export function isBotPollToken(content?: string | null): boolean {
  if (typeof content !== 'string') return false;
  return /^\[BOT_POLL:[a-zA-Z0-9-]+\]$/.test(content.trim());
}

export function extractPollId(content?: string | null): string | null {
  if (typeof content !== 'string') return null;
  const match = content.trim().match(/^\[(?:POLL|BOT_POLL):([a-zA-Z0-9-]+)\]$/);
  return match ? match[1] : null;
}

export async function createPollInDb(params: {
  channelId?: string;
  dmConversationId?: string;
  createdBy: string;
  question: string;
  options: PollOption[];
  allowMultiple: boolean;
}): Promise<Poll> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('polls')
    .insert({
      channel_id: params.channelId ?? null,
      dm_conversation_id: params.dmConversationId ?? null,
      created_by: params.createdBy,
      question: params.question.trim(),
      options: params.options,
      allow_multiple: params.allowMultiple,
    })
    .select('id, channel_id, dm_conversation_id, created_by, question, options, allow_multiple, created_at')
    .single<PollRow>();

  if (error || !data) {
    throw new Error(error?.message || 'Unable to create poll.');
  }

  return {
    id: data.id,
    channelId: data.channel_id ?? undefined,
    dmConversationId: data.dm_conversation_id ?? undefined,
    createdBy: data.created_by,
    question: data.question,
    options: Array.isArray(data.options) ? data.options : [],
    allowMultiple: Boolean(data.allow_multiple),
    createdAt: data.created_at ?? new Date().toISOString(),
    votes: [],
  };
}

export async function fetchPollsByIds(pollIds: string[]): Promise<Record<string, Poll>> {
  if (!supabase || pollIds.length === 0) return {};

  const uniqueIds = Array.from(new Set(pollIds));

  const [pollsRes, votesRes] = await Promise.all([
    supabase
      .from('polls')
      .select('id, channel_id, dm_conversation_id, created_by, question, options, allow_multiple, created_at')
      .in('id', uniqueIds)
      .returns<PollRow[]>(),
    supabase
      .from('poll_votes')
      .select('id, poll_id, user_id, option_id')
      .in('poll_id', uniqueIds)
      .returns<PollVoteRow[]>(),
  ]);

  if (pollsRes.error) throw new Error(pollsRes.error.message);
  if (votesRes.error) throw new Error(votesRes.error.message);

  const votesByPoll: Record<string, PollVote[]> = {};
  for (const v of votesRes.data ?? []) {
    if (!votesByPoll[v.poll_id]) votesByPoll[v.poll_id] = [];
    votesByPoll[v.poll_id].push({
      id: v.id,
      pollId: v.poll_id,
      userId: v.user_id,
      optionId: v.option_id,
    });
  }

  const map: Record<string, Poll> = {};
  for (const row of pollsRes.data ?? []) {
    map[row.id] = {
      id: row.id,
      channelId: row.channel_id ?? undefined,
      dmConversationId: row.dm_conversation_id ?? undefined,
      createdBy: row.created_by,
      question: row.question,
      options: Array.isArray(row.options) ? row.options : [],
      allowMultiple: Boolean(row.allow_multiple),
      createdAt: row.created_at ?? new Date().toISOString(),
      votes: votesByPoll[row.id] ?? [],
    };
  }
  return map;
}

export async function togglePollVoteInDb(params: {
  pollId: string;
  userId: string;
  optionId: string;
  allowMultiple: boolean;
}): Promise<void> {
  if (!supabase) return;

  const { data: existingVotes, error: fetchErr } = await supabase
    .from('poll_votes')
    .select('id, option_id')
    .eq('poll_id', params.pollId)
    .eq('user_id', params.userId)
    .returns<Array<{ id: string; option_id: string }>>();

  if (fetchErr) throw new Error(fetchErr.message);

  const alreadyVotedThisOption = (existingVotes ?? []).some(
    (v) => v.option_id === params.optionId
  );

  if (alreadyVotedThisOption) {
    const { error: delErr } = await supabase
      .from('poll_votes')
      .delete()
      .eq('poll_id', params.pollId)
      .eq('user_id', params.userId)
      .eq('option_id', params.optionId);
    if (delErr) throw new Error(delErr.message);
    return;
  }

  if (!params.allowMultiple && (existingVotes ?? []).length > 0) {
    const { error: clearErr } = await supabase
      .from('poll_votes')
      .delete()
      .eq('poll_id', params.pollId)
      .eq('user_id', params.userId);
    if (clearErr) throw new Error(clearErr.message);
  }

  const { error: insertErr } = await supabase.from('poll_votes').insert({
    poll_id: params.pollId,
    user_id: params.userId,
    option_id: params.optionId,
  });

  if (insertErr) throw new Error(insertErr.message);
}
