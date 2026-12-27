import { Linking } from 'react-native';

// Unset by default: screens must hide the WhatsApp option entirely rather than
// link to a placeholder/dead number (WAVE1_BRIEF.md: "hidden if unset").
export const SUPPORT_WHATSAPP_NUMBER = (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '').trim();

export const whatsappSupportUrl = (message?: string) => {
  const digits = SUPPORT_WHATSAPP_NUMBER.replace(/[^\d]/g, '');
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
};

export const openWhatsAppSupport = (message?: string) => Linking.openURL(whatsappSupportUrl(message));
