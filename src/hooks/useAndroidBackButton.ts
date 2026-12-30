import { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import type { MainNavigationView, UserProfile } from '../types';

export const BACK_DISMISS_OVERLAY_EVENT = 'mychat:back-dismiss-overlay';

let globalHistorySeq = 1;

/**
 * Push a lightweight browser history entry when opening an overlay, modal,
 * drawer, or sub-view so Mobile Chrome / PWA Back gesture steps back smoothly.
 */
export function pushBackHistoryGuard(label?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.pushState(
      { mychatNav: true, label: label ?? 'overlay', seq: ++globalHistorySeq },
      ''
    );
  } catch {
    // Ignore history API restrictions
  }
}

/**
 * Synchronously asks inner overlays (Emoji Picker, Sticker Picker, Poll Modal,
 * Quick Status Picker, Voice FX menu, Soundboard drawer, Watch Party drawer)
 * if any is open and dismisses ONLY the topmost one.
 */
function dispatchDismissInnerOverlay(): boolean {
  if (typeof window === 'undefined') return false;
  const ev = new CustomEvent(BACK_DISMISS_OVERLAY_EVENT, { cancelable: true });
  return !window.dispatchEvent(ev);
}

export interface AndroidBackStateSnapshot {
  isAuthenticatedUi: boolean;
  // Priority 1: Modals, Popovers, Dialogs & Inner Drawers
  mediaLightboxOpen: boolean;
  pendingQrToken: string | null;
  friendQrScannerOpen: boolean;
  pendingAddFriendTarget: string | null;
  profilePopoutUser: UserProfile | null;
  mediaGalleryOpen: boolean;
  searchDrawerOpen: boolean;
  pinsExpanded: boolean;
  supportOpen: boolean;
  createChannelOpen: boolean;
  createServerOpen: boolean;
  channelAccessOpen: boolean;
  // Priority 2: User Settings / Server Settings
  settingsOpen: boolean;
  inviteOpen: boolean;
  // Priority 3: Voice Lobby / DM Call
  activeCallThreadId: string | null;
  activeView: MainNavigationView;
  activeChannelType: 'text' | 'voice';
  // Priority 4: Mobile Sidebars / Drawers
  mobileMenuOpen: boolean;
  mobileMembersOpen: boolean;
  // Priority 5: Sub-views back to main text channel
  hasMainServer: boolean;
}

export interface AndroidBackHandlers {
  closeMediaLightbox: () => void;
  closePendingQrToken: () => void;
  closeFriendQrScanner: () => void;
  closePendingAddFriend: () => void;
  closeProfilePopout: () => void;
  closeMediaGallery: () => void;
  closeSearchDrawer: () => void;
  closePinsExpanded: () => void;
  closeSupportModal: () => void;
  closeCreateChannelModal: () => void;
  closeCreateServerModal: () => void;
  closeChannelAccessModal: () => void;
  closeUserSettings: () => void;
  closeServerSettings: () => void;
  exitDmCall: () => void;
  exitVoiceLobbyToTextChannel: () => void;
  closeMobileSidebar: () => void;
  closeMobileMembers: () => void;
  navigateToMainGeneral: () => void;
}

export function useAndroidBackButton(params: {
  snapshot: AndroidBackStateSnapshot;
  handlers: AndroidBackHandlers;
  historySyncKey: string;
  hasActiveStepTarget: boolean;
}): { exitBackToast: boolean } {
  const { snapshot, handlers, historySyncKey, hasActiveStepTarget } = params;

  const [exitBackToast, setExitBackToast] = useState(false);
  const exitBackTimerRef = useRef<number | null>(null);
  const exitArmedUntilRef = useRef<number>(0);
  const lastBackHandledAtRef = useRef<number>(0);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Keep browser history in sync for Mobile Chrome / PWA whenever overlays or sub-views open
  useEffect(() => {
    if (typeof window === 'undefined' || !hasActiveStepTarget) return;
    exitArmedUntilRef.current = 0;
    setExitBackToast(false);
    pushBackHistoryGuard(historySyncKey);
  }, [hasActiveStepTarget, historySyncKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Seed initial history guard entry so first hardware/browser back never immediately closes app
    try {
      const st = window.history.state as { mychatRoot?: boolean; mychatNav?: boolean } | null;
      if (!st?.mychatRoot && !st?.mychatNav) {
        window.history.replaceState({ mychatRoot: true, seq: 0 }, '');
        pushBackHistoryGuard('rootTrap');
      }
    } catch {
      // Ignore history API errors in restricted environments
    }

    const disarmExitToast = () => {
      exitArmedUntilRef.current = 0;
      setExitBackToast(false);
      if (exitBackTimerRef.current !== null) {
        window.clearTimeout(exitBackTimerRef.current);
        exitBackTimerRef.current = null;
      }
    };

    const armExitToast = (source: 'popstate' | 'capacitor') => {
      exitArmedUntilRef.current = Date.now() + 2000;
      setExitBackToast(true);
      if (exitBackTimerRef.current !== null) {
        window.clearTimeout(exitBackTimerRef.current);
      }
      exitBackTimerRef.current = window.setTimeout(() => {
        setExitBackToast(false);
        exitArmedUntilRef.current = 0;
        exitBackTimerRef.current = null;
      }, 2000);
      if (source === 'popstate') {
        pushBackHistoryGuard('exitToastGuard');
      }
    };

    const handleStepBack = (source: 'popstate' | 'capacitor', canGoBack = false) => {
      const now = Date.now();
      // Guard against duplicate triggers if both Capacitor backButton and WebView popstate fire
      if (now - lastBackHandledAtRef.current < 140) {
        return;
      }
      lastBackHandledAtRef.current = now;

      const s = snapshotRef.current;
      const h = handlersRef.current;

      const finishStep = () => {
        disarmExitToast();
        if (source === 'popstate') {
          pushBackHistoryGuard('stepGuard');
        }
      };

      // If still on login/auth screen, still intercept single back press on Android APK
      if (!s.isAuthenticatedUi) {
        if (now < exitArmedUntilRef.current) {
          disarmExitToast();
          if (Capacitor.isNativePlatform()) {
            void CapacitorApp.exitApp().catch(() => undefined);
          }
          return;
        }
        armExitToast(source);
        return;
      }

      // 1) Close any open modal / popover / dialog / inner picker (ONE layer per press)
      if (s.mediaLightboxOpen) {
        h.closeMediaLightbox();
        finishStep();
        return;
      }
      if (s.pendingQrToken) {
        h.closePendingQrToken();
        finishStep();
        return;
      }
      if (s.friendQrScannerOpen) {
        h.closeFriendQrScanner();
        finishStep();
        return;
      }
      if (s.pendingAddFriendTarget) {
        h.closePendingAddFriend();
        finishStep();
        return;
      }
      if (s.profilePopoutUser) {
        h.closeProfilePopout();
        finishStep();
        return;
      }
      if (dispatchDismissInnerOverlay()) {
        finishStep();
        return;
      }
      if (s.mediaGalleryOpen) {
        h.closeMediaGallery();
        finishStep();
        return;
      }
      if (s.searchDrawerOpen) {
        h.closeSearchDrawer();
        finishStep();
        return;
      }
      if (s.pinsExpanded) {
        h.closePinsExpanded();
        finishStep();
        return;
      }
      if (s.supportOpen) {
        h.closeSupportModal();
        finishStep();
        return;
      }
      if (s.createChannelOpen) {
        h.closeCreateChannelModal();
        finishStep();
        return;
      }
      if (s.createServerOpen) {
        h.closeCreateServerModal();
        finishStep();
        return;
      }
      if (s.channelAccessOpen) {
        h.closeChannelAccessModal();
        finishStep();
        return;
      }

      // 2) Close User Settings or Server Settings if open
      if (s.settingsOpen) {
        h.closeUserSettings();
        finishStep();
        return;
      }
      if (s.inviteOpen) {
        h.closeServerSettings();
        finishStep();
        return;
      }

      // 3) Leave / minimize Voice Lobby or DM Call back to the active text channel
      if (s.activeCallThreadId) {
        h.exitDmCall();
        finishStep();
        return;
      }
      if (s.activeView === 'server' && s.activeChannelType === 'voice') {
        h.exitVoiceLobbyToTextChannel();
        finishStep();
        return;
      }

      // 4) Close mobile Sidebar or Members drawer if open
      if (s.mobileMenuOpen) {
        h.closeMobileSidebar();
        finishStep();
        return;
      }
      if (s.mobileMembersOpen) {
        h.closeMobileMembers();
        finishStep();
        return;
      }

      // 5) Exit sub-views (Discover, Scrims, Arcade, Bot Studio, Vault, About, DMs) back to main chat
      if (s.activeView !== 'server' && s.hasMainServer) {
        h.navigateToMainGeneral();
        finishStep();
        return;
      }

      // If browser/router history holds an external/non-trap entry on web
      if (source === 'capacitor' && canGoBack) {
        const currentState = window.history.state as {
          mychatRoot?: boolean;
          rootTrap?: boolean;
        } | null;
        if (window.history.length > 1 && !currentState?.mychatRoot && !currentState?.rootTrap) {
          window.history.back();
          return;
        }
      }

      // 6) Already on root main screen with nothing open: double-tap Back within 2s to exit
      if (now < exitArmedUntilRef.current) {
        disarmExitToast();
        if (Capacitor.isNativePlatform()) {
          void CapacitorApp.exitApp().catch(() => undefined);
        }
        return;
      }

      armExitToast(source);
    };

    const onPopState = () => {
      handleStepBack('popstate', false);
    };
    window.addEventListener('popstate', onPopState);

    let capBackHandle: PluginListenerHandle | null = null;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
        handleStepBack('capacitor', canGoBack);
      })
        .then((handle) => {
          capBackHandle = handle;
        })
        .catch(() => undefined);
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
      if (exitBackTimerRef.current !== null) {
        window.clearTimeout(exitBackTimerRef.current);
      }
      if (capBackHandle) {
        void capBackHandle.remove().catch(() => undefined);
      }
    };
  }, []);

  return { exitBackToast };
}
