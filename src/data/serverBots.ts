import type { UserProfile } from '../types';

export type ServerBotId = 'mychat-bot' | 'squad-master' | 'mod-guard';

export interface ServerBotDefinition {
  id: ServerBotId;
  username: string;
  displayName: string;
  tag: string;
  specialty: string;
  avatarColor: string;
  avatarInitials: string;
  bannerColor: string;
  bio: string;
  badgeText: string;
}

export const SERVER_BOTS: ServerBotDefinition[] = [
  {
    id: 'mychat-bot',
    username: 'MyChatBot',
    displayName: 'MyChat Bot',
    tag: '#0001',
    specialty: 'Utility & Fun',
    avatarColor: 'from-[#9D4EDD] via-violet-600 to-fuchsia-600',
    avatarInitials: 'MB',
    bannerColor: '#9D4EDD',
    bio: 'Official MyChat utility & fun bot — run /bothelp, /poll, /roll, and /coin right in chat.',
    badgeText: 'Utility & Fun',
  },
  {
    id: 'squad-master',
    username: 'SquadMaster',
    displayName: 'Squad Master',
    tag: '#0002',
    specialty: 'Matchmaking & Room Codes',
    avatarColor: 'from-fuchsia-600 via-[#9D4EDD] to-indigo-600',
    avatarInitials: 'SM',
    bannerColor: '#7b2cbf',
    bio: 'Matchmaking & custom room organizer — share room codes with /room and shuffle teams with /team.',
    badgeText: 'Matchmaking',
  },
  {
    id: 'mod-guard',
    username: 'ModGuard',
    displayName: 'Mod Guard',
    tag: '#0003',
    specialty: 'Server Welcome & Chat Cleanup',
    avatarColor: 'from-violet-600 via-purple-700 to-emerald-600',
    avatarInitials: 'MG',
    bannerColor: '#5a189a',
    bio: 'Community welcome & rules guardian — greets new squad members and keeps chat friendly.',
    badgeText: 'Server Guardian',
  },
];

export const SERVER_BOTS_BY_ID: Record<ServerBotId, ServerBotDefinition> = {
  'mychat-bot': SERVER_BOTS[0],
  'squad-master': SERVER_BOTS[1],
  'mod-guard': SERVER_BOTS[2],
};

export function getServerBotById(botId?: string | null): ServerBotDefinition {
  if (botId === 'squad-master') return SERVER_BOTS_BY_ID['squad-master'];
  if (botId === 'mod-guard') return SERVER_BOTS_BY_ID['mod-guard'];
  return SERVER_BOTS_BY_ID['mychat-bot'];
}

export function botToUserProfile(bot: ServerBotDefinition): UserProfile {
  return {
    id: `bot:${bot.id}`,
    username: bot.username,
    displayName: bot.displayName,
    tag: bot.tag,
    avatarColor: bot.avatarColor,
    avatarInitials: bot.avatarInitials,
    bannerColor: bot.bannerColor,
    status: 'online',
    statusState: 'online',
    customStatus: bot.specialty,
    bio: bot.bio,
    role: 'Member',
    joinedAt: 'Built-in Bot',
  };
}

export const SERVER_BOT_PROFILES: UserProfile[] = SERVER_BOTS.map(botToUserProfile);
