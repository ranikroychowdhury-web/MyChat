import type { AppLanguage } from './userPreferences';

export interface AppUiStrings {
  settingsTitle: string;
  changesSyncNote: string;
  localPreviewNote: string;
  logOut: string;
  exitPreview: string;
  tabs: {
    account: string;
    privacy: string;
    notifications: string;
    appearance: string;
    voice: string;
    keybinds: string;
    devices: string;
    language: string;
    about: string;
  };
  languageSectionTitle: string;
  languageSectionDesc: string;
  timeFormatTitle: string;
  timeFormatDesc: string;
  hour12Label: string;
  hour24Label: string;
  messagePlaceholderPrefix: string;
  searchPlaceholder: string;
}

const DICTIONARY: Record<AppLanguage, AppUiStrings> = {
  en: {
    settingsTitle: 'User Settings',
    changesSyncNote: 'Changes sync to your Supabase profile & preferences',
    localPreviewNote: 'Saved locally in UI Preview mode',
    logOut: 'Log Out',
    exitPreview: 'Exit Preview',
    tabs: {
      account: 'My Account',
      privacy: 'Privacy & Safety',
      notifications: 'Notifications',
      appearance: 'Appearance',
      voice: 'Voice & Video',
      keybinds: 'Keybinds & Shortcuts',
      devices: 'Devices & Sessions',
      language: 'Language & Region',
      about: 'About MyChat',
    },
    languageSectionTitle: 'App Language',
    languageSectionDesc: 'Select your preferred interface language for MyChat.',
    timeFormatTitle: 'Time Format',
    timeFormatDesc: 'Choose how timestamps appear next to messages and DMs.',
    hour12Label: '12-hour (2:45 PM)',
    hour24Label: '24-hour (14:45)',
    messagePlaceholderPrefix: 'Message',
    searchPlaceholder: 'Search',
  },
  bn: {
    settingsTitle: 'ইউজার সেটিংস',
    changesSyncNote: 'পরিবর্তনগুলো আপনার Supabase প্রোফাইলে সেভ হবে',
    localPreviewNote: 'লোকাল প্রিভিউ মোডে সংরক্ষিত',
    logOut: 'লগ আউট',
    exitPreview: 'প্রিভিউ বন্ধ করুন',
    tabs: {
      account: 'আমার অ্যাকাউন্ট',
      privacy: 'প্রাইভেসি ও নিরাপত্তা',
      notifications: 'নোটিফিকেশন',
      appearance: 'অ্যাপিয়ারেন্স',
      voice: 'ভয়েস ও ভিডিও',
      keybinds: 'শর্টকাট ও কী-বাইন্ড',
      devices: 'ডিভাইস ও সেশন',
      language: 'ভাষা ও সময়',
      about: 'MyChat সম্পর্কে',
    },
    languageSectionTitle: 'অ্যাপের ভাষা',
    languageSectionDesc: 'MyChat ব্যবহারের জন্য আপনার পছন্দের ভাষা বেছে নিন।',
    timeFormatTitle: 'সময়ের ফরম্যাট',
    timeFormatDesc: 'চ্যাট মেসেজের পাশে সময় কীভাবে দেখাবে তা নির্ধারণ করুন।',
    hour12Label: '১২-ঘণ্টা (2:45 PM)',
    hour24Label: '২৪-ঘণ্টা (14:45)',
    messagePlaceholderPrefix: 'মেসেজ পাঠান',
    searchPlaceholder: 'খুঁজুন',
  },
  hi: {
    settingsTitle: 'यूज़र सेटिंग्स',
    changesSyncNote: 'बदलाव आपके Supabase प्रोफ़ाइल में सेव होते हैं',
    localPreviewNote: 'लोकल प्रीव्यू मोड में सेव किया गया',
    logOut: 'लॉग आउट',
    exitPreview: 'प्रीव्यू बंद करें',
    tabs: {
      account: 'मेरा अकाउंट',
      privacy: 'प्राइवेसी और सुरक्षा',
      notifications: 'नोटिफिकेशन',
      appearance: 'दिखावट (Appearance)',
      voice: 'वॉइस और वीडियो',
      keybinds: 'कीबाइंड्स और शॉर्टकट',
      devices: 'डिवाइस और सेशन',
      language: 'भाषा और क्षेत्र',
      about: 'MyChat के बारे में',
    },
    languageSectionTitle: 'ऐप की भाषा',
    languageSectionDesc: 'MyChat के लिए अपनी पसंदीदा भाषा चुनें।',
    timeFormatTitle: 'समय फ़ॉर्मेट',
    timeFormatDesc: 'चैट संदेशों के साथ समय दिखाने का तरीका चुनें।',
    hour12Label: '12-घंटे (2:45 PM)',
    hour24Label: '24-घंटे (14:45)',
    messagePlaceholderPrefix: 'संदेश भेजें',
    searchPlaceholder: 'खोजें',
  },
};

export function getUiStrings(lang: AppLanguage): AppUiStrings {
  return DICTIONARY[lang] ?? DICTIONARY.en;
}
