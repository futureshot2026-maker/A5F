import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nManager, Platform } from 'react-native';

export type Lang = 'ar' | 'en';
type Dict = Record<string, string>;

const en: Dict = {
  appName: 'Wasal', welcome: 'Hungry? We deliver.', login: 'Log in', register: 'Create account', email: 'Email', password: 'Password (min 8)', name: 'Full name',
  phone: 'Phone number', phoneHint: 'Palestinian mobile, e.g. +970599123456 or +972599123456',
  iAmCustomer: 'I want to order', iAmCourier: 'I want to deliver', logout: 'Log out',
  restaurants: 'Restaurants', orders: 'Orders', account: 'Account', search: 'Search restaurants',
  closed: 'Closed', outOfRange: 'Too far', min: 'Min', add: 'Add', cart: 'Cart', checkout: 'Checkout', placeOrder: 'Place order',
  subtotal: 'Subtotal', delivery: 'Delivery', total: 'Total', address: 'Delivery address', notes: 'Notes for the restaurant',
  cash: 'Cash on delivery', cashOnly: 'Cash on delivery only — card payments are not available yet.', card: 'Card (test mode)', emptyCart: 'Your cart is empty', noOrders: 'No orders yet',
  online: 'Online — receive orders', offline: 'Offline', available: 'Available orders', active: 'My deliveries', claim: 'Take order',
  markPicked: 'Picked up', markDelivered: 'Delivered', tracking: 'Order tracking', courier: 'Courier', retry: 'Retry', back: 'Back',
  err_network_error: 'No connection to the server.', err_invalid_credentials: 'Wrong email or password.', err_email_taken: 'Email already registered.',
  err_restaurant_closed: 'The restaurant is closed.', err_out_of_delivery_range: 'This address is too far for delivery.',
  err_below_minimum_order: 'Order is below the minimum.', err_item_unavailable: 'An item is no longer available.', err_payment_failed: 'Payment failed.',
  err_already_taken_or_unavailable: 'Another courier took this order.', err_go_online_first: 'Go online first.', err_validation: 'Please check the data entered.',
  err_unknown: 'Something went wrong. Try again.', err_invalid_phone: 'Enter a valid Palestinian mobile number.',
  s_placed: 'Order placed', s_accepted: 'Accepted', s_preparing: 'Preparing', s_ready: 'Ready for pickup', s_picked_up: 'On the way', s_delivered: 'Delivered', s_cancelled: 'Cancelled', s_rejected: 'Rejected',
  cancel: 'Cancel order',
  language: 'Language', languageArabic: 'العربية', languageEnglish: 'English', languageSaved: 'Language preference saved.',
  settings: 'Settings', support: 'Support & report a problem', deleteAccount: 'Delete account',
  deleteAccountTitle: 'Delete your account', deleteAccountBody: 'This permanently removes your personal data (name, email, phone) from your account. Your past orders stay in our records with identifying details removed, as required for bookkeeping. This cannot be undone.',
  deleteAccountConfirmTitle: 'Delete account?', deleteAccountConfirmBody: 'Are you sure? This cannot be undone.', deleteAccountButton: 'Delete my account permanently', deleteAccountDone: 'Your account has been deleted.',
  supportTitle: 'Support & report a problem', supportBody: 'Tell us what happened. Our team will follow up by email if you leave one.',
  reportCategory: 'Category', reportCategoryAbuse: 'Report abuse', reportCategorySupport: 'Get help', reportCategoryBug: 'Report a bug', reportCategoryOther: 'Other',
  reportMessage: 'Message', reportContactEmail: 'Your email (optional if logged in)', reportSend: 'Send', reportSent: 'Thank you — we received your message.',
  myAccount: 'My account',
};
const ar: Dict = {
  appName: 'وصل', welcome: 'جائع؟ نوصّل لك.', login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور (8 أحرف على الأقل)', name: 'الاسم الكامل',
  phone: 'رقم الهاتف', phoneHint: 'رقم فلسطيني، مثال: ‎+970599123456‎ أو ‎+972599123456‎',
  iAmCustomer: 'أريد أن أطلب', iAmCourier: 'أريد التوصيل', logout: 'تسجيل الخروج',
  restaurants: 'المطاعم', orders: 'الطلبات', account: 'حسابي', search: 'ابحث عن مطعم',
  closed: 'مغلق', outOfRange: 'بعيد جداً', min: 'الحد الأدنى', add: 'أضف', cart: 'السلة', checkout: 'إتمام الطلب', placeOrder: 'أرسل الطلب',
  subtotal: 'المجموع الفرعي', delivery: 'التوصيل', total: 'الإجمالي', address: 'عنوان التوصيل', notes: 'ملاحظات للمطعم',
  cash: 'الدفع عند الاستلام', cashOnly: 'الدفع كاشاً عند الاستلام فقط — الدفع بالبطاقة غير متاح حالياً.', card: 'بطاقة (وضع تجريبي)', emptyCart: 'السلة فارغة', noOrders: 'لا توجد طلبات بعد',
  online: 'متصل — استقبال الطلبات', offline: 'غير متصل', available: 'الطلبات المتاحة', active: 'توصيلاتي', claim: 'استلام الطلب',
  markPicked: 'تم الاستلام من المطعم', markDelivered: 'تم التسليم', tracking: 'تتبع الطلب', courier: 'المندوب', retry: 'إعادة المحاولة', back: 'رجوع',
  err_network_error: 'لا يوجد اتصال بالخادم.', err_invalid_credentials: 'البريد أو كلمة المرور غير صحيحة.', err_email_taken: 'البريد مسجل مسبقاً.',
  err_restaurant_closed: 'المطعم مغلق.', err_out_of_delivery_range: 'العنوان بعيد جداً عن المطعم.',
  err_below_minimum_order: 'قيمة الطلب أقل من الحد الأدنى.', err_item_unavailable: 'أحد الأصناف لم يعد متوفراً.', err_payment_failed: 'فشلت عملية الدفع.',
  err_already_taken_or_unavailable: 'مندوب آخر أخذ هذا الطلب.', err_go_online_first: 'فعّل حالة الاتصال أولاً.', err_validation: 'تحقق من البيانات المدخلة.',
  err_unknown: 'حدث خطأ. حاول مرة أخرى.', err_invalid_phone: 'أدخل رقم هاتف فلسطيني صحيح.',
  s_placed: 'تم إرسال الطلب', s_accepted: 'تم القبول', s_preparing: 'قيد التحضير', s_ready: 'جاهز للاستلام', s_picked_up: 'في الطريق', s_delivered: 'تم التسليم', s_cancelled: 'ملغي', s_rejected: 'مرفوض',
  cancel: 'إلغاء الطلب',
  language: 'اللغة', languageArabic: 'العربية', languageEnglish: 'English', languageSaved: 'تم حفظ لغة التطبيق.',
  settings: 'الإعدادات', support: 'الدعم والإبلاغ عن مشكلة', deleteAccount: 'حذف الحساب',
  deleteAccountTitle: 'حذف حسابك', deleteAccountBody: 'سيؤدي هذا إلى إزالة بياناتك الشخصية (الاسم والبريد والهاتف) من حسابك نهائياً. تبقى طلباتك السابقة في سجلاتنا بعد إزالة ما يحدد هويتك منها، كما تقتضي قواعد المحاسبة. لا يمكن التراجع عن هذا الإجراء.',
  deleteAccountConfirmTitle: 'حذف الحساب؟', deleteAccountConfirmBody: 'هل أنت متأكد؟ لا يمكن التراجع عن هذا الإجراء.', deleteAccountButton: 'احذف حسابي نهائياً', deleteAccountDone: 'تم حذف حسابك.',
  supportTitle: 'الدعم والإبلاغ عن مشكلة', supportBody: 'أخبرنا بما حدث. سيتواصل معك فريقنا عبر البريد الإلكتروني إذا تركت عنوانك.',
  reportCategory: 'نوع البلاغ', reportCategoryAbuse: 'الإبلاغ عن إساءة', reportCategorySupport: 'طلب مساعدة', reportCategoryBug: 'الإبلاغ عن خلل', reportCategoryOther: 'أخرى',
  reportMessage: 'الرسالة', reportContactEmail: 'بريدك الإلكتروني (اختياري إذا كنت مسجلاً للدخول)', reportSend: 'إرسال', reportSent: 'شكراً — وصلتنا رسالتك.',
  myAccount: 'حسابي',
};
const dicts: Record<Lang, Dict> = { en, ar };

const LANG_KEY = 'wasal_lang';
const langStorage = {
  get: async (): Promise<string | null> => (Platform.OS === 'web' ? (globalThis.localStorage?.getItem(LANG_KEY) ?? null) : SecureStore.getItemAsync(LANG_KEY)),
  set: async (v: Lang) => { if (Platform.OS === 'web') globalThis.localStorage?.setItem(LANG_KEY, v); else await SecureStore.setItemAsync(LANG_KEY, v); },
};

type Ctx = { lang: Lang; isRTL: boolean; t: (k: string) => string; setLang: (l: Lang) => void; ready: boolean };
const LangContext = createContext<Ctx | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Arabic is the app default regardless of device locale; English is opt-in and persisted.
  const [lang, setLangState] = useState<Lang>('ar');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      const saved = await langStorage.get();
      if (saved === 'ar' || saved === 'en') setLangState(saved);
      setReady(true);
    })();
  }, []);
  const isRTL = lang === 'ar';
  useEffect(() => {
    // Best effort: flips native layout direction. Our own screens drive RTL manually
    // (see Row/Field in ui.tsx) so they render correctly without a reload; this call
    // only improves native primitives (e.g. text input caret) and takes full effect
    // after the app is restarted, which we cannot trigger programmatically here.
    if (I18nManager.isRTL !== isRTL) { I18nManager.allowRTL(isRTL); I18nManager.forceRTL(isRTL); }
  }, [isRTL]);
  const setLang = useCallback((l: Lang) => { setLangState(l); void langStorage.set(l); }, []);
  const t = useCallback((k: string) => dicts[lang][k] ?? en[k] ?? k, [lang]);
  return <LangContext.Provider value={{ lang, isRTL, t, setLang, ready }}>{children}</LangContext.Provider>;
}

export function useLang() {
  const c = useContext(LangContext);
  if (!c) throw new Error('useLang() must be used inside <LanguageProvider>');
  return c;
}

export const errText = (t: (k: string) => string, code: string) => (t('err_' + code) !== 'err_' + code ? t('err_' + code) : t('err_unknown'));
