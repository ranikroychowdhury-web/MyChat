import { Crown, ExternalLink, Globe, Info, Sparkles } from 'lucide-react';
import { HubHeader } from './HubHeader';

interface AboutViewProps {
  onBack: () => void;
  onOpenMobileMenu: () => void;
  hasUnreadIndicator?: boolean;
}

export function AboutView({
  onBack,
  onOpenMobileMenu,
  hasUnreadIndicator = false,
}: AboutViewProps) {
  return (
    <div className="flex min-h-0 w-full max-w-full min-w-0 flex-1 flex-col overflow-hidden bg-[#121218] text-zinc-100">
      <HubHeader
        title="About MyChat & Founder"
        subtitle="Platform overview, mission & creator spotlight"
        icon={<Info className="h-4 w-4" />}
        iconWrapperClass="bg-[#9D4EDD]/20 text-[#e0aaff]"
        onBack={onBack}
        onOpenMobileMenu={onOpenMobileMenu}
        hasUnreadIndicator={hasUnreadIndicator}
      />

      <div className="min-h-0 w-full max-w-full flex-1 overflow-y-auto overflow-x-hidden px-3 py-5 sm:px-6 sm:py-7">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
          {/* Page Title Banner */}
          <div className="relative overflow-hidden rounded-2xl border border-[#9D4EDD]/35 bg-gradient-to-br from-[#1E1B2E] via-[#171425] to-[#121218] p-5 shadow-[0_10px_35px_rgba(157,78,221,0.16)] sm:p-6">
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#9D4EDD]/20 blur-3xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#9D4EDD]/50 bg-[#9D4EDD]/20 text-[#e0aaff] shadow-[0_0_20px_rgba(157,78,221,0.3)]">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-[#c77dff]">
                    MyChat Official
                  </p>
                  <h2 className="text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                    About MyChat &amp; Founder
                  </h2>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#9D4EDD]/45 bg-[#121218]/90 px-3 py-1 text-[11px] font-semibold text-[#e0aaff]">
                <Info className="h-3.5 w-3.5 text-[#9D4EDD]" />
                Obsidian &amp; Violet Edition
              </span>
            </div>
          </div>

          {/* Card 1 — About MyChat */}
          <section className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] p-5 shadow-lg sm:p-6">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#c77dff]">
                <Sparkles className="h-4 w-4" />
              </div>
              <h3 className="text-base font-bold text-white sm:text-lg">About MyChat</h3>
            </div>
            <p className="text-sm leading-relaxed text-zinc-200 sm:text-[15px]">
              MyChat is a fast, modern, cross-platform communication hub built for gamers,
              squads, and close-knit communities. Designed with a sleek obsidian-and-violet
              interface, MyChat brings real-time text channels, low-latency voice lobbies,
              synchronized YouTube watch-parties, interactive server bots, tournament scrim
              brackets, and arcade mini-games together in one seamless experience across
              desktop browsers and Android devices.
            </p>
          </section>

          {/* Card 2 — About the Founder */}
          <section className="rounded-2xl border border-[#9D4EDD]/35 bg-[#1E1B2E] p-5 shadow-[0_8px_28px_rgba(157,78,221,0.12)] sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#9D4EDD]/25 text-[#e0aaff]">
                  <Crown className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-white sm:text-lg">
                  About the Founder
                </h3>
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-2.5 rounded-xl border border-[#9D4EDD]/40 bg-[#121218]/90 px-3.5 py-2.5">
              <span className="text-sm font-extrabold uppercase tracking-wider text-white sm:text-base">
                RANIK ROY CHOWDHURY
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#9D4EDD] px-2.5 py-0.5 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(157,78,221,0.5)]">
                <Crown className="h-3 w-3" />
                Founder &amp; Creator
              </span>
            </div>

            <p className="text-sm leading-relaxed text-zinc-200 sm:text-[15px]">
              RANIK ROY CHOWDHURY is the creator and founder of MyChat. Combining hands-on
              software development, digital branding, and esports community building, RANIK
              ROY CHOWDHURY created MyChat to give friends, gaming squads, and creators a
              clean, responsive, all-in-one place to hang out, coordinate matches, and
              build communities without unnecessary bloat.
            </p>
          </section>

          {/* Footer Live Platform Badge */}
          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-500/20 bg-[#1E1B2E]/75 px-4 py-3 text-xs text-zinc-300">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              <Globe className="h-3.5 w-3.5 shrink-0 text-[#c77dff]" />
              <span className="truncate font-semibold text-white">
                mychat-rosy-pi.vercel.app
              </span>
              <span className="shrink-0 text-zinc-400">• Web &amp; Android</span>
            </div>
            <a
              href="https://mychat-rosy-pi.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#9D4EDD]/40 bg-[#121218] px-2.5 py-1 text-[11px] font-semibold text-[#e0aaff] transition hover:border-[#9D4EDD] hover:text-white"
            >
              <span>Live App</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </footer>
        </div>
      </div>
    </div>
  );
}
