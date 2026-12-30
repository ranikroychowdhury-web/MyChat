import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Bell, Compass, Loader2, Menu, Plus, QrCode, Sparkles, UserPlus, X } from 'lucide-react';
import {
  INITIAL_DM_THREADS,
  INITIAL_FRIENDS,
  INITIAL_MESSAGES,
  INITIAL_SERVERS,
  INITIAL_SETTINGS,
  PREVIEW_USERS,
} from './data/mockData';
import type {
  Attachment,
  ChatMessage,
  DirectMessageThread,
  FriendRelation,
  GameStatusState,
  MainNavigationView,
  Poll,
  PollOption,
  Server,
  ServerChannel,
  ServerRole,
  UserProfile,
  UserSettings,
  UserStatus,
} from './types';
import { normalizeGameStatusState } from './data/gameStatus';
import { supabase } from './lib/supabase';
import { useAuth } from './context/AuthContext';
import { playUiTone } from './utils/soundEffects';
import { isUserMentionedInContent } from './utils/mentions';
import {
  blobToDataUrl,
  convertAudioBlobToWav,
  formatVoiceMessageToken,
  isValidVoiceAudioUrl,
  VOICE_MSG_PREFIX,
  VOICE_WAV_SAMPLE_RATE,
} from './utils/voiceMessage';
import {
  BOT_MSG_PREFIX,
  buildWelcomeBotMessageToken,
  formatBotMessageToken,
} from './utils/botEngine';
import {
  loadAutoReplyRules,
  loadBookmarkedMessages,
  loadServerGameUids,
  saveAutoReplyRules,
  saveBookmarkedMessages,
  saveServerGameUids,
  type AutoReplyRule,
  type BookmarkedMessageItem,
  type SquadGameUidEntry,
} from './utils/hubStorage';
import {
  formatSquadPingMessage,
  getRemainingSquadCooldownSeconds,
  markSquadPingSentTimestamp,
  SQUAD_PING_PREFIX,
} from './utils/squadPing';
import {
  dispatchSystemNotification,
  formatRealtimeMessageNotification,
  getNotificationMode,
  getNotificationPermissionState,
  IN_APP_ALERT_EVENT,
  refreshNativeNotificationPermissionState,
  requestNotificationPermission,
  setNotificationMode,
  type InAppAlertPayload,
  type NotificationPermissionState,
  type NotificationPreferenceMode,
} from './utils/notificationManager';
import {
  createChannelInDb,
  createServerInDb,
  deleteChannelInDb,
  deleteServerInDb,
  fetchDiscoverableServersInDb,
  fetchUserCommunities,
  joinServerByInviteInDb,
  regenerateInviteInDb,
  removeMemberFromServerInDb,
  syncPrivateChannelMembersInDb,
  updateMemberRoleInDb,
  updateServerDiscoverInDb,
  updateServerIconInDb,
  type DiscoverableServer,
} from './services/communityService';
import { uploadServerIconImage } from './services/avatarService';
import {
  deleteMessageInDb,
  editMessageInDb,
  fetchChannelMessages,
  sendMessageInDb,
  setMessagePinnedInDb,
  toggleReactionInDb,
  uploadChannelFiles,
} from './services/messageService';
import {
  acceptFriendRequestInDb,
  blockUserInDb,
  deleteDmMessageInDb,
  editDmMessageInDb,
  fetchDmMessages,
  fetchFriendsAndThreads,
  getOrCreateDmThreadInDb,
  removeFriendshipInDb,
  sendDmMessageInDb,
  sendFriendRequestByUsername,
  setDmMessagePinnedInDb,
  toggleDmReactionInDb,
} from './services/friendDmService';
import {
  createPollInDb,
  extractPollId,
  fetchPollsByIds,
  formatBotPollMessageToken,
  formatPollMessageToken,
  togglePollVoteInDb,
} from './services/pollService';
import { approveQrLoginSession } from './services/qrLoginService';
import { stopAndroidVoiceNotification } from './plugins/voiceNotification';
import {
  useAndroidBackButton,
  type AndroidBackStateSnapshot,
} from './hooks/useAndroidBackButton';
import { matchesShortcut, useUserPreferences } from './utils/userPreferences';
import { AuthScreen } from './components/auth/AuthScreen';
import { ServerSidebar } from './components/layout/ServerSidebar';
import { ChannelSidebar } from './components/layout/ChannelSidebar';
import { MemberList } from './components/layout/MemberList';
import { ChatHeader } from './components/chat/ChatHeader';
import { ChatWindow } from './components/chat/ChatWindow';
import { MediaGalleryDrawer } from './components/chat/MediaGalleryDrawer';
import { MessageSearchDrawer } from './components/chat/MessageSearchDrawer';
import { DiscoverView } from './components/discover/DiscoverView';
import { FriendsView } from './components/friends/FriendsView';
import { VoiceRoomView } from './components/voice/VoiceRoomView';
import {
  IncomingCallBanner,
  type IncomingCallInvite,
} from './components/voice/IncomingCallBanner';
import { CreateServerModal } from './components/modals/CreateServerModal';
import { CreateChannelModal } from './components/modals/CreateChannelModal';
import { InviteModal } from './components/modals/InviteModal';
import { PrivateChannelAccessModal } from './components/modals/PrivateChannelAccessModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { SupportModal } from './components/modals/SupportModal';
import { UserProfileCard } from './components/modals/UserProfileCard';
import { AiAssistantView } from './components/ai/AiAssistantView';
import { ScrimsView } from './components/hubs/ScrimsView';
import { ArcadeView } from './components/hubs/ArcadeView';
import { BotStudioView } from './components/hubs/BotStudioView';
import { VaultView } from './components/hubs/VaultView';
import { AboutView } from './components/hubs/AboutView';

export function App() {
  const {
    isConfigured,
    loading: authLoading,
    session,
    profile: authProfile,
    settings: authSettings,
    isRecoveryMode,
    signOut,
    updateProfile: updateSupabaseProfile,
    updateSettings: updateSupabaseSettings,
  } = useAuth();

  const [uiPreviewActive, setUiPreviewActive] = useState(false);
  const userPrefs = useUserPreferences();
  const userPrefsRef = useRef(userPrefs);
  userPrefsRef.current = userPrefs;

  // Supabase Communities state (Stage 3)
  const [dbServers, setDbServers] = useState<Server[]>([]);
  const [dbProfilesById, setDbProfilesById] = useState<Record<string, UserProfile>>({});
  const [communitiesLoading, setCommunitiesLoading] = useState(false);
  const [communitiesError, setCommunitiesError] = useState<string | null>(null);

  // Stage 4 Messaging state
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [pollsById, setPollsById] = useState<Record<string, Poll>>({});
  const [typingUsersMap, setTypingUsersMap] = useState<Record<string, string>>({});
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const typingChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutsRef = useRef<Record<string, number>>({});
  const localTypingStopTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const [channelUnreadMap, setChannelUnreadMap] = useState<
    Record<string, { count: number; hasMention: boolean }>
  >({});
  const lastReadAtRef = useRef<Record<string, string>>({});
  const [pendingQrToken, setPendingQrToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('qr_token');
  });
  const [qrApprovalBusy, setQrApprovalBusy] = useState(false);
  const [qrApprovalError, setQrApprovalError] = useState<string | null>(null);
  const [pendingAddFriendTarget, setPendingAddFriendTarget] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('addFriend');
    return raw && raw.trim() ? raw.trim().replace(/^@/, '') : null;
  });
  const [addFriendModalFeedback, setAddFriendModalFeedback] = useState<string | null>(null);
  const [addFriendModalBusy, setAddFriendModalBusy] = useState(false);
  const [friendQrScannerOpen, setFriendQrScannerOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('addFriend')) {
      url.searchParams.delete('addFriend');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      try {
        window.history.replaceState(window.history.state, '', nextUrl);
      } catch {
        // Ignore restricted history APIs
      }
    }
  }, []);

  useEffect(() => {
    if (!pendingAddFriendTarget) return;
    const isAuthed =
      !authLoading &&
      (isConfigured ? Boolean(session && !isRecoveryMode && authProfile) : uiPreviewActive);
    if (!isAuthed) return;
    setActiveView('home');
    setActiveHomeTab('friends');
  }, [authLoading, authProfile, isConfigured, isRecoveryMode, pendingAddFriendTarget, session, uiPreviewActive]);

  // Stage 5 Friends, DMs & Live Online Presence state
  const [dbFriends, setDbFriends] = useState<FriendRelation[]>([]);
  const [dbDmThreads, setDbDmThreads] = useState<DirectMessageThread[]>([]);
  const [blockedByOtherIds, setBlockedByOtherIds] = useState<string[]>([]);
  const [livePresenceByUserId, setLivePresenceByUserId] = useState<
    Record<
      string,
      { status: UserStatus; statusState?: GameStatusState; customStatus?: string }
    >
  >({});

  // Stage 6 Voice & Call Signaling state
  const [voiceUsersByChannel, setVoiceUsersByChannel] = useState<Record<string, string[]>>({});
  const [connectedVoiceRoomId, setConnectedVoiceRoomId] = useState<string | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);
  const [callWithVideo, setCallWithVideo] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallInvite | null>(null);
  const [activeCallThreadId, setActiveCallThreadId] = useState<string | null>(null);
  const callSignalChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const voiceLobbyChannelRef = useRef<RealtimeChannel | null>(null);
  const lastChimedSquadPingIdRef = useRef<string | null>(null);
  const lastChimedMentionMsgIdRef = useRef<string | null>(null);
  const [squadCooldownSeconds, setSquadCooldownSeconds] = useState(0);

  // Fallback local preview state when .env.local is absent
  const [previewUsers, setPreviewUsers] = useState<UserProfile[]>(PREVIEW_USERS);
  const [previewSettings, setPreviewSettings] = useState<UserSettings>(INITIAL_SETTINGS);
  const [previewServers, setPreviewServers] = useState<Server[]>(INITIAL_SERVERS);
  const [previewDmThreads, setPreviewDmThreads] =
    useState<DirectMessageThread[]>(INITIAL_DM_THREADS);
  const [previewFriends, setPreviewFriends] = useState<FriendRelation[]>(INITIAL_FRIENDS);
  const [messagesByChannel, setMessagesByChannel] =
    useState<Record<string, ChatMessage[]>>(INITIAL_MESSAGES);

  // Navigation state
  const [activeView, setActiveView] = useState<MainNavigationView>('server');
  const [discoverServers, setDiscoverServers] = useState<DiscoverableServer[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [activeServerId, setActiveServerId] = useState<string>(INITIAL_SERVERS[0].id);
  const [activeChannelId, setActiveChannelId] = useState<string>('ch-general');
  const [activeHomeTab, setActiveHomeTab] = useState<'friends' | 'dm' | 'ai'>('friends');
  const [activeDmId, setActiveDmId] = useState<string>(INITIAL_DM_THREADS[0].id);

  // UI controls
  const [searchQuery, setSearchQuery] = useState('');
  const [showMemberList, setShowMemberList] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<
    (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }) | null
  >(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(
        e as Event & {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    setInstallPromptEvent(null);
  };

  // Modals
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [channelAccessOpen, setChannelAccessOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [profilePopoutUser, setProfilePopoutUser] = useState<UserProfile | null>(null);
  const [mediaGalleryOpen, setMediaGalleryOpen] = useState(false);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [mediaLightboxOpen, setMediaLightboxOpen] = useState(false);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const lastActiveTextChannelByServerRef = useRef<Record<string, string>>({});
  const [jumpToMessageId, setJumpToMessageId] = useState<string | null>(null);
  const [pinnedIdsByChannel, setPinnedIdsByChannel] = useState<Record<string, string[]>>({});
  const [autoRepliesByServer, setAutoRepliesByServer] = useState<
    Record<string, AutoReplyRule[]>
  >({});
  const [gameUidsByServer, setGameUidsByServer] = useState<
    Record<string, SquadGameUidEntry[]>
  >({});
  const [bookmarkedMessages, setBookmarkedMessages] = useState<BookmarkedMessageItem[]>([]);

  // System Notification permission & mode (kept unconditionally above all returns)
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermissionState());
  const [notificationMode, setNotificationModeState] =
    useState<NotificationPreferenceMode>(() => getNotificationMode(authProfile?.id));
  const [inAppAlert, setInAppAlert] = useState<InAppAlertPayload | null>(null);
  const inAppAlertTimerRef = useRef<number | null>(null);
  const notificationModeRef = useRef<NotificationPreferenceMode>(notificationMode);
  notificationModeRef.current = notificationMode;
  const usersByIdRef = useRef<Record<string, UserProfile>>({});
  const serversRef = useRef<Server[]>([]);
  const dmThreadsRef = useRef<DirectMessageThread[]>([]);

  useEffect(() => {
    setNotificationModeState(getNotificationMode(authProfile?.id));
    void refreshNativeNotificationPermissionState().then((perm) =>
      setNotificationPermission(perm)
    );
  }, [authProfile?.id]);

  useEffect(() => {
    const onInAppAlert = (event: Event) => {
      const detail = (event as CustomEvent<InAppAlertPayload>).detail;
      if (!detail) return;
      setInAppAlert(detail);
      if (inAppAlertTimerRef.current !== null) {
        window.clearTimeout(inAppAlertTimerRef.current);
      }
      inAppAlertTimerRef.current = window.setTimeout(() => {
        setInAppAlert(null);
        inAppAlertTimerRef.current = null;
      }, 4500);
    };
    window.addEventListener(IN_APP_ALERT_EVENT, onInAppAlert);
    return () => {
      window.removeEventListener(IN_APP_ALERT_EVENT, onInAppAlert);
      if (inAppAlertTimerRef.current !== null) {
        window.clearTimeout(inAppAlertTimerRef.current);
      }
    };
  }, []);

  const handleEnableNotifications = useCallback(async () => {
    const res = await requestNotificationPermission();
    setNotificationPermission(res.state);
    if (res.state === 'granted') {
      await dispatchSystemNotification({
        title: 'Notifications Enabled 🔔',
        body: res.message,
        tag: 'mychat-enabled',
        forceInAppToast: true,
      });
    }
    return res.state;
  }, []);

  const handleChangeNotificationMode = useCallback(
    (mode: NotificationPreferenceMode) => {
      setNotificationModeState(mode);
      setNotificationMode(authProfile?.id, mode);
    },
    [authProfile?.id]
  );

  const handleSendTestNotification = useCallback(async () => {
    let perm = notificationPermission;
    if (perm !== 'granted') {
      const res = await requestNotificationPermission();
      perm = res.state;
      setNotificationPermission(perm);
    }
    await dispatchSystemNotification({
      title: 'MyChat Notifications Ready 🔔',
      body: 'You will get alerts for new messages, DMs, @mentions & Squad Pings.',
      tag: 'mychat-test',
      forceInAppToast: true,
    });
  }, [notificationPermission]);

  const isSupabaseSession = Boolean(isConfigured && session && authProfile);
  const currentUserId = isSupabaseSession && authProfile ? authProfile.id : 'u-me';
  const effectiveSettings = isSupabaseSession && authSettings ? authSettings : previewSettings;

  const loadCommunities = useCallback(
    async (preferredServerId?: string, preferredChannelId?: string): Promise<Server[]> => {
      if (!authProfile) return [];
      setCommunitiesLoading(true);
      setCommunitiesError(null);
      try {
        const { servers: fetchedServers, profilesById } = await fetchUserCommunities(
          authProfile.id
        );
        setDbServers(fetchedServers);
        setDbProfilesById((prev) => ({ ...prev, ...profilesById }));

        if (fetchedServers.length > 0) {
          const nextServer =
            fetchedServers.find((s) => s.id === (preferredServerId ?? activeServerId)) ??
            fetchedServers[0];
          setActiveServerId(nextServer.id);

          const nextChannel =
            nextServer.channels.find((c) => c.id === (preferredChannelId ?? activeChannelId)) ??
            nextServer.channels.find((c) => c.type === 'text') ??
            nextServer.channels[0];
          if (nextChannel) {
            setActiveChannelId(nextChannel.id);
          }
        }
        return fetchedServers;
      } catch (err) {
        setCommunitiesError(
          err instanceof Error ? err.message : 'Unable to load your communities.'
        );
        return [];
      } finally {
        setCommunitiesLoading(false);
      }
    },
    [authProfile, activeServerId, activeChannelId]
  );

  const loadFriendsAndDms = useCallback(async () => {
    if (!authProfile) return;
    try {
      const data = await fetchFriendsAndThreads(authProfile.id);
      setDbFriends(data.friends);
      setDbDmThreads(data.dmThreads);
      setBlockedByOtherIds(data.blockedByOtherIds);
      setDbProfilesById((prev) => ({ ...prev, ...data.profilesById }));
      if (data.dmThreads.length > 0) {
        setActiveDmId((prev) =>
          data.dmThreads.some((t) => t.id === prev) ? prev : data.dmThreads[0].id
        );
      }
    } catch (err) {
      console.error('Failed to load friends and DMs:', err);
    }
  }, [authProfile]);

  useEffect(() => {
    if (isSupabaseSession && authProfile) {
      void loadCommunities();
      void loadFriendsAndDms();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabaseSession, authProfile?.id]);

  // Global Presence + Friendships/DMs Realtime + 1-on-1 Call Signaling
  useEffect(() => {
    if (!isSupabaseSession || !authProfile || !supabase) return;

    const trackedStatus: UserStatus = effectiveSettings.showOnlineStatus
      ? authProfile.status
      : 'offline';

    const presenceChannel = supabase.channel('mychat-global-presence', {
      config: { presence: { key: authProfile.id } },
    });
    presenceChannelRef.current = presenceChannel;

    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState<{
          status?: UserStatus;
          status_state?: GameStatusState;
          custom_status?: string;
        }>();
        const nextMap: Record<
          string,
          { status: UserStatus; statusState?: GameStatusState; customStatus?: string }
        > = {};
        for (const [uid, entries] of Object.entries(state)) {
          const latest = entries[entries.length - 1];
          nextMap[uid] = {
            status: latest?.status ?? 'online',
            statusState: latest?.status_state,
            customStatus: latest?.custom_status,
          };
        }
        setLivePresenceByUserId(nextMap);
      })
      .on('broadcast', { event: 'profile-status' }, ({ payload }) => {
        const data = payload as {
          userId?: string;
          status?: UserStatus;
          statusState?: GameStatusState;
          customStatus?: string;
        };
        if (!data?.userId) return;
        setLivePresenceByUserId((prev) => ({
          ...prev,
          [data.userId!]: {
            status: data.status ?? prev[data.userId!]?.status ?? 'online',
            statusState: data.statusState ?? prev[data.userId!]?.statusState,
            customStatus:
              data.customStatus !== undefined
                ? data.customStatus
                : prev[data.userId!]?.customStatus,
          },
        }));
        setDbProfilesById((prev) =>
          prev[data.userId!]
            ? {
                ...prev,
                [data.userId!]: {
                  ...prev[data.userId!],
                  status: data.status ?? prev[data.userId!].status,
                  statusState: data.statusState ?? prev[data.userId!].statusState,
                  customStatus:
                    data.customStatus !== undefined
                      ? data.customStatus
                      : prev[data.userId!].customStatus,
                },
              }
            : prev
        );
      })
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'profiles' },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            status?: UserStatus;
            status_state?: string | null;
            custom_status?: string | null;
          } | null;
          if (!updated?.id) return;
          const uid = updated.id;
          const nextState = normalizeGameStatusState(updated.status_state, updated.status);
          const nextCustom = updated.custom_status ?? '';
          setDbProfilesById((prev) =>
            prev[uid]
              ? {
                  ...prev,
                  [uid]: {
                    ...prev[uid],
                    status: updated.status ?? prev[uid].status,
                    statusState: nextState,
                    customStatus: nextCustom,
                  },
                }
              : prev
          );
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => {
          void loadFriendsAndDms();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'dm_threads' },
        () => {
          void loadFriendsAndDms();
        }
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await presenceChannel.track({
              user_id: authProfile.id,
              status: trackedStatus,
              status_state: authProfile.statusState ?? 'online',
              custom_status: authProfile.customStatus ?? '',
            });
          } catch {
            // Ignore transient Realtime presence track errors
          }
        }
      });

    const callChannel = supabase
      .channel('mychat-call-signaling')
      .on('broadcast', { event: 'call-invite' }, ({ payload }) => {
        const invite = payload as IncomingCallInvite & { toUserId?: string };
        if (!invite || invite.toUserId !== authProfile.id) return;
        setIncomingCall({
          callId: invite.callId,
          threadId: invite.threadId,
          fromUserId: invite.fromUserId,
          fromName: invite.fromName,
          withVideo: invite.withVideo,
        });
        if (effectiveSettings.soundEffects) {
          playUiTone('ring');
        }
        if (
          document.visibilityState !== 'visible' &&
          notificationModeRef.current !== 'muted'
        ) {
          void dispatchSystemNotification({
            title: invite.withVideo ? 'Incoming Video Call 📹' : 'Incoming Audio Call 📞',
            body: `${invite.fromName} is calling you on MyChat`,
            tag: `call-${invite.threadId}`,
            dmThreadId: invite.threadId,
          });
        }
      })
      .on('broadcast', { event: 'call-end' }, ({ payload }) => {
        const data = payload as { toUserId?: string; threadId?: string };
        if (data?.toUserId === authProfile.id) {
          setIncomingCall((prev) => (prev?.threadId === data.threadId ? null : prev));
        }
      })
      .on('broadcast', { event: 'squad-ping' }, ({ payload }) => {
        const data = payload as { pingId?: string; fromUserId?: string };
        if (!data || data.fromUserId === authProfile.id) return;
        if (data.pingId && lastChimedSquadPingIdRef.current === data.pingId) return;
        if (data.pingId) lastChimedSquadPingIdRef.current = data.pingId;
        if (effectiveSettings.soundEffects) {
          playUiTone('squad');
        }
      })
      .subscribe();

    callSignalChannelRef.current = callChannel;

    return () => {
      callSignalChannelRef.current = null;
      presenceChannelRef.current = null;
      try {
        void supabase?.removeChannel(presenceChannel);
        void supabase?.removeChannel(callChannel);
      } catch {
        // Ignore Realtime channel cleanup errors
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabaseSession, authProfile?.id, effectiveSettings.soundEffects, loadFriendsAndDms]);

  // Keep tracked presence synced whenever local user's status or game badge changes
  useEffect(() => {
    const ch = presenceChannelRef.current;
    if (!ch || !isSupabaseSession || !authProfile) return;
    const trackedStatus: UserStatus = effectiveSettings.showOnlineStatus
      ? authProfile.status
      : 'offline';
    try {
      void ch.track({
        user_id: authProfile.id,
        status: trackedStatus,
        status_state: authProfile.statusState ?? 'online',
        custom_status: authProfile.customStatus ?? '',
      });
    } catch {
      // Ignore transient Realtime presence track errors
    }
  }, [
    isSupabaseSession,
    authProfile,
    effectiveSettings.showOnlineStatus,
  ]);

  useEffect(() => {
    setSquadCooldownSeconds(getRemainingSquadCooldownSeconds(currentUserId));
  }, [currentUserId]);

  useEffect(() => {
    if (squadCooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setSquadCooldownSeconds(getRemainingSquadCooldownSeconds(currentUserId));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [squadCooldownSeconds, currentUserId]);

  const rawServers = isSupabaseSession ? dbServers : previewServers;
  const servers = useMemo(
    () =>
      (rawServers ?? []).map((srv) => {
        const mappedChannels = (srv.channels ?? []).map((ch) => {
          if (ch.type === 'voice') {
            return {
              ...ch,
              activeVoiceUserIds:
                voiceUsersByChannel[ch.id] ??
                (connectedVoiceRoomId === ch.id ? [currentUserId] : []),
            };
          }
          if (!isSupabaseSession) return ch;
          const unreadInfo = channelUnreadMap[ch.id];
          return {
            ...ch,
            unreadCount: unreadInfo?.count ?? 0,
            hasMention: unreadInfo?.hasMention ?? false,
          };
        });

        const totalServerUnread = isSupabaseSession
          ? mappedChannels.reduce((acc, ch) => acc + (ch.unreadCount ?? 0), 0)
          : srv.unreadCount;

        return {
          ...srv,
          unreadCount: totalServerUnread,
          channels: mappedChannels,
        };
      }),
    [
      rawServers,
      voiceUsersByChannel,
      connectedVoiceRoomId,
      currentUserId,
      isSupabaseSession,
      channelUnreadMap,
    ]
  );

  const friends = isSupabaseSession ? dbFriends : previewFriends;
  const dmThreads = isSupabaseSession ? dbDmThreads : previewDmThreads;

  const usersById = useMemo(() => {
    const map = previewUsers.reduce<Record<string, UserProfile>>((acc, u) => {
      acc[u.id] = u;
      return acc;
    }, {});
    for (const [id, profile] of Object.entries(dbProfilesById)) {
      const liveEntry = livePresenceByUserId[id];
      const liveStatus = isSupabaseSession
        ? (liveEntry?.status ?? 'offline')
        : profile.status;
      map[id] = {
        ...profile,
        status: liveStatus,
        statusState: liveEntry?.statusState ?? profile.statusState ?? 'online',
        customStatus:
          liveEntry?.customStatus !== undefined
            ? liveEntry.customStatus
            : profile.customStatus,
      };
    }
    if (authProfile) {
      const ownLiveStatus = effectiveSettings.showOnlineStatus
        ? authProfile.status
        : 'offline';
      map[authProfile.id] = {
        ...authProfile,
        status: ownLiveStatus,
        role: map[authProfile.id]?.role ?? authProfile.role,
      };
    }
    return map;
  }, [
    previewUsers,
    dbProfilesById,
    authProfile,
    isSupabaseSession,
    livePresenceByUserId,
    effectiveSettings.showOnlineStatus,
  ]);
  usersByIdRef.current = usersById;
  serversRef.current = servers;
  dmThreadsRef.current = dmThreads;

  const currentUser =
    isSupabaseSession && authProfile
      ? (usersById[authProfile.id] ?? authProfile)
      : usersById['u-me'];

  const activeServer = useMemo(
    () => servers.find((s) => s.id === activeServerId) ?? servers[0] ?? null,
    [servers, activeServerId]
  );

  const activeChannel = useMemo(() => {
    if (!activeServer || activeServer.channels.length === 0) return null;
    return (
      activeServer.channels.find((c) => c.id === activeChannelId) ?? activeServer.channels[0]
    );
  }, [activeServer, activeChannelId]);

  const activeRawServer = useMemo(
    () => rawServers.find((s) => s.id === activeServerId) ?? rawServers[0] ?? null,
    [rawServers, activeServerId]
  );

  const activeVoiceChannelIds = useMemo(
    () =>
      activeRawServer
        ? activeRawServer.channels.filter((c) => c.type === 'voice').map((c) => c.id)
        : [],
    [activeRawServer]
  );
  const activeVoiceChannelIdsKey = activeVoiceChannelIds.join(',');

  // Track server-wide voice channel participants via DB + Realtime Presence (without re-subscribing on state updates)
  useEffect(() => {
    if (!isSupabaseSession || !activeRawServer || !supabase) return;

    const sb = supabase;
    const serverId = activeRawServer.id;
    const voiceChannelIds = activeVoiceChannelIdsKey ? activeVoiceChannelIdsKey.split(',') : [];

    let dbMap: Record<string, Set<string>> = {};
    let presenceMap: Record<string, Set<string>> = {};
    const recentlyClearedUsers: Record<string, number> = {};

    const publishMergedVoiceUsers = () => {
      const now = Date.now();
      const merged: Record<string, string[]> = {};
      for (const chId of voiceChannelIds) {
        const union = new Set<string>();
        for (const uid of dbMap[chId] ?? []) {
          const clearedAt = recentlyClearedUsers[uid];
          if (clearedAt && now - clearedAt < 6000) continue;
          union.add(uid);
        }
        for (const uid of presenceMap[chId] ?? []) {
          delete recentlyClearedUsers[uid];
          union.add(uid);
        }
        if (union.size > 0) {
          merged[chId] = Array.from(union);
        }
      }
      setVoiceUsersByChannel(merged);
    };

    const purgeUserFromDbMap = (userId: string) => {
      recentlyClearedUsers[userId] = Date.now();
      for (const chId of Object.keys(dbMap)) {
        dbMap[chId]?.delete(userId);
      }
    };

    const loadDbVoiceParticipants = async () => {
      if (voiceChannelIds.length === 0) {
        dbMap = {};
        publishMergedVoiceUsers();
        return;
      }
      try {
        const { data, error } = await sb
          .from('voice_participants')
          .select('room_id, user_id')
          .in('room_id', voiceChannelIds)
          .returns<Array<{ room_id: string; user_id: string }>>();

        if (!error && data) {
          const now = Date.now();
          const nextDb: Record<string, Set<string>> = {};
          for (const row of data) {
            const clearedAt = recentlyClearedUsers[row.user_id];
            if (clearedAt && now - clearedAt < 6000) continue;
            if (!nextDb[row.room_id]) nextDb[row.room_id] = new Set();
            nextDb[row.room_id].add(row.user_id);
          }
          dbMap = nextDb;
          publishMergedVoiceUsers();
        }
      } catch (err) {
        console.warn('Voice participants lookup skipped:', err);
      }
    };

    void loadDbVoiceParticipants();

    const lobbyChannel = sb.channel(`voice-lobby:${serverId}`, {
      config: { presence: { key: currentUserId } },
    });
    voiceLobbyChannelRef.current = lobbyChannel;

    const syncPresence = () => {
      const state = lobbyChannel.presenceState<{ channelId?: string | null }>();
      const nextPresence: Record<string, Set<string>> = {};
      for (const [uid, entries] of Object.entries(state)) {
        const latest = entries[entries.length - 1];
        if (latest?.channelId) {
          delete recentlyClearedUsers[uid];
          if (!nextPresence[latest.channelId]) nextPresence[latest.channelId] = new Set();
          nextPresence[latest.channelId].add(uid);
        } else if (latest) {
          purgeUserFromDbMap(uid);
        }
      }
      presenceMap = nextPresence;
      publishMergedVoiceUsers();
    };

    lobbyChannel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, ({ key }) => {
        if (key) {
          purgeUserFromDbMap(key);
        }
        syncPresence();
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'voice_participants' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { room_id?: string; user_id?: string } | null;
            if (oldRow?.user_id) {
              purgeUserFromDbMap(oldRow.user_id);
              publishMergedVoiceUsers();
            }
            return;
          }
          const newRow = payload.new as { room_id?: string; user_id?: string } | null;
          if (newRow?.room_id && newRow?.user_id && voiceChannelIds.includes(newRow.room_id)) {
            delete recentlyClearedUsers[newRow.user_id];
            if (!dbMap[newRow.room_id]) dbMap[newRow.room_id] = new Set();
            dbMap[newRow.room_id].add(newRow.user_id);
            publishMergedVoiceUsers();
            return;
          }
          void loadDbVoiceParticipants();
        }
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            const connectedHere = voiceChannelIds.includes(connectedVoiceRoomId ?? '');
            await lobbyChannel.track({
              channelId: connectedHere ? connectedVoiceRoomId : null,
            });
          } catch {
            // Ignore transient lobby presence errors
          }
        }
      });

    const handleLobbyUnload = () => {
      try {
        void lobbyChannel.untrack();
      } catch {
        // Ignore unload errors
      }
    };
    window.addEventListener('beforeunload', handleLobbyUnload);
    window.addEventListener('pagehide', handleLobbyUnload);

    return () => {
      window.removeEventListener('beforeunload', handleLobbyUnload);
      window.removeEventListener('pagehide', handleLobbyUnload);
      voiceLobbyChannelRef.current = null;
      try {
        void sb.removeChannel(lobbyChannel);
      } catch {
        // Ignore cleanup errors
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSupabaseSession, activeRawServer?.id, activeVoiceChannelIdsKey, currentUserId]);

  // Update voice-lobby presence track when local user joins/leaves a voice channel
  useEffect(() => {
    const ch = voiceLobbyChannelRef.current;
    if (!ch || !isSupabaseSession) return;
    const connectedHere = activeVoiceChannelIds.includes(connectedVoiceRoomId ?? '');
    try {
      void ch.track({
        channelId: connectedHere ? connectedVoiceRoomId : null,
      });
    } catch {
      // Ignore transient lobby presence errors
    }
  }, [connectedVoiceRoomId, activeVoiceChannelIds, isSupabaseSession]);

  const myRoleInActiveServer: ServerRole = useMemo(() => {
    if (!activeServer) return 'Member';
    if (activeServer.myRole) return activeServer.myRole;
    return activeServer.ownerId === currentUserId ? 'Owner' : 'Member';
  }, [activeServer, currentUserId]);

  const canManageChannels =
    myRoleInActiveServer === 'Owner' || myRoleInActiveServer === 'Admin';
  const canModerateMessages =
    myRoleInActiveServer === 'Owner' ||
    myRoleInActiveServer === 'Admin' ||
    myRoleInActiveServer === 'Moderator';

  const activeDmThread = useMemo(
    () => dmThreads.find((d) => d.id === activeDmId) ?? dmThreads[0] ?? null,
    [dmThreads, activeDmId]
  );

  const activeDmUser = activeDmThread ? usersById[activeDmThread.participantId] : undefined;

  const isActiveDmBlocked = useMemo(() => {
    if (!activeDmThread) return false;
    const participantId = activeDmThread.participantId;
    return (
      blockedByOtherIds.includes(participantId) ||
      friends.some((f) => f.userId === participantId && f.state === 'blocked')
    );
  }, [activeDmThread, blockedByOtherIds, friends]);

  const activeStreamTarget = useMemo<{
    kind: 'channel' | 'dm';
    id: string;
  } | null>(() => {
    if (!isSupabaseSession) return null;
    if (activeView === 'server' && activeChannel?.type === 'text') {
      return { kind: 'channel', id: activeChannel.id };
    }
    if (activeView === 'home' && activeHomeTab === 'dm' && activeDmThread) {
      return { kind: 'dm', id: activeDmThread.id };
    }
    return null;
  }, [isSupabaseSession, activeView, activeChannel, activeHomeTab, activeDmThread]);

  const refreshStreamMessages = useCallback(
    async (
      target: { kind: 'channel' | 'dm'; id: string },
      showSpinner = false,
      query?: string
    ) => {
      if (!isSupabaseSession) return;
      if (showSpinner) setMessagesLoading(true);
      try {
        const list =
          target.kind === 'channel'
            ? await fetchChannelMessages(target.id, currentUserId, query)
            : await fetchDmMessages(target.id, currentUserId, query);
        setMessagesByChannel((prev) => ({ ...prev, [target.id]: list }));

        const pollIds = list
          .map((m) => extractPollId(m.content))
          .filter((id): id is string => Boolean(id));
        if (pollIds.length > 0) {
          const loadedPolls = await fetchPollsByIds(pollIds);
          setPollsById((prev) => ({ ...prev, ...loadedPolls }));
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        if (showSpinner) setMessagesLoading(false);
      }
    },
    [isSupabaseSession, currentUserId]
  );

  useEffect(() => {
    if (!activeStreamTarget || !supabase) return;
    let cancelled = false;
    setTypingUsersMap({});

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void refreshStreamMessages(activeStreamTarget, true, searchQuery);
      }
    }, searchQuery.trim() ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeStreamTarget, searchQuery, refreshStreamMessages]);

  useEffect(() => {
    if (!activeStreamTarget || !supabase) return;

    const msgTable = activeStreamTarget.kind === 'channel' ? 'messages' : 'dm_messages';
    const reactionTable =
      activeStreamTarget.kind === 'channel' ? 'message_reactions' : 'dm_message_reactions';
    const filterColumn = activeStreamTarget.kind === 'channel' ? 'channel_id' : 'thread_id';

    const channel = supabase
      .channel(`room:${activeStreamTarget.kind}:${activeStreamTarget.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: msgTable,
          filter: `${filterColumn}=eq.${activeStreamTarget.id}`,
        },
        (payload) => {
          const newMsg = payload.new as {
            id?: string;
            author_id?: string;
            content?: string;
          } | null;
          if (
            payload.eventType === 'INSERT' &&
            newMsg?.author_id &&
            newMsg.author_id !== currentUserId &&
            typeof newMsg.content === 'string' &&
            effectiveSettings.soundEffects
          ) {
            if (
              newMsg.content.startsWith(SQUAD_PING_PREFIX) &&
              lastChimedSquadPingIdRef.current !== newMsg.id
            ) {
              lastChimedSquadPingIdRef.current = newMsg.id ?? null;
              playUiTone('squad');
            } else if (
              !newMsg.content.startsWith(VOICE_MSG_PREFIX) &&
              !newMsg.content.startsWith(BOT_MSG_PREFIX) &&
              isUserMentionedInContent(newMsg.content, currentUser) &&
              lastChimedMentionMsgIdRef.current !== newMsg.id
            ) {
              lastChimedMentionMsgIdRef.current = newMsg.id ?? null;
              playUiTone('mention');
            }
          }
          void refreshStreamMessages(activeStreamTarget, false, searchQuery);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: reactionTable,
        },
        () => {
          void refreshStreamMessages(activeStreamTarget, false, searchQuery);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'polls',
        },
        (payload) => {
          const row = payload.new as { id?: string } | null;
          if (row?.id) {
            void fetchPollsByIds([row.id])
              .then((map) => {
                setPollsById((prev) => ({ ...prev, ...map }));
              })
              .catch(() => undefined);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'poll_votes',
        },
        (payload) => {
          const newPollId = (payload.new as { poll_id?: string } | null)?.poll_id;
          const oldPollId = (payload.old as { poll_id?: string } | null)?.poll_id;
          const targetPollId = newPollId || oldPollId;
          if (targetPollId) {
            void fetchPollsByIds([targetPollId])
              .then((map) => {
                setPollsById((prev) => ({ ...prev, ...map }));
              })
              .catch(() => undefined);
          }
        }
      )
      .on('broadcast', { event: 'pin-update' }, ({ payload }) => {
        const data = payload as { channelId?: string; pinnedIds?: string[] } | null;
        if (!data?.channelId || !Array.isArray(data.pinnedIds)) return;
        const targetId = data.channelId;
        const nextIds = data.pinnedIds;
        try {
          localStorage.setItem(`mychat_pinned_${targetId}`, JSON.stringify(nextIds));
        } catch {
          // Ignore storage quota errors
        }
        setPinnedIdsByChannel((prev) => ({ ...prev, [targetId]: nextIds }));
        setMessagesByChannel((prev) => ({
          ...prev,
          [targetId]: (prev[targetId] ?? []).map((m) => ({
            ...m,
            pinned: nextIds.includes(m.id),
          })),
        }));
      })
      .subscribe();

    realtimeChannelRef.current = channel;

    return () => {
      realtimeChannelRef.current = null;
      void supabase?.removeChannel(channel);
    };
  }, [activeStreamTarget, currentUserId, searchQuery, refreshStreamMessages]);

  // Dedicated lightweight per-channel Typing Presence + Broadcast channel (`typing:${channelId}`)
  useEffect(() => {
    if (!activeStreamTarget || !supabase) {
      setTypingUsersMap({});
      return;
    }

    const sb = supabase;
    let presenceTyping: Record<string, string> = {};
    let broadcastTyping: Record<string, string> = {};

    const publishMergedTyping = () => {
      setTypingUsersMap({ ...presenceTyping, ...broadcastTyping });
    };

    const typingChannel = sb.channel(`typing:${activeStreamTarget.id}`, {
      config: { presence: { key: currentUserId } },
    });

    typingChannel
      .on('presence', { event: 'sync' }, () => {
        try {
          const state = typingChannel.presenceState<{
            userId?: string;
            username?: string;
            isTyping?: boolean;
          }>();
          const nextPresence: Record<string, string> = {};
          for (const [key, entries] of Object.entries(state)) {
            if (!Array.isArray(entries)) continue;
            for (const entry of entries) {
              const uid = entry.userId || key;
              if (!uid || uid === currentUserId) continue;
              if (entry.isTyping) {
                nextPresence[uid] = entry.username || 'Someone';
              }
            }
          }
          presenceTyping = nextPresence;
          publishMergedTyping();
        } catch {
          // Ignore malformed presence sync states
        }
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const data = payload as {
          userId?: string;
          username?: string;
          displayName?: string;
          isTyping?: boolean;
        };
        if (!data.userId || data.userId === currentUserId) return;

        const typingId = data.userId;
        if (typingTimeoutsRef.current[typingId]) {
          window.clearTimeout(typingTimeoutsRef.current[typingId]);
          delete typingTimeoutsRef.current[typingId];
        }

        if (data.isTyping === false) {
          delete broadcastTyping[typingId];
          delete presenceTyping[typingId];
          publishMergedTyping();
          return;
        }

        broadcastTyping = {
          ...broadcastTyping,
          [typingId]: data.username || data.displayName || 'Someone',
        };
        publishMergedTyping();

        typingTimeoutsRef.current[typingId] = window.setTimeout(() => {
          delete broadcastTyping[typingId];
          delete typingTimeoutsRef.current[typingId];
          publishMergedTyping();
        }, 2800);
      })
      .subscribe();

    typingChannelRef.current = typingChannel;

    return () => {
      typingChannelRef.current = null;
      lastTypingSentRef.current = 0;
      if (localTypingStopTimerRef.current !== null) {
        window.clearTimeout(localTypingStopTimerRef.current);
        localTypingStopTimerRef.current = null;
      }
      for (const timeoutId of Object.values(typingTimeoutsRef.current)) {
        window.clearTimeout(timeoutId);
      }
      typingTimeoutsRef.current = {};
      setTypingUsersMap({});
      void sb.removeChannel(typingChannel);
    };
  }, [activeStreamTarget, currentUserId]);

  const handleTypingActivity = useCallback(
    (isTyping: boolean) => {
      const ch = typingChannelRef.current;
      if (!ch || !isSupabaseSession) return;

      if (localTypingStopTimerRef.current !== null) {
        window.clearTimeout(localTypingStopTimerRef.current);
        localTypingStopTimerRef.current = null;
      }

      const payload = {
        userId: currentUserId,
        username: currentUser.displayName,
        isTyping,
      };

      if (!isTyping) {
        lastTypingSentRef.current = 0;
        void ch.send({ type: 'broadcast', event: 'typing', payload });
        void ch.track(payload).catch(() => undefined);
        return;
      }

      // Auto-clear typing indicator after 2.5s of inactivity
      localTypingStopTimerRef.current = window.setTimeout(() => {
        lastTypingSentRef.current = 0;
        localTypingStopTimerRef.current = null;
        const activeCh = typingChannelRef.current;
        if (!activeCh) return;
        const stopPayload = {
          userId: currentUserId,
          username: currentUser.displayName,
          isTyping: false,
        };
        void activeCh.send({ type: 'broadcast', event: 'typing', payload: stopPayload });
        void activeCh.track(stopPayload).catch(() => undefined);
      }, 2500);

      // Throttle typing broadcasts to once every ~1.5 seconds
      const now = Date.now();
      if (now - lastTypingSentRef.current < 1500) return;
      lastTypingSentRef.current = now;

      void ch.send({ type: 'broadcast', event: 'typing', payload });
      void ch.track(payload).catch(() => undefined);
    },
    [isSupabaseSession, currentUserId, currentUser.displayName]
  );

  const connectedVoiceChannel: ServerChannel | null = useMemo(() => {
    if (!connectedVoiceRoomId) return null;
    for (const srv of servers) {
      const found = srv.channels.find((c) => c.id === connectedVoiceRoomId);
      if (found) return found;
    }
    if (activeCallThreadId && connectedVoiceRoomId === activeCallThreadId) {
      const thread = dmThreads.find((t) => t.id === activeCallThreadId);
      const other = thread ? usersById[thread.participantId] : undefined;
      return {
        id: activeCallThreadId,
        serverId: 'dm',
        name: `Call with ${other?.displayName ?? 'Friend'}`,
        category: 'Direct Call',
        type: 'voice',
        isPrivate: true,
      };
    }
    return null;
  }, [connectedVoiceRoomId, servers, activeCallThreadId, dmThreads, usersById]);

  const activeServerMembers = useMemo(() => {
    if (!activeServer) return [];
    if (activeServer.members && activeServer.members.length > 0) {
      return activeServer.members.map((m) => {
        const effectiveRole: ServerRole =
          m.userId === activeServer.ownerId ? 'Owner' : m.role;
        return m.userId === currentUserId
          ? { ...currentUser, role: effectiveRole }
          : {
              ...m.profile,
              role: effectiveRole,
              status: usersById[m.userId]?.status ?? m.profile.status,
              statusState: usersById[m.userId]?.statusState ?? m.profile.statusState,
              customStatus:
                usersById[m.userId]?.customStatus !== undefined
                  ? usersById[m.userId]?.customStatus
                  : m.profile.customStatus,
            };
      });
    }
    return (activeServer.memberIds ?? [])
      .map((id) => {
        const u = usersById[id];
        if (!u) return undefined;
        return id === activeServer.ownerId ? { ...u, role: 'Owner' as ServerRole } : u;
      })
      .filter((u): u is UserProfile => Boolean(u));
  }, [activeServer, usersById, currentUserId, currentUser]);

  const totalDmUnread = useMemo(
    () => dmThreads.reduce((sum, thread) => sum + thread.unreadCount, 0),
    [dmThreads]
  );

  const handleUpdateProfile = async (patch: Partial<UserProfile>) => {
    if (isSupabaseSession) {
      await updateSupabaseProfile(patch);
      setDbProfilesById((prev) =>
        prev[currentUserId] ? { ...prev, [currentUserId]: { ...prev[currentUserId], ...patch } } : prev
      );
      await loadCommunities();
      return;
    }
    setPreviewUsers((prev) =>
      prev.map((u) => (u.id === currentUserId ? { ...u, ...patch } : u))
    );
  };

  const handleUploadServerIcon = async (file: File): Promise<string> => {
    if (!activeServer) throw new Error('No active server selected.');
    if (isSupabaseSession) {
      const publicUrl = await uploadServerIconImage(activeServer.id, file);
      await updateServerIconInDb(activeServer.id, publicUrl);
      await loadCommunities(activeServer.id, activeChannel?.id);
      return publicUrl;
    }
    const localUrl = URL.createObjectURL(file);
    setPreviewServers((prev) =>
      prev.map((s) => (s.id === activeServer.id ? { ...s, iconUrl: localUrl } : s))
    );
    return localUrl;
  };

  const handleRemoveServerIcon = async () => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await updateServerIconInDb(activeServer.id, null);
      await loadCommunities(activeServer.id, activeChannel?.id);
      return;
    }
    setPreviewServers((prev) =>
      prev.map((s) => (s.id === activeServer.id ? { ...s, iconUrl: undefined } : s))
    );
  };

  const refreshDiscoverServers = useCallback(async () => {
    if (!isSupabaseSession) return;
    setDiscoverLoading(true);
    try {
      const list = await fetchDiscoverableServersInDb();
      setDiscoverServers(list);
    } catch {
      // Keep previous list on transient error
    } finally {
      setDiscoverLoading(false);
    }
  }, [isSupabaseSession]);

  useEffect(() => {
    if (isSupabaseSession && activeView === 'discover') {
      void refreshDiscoverServers();
    }
  }, [isSupabaseSession, activeView, refreshDiscoverServers]);

  const handleUpdateServerDiscover = async (isPublic: boolean, discoverCategory: string) => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await updateServerDiscoverInDb(activeServer.id, isPublic, discoverCategory);
      await loadCommunities(activeServer.id, activeChannel?.id);
      void refreshDiscoverServers();
      return;
    }
    setPreviewServers((prev) =>
      prev.map((s) =>
        s.id === activeServer.id ? { ...s, isPublic, discoverCategory } : s
      )
    );
  };

  const handleUpdateSettings = async (patch: Partial<UserSettings>) => {
    if (isSupabaseSession) {
      await updateSupabaseSettings(patch);
      return;
    }
    setPreviewSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleLogout = async () => {
    setSettingsOpen(false);
    await handleLeaveVoice();
    if (isSupabaseSession) {
      setDbServers([]);
      setDbFriends([]);
      setDbDmThreads([]);
      await signOut();
      return;
    }
    setUiPreviewActive(false);
  };

  const markChannelAsRead = useCallback(
    (channelId: string) => {
      if (!channelId) return;
      const nowIso = new Date().toISOString();
      lastReadAtRef.current = {
        ...lastReadAtRef.current,
        [channelId]: nowIso,
      };
      if (currentUserId) {
        try {
          localStorage.setItem(
            `mychat_last_read_${currentUserId}`,
            JSON.stringify(lastReadAtRef.current)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
      setChannelUnreadMap((prev) => {
        if (!prev[channelId]) return prev;
        const copy = { ...prev };
        delete copy[channelId];
        return copy;
      });
    },
    [currentUserId]
  );

  // Load persisted lastReadAt map on user change
  useEffect(() => {
    if (!currentUserId) {
      lastReadAtRef.current = {};
      setChannelUnreadMap({});
      return;
    }
    try {
      const raw = localStorage.getItem(`mychat_last_read_${currentUserId}`);
      lastReadAtRef.current = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      lastReadAtRef.current = {};
    }
    setBookmarkedMessages(loadBookmarkedMessages(currentUserId));
  }, [currentUserId]);

  useEffect(() => {
    const serverKey = activeServer?.id ?? 'default';
    setAutoRepliesByServer((prev) =>
      prev[serverKey] ? prev : { ...prev, [serverKey]: loadAutoReplyRules(serverKey) }
    );
    setGameUidsByServer((prev) =>
      prev[serverKey] ? prev : { ...prev, [serverKey]: loadServerGameUids(serverKey) }
    );
  }, [activeServer?.id]);

  const activeServerKey = activeServer?.id ?? 'default';
  const activeServerAutoReplies = useMemo(
    () => autoRepliesByServer[activeServerKey] ?? loadAutoReplyRules(activeServerKey),
    [autoRepliesByServer, activeServerKey]
  );
  const activeServerGameUids = useMemo(
    () => gameUidsByServer[activeServerKey] ?? loadServerGameUids(activeServerKey),
    [gameUidsByServer, activeServerKey]
  );
  const bookmarkedMessageIds = useMemo(
    () => bookmarkedMessages.map((item) => item.id),
    [bookmarkedMessages]
  );

  const handleSaveAutoReplies = useCallback(
    (next: AutoReplyRule[]) => {
      setAutoRepliesByServer((prev) => ({ ...prev, [activeServerKey]: next }));
      saveAutoReplyRules(activeServerKey, next);
    },
    [activeServerKey]
  );

  const handleSaveGameUids = useCallback(
    (next: SquadGameUidEntry[]) => {
      setGameUidsByServer((prev) => ({ ...prev, [activeServerKey]: next }));
      saveServerGameUids(activeServerKey, next);
    },
    [activeServerKey]
  );

  const handleToggleBookmarkMessage = useCallback(
    (msg: ChatMessage) => {
      setBookmarkedMessages((prev) => {
        const exists = prev.some((item) => item.id === msg.id);
        const next = exists
          ? prev.filter((item) => item.id !== msg.id)
          : [
              {
                id: msg.id,
                channelLabel:
                  activeView === 'home'
                    ? `@${activeDmUser?.displayName ?? 'DM'}`
                    : `#${activeChannel?.name ?? 'general'}`,
                authorName: usersByIdRef.current[msg.authorId]?.displayName ?? 'Member',
                content: msg.content,
                createdAt: msg.createdAt,
                attachments: msg.attachments,
                savedAt: new Date().toLocaleDateString(),
              },
              ...prev,
            ].slice(0, 80);
        saveBookmarkedMessages(currentUserId, next);
        return next;
      });
    },
    [activeChannel?.name, activeDmUser?.displayName, activeView, currentUserId]
  );

  const handleRemoveBookmark = useCallback(
    (bookmarkId: string) => {
      setBookmarkedMessages((prev) => {
        const next = prev.filter((item) => item.id !== bookmarkId);
        saveBookmarkedMessages(currentUserId, next);
        return next;
      });
    },
    [currentUserId]
  );

  const activeContextRef = useRef({
    activeView,
    activeHomeTab,
    activeDmId: activeDmThread?.id ?? '',
    activeChannelId: activeChannel?.id ?? '',
    activeChannelType: activeChannel?.type ?? 'text',
    currentUser,
  });
  activeContextRef.current = {
    activeView,
    activeHomeTab,
    activeDmId: activeDmThread?.id ?? '',
    activeChannelId: activeChannel?.id ?? '',
    activeChannelType: activeChannel?.type ?? 'text',
    currentUser,
  };

  // Deep-link from URL params (?channel=...&server=... or ?dm=...) or Service Worker notification tap
  const applyNotificationRoute = useCallback(
    (route: { channelId?: string | null; serverId?: string | null; dmThreadId?: string | null }) => {
      if (route.dmThreadId) {
        setActiveView('home');
        setActiveHomeTab('dm');
        setActiveDmId(route.dmThreadId);
        return;
      }
      if (route.channelId) {
        const targetSrv =
          (route.serverId
            ? serversRef.current.find((s) => s.id === route.serverId)
            : undefined) ??
          serversRef.current.find((s) => s.channels.some((c) => c.id === route.channelId));
        if (targetSrv) {
          setActiveServerId(targetSrv.id);
        }
        setActiveView('server');
        setActiveChannelId(route.channelId);
        markChannelAsRead(route.channelId);
      }
    },
    [markChannelAsRead]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const chParam = params.get('channel');
    const srvParam = params.get('server');
    const dmParam = params.get('dm');
    if ((chParam || dmParam) && (serversRef.current.length > 0 || dmThreadsRef.current.length > 0)) {
      applyNotificationRoute({
        channelId: chParam,
        serverId: srvParam,
        dmThreadId: dmParam,
      });
      params.delete('channel');
      params.delete('server');
      params.delete('dm');
      const cleaned = params.toString();
      window.history.replaceState(
        {},
        '',
        cleaned ? `${window.location.pathname}?${cleaned}` : window.location.pathname
      );
    }
  }, [applyNotificationRoute, dbServers.length, dbDmThreads.length]);

  useEffect(() => {
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        channelId?: string | null;
        serverId?: string | null;
        dmThreadId?: string | null;
      } | null;
      if (data?.type === 'MYCHAT_NOTIFICATION_CLICK') {
        applyNotificationRoute(data);
      }
    };
    const onLocalNav = (event: Event) => {
      const detail = (event as CustomEvent<{
        channelId?: string | null;
        serverId?: string | null;
        dmThreadId?: string | null;
      }>).detail;
      if (detail) applyNotificationRoute(detail);
    };

    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    window.addEventListener('mychat-notification-navigate', onLocalNav);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
      window.removeEventListener('mychat-notification-navigate', onLocalNav);
    };
  }, [applyNotificationRoute]);

  // Mark currently active visible text channel as read immediately
  useEffect(() => {
    if (isSupabaseSession && activeView === 'server' && activeChannel?.type === 'text') {
      markChannelAsRead(activeChannel.id);
    }
  }, [isSupabaseSession, activeView, activeChannel?.id, activeChannel?.type, markChannelAsRead]);

  // Hydrate unread counts + listen to incoming messages across all server text channels
  const allServerTextChannelIdsKey = useMemo(
    () =>
      dbServers
        .flatMap((s) => s.channels)
        .filter((c) => c.type === 'text')
        .map((c) => c.id)
        .sort()
        .join(','),
    [dbServers]
  );

  useEffect(() => {
    if (!isSupabaseSession || !supabase || !currentUserId) return;
    const textChannelIds = allServerTextChannelIdsKey
      ? allServerTextChannelIdsKey.split(',').filter(Boolean)
      : [];
    if (textChannelIds.length === 0) return;

    const sb = supabase;
    const channelIdSet = new Set(textChannelIds);
    let cancelled = false;

    const hydrateUnreadCounts = async () => {
      try {
        const nowIso = new Date().toISOString();
        let changedReadMap = false;
        let oldestReadIso = nowIso;

        for (const chId of textChannelIds) {
          if (!lastReadAtRef.current[chId]) {
            lastReadAtRef.current[chId] = nowIso;
            changedReadMap = true;
          }
          if (lastReadAtRef.current[chId] < oldestReadIso) {
            oldestReadIso = lastReadAtRef.current[chId];
          }
        }
        if (changedReadMap) {
          try {
            localStorage.setItem(
              `mychat_last_read_${currentUserId}`,
              JSON.stringify(lastReadAtRef.current)
            );
          } catch {
            // Ignore storage quota errors
          }
        }

        const { data, error } = await sb
          .from('messages')
          .select('channel_id, author_id, content, created_at')
          .in('channel_id', textChannelIds)
          .gt('created_at', oldestReadIso)
          .neq('author_id', currentUserId)
          .limit(300);

        if (cancelled || error || !data) return;

        const nextUnread: Record<string, { count: number; hasMention: boolean }> = {};
        const {
          activeView: curView,
          activeChannelId: curChId,
          activeChannelType: curChType,
          currentUser: me,
        } = activeContextRef.current;

        for (const row of data) {
          if (!row.channel_id || !row.created_at) continue;
          if (curView === 'server' && curChType === 'text' && row.channel_id === curChId) {
            continue;
          }
          const lastRead = lastReadAtRef.current[row.channel_id] ?? nowIso;
          if (row.created_at <= lastRead) continue;

          const content = typeof row.content === 'string' ? row.content : '';
          const mentioned =
            !content.startsWith(BOT_MSG_PREFIX) &&
            !content.startsWith(VOICE_MSG_PREFIX) &&
            isUserMentionedInContent(content, me);

          if (!nextUnread[row.channel_id]) {
            nextUnread[row.channel_id] = { count: 0, hasMention: false };
          }
          nextUnread[row.channel_id].count += 1;
          if (mentioned) nextUnread[row.channel_id].hasMention = true;
        }

        setChannelUnreadMap(nextUnread);
      } catch {
        // Non-blocking unread hydration
      }
    };

    void hydrateUnreadCounts();

    const unreadChannel = sb
      .channel(`unread-channels:${currentUserId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const newMsg = payload.new as {
            channel_id?: string;
            author_id?: string;
            content?: string;
          } | null;
          if (!newMsg?.channel_id || !channelIdSet.has(newMsg.channel_id)) return;
          if (newMsg.author_id === currentUserId) return;

          const {
            activeView: curView,
            activeChannelId: curChId,
            activeChannelType: curChType,
            currentUser: me,
          } = activeContextRef.current;

          const content = typeof newMsg.content === 'string' ? newMsg.content : '';
          const mentioned =
            !content.startsWith(BOT_MSG_PREFIX) &&
            !content.startsWith(VOICE_MSG_PREFIX) &&
            isUserMentionedInContent(content, me);
          const isEventOrPing =
            mentioned ||
            content.startsWith(SQUAD_PING_PREFIX) ||
            content.startsWith(BOT_MSG_PREFIX) ||
            content.startsWith('[BOT_POLL:');

          const isViewingChannel =
            curView === 'server' &&
            curChType === 'text' &&
            newMsg.channel_id === curChId;

          const isHiddenOrOtherChannel =
            document.visibilityState !== 'visible' || !isViewingChannel;

          if (isViewingChannel) {
            markChannelAsRead(newMsg.channel_id);
          } else {
            setChannelUnreadMap((prev) => {
              const cur = prev[newMsg.channel_id!] ?? { count: 0, hasMention: false };
              return {
                ...prev,
                [newMsg.channel_id!]: {
                  count: cur.count + 1,
                  hasMention: cur.hasMention || mentioned,
                },
              };
            });
          }

          const mode = notificationModeRef.current;
          const shouldSystemNotify =
            mode !== 'muted' &&
            (isHiddenOrOtherChannel || isEventOrPing) &&
            (mode === 'all' || isEventOrPing);

          if (shouldSystemNotify) {
            const owningSrv = serversRef.current.find((s) =>
              s.channels.some((c) => c.id === newMsg.channel_id)
            );
            const targetCh = owningSrv?.channels.find((c) => c.id === newMsg.channel_id);
            const senderProfile = newMsg.author_id
              ? usersByIdRef.current[newMsg.author_id]
              : undefined;
            const { title, body } = formatRealtimeMessageNotification({
              senderName: senderProfile?.displayName || 'Teammate',
              contextLabel: `#${targetCh?.name || 'channel'}`,
              content,
            });
            void dispatchSystemNotification({
              title,
              body,
              tag: content.startsWith(SQUAD_PING_PREFIX)
                ? `squad-${newMsg.channel_id}`
                : `channel-${newMsg.channel_id}`,
              channelId: newMsg.channel_id,
              serverId: owningSrv?.id,
            });
          }
        }
      )
      .subscribe();

    const dmNotifChannel = sb
      .channel(`unread-dms:${currentUserId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_messages' },
        (payload) => {
          const newDm = payload.new as {
            thread_id?: string;
            author_id?: string;
            content?: string;
          } | null;
          if (!newDm?.thread_id || newDm.author_id === currentUserId) return;
          const matchingThread = dmThreadsRef.current.find((t) => t.id === newDm.thread_id);
          if (!matchingThread) return;

          void loadFriendsAndDms();

          const { activeView: curView, activeHomeTab: curTab, activeDmId: curDm, currentUser: me } =
            activeContextRef.current;
          const isViewingThisDm =
            document.visibilityState === 'visible' &&
            curView === 'home' &&
            curTab === 'dm' &&
            curDm === newDm.thread_id;

          const content = typeof newDm.content === 'string' ? newDm.content : '';
          const mentioned = isUserMentionedInContent(content, me);
          const isEventOrPing =
            mentioned ||
            content.startsWith(SQUAD_PING_PREFIX) ||
            content.startsWith(BOT_MSG_PREFIX) ||
            content.startsWith('[BOT_POLL:');

          const mode = notificationModeRef.current;
          if (
            mode !== 'muted' &&
            (!isViewingThisDm || isEventOrPing) &&
            (mode === 'all' || isEventOrPing || !isViewingThisDm)
          ) {
            if (mode === 'mentions' && !isEventOrPing && isViewingThisDm) return;
            const senderProfile = newDm.author_id
              ? usersByIdRef.current[newDm.author_id]
              : undefined;
            const { title, body } = formatRealtimeMessageNotification({
              senderName: senderProfile?.displayName || 'Friend',
              contextLabel: 'Direct Message',
              content,
              isDm: true,
            });
            void dispatchSystemNotification({
              title,
              body,
              tag: `dm-${newDm.thread_id}`,
              dmThreadId: newDm.thread_id,
            });
          }
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void sb.removeChannel(unreadChannel);
      void sb.removeChannel(dmNotifChannel);
    };
  }, [isSupabaseSession, currentUserId, allServerTextChannelIdsKey, loadFriendsAndDms, markChannelAsRead]);

  const handleSelectServer = (serverId: string) => {
    setActiveView('server');
    setActiveServerId(serverId);
    setSearchQuery('');
    const target = servers.find((s) => s.id === serverId);
    if (target && target.channels.length > 0) {
      const firstText = target.channels.find((c) => c.type === 'text') ?? target.channels[0];
      setActiveChannelId(firstText.id);
      if (firstText.type === 'text') {
        markChannelAsRead(firstText.id);
      }
    }
    if (!isSupabaseSession) {
      setPreviewServers((prev) =>
        prev.map((s) => (s.id === serverId ? { ...s, unreadCount: undefined } : s))
      );
    }
    setMobileMenuOpen(false);
  };

  const handleSelectChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setSearchQuery('');
    markChannelAsRead(channelId);
    if (!isSupabaseSession && activeServer) {
      setPreviewServers((prev) =>
        prev.map((srv) =>
          srv.id === activeServer.id
            ? {
                ...srv,
                channels: srv.channels.map((ch) =>
                  ch.id === channelId
                    ? { ...ch, unreadCount: undefined, hasMention: false }
                    : ch
                ),
              }
            : srv
        )
      );
    }
    setMobileMenuOpen(false);
  };

  const navigateToMainGeneral = useCallback(() => {
    const targetServer = activeServer ?? servers[0];
    if (!targetServer) {
      setActiveView('server');
      return;
    }
    const generalChannel =
      targetServer.channels.find(
        (c) => c.type === 'text' && c.name.toLowerCase() === 'general'
      ) ??
      targetServer.channels.find((c) => c.type === 'text') ??
      targetServer.channels[0];

    setActiveView('server');
    setActiveServerId(targetServer.id);
    if (generalChannel) {
      setActiveChannelId(generalChannel.id);
      if (generalChannel.type === 'text') {
        markChannelAsRead(generalChannel.id);
      }
    }
    setSearchQuery('');
    setMobileMenuOpen(false);
    setMobileMembersOpen(false);
  }, [activeServer, markChannelAsRead, servers]);

  const handleSelectHubView = useCallback((view: MainNavigationView) => {
    setActiveView(view);
    setSearchQuery('');
    setMobileMenuOpen(false);
    setMobileMembersOpen(false);
  }, []);

  const postMessageToGeneral = useCallback(
    async (content: string) => {
      const targetServer = activeServer ?? servers[0];
      if (!targetServer) return;
      const generalChannel =
        targetServer.channels.find(
          (c) => c.type === 'text' && c.name.toLowerCase() === 'general'
        ) ??
        targetServer.channels.find((c) => c.type === 'text') ??
        targetServer.channels[0];
      if (!generalChannel) return;

      if (isSupabaseSession) {
        const createdMsg = await sendMessageInDb({
          channelId: generalChannel.id,
          authorId: currentUserId,
          content,
        });
        setMessagesByChannel((prev) => {
          const existing = prev[generalChannel.id] ?? [];
          if (existing.some((m) => m.id === createdMsg.id)) return prev;
          return { ...prev, [generalChannel.id]: [...existing, createdMsg] };
        });
        return;
      }

      const nowLabel = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });
      const localMsg: ChatMessage = {
        id: `hub-${Date.now()}`,
        channelId: generalChannel.id,
        authorId: currentUserId,
        content,
        createdAt: nowLabel,
        reactions: [],
      };
      setMessagesByChannel((prev) => ({
        ...prev,
        [generalChannel.id]: [...(prev[generalChannel.id] ?? []), localMsg],
      }));
    },
    [activeServer, currentUserId, isSupabaseSession, servers]
  );

  // Remember the active text channel per server so Back from Voice Lobby returns there
  useEffect(() => {
    if (activeView === 'server' && activeServer?.id && activeChannel?.type === 'text') {
      lastActiveTextChannelByServerRef.current[activeServer.id] = activeChannel.id;
    }
  }, [activeView, activeServer?.id, activeChannel?.id, activeChannel?.type]);

  const exitVoiceLobbyToTextChannel = useCallback(() => {
    const targetServer = activeServer ?? servers[0];
    if (!targetServer) {
      setActiveView('server');
      return;
    }
    const rememberedId = lastActiveTextChannelByServerRef.current[targetServer.id];
    const targetTextChannel =
      (rememberedId
        ? targetServer.channels.find((c) => c.id === rememberedId && c.type === 'text')
        : undefined) ??
      targetServer.channels.find(
        (c) => c.type === 'text' && c.name.toLowerCase() === 'general'
      ) ??
      targetServer.channels.find((c) => c.type === 'text') ??
      targetServer.channels[0];

    setActiveView('server');
    setActiveServerId(targetServer.id);
    if (targetTextChannel) {
      setActiveChannelId(targetTextChannel.id);
      if (targetTextChannel.type === 'text') {
        markChannelAsRead(targetTextChannel.id);
      }
    }
    setCallWithVideo(false);
    setMobileMenuOpen(false);
    setMobileMembersOpen(false);
  }, [activeServer, markChannelAsRead, servers]);

  // Step-by-step Hardware / Gesture / Browser Back Navigation Stack
  const backSnapshotRef = useRef<
    AndroidBackStateSnapshot & { navigateToMainGeneral: () => void }
  >({
    isAuthenticatedUi: false,
    mediaLightboxOpen: false,
    pendingQrToken: null,
    pendingAddFriendTarget: null,
    friendQrScannerOpen: false,
    profilePopoutUser: null,
    mediaGalleryOpen: false,
    searchDrawerOpen: false,
    pinsExpanded: false,
    supportOpen: false,
    createChannelOpen: false,
    createServerOpen: false,
    channelAccessOpen: false,
    settingsOpen: false,
    inviteOpen: false,
    activeCallThreadId: null,
    activeView: 'server',
    activeChannelType: 'text',
    mobileMenuOpen: false,
    mobileMembersOpen: false,
    hasMainServer: false,
    navigateToMainGeneral: () => {},
  });

  backSnapshotRef.current = {
    isAuthenticatedUi:
      !authLoading &&
      (isConfigured ? Boolean(session && !isRecoveryMode && authProfile) : uiPreviewActive),
    mediaLightboxOpen,
    pendingQrToken,
    pendingAddFriendTarget,
    friendQrScannerOpen,
    profilePopoutUser,
    mediaGalleryOpen,
    searchDrawerOpen,
    pinsExpanded,
    supportOpen,
    createChannelOpen,
    createServerOpen,
    channelAccessOpen,
    settingsOpen,
    inviteOpen,
    activeCallThreadId,
    activeView,
    activeChannelType: activeChannel?.type ?? 'text',
    mobileMenuOpen,
    mobileMembersOpen,
    hasMainServer: Boolean(activeServer ?? servers[0]),
    navigateToMainGeneral,
  };

  const hasActiveBackStepTarget =
    mediaLightboxOpen ||
    Boolean(pendingQrToken) ||
    Boolean(pendingAddFriendTarget) ||
    friendQrScannerOpen ||
    Boolean(profilePopoutUser) ||
    settingsOpen ||
    supportOpen ||
    inviteOpen ||
    channelAccessOpen ||
    createChannelOpen ||
    createServerOpen ||
    mediaGalleryOpen ||
    searchDrawerOpen ||
    pinsExpanded ||
    mobileMenuOpen ||
    mobileMembersOpen ||
    Boolean(activeCallThreadId) ||
    activeView !== 'server' ||
    activeChannel?.type === 'voice';

  const historySyncKey = [
    mediaLightboxOpen,
    friendQrScannerOpen,
    Boolean(pendingAddFriendTarget),
    Boolean(profilePopoutUser),
    mediaGalleryOpen,
    searchDrawerOpen,
    pinsExpanded,
    mobileMenuOpen,
    mobileMembersOpen,
    settingsOpen,
    supportOpen,
    inviteOpen,
    channelAccessOpen,
    createChannelOpen,
    createServerOpen,
    activeCallThreadId ?? '',
    activeView,
    activeChannel?.id ?? '',
  ].join('|');

  const { exitBackToast } = useAndroidBackButton({
    snapshot: backSnapshotRef.current,
    handlers: {
      closeMediaLightbox: () => setMediaLightboxOpen(false),
      closePendingQrToken: () => setPendingQrToken(null),
      closeFriendQrScanner: () => setFriendQrScannerOpen(false),
      closePendingAddFriend: () => {
        setPendingAddFriendTarget(null);
        setAddFriendModalFeedback(null);
      },
      closeProfilePopout: () => setProfilePopoutUser(null),
      closeMediaGallery: () => setMediaGalleryOpen(false),
      closeSearchDrawer: () => setSearchDrawerOpen(false),
      closePinsExpanded: () => setPinsExpanded(false),
      closeSupportModal: () => setSupportOpen(false),
      closeCreateChannelModal: () => setCreateChannelOpen(false),
      closeCreateServerModal: () => setCreateServerOpen(false),
      closeChannelAccessModal: () => setChannelAccessOpen(false),
      closeUserSettings: () => setSettingsOpen(false),
      closeServerSettings: () => setInviteOpen(false),
      exitDmCall: () => {
        setActiveCallThreadId(null);
        setCallWithVideo(false);
      },
      exitVoiceLobbyToTextChannel,
      closeMobileSidebar: () => setMobileMenuOpen(false),
      closeMobileMembers: () => setMobileMembersOpen(false),
      navigateToMainGeneral,
    },
    historySyncKey,
    hasActiveStepTarget: hasActiveBackStepTarget,
  });

  // Global keyboard shortcuts (Ctrl + K Quick Jump, Ctrl + M Mute/Unmute, Esc Close Modal)
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const s = backSnapshotRef.current;
      if (!s.isAuthenticatedUi) return;

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl?.closest('[data-keybind-capture="true"]')) return;

      const { shortcuts } = userPrefsRef.current;

      if (matchesShortcut(e, shortcuts.closeModal)) {
        if (s.mediaLightboxOpen) {
          e.preventDefault();
          setMediaLightboxOpen(false);
          return;
        }
        if (s.pendingQrToken) {
          e.preventDefault();
          setPendingQrToken(null);
          return;
        }
        if (s.friendQrScannerOpen) {
          e.preventDefault();
          setFriendQrScannerOpen(false);
          return;
        }
        if (s.pendingAddFriendTarget) {
          e.preventDefault();
          setPendingAddFriendTarget(null);
          setAddFriendModalFeedback(null);
          return;
        }
        if (s.profilePopoutUser) {
          e.preventDefault();
          setProfilePopoutUser(null);
          return;
        }
        if (s.settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
          return;
        }
        if (s.supportOpen) {
          e.preventDefault();
          setSupportOpen(false);
          return;
        }
        if (s.inviteOpen) {
          e.preventDefault();
          setInviteOpen(false);
          return;
        }
        if (s.channelAccessOpen) {
          e.preventDefault();
          setChannelAccessOpen(false);
          return;
        }
        if (s.createChannelOpen) {
          e.preventDefault();
          setCreateChannelOpen(false);
          return;
        }
        if (s.createServerOpen) {
          e.preventDefault();
          setCreateServerOpen(false);
          return;
        }
        if (s.mediaGalleryOpen) {
          e.preventDefault();
          setMediaGalleryOpen(false);
          return;
        }
        if (s.searchDrawerOpen) {
          e.preventDefault();
          setSearchDrawerOpen(false);
          return;
        }
        if (s.pinsExpanded) {
          e.preventDefault();
          setPinsExpanded(false);
          return;
        }
        if (s.mobileMenuOpen) {
          e.preventDefault();
          setMobileMenuOpen(false);
          return;
        }
        if (s.mobileMembersOpen) {
          e.preventDefault();
          setMobileMembersOpen(false);
        }
        return;
      }

      if (matchesShortcut(e, shortcuts.quickJump)) {
        e.preventDefault();
        if (
          (s.activeView === 'server' && s.activeChannelType === 'text') ||
          s.activeView === 'home'
        ) {
          setSearchDrawerOpen((v) => !v);
        } else {
          setActiveView('discover');
        }
        return;
      }

      if (matchesShortcut(e, shortcuts.toggleMute)) {
        const isTyping =
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.isContentEditable);
        if (isTyping) return;
        e.preventDefault();
        setVoiceMuted((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
    };
  }, []);

  const handleOpenOrCreateDmByUserId = async (userId: string): Promise<string | null> => {
    if (userId === currentUserId) return null;

    if (isSupabaseSession) {
      const threadId = await getOrCreateDmThreadInDb(currentUserId, userId);
      await loadFriendsAndDms();
      setActiveView('home');
      setActiveHomeTab('dm');
      setActiveDmId(threadId);
      setSearchQuery('');
      setMobileMenuOpen(false);
      return threadId;
    }

    setActiveView('home');
    setActiveHomeTab('dm');
    setSearchQuery('');
    const existing = previewDmThreads.find((t) => t.participantId === userId);
    if (existing) {
      setActiveDmId(existing.id);
      setPreviewDmThreads((prev) =>
        prev.map((t) => (t.id === existing.id ? { ...t, unreadCount: 0 } : t))
      );
      setMobileMenuOpen(false);
      return existing.id;
    }
    const newId = `dm-${userId}`;
    const newThread: DirectMessageThread = {
      id: newId,
      participantId: userId,
      unreadCount: 0,
      lastMessagePreview: 'Started a direct conversation',
      lastMessageTime: 'Now',
    };
    setPreviewDmThreads((prev) => [newThread, ...prev]);
    setActiveDmId(newId);
    setMobileMenuOpen(false);
    return newId;
  };

  const handleSelectDmThread = (threadId: string) => {
    setActiveView('home');
    setActiveHomeTab('dm');
    setActiveDmId(threadId);
    setSearchQuery('');
    setMobileMenuOpen(false);
  };

  const currentStreamId =
    activeView === 'server'
      ? (activeChannel?.id ?? 'none')
      : activeHomeTab === 'dm'
        ? (activeDmThread?.id ?? 'none')
        : 'friends';

  useEffect(() => {
    setMediaGalleryOpen(false);
    setSearchDrawerOpen(false);
    setJumpToMessageId(null);
    if (!currentStreamId || currentStreamId === 'none' || currentStreamId === 'friends') return;
    try {
      const raw = localStorage.getItem(`mychat_pinned_${currentStreamId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const clean = parsed.filter((id): id is string => typeof id === 'string');
          setPinnedIdsByChannel((prev) => ({ ...prev, [currentStreamId]: clean }));
        }
      }
    } catch {
      // Ignore malformed local pinned cache
    }
  }, [currentStreamId]);

  const currentStreamMessages = messagesByChannel[currentStreamId] ?? [];
  const currentStreamMediaCount = currentStreamMessages.reduce((acc, m) => {
    const voiceBonus =
      typeof m.content === 'string' && m.content.trim().startsWith(VOICE_MSG_PREFIX) ? 1 : 0;
    return acc + voiceBonus + (m.attachments?.length ?? 0);
  }, 0);
  const currentStreamPinnedCount = (() => {
    const set = new Set<string>(pinnedIdsByChannel[currentStreamId] ?? []);
    for (const m of currentStreamMessages) {
      if (m.pinned) set.add(m.id);
    }
    return set.size;
  })();

  const handleJumpToSearchResult = useCallback(
    (msg: ChatMessage) => {
      if (!msg?.id || !currentStreamId || currentStreamId === 'none' || currentStreamId === 'friends') {
        return;
      }
      setMessagesByChannel((prev) => {
        const list = prev[currentStreamId] ?? [];
        if (list.some((m) => m.id === msg.id)) return prev;
        return {
          ...prev,
          [currentStreamId]: [msg, ...list],
        };
      });
      setJumpToMessageId(msg.id);
    },
    [currentStreamId]
  );

  const handleSendMessage = async (
    content: string,
    replyToId?: string,
    files?: File[]
  ) => {
    if (isSupabaseSession && activeStreamTarget) {
      if (activeStreamTarget.kind === 'dm' && isActiveDmBlocked) {
        throw new Error('You cannot send messages because this conversation is blocked.');
      }

      const uploadedAttachments =
        files && files.length > 0
          ? await uploadChannelFiles(activeStreamTarget.id, currentUserId, files)
          : undefined;

      const createdMsg =
        activeStreamTarget.kind === 'channel'
          ? await sendMessageInDb({
              channelId: activeStreamTarget.id,
              authorId: currentUserId,
              content,
              replyToId,
              attachments: uploadedAttachments,
            })
          : await sendDmMessageInDb({
              threadId: activeStreamTarget.id,
              authorId: currentUserId,
              content,
              replyToId,
              attachments: uploadedAttachments,
            });

      setMessagesByChannel((prev) => {
        const existing = prev[activeStreamTarget.id] ?? [];
        if (existing.some((m) => m.id === createdMsg.id)) return prev;
        return { ...prev, [activeStreamTarget.id]: [...existing, createdMsg] };
      });

      if (activeStreamTarget.kind === 'channel') {
        const trimmedLower = content.trim().toLowerCase();
        const matchedRule =
          trimmedLower && !trimmedLower.startsWith(BOT_MSG_PREFIX.toLowerCase())
            ? activeServerAutoReplies.find((rule) => {
                const trigger = rule.trigger.trim().toLowerCase();
                return (
                  rule.enabled &&
                  trigger.length > 0 &&
                  (trimmedLower === trigger || trimmedLower.startsWith(`${trigger} `))
                );
              })
            : undefined;

        if (matchedRule) {
          const botToken = formatBotMessageToken({
            botId: 'mychat-bot',
            kind: 'auto-reply',
            triggeredBy: currentUser.displayName,
            title: `${matchedRule.trigger} • Auto-Reply`,
            body: matchedRule.response,
            metaPairs: [
              { label: 'Created By', value: matchedRule.createdBy || 'Owner' },
            ],
          });
          const botMsg = await sendMessageInDb({
            channelId: activeStreamTarget.id,
            authorId: currentUserId,
            content: botToken,
          });
          setMessagesByChannel((prev) => {
            const existing = prev[activeStreamTarget.id] ?? [];
            if (existing.some((m) => m.id === botMsg.id)) return prev;
            return { ...prev, [activeStreamTarget.id]: [...existing, botMsg] };
          });
        }
      }

      if (activeStreamTarget.kind === 'dm') {
        void loadFriendsAndDms();
      }
      return;
    }

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const localAttachments: Attachment[] | undefined =
      files && files.length > 0
        ? files.map((file, idx) => ({
            id: `att-${Date.now()}-${idx}`,
            name: file.name,
            size: `${Math.max(1, Math.round(file.size / 1024))} KB`,
            type: file.type.startsWith('image/') ? 'image' : 'file',
            url: URL.createObjectURL(file),
          }))
        : undefined;

    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      channelId: currentStreamId,
      authorId: currentUserId,
      content,
      createdAt: nowLabel,
      replyToId,
      reactions: [],
      attachments: localAttachments,
    };

    setMessagesByChannel((prev) => {
      const nextList = [...(prev[currentStreamId] ?? []), newMsg];
      if (activeView === 'server') {
        const trimmedLower = content.trim().toLowerCase();
        const matchedRule =
          trimmedLower && !trimmedLower.startsWith(BOT_MSG_PREFIX.toLowerCase())
            ? activeServerAutoReplies.find((rule) => {
                const trigger = rule.trigger.trim().toLowerCase();
                return (
                  rule.enabled &&
                  trigger.length > 0 &&
                  (trimmedLower === trigger || trimmedLower.startsWith(`${trigger} `))
                );
              })
            : undefined;
        if (matchedRule) {
          nextList.push({
            id: `msg-bot-${Date.now() + 1}`,
            channelId: currentStreamId,
            authorId: currentUserId,
            content: formatBotMessageToken({
              botId: 'mychat-bot',
              kind: 'auto-reply',
              triggeredBy: currentUser.displayName,
              title: `${matchedRule.trigger} • Auto-Reply`,
              body: matchedRule.response,
              metaPairs: [
                { label: 'Created By', value: matchedRule.createdBy || 'Owner' },
              ],
            }),
            createdAt: nowLabel,
            reactions: [],
          });
        }
      }
      return {
        ...prev,
        [currentStreamId]: nextList,
      };
    });

    if (activeView === 'home' && activeHomeTab === 'dm') {
      setPreviewDmThreads((prev) =>
        prev.map((t) =>
          t.id === activeDmId
            ? { ...t, lastMessagePreview: content, lastMessageTime: nowLabel }
            : t
        )
      );
    }
  };

  const handleSendVoiceMessage = async (params: {
    blob: Blob;
    durationSec: number;
    waveform: number[];
    replyToId?: string;
  }) => {
    const wavBlob =
      params.blob.type === 'audio/wav'
        ? params.blob
        : await convertAudioBlobToWav(params.blob, VOICE_WAV_SAMPLE_RATE);

    const file = new File([wavBlob], `voice-${Date.now()}.wav`, {
      type: 'audio/wav',
    });

    if (isSupabaseSession && activeStreamTarget && activeStreamTarget.kind === 'channel') {
      try {
        const uploaded = await uploadChannelFiles(
          activeStreamTarget.id,
          currentUserId,
          [file]
        );
        const signedUrl = uploaded[0]?.url ?? '';
        const storagePath = uploaded[0]?.path;
        if (isValidVoiceAudioUrl(signedUrl) || storagePath) {
          const token = formatVoiceMessageToken({
            url: isValidVoiceAudioUrl(signedUrl) ? signedUrl : '',
            storagePath,
            durationSec: params.durationSec,
            mimeType: 'audio/wav',
            waveform: params.waveform,
          });
          const createdMsg = await sendMessageInDb({
            channelId: activeStreamTarget.id,
            authorId: currentUserId,
            content: token,
            replyToId: params.replyToId,
            attachments: uploaded,
          });

          setMessagesByChannel((prev) => {
            const existing = prev[activeStreamTarget.id] ?? [];
            if (existing.some((m) => m.id === createdMsg.id)) return prev;
            return { ...prev, [activeStreamTarget.id]: [...existing, createdMsg] };
          });
          return;
        }
      } catch {
        // Fall through cleanly to inline base64 WAV data URI if Storage upload is unavailable
      }
    }

    const dataUrl = await blobToDataUrl(wavBlob);
    const fallbackToken = formatVoiceMessageToken({
      url: dataUrl,
      durationSec: params.durationSec,
      mimeType: 'audio/wav',
      waveform: params.waveform,
    });
    await handleSendMessage(fallbackToken, params.replyToId);
  };

  const createPollAndSend = async (
    params: {
      question: string;
      options: PollOption[];
      allowMultiple: boolean;
    },
    formatToken: (pollId: string) => string
  ) => {
    if (isSupabaseSession && activeStreamTarget) {
      const created = await createPollInDb({
        channelId:
          activeStreamTarget.kind === 'channel' ? activeStreamTarget.id : undefined,
        dmConversationId:
          activeStreamTarget.kind === 'dm' ? activeStreamTarget.id : undefined,
        createdBy: currentUserId,
        question: params.question,
        options: params.options,
        allowMultiple: params.allowMultiple,
      });
      setPollsById((prev) => ({ ...prev, [created.id]: created }));
      await handleSendMessage(formatToken(created.id));
      return;
    }

    const localPollId = `poll-${Date.now()}`;
    const localPoll: Poll = {
      id: localPollId,
      channelId:
        activeView === 'server' ? activeChannel?.id : undefined,
      dmConversationId:
        activeView === 'home' && activeHomeTab === 'dm'
          ? activeDmThread?.id
          : undefined,
      createdBy: currentUserId,
      question: params.question,
      options: params.options,
      allowMultiple: params.allowMultiple,
      createdAt: new Date().toISOString(),
      votes: [],
    };
    setPollsById((prev) => ({ ...prev, [localPollId]: localPoll }));
    await handleSendMessage(formatToken(localPollId));
  };

  const handleCreatePoll = (params: {
    question: string;
    options: PollOption[];
    allowMultiple: boolean;
  }) => createPollAndSend(params, formatPollMessageToken);

  const handleCreateBotPoll = (params: {
    question: string;
    options: PollOption[];
    allowMultiple: boolean;
  }) => createPollAndSend(params, formatBotPollMessageToken);

  const handleVotePoll = async (
    pollId: string,
    optionId: string,
    allowMultiple: boolean
  ) => {
    setPollsById((prev) => {
      const target = prev[pollId];
      if (!target) return prev;
      const already = target.votes.some(
        (v) => v.userId === currentUserId && v.optionId === optionId
      );
      let nextVotes = target.votes;
      if (already) {
        nextVotes = nextVotes.filter(
          (v) => !(v.userId === currentUserId && v.optionId === optionId)
        );
      } else {
        if (!allowMultiple) {
          nextVotes = nextVotes.filter((v) => v.userId !== currentUserId);
        }
        nextVotes = [
          ...nextVotes,
          {
            id: `optvote-${Date.now()}`,
            pollId,
            userId: currentUserId,
            optionId,
          },
        ];
      }
      return { ...prev, [pollId]: { ...target, votes: nextVotes } };
    });

    if (isSupabaseSession) {
      await togglePollVoteInDb({
        pollId,
        userId: currentUserId,
        optionId,
        allowMultiple,
      });
      const updated = await fetchPollsByIds([pollId]);
      setPollsById((prev) => ({ ...prev, ...updated }));
    }
  };

  const handleEditMessage = async (messageId: string, content: string) => {
    setMessagesByChannel((prev) => ({
      ...prev,
      [currentStreamId]: (prev[currentStreamId] ?? []).map((m) =>
        m.id === messageId ? { ...m, content, edited: true } : m
      ),
    }));

    if (isSupabaseSession && activeStreamTarget) {
      if (activeStreamTarget.kind === 'channel') {
        await editMessageInDb(messageId, content);
      } else {
        await editDmMessageInDb(messageId, content);
      }
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setMessagesByChannel((prev) => ({
      ...prev,
      [currentStreamId]: (prev[currentStreamId] ?? []).filter((m) => m.id !== messageId),
    }));
    setPinnedIdsByChannel((prev) => {
      const cur = prev[currentStreamId] ?? [];
      if (!cur.includes(messageId)) return prev;
      const next = cur.filter((id) => id !== messageId);
      try {
        localStorage.setItem(`mychat_pinned_${currentStreamId}`, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return { ...prev, [currentStreamId]: next };
    });

    if (isSupabaseSession && activeStreamTarget) {
      if (activeStreamTarget.kind === 'channel') {
        await deleteMessageInDb(messageId);
      } else {
        await deleteDmMessageInDb(messageId);
      }
    }
  };

  const handleTogglePinMessage = async (messageId: string, nextPinned: boolean) => {
    const targetStream = currentStreamId;
    const streamMsgs = messagesByChannel[targetStream] ?? [];
    const curSet = new Set<string>(pinnedIdsByChannel[targetStream] ?? []);
    for (const m of streamMsgs) {
      if (m.pinned) curSet.add(m.id);
    }
    if (nextPinned) curSet.add(messageId);
    else curSet.delete(messageId);
    const nextPinnedIds = Array.from(curSet);

    try {
      localStorage.setItem(`mychat_pinned_${targetStream}`, JSON.stringify(nextPinnedIds));
    } catch {
      // Ignore storage quota errors
    }

    setPinnedIdsByChannel((prev) => ({ ...prev, [targetStream]: nextPinnedIds }));
    setMessagesByChannel((prev) => ({
      ...prev,
      [targetStream]: (prev[targetStream] ?? []).map((m) =>
        m.id === messageId ? { ...m, pinned: nextPinned } : m
      ),
    }));

    if (realtimeChannelRef.current) {
      void realtimeChannelRef.current.send({
        type: 'broadcast',
        event: 'pin-update',
        payload: { channelId: targetStream, pinnedIds: nextPinnedIds },
      });
    }

    if (isSupabaseSession && activeStreamTarget) {
      try {
        if (activeStreamTarget.kind === 'channel') {
          await setMessagePinnedInDb(messageId, nextPinned);
        } else {
          await setDmMessagePinnedInDb(messageId, nextPinned);
        }
      } catch {
        // Realtime broadcast + localStorage persistence remain active even if SQL migration is pending
      }
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const currentMessages = messagesByChannel[currentStreamId] ?? [];
    const target = currentMessages.find((m) => m.id === messageId);
    const existingReaction = target?.reactions.find((r) => r.emoji === emoji);
    const currentlyReacted = Boolean(existingReaction?.reactedByMe);

    setMessagesByChannel((prev) => ({
      ...prev,
      [currentStreamId]: (prev[currentStreamId] ?? []).map((m) => {
        if (m.id !== messageId) return m;
        const found = m.reactions.find((r) => r.emoji === emoji);
        if (!found) {
          return {
            ...m,
            reactions: [...m.reactions, { emoji, count: 1, reactedByMe: true }],
          };
        }
        const nextReactions = m.reactions
          .map((r) => {
            if (r.emoji !== emoji) return r;
            const nextCount = r.reactedByMe ? r.count - 1 : r.count + 1;
            return { ...r, count: nextCount, reactedByMe: !r.reactedByMe };
          })
          .filter((r) => r.count > 0);
        return { ...m, reactions: nextReactions };
      }),
    }));

    if (isSupabaseSession && activeStreamTarget) {
      if (activeStreamTarget.kind === 'channel') {
        await toggleReactionInDb(messageId, currentUserId, emoji, currentlyReacted);
      } else {
        await toggleDmReactionInDb(messageId, currentUserId, emoji, currentlyReacted);
      }
    }
  };

  // Stage 3 Community Mutations
  const handleCreateServer = async (
    name: string,
    description: string,
    iconColor: string
  ) => {
    if (isSupabaseSession) {
      const newServerId = await createServerInDb({ name, description, iconColor });
      setActiveView('server');
      await loadCommunities(newServerId);
      return;
    }

    const id = `srv-${Date.now()}`;
    const generalId = `ch-${Date.now()}-gen`;
    const voiceId = `ch-${Date.now()}-voice`;
    const initials = name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('');

    const newServer: Server = {
      id,
      name,
      shortName: initials || 'MC',
      description,
      iconColor,
      inviteCode: `${initials || 'MY'}-${Math.floor(1000 + Math.random() * 9000)}`,
      ownerId: currentUserId,
      memberCount: 1,
      memberIds: [currentUserId],
      myRole: 'Owner',
      channels: [
        {
          id: generalId,
          serverId: id,
          name: 'general',
          category: 'Text Channels',
          type: 'text',
          isPrivate: false,
          topic: description,
        },
        {
          id: voiceId,
          serverId: id,
          name: 'Voice Lobby',
          category: 'Voice Rooms',
          type: 'voice',
          isPrivate: false,
          activeVoiceUserIds: [],
        },
      ],
    };

    setPreviewServers((prev) => [...prev, newServer]);
    setActiveView('server');
    setActiveServerId(id);
    setActiveChannelId(generalId);
  };

  const triggerModGuardWelcome = useCallback(
    async (server: Server, memberName: string) => {
      if (!isSupabaseSession || !server?.id) return;
      const welcomeChannel =
        server.channels.find(
          (c) => c.type === 'text' && c.name.toLowerCase() === 'general'
        ) ?? server.channels.find((c) => c.type === 'text');
      if (!welcomeChannel) return;

      const welcomeKey = `mychat_welcomed_${currentUserId}_${server.id}`;
      try {
        if (localStorage.getItem(welcomeKey)) return;
        localStorage.setItem(welcomeKey, '1');
      } catch {
        // Proceed cleanly even if storage is unavailable
      }

      try {
        const token = buildWelcomeBotMessageToken({
          serverName: server.name,
          memberName,
        });
        const createdMsg = await sendMessageInDb({
          channelId: welcomeChannel.id,
          authorId: currentUserId,
          content: token,
        });
        setMessagesByChannel((prev) => {
          const existing = prev[welcomeChannel.id] ?? [];
          if (existing.some((m) => m.id === createdMsg.id)) return prev;
          return { ...prev, [welcomeChannel.id]: [...existing, createdMsg] };
        });
      } catch {
        // Non-blocking welcome banner
      }
    },
    [currentUserId, isSupabaseSession]
  );

  // Automatic Mod Guard greeting for brand-new accounts on their first login
  useEffect(() => {
    if (!isSupabaseSession || !session?.user || !authProfile || dbServers.length === 0) {
      return;
    }
    const firstLoginKey = `mychat_first_login_welcomed_${authProfile.id}`;
    try {
      if (localStorage.getItem(firstLoginKey)) return;
      const createdAtMs = session.user.created_at
        ? new Date(session.user.created_at).getTime()
        : 0;
      const isFreshAccount =
        Number.isFinite(createdAtMs) &&
        createdAtMs > 0 &&
        Date.now() - createdAtMs < 15 * 60 * 1000;
      if (!isFreshAccount) {
        localStorage.setItem(firstLoginKey, '1');
        return;
      }
      localStorage.setItem(firstLoginKey, '1');
    } catch {
      return;
    }

    void triggerModGuardWelcome(dbServers[0], authProfile.displayName);
  }, [authProfile, dbServers, isSupabaseSession, session?.user, triggerModGuardWelcome]);

  const handleJoinServer = async (inviteCode: string): Promise<string | null> => {
    if (isSupabaseSession) {
      try {
        const joinedServerId = await joinServerByInviteInDb(inviteCode);
        setActiveView('server');
        const loadedServers = await loadCommunities(joinedServerId);
        const joinedServer = loadedServers.find((s) => s.id === joinedServerId);
        if (joinedServer) {
          void triggerModGuardWelcome(joinedServer, currentUser.displayName);
        }
        return null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Unable to join server.';
      }
    }

    if (!inviteCode) return 'Please enter an invite code.';
    const match = previewServers.find(
      (s) => s.inviteCode.toLowerCase() === inviteCode.toLowerCase()
    );
    if (match) {
      handleSelectServer(match.id);
      return null;
    }
    return 'No preview server matched that invite code.';
  };

  const handleCreateChannel = async (
    name: string,
    type: 'text' | 'voice',
    isPrivate: boolean,
    allowedUserIds: string[]
  ) => {
    if (!activeServer) return;

    if (isSupabaseSession) {
      const newChannelId = await createChannelInDb({
        serverId: activeServer.id,
        name,
        type,
        isPrivate,
        createdBy: currentUserId,
        allowedUserIds,
      });
      await loadCommunities(activeServer.id, newChannelId);
      return;
    }

    const newId = `ch-${Date.now()}`;
    const category =
      type === 'voice'
        ? 'Voice & Video'
        : isPrivate
          ? 'Private Channels'
          : 'Text Channels';

    setPreviewServers((prev) =>
      prev.map((srv) =>
        srv.id === activeServer.id
          ? {
              ...srv,
              channels: [
                ...srv.channels,
                {
                  id: newId,
                  serverId: srv.id,
                  name,
                  category,
                  type,
                  isPrivate,
                  topic:
                    type === 'text'
                      ? `Channel #${name}${isPrivate ? ' (Private)' : ''}`
                      : undefined,
                  activeVoiceUserIds: type === 'voice' ? [] : undefined,
                  allowedMemberIds: isPrivate ? allowedUserIds : undefined,
                },
              ],
            }
          : srv
      )
    );
    setActiveChannelId(newId);
  };

  const handleDeleteChannel = async (channelId: string) => {
    if (!activeServer) return;
    if (connectedVoiceRoomId === channelId) {
      await handleLeaveVoice();
    }
    if (isSupabaseSession) {
      await deleteChannelInDb(channelId);
      await loadCommunities(activeServer.id);
      return;
    }
    setPreviewServers((prev) =>
      prev.map((srv) =>
        srv.id === activeServer.id
          ? { ...srv, channels: srv.channels.filter((c) => c.id !== channelId) }
          : srv
      )
    );
  };

  const handleChangeMemberRole = async (userId: string, role: ServerRole) => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await updateMemberRoleInDb(activeServer.id, userId, role);
      await loadCommunities(activeServer.id, activeChannel?.id);
      return;
    }
    setPreviewUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
  };

  const handleKickMember = async (userId: string) => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await removeMemberFromServerInDb(activeServer.id, userId);
      await loadCommunities(activeServer.id, activeChannel?.id);
      return;
    }
    setPreviewServers((prev) =>
      prev.map((srv) =>
        srv.id === activeServer.id
          ? {
              ...srv,
              memberIds: srv.memberIds.filter((id) => id !== userId),
              memberCount: Math.max(1, srv.memberCount - 1),
            }
          : srv
      )
    );
  };

  const handleRegenerateInvite = async () => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await regenerateInviteInDb(activeServer.id);
      await loadCommunities(activeServer.id, activeChannel?.id);
      return;
    }
    setPreviewServers((prev) =>
      prev.map((srv) =>
        srv.id === activeServer.id
          ? { ...srv, inviteCode: `${srv.shortName}-${Math.floor(1000 + Math.random() * 9000)}` }
          : srv
      )
    );
  };

  const handleLeaveServer = async () => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await removeMemberFromServerInDb(activeServer.id, currentUserId);
      setInviteOpen(false);
      await loadCommunities();
      return;
    }
    setInviteOpen(false);
  };

  const handleDeleteServer = async () => {
    if (!activeServer) return;
    if (isSupabaseSession) {
      await deleteServerInDb(activeServer.id);
      setInviteOpen(false);
      await loadCommunities();
      return;
    }
    setPreviewServers((prev) => prev.filter((s) => s.id !== activeServer.id));
    setInviteOpen(false);
  };

  const handleSavePrivateChannelAccess = async (
    channelId: string,
    allowedUserIds: string[]
  ) => {
    if (!activeServer || !activeChannel) return;
    if (isSupabaseSession) {
      await syncPrivateChannelMembersInDb(
        channelId,
        activeChannel.allowedMemberIds ?? [],
        allowedUserIds
      );
      await loadCommunities(activeServer.id, channelId);
      return;
    }
    setPreviewServers((prev) =>
      prev.map((srv) =>
        srv.id === activeServer.id
          ? {
              ...srv,
              channels: srv.channels.map((ch) =>
                ch.id === channelId ? { ...ch, allowedMemberIds: allowedUserIds } : ch
              ),
            }
          : srv
      )
    );
  };

  // Stage 5 Friends handlers
  const handleSendFriendRequest = async (username: string): Promise<string> => {
    if (isSupabaseSession) {
      const msg = await sendFriendRequestByUsername(currentUserId, username);
      await loadFriendsAndDms();
      return msg;
    }

    const target = previewUsers.find(
      (u) => u.username.toLowerCase() === username.toLowerCase() && u.id !== currentUserId
    );
    if (!target) {
      return `No preview user found matching "${username}".`;
    }
    const existing = previewFriends.find((f) => f.userId === target.id);
    if (existing) {
      return `${target.displayName} is already in your ${existing.state} list.`;
    }
    setPreviewFriends((prev) => [...prev, { userId: target.id, state: 'outgoing' }]);
    return `Friend request sent to ${target.displayName}!`;
  };

  const handleAcceptFriend = async (userId: string) => {
    if (isSupabaseSession) {
      await acceptFriendRequestInDb(currentUserId, userId);
      await loadFriendsAndDms();
      return;
    }
    setPreviewFriends((prev) =>
      prev.map((f) =>
        f.userId === userId ? { ...f, state: 'friend', since: 'Today' } : f
      )
    );
  };

  const handleRejectOrRemoveFriend = async (userId: string) => {
    if (isSupabaseSession) {
      await removeFriendshipInDb(currentUserId, userId);
      await loadFriendsAndDms();
      return;
    }
    setPreviewFriends((prev) => prev.filter((f) => f.userId !== userId));
  };

  const handleBlockUser = async (userId: string) => {
    if (isSupabaseSession) {
      await blockUserInDb(currentUserId, userId);
      await loadFriendsAndDms();
      return;
    }
    setPreviewFriends((prev) =>
      prev.map((f) => (f.userId === userId ? { ...f, state: 'blocked' } : f))
    );
  };

  // Stage 6 Voice & Direct Call handlers (ZEGOCLOUD UIKit)
  const handleLeaveVoice = async () => {
    const prevRoomId = connectedVoiceRoomId;
    void stopAndroidVoiceNotification();
    if (activeCallThreadId && activeDmUser && callSignalChannelRef.current) {
      void callSignalChannelRef.current.send({
        type: 'broadcast',
        event: 'call-end',
        payload: { toUserId: activeDmUser.id, threadId: activeCallThreadId },
      });
    }
    if (prevRoomId && isSupabaseSession && supabase) {
      await supabase
        .from('voice_participants')
        .delete()
        .eq('room_id', prevRoomId)
        .eq('user_id', currentUserId);
    }
    setConnectedVoiceRoomId(null);
    setActiveCallThreadId(null);
    setCallWithVideo(false);
    if (effectiveSettings.soundEffects && prevRoomId) playUiTone('leave');
  };

  const handleStartDirectCall = async (targetUserId: string, withVideo: boolean) => {
    const threadId = await handleOpenOrCreateDmByUserId(targetUserId);
    if (!threadId) return;
    setCallWithVideo(withVideo);
    setActiveCallThreadId(threadId);
    setConnectedVoiceRoomId(threadId);
    if (effectiveSettings.soundEffects) playUiTone('join');

    if (callSignalChannelRef.current && isSupabaseSession) {
      void callSignalChannelRef.current.send({
        type: 'broadcast',
        event: 'call-invite',
        payload: {
          callId: `call-${Date.now()}`,
          threadId,
          fromUserId: currentUserId,
          fromName: currentUser.displayName,
          toUserId: targetUserId,
          withVideo,
        },
      });
    }
  };

  const handleUpdateGameStatus = async (patch: {
    status: UserStatus;
    statusState: GameStatusState;
    customStatus: string;
  }) => {
    await handleUpdateProfile(patch);
    if (isSupabaseSession && presenceChannelRef.current) {
      const trackedStatus: UserStatus = effectiveSettings.showOnlineStatus
        ? patch.status
        : 'offline';
      try {
        void presenceChannelRef.current.track({
          user_id: currentUserId,
          status: trackedStatus,
          status_state: patch.statusState,
          custom_status: patch.customStatus,
        });
        void presenceChannelRef.current.send({
          type: 'broadcast',
          event: 'profile-status',
          payload: {
            userId: currentUserId,
            status: trackedStatus,
            statusState: patch.statusState,
            customStatus: patch.customStatus,
          },
        });
      } catch {
        // Ignore transient Realtime broadcast errors
      }
    }
  };

  const handleJoinVoiceFromCard = (voiceChannelId: string, serverId?: string) => {
    setActiveCallThreadId(null);
    setCallWithVideo(false);
    setActiveView('server');
    if (serverId) setActiveServerId(serverId);
    setActiveChannelId(voiceChannelId);
    if (effectiveSettings.soundEffects) playUiTone('join');
  };

  const handlePingSquad = async (note?: string, overrideVoiceChannel?: ServerChannel) => {
    const remaining = getRemainingSquadCooldownSeconds(currentUserId);
    if (remaining > 0) {
      setSquadCooldownSeconds(remaining);
      throw new Error(`Please wait ${remaining}s before pinging the squad again.`);
    }

    const targetServer =
      (overrideVoiceChannel
        ? servers.find((s) => s.id === overrideVoiceChannel.serverId)
        : activeServer) ?? servers[0];
    if (!targetServer) {
      throw new Error('Join or select a server to ping your squad.');
    }

    const generalChannel =
      targetServer.channels.find(
        (c) => c.type === 'text' && c.name.toLowerCase() === 'general'
      ) ?? targetServer.channels.find((c) => c.type === 'text');

    if (!generalChannel) {
      throw new Error('No text channel found in this server to post a squad ping.');
    }

    const targetVoice =
      overrideVoiceChannel ??
      (connectedVoiceChannel && connectedVoiceChannel.serverId === targetServer.id
        ? connectedVoiceChannel
        : undefined) ??
      (activeChannel?.type === 'voice' && activeChannel.serverId === targetServer.id
        ? activeChannel
        : undefined) ??
      targetServer.channels.find((c) => c.type === 'voice');

    if (!targetVoice) {
      throw new Error('Create a voice channel first so teammates can join your squad!');
    }

    const pingId = `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const encodedMessage = formatSquadPingMessage({
      id: pingId,
      hostUserId: currentUserId,
      hostName: currentUser.displayName,
      voiceChannelId: targetVoice.id,
      voiceChannelName: targetVoice.name,
      serverId: targetServer.id,
      serverName: targetServer.name,
      statusState: currentUser.statusState ?? 'lfg',
      customStatus: currentUser.customStatus,
      note,
      createdAt: new Date().toISOString(),
    });

    if (isSupabaseSession) {
      await sendMessageInDb({
        channelId: generalChannel.id,
        authorId: currentUserId,
        content: encodedMessage,
      });
      if (activeStreamTarget?.id === generalChannel.id) {
        await refreshStreamMessages(activeStreamTarget, false, searchQuery);
      }
      if (callSignalChannelRef.current) {
        void callSignalChannelRef.current.send({
          type: 'broadcast',
          event: 'squad-ping',
          payload: {
            pingId,
            fromUserId: currentUserId,
            serverId: targetServer.id,
          },
        });
      }
    } else {
      const localMsg: ChatMessage = {
        id: pingId,
        channelId: generalChannel.id,
        authorId: currentUserId,
        content: encodedMessage,
        createdAt: new Date().toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        }),
        reactions: [],
      };
      setMessagesByChannel((prev) => ({
        ...prev,
        [generalChannel.id]: [...(prev[generalChannel.id] ?? []), localMsg],
      }));
    }

    markSquadPingSentTimestamp(currentUserId);
    setSquadCooldownSeconds(60);
    if (effectiveSettings.soundEffects) playUiTone('squad');
  };

  const handleStartServerCall = async (withVideo: boolean) => {
    const firstVoice =
      activeServer?.channels.find((c) => c.type === 'voice') ??
      servers[0]?.channels.find((c) => c.type === 'voice');
    if (!firstVoice) return;
    setActiveCallThreadId(null);
    setCallWithVideo(withVideo);
    setActiveView('server');
    setActiveServerId(firstVoice.serverId);
    setActiveChannelId(firstVoice.id);
    if (effectiveSettings.soundEffects) playUiTone('join');
  };

  const handleAcceptIncomingCall = async (withVideo: boolean) => {
    if (!incomingCall) return;
    const invite = incomingCall;
    setIncomingCall(null);
    await loadFriendsAndDms();
    setActiveView('home');
    setActiveHomeTab('dm');
    setActiveDmId(invite.threadId);
    setCallWithVideo(withVideo);
    setActiveCallThreadId(invite.threadId);
    setConnectedVoiceRoomId(invite.threadId);
    if (effectiveSettings.soundEffects) playUiTone('join');
  };

  const typingUserNames = Object.values(typingUsersMap);
  const activeVisibleChannelId =
    activeView === 'server' && activeChannel?.type === 'text' ? activeChannel.id : '';
  const hasBackgroundUnread =
    totalDmUnread > 0 ||
    servers.some((srv) =>
      srv.channels.some(
        (ch) => ch.id !== activeVisibleChannelId && (ch.unreadCount ?? 0) > 0
      )
    );

  // Early auth/loading gates stay strictly AFTER every hook in App()
  if (authLoading) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden bg-[#121218] text-zinc-200">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-lg shadow-violet-600/30">
          <Sparkles className="h-6 w-6 text-white" />
        </div>
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
          <span>Connecting to MyChat...</span>
        </div>
      </div>
    );
  }

  if (isConfigured) {
    if (!session || isRecoveryMode) {
      return (
        <>
          <AuthScreen />
          {exitBackToast && (
            <div
              className="pointer-events-none fixed inset-x-4 bottom-16 z-50 flex justify-center"
              style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
              <div className="rounded-full border border-[#9D4EDD]/60 bg-[#1E1B2E]/95 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_28px_rgba(157,78,221,0.4)] backdrop-blur-md">
                Press back again to exit MyChat
              </div>
            </div>
          )}
        </>
      );
    }
    if (!authProfile) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden bg-[#121218] text-zinc-200">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <p className="text-sm text-zinc-400">Loading your profile...</p>
        </div>
      );
    }
  } else if (!uiPreviewActive) {
    return (
      <>
        <AuthScreen onOpenUiPreview={() => setUiPreviewActive(true)} />
        {exitBackToast && (
          <div
            className="pointer-events-none fixed inset-x-4 bottom-16 z-50 flex justify-center"
            style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
          >
            <div className="rounded-full border border-[#9D4EDD]/60 bg-[#1E1B2E]/95 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_28px_rgba(157,78,221,0.4)] backdrop-blur-md">
              Press back again to exit MyChat
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex h-full w-full max-w-full min-w-0 flex-col overflow-hidden bg-[#121218] text-zinc-100 md:flex-row">
      {/* Top-of-Screen Floating In-App Notification Banner (Android WebView + Desktop) */}
      {inAppAlert && (
        <div
          className="fixed inset-x-3 top-3 z-50 mx-auto max-w-md"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <div className="flex items-start gap-3 rounded-2xl border border-[#9D4EDD]/65 bg-[#1E1B2E]/95 p-3 shadow-[0_8px_32px_rgba(157,78,221,0.35)] backdrop-blur-md">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/25 text-[#e0aaff]">
              <Bell className="h-4 w-4" />
            </div>
            <button
              type="button"
              onClick={() => {
                applyNotificationRoute({
                  channelId: inAppAlert.channelId,
                  serverId: inAppAlert.serverId,
                  dmThreadId: inAppAlert.dmThreadId,
                });
                setInAppAlert(null);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-xs font-bold text-white">{inAppAlert.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-300">
                {inAppAlert.body}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setInAppAlert(null)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Desktop Left Sidebars */}
      <div className="hidden h-full md:flex">
        <ServerSidebar
          servers={servers}
          activeView={activeView}
          activeServerId={activeServer?.id ?? ''}
          totalDmUnread={totalDmUnread}
          canInstallPwa={Boolean(installPromptEvent)}
          onInstallPwa={() => void handleInstallPwa()}
          onSelectHome={() => {
            setActiveView('home');
            setSearchQuery('');
          }}
          onSelectServer={handleSelectServer}
          onSelectDiscover={() => handleSelectHubView('discover')}
          onSelectView={handleSelectHubView}
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onOpenAuthPreview={() => {
            if (isSupabaseSession) {
              setSettingsOpen(true);
            } else {
              setUiPreviewActive(false);
            }
          }}
        />
        {(activeView === 'home' || activeView === 'server') && (
          <ChannelSidebar
            mode={activeView}
            server={activeServer ?? undefined}
            myRole={myRoleInActiveServer}
            activeChannelId={activeChannel?.id ?? ''}
            activeHomeTab={activeHomeTab}
            activeDmId={activeDmThread?.id ?? ''}
            dmThreads={dmThreads}
            usersById={usersById}
            currentUser={currentUser}
            connectedVoiceChannel={connectedVoiceChannel}
            isMuted={voiceMuted}
            isDeafened={voiceDeafened}
            onSelectChannel={handleSelectChannel}
            onSelectFriends={() => setActiveHomeTab('friends')}
            onSelectAi={() => setActiveHomeTab('ai')}
            onSelectDm={handleSelectDmThread}
            onOpenCreateChannel={() => setCreateChannelOpen(true)}
            onDeleteChannel={(channelId) => void handleDeleteChannel(channelId)}
            onOpenInvite={() => setInviteOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenSupport={() => setSupportOpen(true)}
            onToggleMute={() => setVoiceMuted((v) => !v)}
            onToggleDeafen={() => setVoiceDeafened((v) => !v)}
            onDisconnectVoice={() => void handleLeaveVoice()}
            onChangeStatus={(status: UserStatus) => {
              void handleUpdateProfile({ status });
            }}
            onUpdateGameStatus={handleUpdateGameStatus}
            notificationPermission={notificationPermission}
            onEnableNotifications={handleEnableNotifications}
            onSendTestNotification={handleSendTestNotification}
          />
        )}
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="flex h-full">
            <ServerSidebar
              servers={servers}
              activeView={activeView}
              activeServerId={activeServer?.id ?? ''}
              totalDmUnread={totalDmUnread}
              canInstallPwa={Boolean(installPromptEvent)}
              onInstallPwa={() => void handleInstallPwa()}
              onSelectHome={() => {
                setActiveView('home');
                setMobileMenuOpen(false);
              }}
              onSelectServer={handleSelectServer}
              onSelectDiscover={() => handleSelectHubView('discover')}
              onSelectView={handleSelectHubView}
              onOpenCreateServer={() => {
                setMobileMenuOpen(false);
                setCreateServerOpen(true);
              }}
              onOpenAuthPreview={() => {
                setMobileMenuOpen(false);
                if (isSupabaseSession) {
                  setSettingsOpen(true);
                } else {
                  setUiPreviewActive(false);
                }
              }}
            />
            <ChannelSidebar
              mode={activeView === 'home' ? 'home' : 'server'}
              server={activeServer ?? undefined}
              myRole={myRoleInActiveServer}
              activeChannelId={activeChannel?.id ?? ''}
              activeHomeTab={activeHomeTab}
              activeDmId={activeDmThread?.id ?? ''}
              dmThreads={dmThreads}
              usersById={usersById}
              currentUser={currentUser}
              connectedVoiceChannel={connectedVoiceChannel}
              isMuted={voiceMuted}
              isDeafened={voiceDeafened}
              onSelectChannel={handleSelectChannel}
              onSelectFriends={() => {
                setActiveHomeTab('friends');
                setMobileMenuOpen(false);
              }}
              onSelectAi={() => {
                setActiveHomeTab('ai');
                setMobileMenuOpen(false);
              }}
              onSelectDm={handleSelectDmThread}
              onOpenCreateChannel={() => {
                setMobileMenuOpen(false);
                setCreateChannelOpen(true);
              }}
              onDeleteChannel={(channelId) => void handleDeleteChannel(channelId)}
              onOpenInvite={() => {
                setMobileMenuOpen(false);
                setInviteOpen(true);
              }}
              onOpenSettings={() => {
                setMobileMenuOpen(false);
                setSettingsOpen(true);
              }}
              onOpenSupport={() => {
                setMobileMenuOpen(false);
                setSupportOpen(true);
              }}
              onToggleMute={() => setVoiceMuted((v) => !v)}
              onToggleDeafen={() => setVoiceDeafened((v) => !v)}
              onDisconnectVoice={() => void handleLeaveVoice()}
              onChangeStatus={(status: UserStatus) => {
                void handleUpdateProfile({ status });
              }}
              onUpdateGameStatus={handleUpdateGameStatus}
              notificationPermission={notificationPermission}
              onEnableNotifications={handleEnableNotifications}
              onSendTestNotification={handleSendTestNotification}
            />
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex min-h-0 min-w-0 w-full max-w-full flex-1 flex-col overflow-hidden">
        {!isSupabaseSession && (
          <div className="flex items-center justify-between border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
            <span>
              <strong>UI Preview Mode:</strong> Add Supabase keys to <code>.env.local</code> to activate real accounts & profiles.
            </span>
            <button
              type="button"
              onClick={() => setUiPreviewActive(false)}
              className="rounded-md bg-amber-500/20 px-2.5 py-0.5 font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              View Setup
            </button>
          </div>
        )}

        {communitiesError && (
          <div className="flex items-center justify-between border-b border-rose-500/25 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
            <span>{communitiesError}</span>
            <button
              type="button"
              onClick={() => void loadCommunities()}
              className="rounded-md bg-rose-500/20 px-2.5 py-1 font-semibold hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {activeView === 'discover' ? (
          <DiscoverView
            joinedServers={servers}
            discoverServers={discoverServers}
            discoverLoading={discoverLoading}
            usersById={usersById}
            onRefreshDiscover={refreshDiscoverServers}
            onJoinByInvite={handleJoinServer}
            onOpenJoinedServer={handleSelectServer}
            onJoinVoiceChannel={handleJoinVoiceFromCard}
            onOpenCreateServer={() => setCreateServerOpen(true)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onBack={navigateToMainGeneral}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'scrims' ? (
          <ScrimsView
            activeServer={activeServer}
            members={activeServerMembers}
            currentUserName={currentUser.displayName}
            onPostToGeneral={postMessageToGeneral}
            onBack={navigateToMainGeneral}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'arcade' ? (
          <ArcadeView
            serverId={activeServer?.id}
            members={activeServerMembers}
            currentUserName={currentUser.displayName}
            onBack={navigateToMainGeneral}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'bot-studio' ? (
          <BotStudioView
            activeServer={activeServer}
            canManageBot={canManageChannels}
            currentUserName={currentUser.displayName}
            autoReplies={activeServerAutoReplies}
            onSaveAutoReplies={handleSaveAutoReplies}
            onPostToGeneral={postMessageToGeneral}
            onBack={navigateToMainGeneral}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'vault' ? (
          <VaultView
            activeServer={activeServer}
            currentUserId={currentUserId}
            currentUserName={currentUser.displayName}
            gameUids={activeServerGameUids}
            bookmarks={bookmarkedMessages}
            onSaveGameUids={handleSaveGameUids}
            onRemoveBookmark={handleRemoveBookmark}
            onBack={navigateToMainGeneral}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'about' ? (
          <AboutView
            onBack={navigateToMainGeneral}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            hasUnreadIndicator={hasBackgroundUnread}
          />
        ) : activeView === 'home' ? (
          activeHomeTab === 'ai' ? (
            <>
              <ChatHeader
                title="MyChat AI"
                subtitle="Gemini-powered assistant for MyChat help, troubleshooting & writing"
                kind="ai"
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showMemberList={false}
                onToggleMemberList={() => {}}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onBack={navigateToMainGeneral}
                showBackButton
                hasUnreadIndicator={hasBackgroundUnread}
              />
              <AiAssistantView
                currentUser={currentUser}
                isSupabaseSession={isSupabaseSession}
              />
            </>
          ) : activeHomeTab === 'friends' || !activeDmThread ? (
            <>
              <ChatHeader
                title="Friends"
                subtitle="Manage friends, incoming requests, and blocked users"
                kind="friends"
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showMemberList={false}
                onToggleMemberList={() => {}}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onBack={navigateToMainGeneral}
                showBackButton
                hasUnreadIndicator={hasBackgroundUnread}
              />
              <FriendsView
                currentUser={currentUser}
                friends={friends}
                usersById={usersById}
                isSupabaseSession={isSupabaseSession}
                forcedTab={pendingAddFriendTarget ? 'add' : undefined}
                prefilledAddInput={pendingAddFriendTarget}
                scanModalOpen={friendQrScannerOpen}
                onScanModalOpenChange={setFriendQrScannerOpen}
                onAcceptRequest={handleAcceptFriend}
                onRejectOrRemove={handleRejectOrRemoveFriend}
                onBlockUser={handleBlockUser}
                onSendFriendRequest={handleSendFriendRequest}
                onOpenDm={async (uid) => {
                  await handleOpenOrCreateDmByUserId(uid);
                }}
                onCallFriend={(uid) => void handleStartDirectCall(uid, false)}
                onViewProfile={(user) => setProfilePopoutUser(user)}
              />
            </>
          ) : (
            <>
              <ChatHeader
                title={activeDmUser?.displayName ?? 'Direct Message'}
                subtitle={
                  isActiveDmBlocked
                    ? 'Messaging disabled (blocked)'
                    : activeDmUser?.customStatus || `@${activeDmUser?.username ?? ''}`
                }
                kind="dm"
                dmUser={activeDmUser}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                showMemberList={false}
                onToggleMemberList={() => {}}
                onStartVoiceCall={() => {
                  if (activeDmUser) void handleStartDirectCall(activeDmUser.id, false);
                }}
                onStartVideoCall={() => {
                  if (activeDmUser) void handleStartDirectCall(activeDmUser.id, true);
                }}
                onOpenMediaGallery={() => setMediaGalleryOpen(true)}
                mediaCount={currentStreamMediaCount}
                pinnedCount={currentStreamPinnedCount}
                onTogglePinned={() => setPinsExpanded((v) => !v)}
                onOpenSearchDrawer={() => setSearchDrawerOpen(true)}
                searchDrawerOpen={searchDrawerOpen}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onBack={navigateToMainGeneral}
                hasUnreadIndicator={hasBackgroundUnread}
              />
              {isActiveDmBlocked && (
                <div className="border-b border-rose-500/20 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">
                  Direct messaging is disabled because one of you has blocked the other.
                </div>
              )}

              {/* Active 1-on-1 DM Call Stage */}
              {activeCallThreadId === activeDmThread.id && (
                <div className="max-h-[65%] border-b border-violet-500/20 overflow-y-auto">
                  <VoiceRoomView
                    roomId={activeDmThread.id}
                    roomType="dm"
                    roomTitle={`Call with ${activeDmUser?.displayName ?? 'Friend'}`}
                    serverName="Direct Call"
                    roomSubtitle="ZEGOCLOUD real-time audio, video & screen share"
                    currentUser={currentUser}
                    usersById={usersById}
                    isSupabaseSession={isSupabaseSession}
                    initialCameraOn={callWithVideo}
                    isMuted={voiceMuted}
                    isDeafened={voiceDeafened}
                    onMuteChange={setVoiceMuted}
                    onDeafenChange={setVoiceDeafened}
                    onJoinedRoom={(rid) => {
                      setConnectedVoiceRoomId(rid);
                      if (effectiveSettings.soundEffects) playUiTone('join');
                    }}
                    onLeftRoom={() => {
                      setConnectedVoiceRoomId(null);
                      setActiveCallThreadId(null);
                      setCallWithVideo(false);
                      if (effectiveSettings.soundEffects) playUiTone('leave');
                    }}
                  />
                </div>
              )}

              <ChatWindow
                channelLabel={`@${activeDmUser?.displayName ?? 'Friend'}`}
                welcomeSubtitle={`Private direct conversation with ${activeDmUser?.displayName ?? 'your friend'}.`}
                messages={messagesByChannel[activeDmThread.id] ?? []}
                usersById={usersById}
                members={[currentUser, activeDmUser].filter(
                  (u): u is UserProfile => Boolean(u)
                )}
                currentUserId={currentUserId}
                currentUserDisplayName={currentUser.displayName}
                canPin
                pinnedMessageIds={pinnedIdsByChannel[activeDmThread.id] ?? []}
                pinsExpanded={pinsExpanded}
                onPinsExpandedChange={setPinsExpanded}
                jumpToMessageId={jumpToMessageId}
                onClearJumpToMessage={() => setJumpToMessageId(null)}
                searchQuery={searchQuery}
                compactMode={effectiveSettings.compactMode}
                loading={messagesLoading}
                typingUsers={typingUserNames}
                pollsById={pollsById}
                onTypingActivity={handleTypingActivity}
                onSendMessage={handleSendMessage}
                onSendVoiceMessage={handleSendVoiceMessage}
                onCreatePoll={handleCreatePoll}
                onCreateBotPoll={handleCreateBotPoll}
                onVotePoll={handleVotePoll}
                onJoinVoiceChannel={handleJoinVoiceFromCard}
                onEditMessage={handleEditMessage}
                onDeleteMessage={handleDeleteMessage}
                onTogglePin={handleTogglePinMessage}
                bookmarkedMessageIds={bookmarkedMessageIds}
                onToggleBookmark={handleToggleBookmarkMessage}
                onViewProfile={(user) => setProfilePopoutUser(user)}
                onToggleReaction={handleToggleReaction}
              />
            </>
          )
        ) : communitiesLoading && servers.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#161324]">
            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
            <p className="text-sm text-zinc-400">Loading your communities...</p>
          </div>
        ) : !activeServer || !activeChannel ? (
          <div className="flex flex-1 flex-col bg-[#161324]">
            <div
              className="safe-area-top shrink-0 border-b border-violet-500/15 md:hidden"
              style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
            >
              <header className="flex h-14 items-center px-4">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="rounded-lg p-1.5 text-zinc-300 hover:bg-violet-500/15"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <span className="ml-2 text-sm font-bold text-white">MyChat Communities</span>
              </header>
            </div>

            <div className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md rounded-2xl border border-violet-500/25 bg-[#12101a] p-7 text-center shadow-2xl">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-lg shadow-violet-600/30">
                  <Sparkles className="h-7 w-7 text-white" />
                </div>
                <h2 className="text-xl font-bold text-white">
                  Welcome to MyChat, {currentUser.displayName}!
                </h2>
                <p className="mt-2 text-sm text-zinc-400">
                  Create your own community server with public & private channels, or join a friend’s server with an invite code.
                </p>
                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => setCreateServerOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-700/30 hover:brightness-110"
                  >
                    <Plus className="h-4 w-4" />
                    Create Server
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreateServerOpen(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/25 bg-[#1b172a] px-5 py-2.5 text-sm font-semibold text-violet-200 hover:bg-violet-500/20"
                  >
                    <Compass className="h-4 w-4" />
                    Join with Invite
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : activeChannel.type === 'voice' ? (
          <>
            <ChatHeader
              title={activeChannel.name}
              subtitle="Live WebRTC voice, video & screen sharing room"
              kind="voice"
              channel={activeChannel}
              canManageChannelAccess={canManageChannels}
              onOpenChannelAccess={() => setChannelAccessOpen(true)}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              showMemberList={showMemberList}
              onToggleMemberList={() => setShowMemberList((v) => !v)}
              onToggleMobileMembers={() => setMobileMembersOpen(true)}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
              onBack={navigateToMainGeneral}
              hasUnreadIndicator={hasBackgroundUnread}
            />
            <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 overflow-hidden">
              <VoiceRoomView
                roomId={activeChannel.id}
                roomType="channel"
                roomTitle={activeChannel.name}
                serverName={activeServer.name}
                currentUser={currentUser}
                usersById={usersById}
                isSupabaseSession={isSupabaseSession}
                initialCameraOn={callWithVideo}
                participantCount={(activeChannel.activeVoiceUserIds ?? []).length}
                isMuted={voiceMuted}
                isDeafened={voiceDeafened}
                onMuteChange={setVoiceMuted}
                onDeafenChange={setVoiceDeafened}
                onJoinedRoom={(rid) => {
                  setActiveCallThreadId(null);
                  setConnectedVoiceRoomId(rid);
                  if (effectiveSettings.soundEffects) playUiTone('join');
                }}
                onLeftRoom={() => {
                  setConnectedVoiceRoomId((prev) =>
                    prev === activeChannel.id ? null : prev
                  );
                  setCallWithVideo(false);
                  if (effectiveSettings.soundEffects) playUiTone('leave');
                }}
                onPingSquad={() => handlePingSquad(undefined, activeChannel)}
                squadCooldownSeconds={squadCooldownSeconds}
              />
              {showMemberList && (
                <MemberList
                  members={activeServerMembers}
                  currentUserId={currentUserId}
                  myRole={myRoleInActiveServer}
                  onChangeMemberRole={handleChangeMemberRole}
                  onStartDm={(uid) => void handleOpenOrCreateDmByUserId(uid)}
                  onViewProfile={(user) => setProfilePopoutUser(user)}
                />
              )}
            </div>
          </>
        ) : (
          <>
            <ChatHeader
              title={activeChannel.name}
              subtitle={activeChannel.topic}
              kind="channel"
              channel={activeChannel}
              canManageChannelAccess={canManageChannels}
              onOpenChannelAccess={() => setChannelAccessOpen(true)}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              showMemberList={showMemberList}
              onToggleMemberList={() => setShowMemberList((v) => !v)}
              onToggleMobileMembers={() => setMobileMembersOpen(true)}
              onStartVoiceCall={() => void handleStartServerCall(false)}
              onStartVideoCall={() => void handleStartServerCall(true)}
              onOpenMediaGallery={() => setMediaGalleryOpen(true)}
              mediaCount={currentStreamMediaCount}
              pinnedCount={currentStreamPinnedCount}
              onTogglePinned={() => setPinsExpanded((v) => !v)}
              onOpenSearchDrawer={() => setSearchDrawerOpen(true)}
              searchDrawerOpen={searchDrawerOpen}
              onOpenMobileMenu={() => setMobileMenuOpen(true)}
              hasUnreadIndicator={hasBackgroundUnread}
            />
            <div className="flex min-h-0 min-w-0 w-full max-w-full flex-1 overflow-hidden">
              <ChatWindow
                channelLabel={`#${activeChannel.name}`}
                serverName={activeServer.name}
                welcomeSubtitle={
                  activeChannel.topic || `This is the start of #${activeChannel.name}.`
                }
                messages={messagesByChannel[activeChannel.id] ?? []}
                usersById={usersById}
                members={activeServerMembers}
                currentUserId={currentUserId}
                currentUserDisplayName={currentUser.displayName}
                canModerate={canModerateMessages}
                canPin={canModerateMessages}
                pinnedMessageIds={pinnedIdsByChannel[activeChannel.id] ?? []}
                pinsExpanded={pinsExpanded}
                onPinsExpandedChange={setPinsExpanded}
                jumpToMessageId={jumpToMessageId}
                onClearJumpToMessage={() => setJumpToMessageId(null)}
                searchQuery={searchQuery}
                compactMode={effectiveSettings.compactMode}
                loading={messagesLoading}
                typingUsers={typingUserNames}
                pollsById={pollsById}
                onTypingActivity={handleTypingActivity}
                onSendMessage={handleSendMessage}
                onSendVoiceMessage={handleSendVoiceMessage}
                onCreatePoll={handleCreatePoll}
                onCreateBotPoll={handleCreateBotPoll}
                onVotePoll={handleVotePoll}
                onPingSquad={
                  activeServer.channels.some((c) => c.type === 'voice')
                    ? (note) => handlePingSquad(note)
                    : undefined
                }
                squadCooldownSeconds={squadCooldownSeconds}
                onJoinVoiceChannel={handleJoinVoiceFromCard}
                onEditMessage={handleEditMessage}
                onDeleteMessage={handleDeleteMessage}
                onTogglePin={handleTogglePinMessage}
                bookmarkedMessageIds={bookmarkedMessageIds}
                onToggleBookmark={handleToggleBookmarkMessage}
                onViewProfile={(user) => setProfilePopoutUser(user)}
                onToggleReaction={handleToggleReaction}
              />
              {showMemberList && (
                <MemberList
                  members={activeServerMembers}
                  currentUserId={currentUserId}
                  myRole={myRoleInActiveServer}
                  onChangeMemberRole={handleChangeMemberRole}
                  onStartDm={(uid) => void handleOpenOrCreateDmByUserId(uid)}
                  onViewProfile={(user) => setProfilePopoutUser(user)}
                />
              )}
            </div>
          </>
        )}
      </main>

      {/* Mobile Member List Drawer */}
      {mobileMembersOpen && activeView === 'server' && activeServer && (
        <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMembersOpen(false)}
          />
          <MemberList
            members={activeServerMembers}
            currentUserId={currentUserId}
            myRole={myRoleInActiveServer}
            onChangeMemberRole={handleChangeMemberRole}
            mobileDrawer
            onCloseMobile={() => setMobileMembersOpen(false)}
            onStartDm={(uid) => {
              setMobileMembersOpen(false);
              void handleOpenOrCreateDmByUserId(uid);
            }}
            onViewProfile={(user) => {
              setMobileMembersOpen(false);
              setProfilePopoutUser(user);
            }}
          />
        </div>
      )}

      {/* Media & Clips Gallery Drawer */}
      <MediaGalleryDrawer
        open={mediaGalleryOpen}
        channelLabel={
          activeView === 'server' && activeChannel
            ? `#${activeChannel.name}`
            : `@${activeDmUser?.displayName ?? 'Direct Message'}`
        }
        messages={currentStreamMessages}
        usersById={usersById}
        lightboxOpen={mediaLightboxOpen}
        onLightboxChange={setMediaLightboxOpen}
        onClose={() => {
          setMediaLightboxOpen(false);
          setMediaGalleryOpen(false);
        }}
        onJumpToMessage={(messageId) => setJumpToMessageId(messageId)}
      />

      {/* Message Search & Quick Jump Drawer */}
      <MessageSearchDrawer
        open={searchDrawerOpen}
        streamKind={activeView === 'home' ? 'dm' : 'channel'}
        streamId={currentStreamId}
        streamLabel={
          activeView === 'server' && activeChannel
            ? `#${activeChannel.name}`
            : `@${activeDmUser?.displayName ?? 'Direct Message'}`
        }
        messages={currentStreamMessages}
        usersById={usersById}
        members={
          activeView === 'server'
            ? activeServerMembers
            : [currentUser, activeDmUser].filter((u): u is UserProfile => Boolean(u))
        }
        currentUserId={currentUserId}
        isSupabaseSession={isSupabaseSession}
        onClose={() => setSearchDrawerOpen(false)}
        onJumpToMessage={handleJumpToSearchResult}
      />

      {/* Press Back Again to Exit Confirmation Toast */}
      {exitBackToast && (
        <div
          className="pointer-events-none fixed inset-x-4 bottom-16 z-50 flex justify-center"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="rounded-full border border-[#9D4EDD]/60 bg-[#1E1B2E]/95 px-4 py-2 text-xs font-semibold text-white shadow-[0_8px_28px_rgba(157,78,221,0.4)] backdrop-blur-md">
            Press back again to exit MyChat
          </div>
        </div>
      )}

      {/* Incoming 1-on-1 Call Banner */}
      <IncomingCallBanner
        invite={incomingCall}
        onAccept={(withVideo) => void handleAcceptIncomingCall(withVideo)}
        onDecline={() => setIncomingCall(null)}
      />

      <UserProfileCard
        key={profilePopoutUser?.id ?? 'none'}
        user={profilePopoutUser}
        isCurrentUser={profilePopoutUser?.id === currentUserId}
        viewerRole={activeView === 'server' ? myRoleInActiveServer : undefined}
        savedGameUids={activeServerGameUids}
        onChangeMemberRole={activeView === 'server' ? handleChangeMemberRole : undefined}
        onClose={() => setProfilePopoutUser(null)}
        onStartDm={(uid) => void handleOpenOrCreateDmByUserId(uid)}
        onInviteToVoice={(uid) => handleStartDirectCall(uid, false)}
        onOpenEditProfile={() => setSettingsOpen(true)}
      />

      {/* Modals */}
      <CreateServerModal
        open={createServerOpen}
        onClose={() => setCreateServerOpen(false)}
        onCreateServer={handleCreateServer}
        onJoinServer={handleJoinServer}
      />

      {activeServer && (
        <>
          <CreateChannelModal
            open={createChannelOpen}
            serverName={activeServer.name}
            members={activeServerMembers}
            currentUserId={currentUserId}
            onClose={() => setCreateChannelOpen(false)}
            onCreateChannel={handleCreateChannel}
          />

          <InviteModal
            open={inviteOpen}
            server={activeServer}
            members={activeServerMembers}
            currentUserId={currentUserId}
            myRole={myRoleInActiveServer}
            onClose={() => setInviteOpen(false)}
            onChangeMemberRole={handleChangeMemberRole}
            onKickMember={handleKickMember}
            onRegenerateInvite={handleRegenerateInvite}
            onUploadServerIcon={handleUploadServerIcon}
            onRemoveServerIcon={handleRemoveServerIcon}
            onUpdateServerDiscover={handleUpdateServerDiscover}
            onLeaveServer={handleLeaveServer}
            onDeleteServer={handleDeleteServer}
          />

          <PrivateChannelAccessModal
            open={channelAccessOpen}
            channel={activeChannel}
            members={activeServerMembers}
            onClose={() => setChannelAccessOpen(false)}
            onSaveAccess={handleSavePrivateChannelAccess}
          />
        </>
      )}

      <SettingsModal
        open={settingsOpen}
        isSupabaseSession={isSupabaseSession}
        currentUser={currentUser}
        settings={effectiveSettings}
        sessionLastSignInAt={session?.user?.last_sign_in_at ?? session?.user?.created_at}
        notificationPermission={notificationPermission}
        notificationMode={notificationMode}
        onEnableNotifications={handleEnableNotifications}
        onChangeNotificationMode={handleChangeNotificationMode}
        onClose={() => setSettingsOpen(false)}
        onUpdateProfile={handleUpdateProfile}
        onUpdateSettings={handleUpdateSettings}
        onLogout={handleLogout}
      />

      <SupportModal
        open={supportOpen}
        isSupabaseSession={isSupabaseSession}
        currentUser={currentUser}
        onClose={() => setSupportOpen(false)}
      />

      {pendingAddFriendTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => {
            setPendingAddFriendTarget(null);
            setAddFriendModalFeedback(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[92vw] max-w-sm rounded-2xl border border-[#9D4EDD]/45 bg-[#1E1B2E] p-5 text-center shadow-2xl"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#9D4EDD]/20 text-[#e0aaff]">
              <UserPlus className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-white">Add Friend Invite</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              Send a friend request to{' '}
              <span className="font-bold text-[#e0aaff]">@{pendingAddFriendTarget}</span>?
            </p>
            {addFriendModalFeedback && (
              <div className="mt-3 rounded-xl border border-[#9D4EDD]/40 bg-[#121218] px-3 py-2 text-xs text-purple-200">
                {addFriendModalFeedback}
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingAddFriendTarget(null);
                  setAddFriendModalFeedback(null);
                }}
                className="flex-1 rounded-xl border border-white/15 bg-[#121218] px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
              >
                Edit in Tab
              </button>
              <button
                type="button"
                disabled={addFriendModalBusy}
                onClick={() => {
                  setAddFriendModalBusy(true);
                  setAddFriendModalFeedback(null);
                  void handleSendFriendRequest(pendingAddFriendTarget)
                    .then((msg) => {
                      setAddFriendModalFeedback(msg);
                      window.setTimeout(() => {
                        setPendingAddFriendTarget(null);
                        setAddFriendModalFeedback(null);
                      }, 1400);
                    })
                    .catch((err) => {
                      setAddFriendModalFeedback(
                        err instanceof Error
                          ? err.message
                          : 'Unable to send friend request.'
                      );
                    })
                    .finally(() => setAddFriendModalBusy(false));
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#9D4EDD] px-3.5 py-2 text-xs font-bold text-white shadow-[0_0_16px_rgba(157,78,221,0.45)] hover:brightness-110 disabled:opacity-60"
              >
                {addFriendModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Send Request
              </button>
            </div>
          </div>
        </div>
      )}

      {isSupabaseSession && pendingQrToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-violet-500/30 bg-[#141020] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <QrCode className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-white">
              Log in to MyChat on another device?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Only approve this request if you scanned the QR code on your own laptop or browser.
            </p>
            {qrApprovalError && (
              <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {qrApprovalError}
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingQrToken(null);
                  setQrApprovalError(null);
                  window.history.replaceState({}, '', window.location.pathname);
                }}
                className="flex-1 rounded-xl border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={qrApprovalBusy}
                onClick={() => {
                  if (!pendingQrToken) return;
                  setQrApprovalBusy(true);
                  setQrApprovalError(null);
                  void approveQrLoginSession(pendingQrToken)
                    .then(() => {
                      setPendingQrToken(null);
                      window.history.replaceState({}, '', window.location.pathname);
                    })
                    .catch((err) => {
                      setQrApprovalError(
                        err instanceof Error ? err.message : 'Unable to approve QR login.'
                      );
                    })
                    .finally(() => setQrApprovalBusy(false));
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
              >
                {qrApprovalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Yes, Log In
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
