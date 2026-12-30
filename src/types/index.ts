export type MainNavigationView =
  | 'home'
  | 'server'
  | 'discover'
  | 'scrims'
  | 'arcade'
  | 'bot-studio'
  | 'vault'
  | 'about';

export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';
export type GameStatusState = 'online' | 'in_game' | 'lfg' | 'afk';

export type ServerRole = 'Owner' | 'Admin' | 'Moderator' | 'VIP' | 'Member';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  tag: string;
  email?: string;
  avatarColor: string;
  avatarInitials: string;
  avatarUrl?: string;
  bannerColor: string;
  bannerUrl?: string;
  status: UserStatus;
  statusState?: GameStatusState;
  customStatus?: string;
  publicGameUid?: string;
  bio: string;
  role?: ServerRole;
  isAdmin?: boolean;
  joinedAt: string;
}

export interface ServerMember {
  serverId: string;
  userId: string;
  role: ServerRole;
  joinedAt: string;
  profile: UserProfile;
}

export interface ServerChannel {
  id: string;
  serverId: string;
  name: string;
  category: string;
  type: 'text' | 'voice';
  isPrivate: boolean;
  topic?: string;
  unreadCount?: number;
  hasMention?: boolean;
  activeVoiceUserIds?: string[];
  allowedMemberIds?: string[];
}

export interface Server {
  id: string;
  name: string;
  shortName: string;
  description: string;
  iconColor: string;
  iconUrl?: string;
  inviteCode: string;
  ownerId: string;
  isPublic?: boolean;
  discoverCategory?: string;
  memberCount: number;
  unreadCount?: number;
  channels: ServerChannel[];
  memberIds: string[];
  members?: ServerMember[];
  myRole?: ServerRole;
}

export interface Reaction {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  size: string;
  type: 'image' | 'file';
  path?: string;
  mimeType?: string;
  url?: string;
  previewGradient?: string;
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: string;
  createdAtIso?: string;
  edited?: boolean;
  replyToId?: string;
  pinned?: boolean;
  reactions: Reaction[];
  attachments?: Attachment[];
}

export interface DirectMessageThread {
  id: string;
  participantId: string;
  unreadCount: number;
  lastMessagePreview: string;
  lastMessageTime: string;
}

export interface FriendRelation {
  userId: string;
  state: 'friend' | 'incoming' | 'outgoing' | 'blocked';
  since?: string;
}

export interface VoiceParticipant {
  userId: string;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  speaking: boolean;
}

export interface UserSettings {
  themeAccent: 'violet' | 'fuchsia' | 'indigo';
  compactMode: boolean;
  showOnlineStatus: boolean;
  allowDMsFromServerMembers: boolean;
  friendRequestsFromEveryone: boolean;
  desktopNotifications: boolean;
  soundEffects: boolean;
  mentionBadges: boolean;
  noiseSuppression: boolean;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollVote {
  id: string;
  pollId: string;
  userId: string;
  optionId: string;
}

export interface Poll {
  id: string;
  channelId?: string;
  dmConversationId?: string;
  createdBy: string;
  question: string;
  options: PollOption[];
  allowMultiple: boolean;
  createdAt: string;
  votes: PollVote[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export type SupportTicketCategory =
  | 'Audio/Video Issue'
  | 'Account/DP'
  | 'Bug Report'
  | 'Feature Request';

export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userId: string;
  authorName?: string;
  authorUsername?: string;
  category: SupportTicketCategory;
  subject: string;
  description: string;
  deviceInfo: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}
