import { Check, Clock, Globe } from 'lucide-react';
import { getUiStrings } from '../../../utils/i18n';
import {
  formatChatTimestampWithPreference,
  saveUserPreferences,
  useUserPreferences,
  type AppLanguage,
} from '../../../utils/userPreferences';
import { cn } from '../../../lib/cn';

const LANGUAGE_OPTIONS: Array<{
  id: AppLanguage;
  nativeName: string;
  englishName: string;
  regionBadge: string;
}> = [
  { id: 'en', nativeName: 'English', englishName: 'English (US / Global)', regionBadge: 'EN' },
  { id: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', regionBadge: 'BN' },
  { id: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', regionBadge: 'HI' },
];

export function LanguageRegionTab() {
  const prefs = useUserPreferences();
  const strings = getUiStrings(prefs.appLanguage);
  const sampleIso = new Date().toISOString();

  return (
    <div className="space-y-4">
      {/* App Language Selector */}
      <div className="rounded-2xl border border-[#9D4EDD]/30 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#e0aaff]">
            <Globe className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">{strings.languageSectionTitle}</h4>
            <p className="text-[11px] text-zinc-400">{strings.languageSectionDesc}</p>
          </div>
        </div>

        <div className="space-y-2">
          {LANGUAGE_OPTIONS.map((lang) => {
            const selected = prefs.appLanguage === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => saveUserPreferences({ appLanguage: lang.id })}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition',
                  selected
                    ? 'border-[#9D4EDD] bg-[#9D4EDD]/20 text-white shadow-[0_0_14px_rgba(157,78,221,0.3)]'
                    : 'border-violet-500/20 bg-[#121218] text-zinc-300 hover:border-[#9D4EDD]/45'
                )}
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E1B2E] text-xs font-extrabold text-[#e0aaff]">
                    {lang.regionBadge}
                  </span>
                  <div>
                    <p className="text-sm font-bold">{lang.nativeName}</p>
                    <p className="text-[11px] text-zinc-400">{lang.englishName}</p>
                  </div>
                </div>
                {selected && <Check className="h-4 w-4 text-[#e0aaff]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Format Toggle */}
      <div className="rounded-2xl border border-violet-500/20 bg-[#1E1B2E] p-4 shadow-lg">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#9D4EDD]/20 text-[#e0aaff]">
            <Clock className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">{strings.timeFormatTitle}</h4>
            <p className="text-[11px] text-zinc-400">{strings.timeFormatDesc}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => saveUserPreferences({ timeFormat: '12h' })}
            className={cn(
              'flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition',
              prefs.timeFormat === '12h'
                ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.3)]'
                : 'border-violet-500/20 bg-[#121218] text-zinc-400 hover:text-zinc-200'
            )}
          >
            <span>{strings.hour12Label}</span>
            <span className="font-mono text-[11px] text-[#e0aaff]">
              {formatChatTimestampWithPreference('2:45 PM', '12h', sampleIso)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => saveUserPreferences({ timeFormat: '24h' })}
            className={cn(
              'flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition',
              prefs.timeFormat === '24h'
                ? 'border-[#9D4EDD] bg-[#9D4EDD]/25 text-white shadow-[0_0_12px_rgba(157,78,221,0.3)]'
                : 'border-violet-500/20 bg-[#121218] text-zinc-400 hover:text-zinc-200'
            )}
          >
            <span>{strings.hour24Label}</span>
            <span className="font-mono text-[11px] text-[#e0aaff]">
              {formatChatTimestampWithPreference('14:45', '24h', sampleIso)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
