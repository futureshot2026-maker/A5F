import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nManager, Platform } from 'react-native';

export type Lang = 'ar' | 'en';
type Dict = Record<string, string>;

const en: Dict = {
  appName: 'Elak', welcome: 'Hungry? We deliver.', login: 'Log in', register: 'Create account', email: 'Email', password: 'Password (min 8)', name: 'Full name',
  phone: 'Phone number', phoneHint: 'Palestinian mobile, e.g. +970599123456 or +972599123456',
  iAmCustomer: 'I want to order', iAmCourier: 'I want to deliver', logout: 'Log out',
  restaurants: 'Restaurants', orders: 'Orders', account: 'Account', search: 'Search restaurants',
  closed: 'Closed', outOfRange: 'Too far', min: 'Min', unitMin: 'min', unitKm: 'km', add: 'Add', cart: 'Cart', checkout: 'Checkout', placeOrder: 'Place order',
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
  // Merchant (v2, SPEC_MULTISTORE.md) screens.
  products: 'Products', addProduct: 'Add product', productName: 'Product name', price: 'Price', priceHint: 'Price in ₪',
  stock: 'Stock in hand', stockHint: 'Leave empty if you do not track stock for this product', productAvailable: 'Available', productUnavailable: 'Unavailable',
  save: 'Save', saved: 'Saved', close: 'Close', unit: 'Unit', unit_piece: 'Piece', unit_kg: 'Kilogram', unit_g: 'Gram', unit_l: 'Litre', unit_ml: 'Millilitre',
  noProducts: 'No products yet', newOrder: 'New order', accept: 'Accept', reject: 'Reject', startPreparing: 'Start preparing', markReady: 'Mark as ready',
  storeOpen: 'Store open — receiving orders', storeClosed: 'Store closed', storePhone: 'Store phone number', callCustomer: 'Call customer',
  deliveryCode: 'Delivery code', enterDeliveryCode: 'Ask the customer for their 4-digit delivery code', confirmDelivery: 'Confirm delivery',
  couldNotDeliver: 'Could not deliver', deliveryFailedReasonTitle: 'Why could you not deliver this order?',
  reasonCustomerUnreachable: 'Customer unreachable', reasonWrongAddress: 'Wrong or incomplete address', reasonRefused: 'Customer refused the order', reasonOther: 'Other reason',
  s_delivery_failed: 'Delivery failed', err_bad_delivery_code: 'Wrong delivery code. Ask the customer to check it.',
  err_locked_pending_admin: 'Too many wrong codes. This delivery is locked — contact support.',
  productSection: 'Section (shelf/menu group)', productSectionHint: 'e.g. Mains, Dairy, Aisle 3', sectionDefault: 'General',
  err_delivery_code_locked: 'This order is locked after too many wrong codes. Only an admin can complete it now.',
  // Customer (v2, SPEC_MULTISTORE.md): category grid, store/mall, search, options,
  // substitution, age confirmation, COD limit, delivery code on tracking.
  categories: 'Categories', nearby: 'Nearby', searchPlaceholder: 'Search stores and products', noResults: 'No results',
  mall: 'Mall', storesInMall: 'Stores in this mall', viewCart: 'View cart', storeClosedShort: 'Closed',
  outOfStock: 'Out of stock', left: 'left', prescriptionRequired: 'Requires a prescription — please visit or call the pharmacy.',
  optionsTitle: 'Options', required: 'Required', optional: 'Optional', chooseOne: 'Choose one', chooseUpTo: 'Choose up to',
  addToCart: 'Add to cart', switchStoreTitle: 'Start a new cart?',
  switchStoreBody: 'Your cart has items from another store. Adding this item will clear your current cart.',
  switchStoreConfirm: 'Clear cart & add', switchStoreCancel: 'Keep current cart',
  allowSubstitution: 'Allow substitution if an item is unavailable', substitutionNotes: 'Notes about substitution (optional)',
  confirmAge: 'I confirm I am old enough to buy the age-restricted item(s) in this order',
  codLimitWarning: 'This order may be too large for cash on delivery in this category. If refused, please visit or call the store.',
  deliveryCodeHint: 'Give this code to the courier only when your order arrives.',
  err_cod_limit_exceeded: 'This order is too large for cash on delivery in this category. Please visit the store or contact it directly.',
  err_age_confirmation_required: 'Please confirm you are old enough to buy this item.',
  err_out_of_stock: 'An item just went out of stock.', err_prescription_required: 'This item requires a prescription and cannot be ordered in-app.',
  err_store_closed: 'This store is closed.', err_address_outside_palestine: 'Please choose a delivery address inside Palestine.',
  err_product_unavailable: 'An item is no longer available.',
  // Wave 1 (JWA-63): verified/price-match store flags + Trust & Safety screen.
  // Both badges render only when the API sends the flag as true — never assumed.
  verifiedBadge: 'Verified by Elak', priceMatchPledgeBadge: 'Price pledge: in-app price = in-store price',
  trustSafety: 'Trust & Safety', trustSafetyTitle: 'Trust & Safety',
  trustSafetyIntro: 'This page only lists things Elak actually does today. We will not list a feature here before it is real.',
  trustSafetyDeliveryCodeTitle: 'Delivery confirmation code',
  trustSafetyDeliveryCodeBody: 'Orders from stores that require it get a one-time code. The courier must get this code from you before the order is marked delivered, so a delivery cannot be confirmed without you.',
  trustSafetyCodLimitTitle: 'Cash-on-delivery limits',
  trustSafetyCodLimitBody: 'Some categories cap how large a cash-on-delivery order can be, to limit the courier carrying large sums of cash and reduce fraud risk.',
  trustSafetyAgeRxTitle: 'Age-restricted and prescription items',
  trustSafetyAgeRxBody: 'Age-restricted items require you to confirm you are of legal age before ordering. Items that require a prescription cannot be ordered in the app at all — you are asked to contact the pharmacy directly.',
  trustSafetyAccountDeletionTitle: 'Account deletion',
  trustSafetyAccountDeletionBody: 'You can permanently delete your account and personal data at any time from your account settings.',
  trustSafetyReportsTitle: 'Reporting a problem',
  trustSafetyReportsBody: 'You can report abuse, a bug, or ask for help at any time; our team follows up by email if you leave one.',
  trustSafetyManageAccount: 'Manage account deletion', trustSafetyOpenSupport: 'Report a problem',
  // Wave 1 (JWA-62): honest order tracking (stale courier location notice) + WhatsApp human support.
  locationStale: "Live location isn't updating right now — the courier is still on the way.",
  supportWhatsappTitle: 'Chat with a person on WhatsApp', supportWhatsappBody: 'Skip the form — message our support team directly on WhatsApp.',
  supportWhatsappButton: 'Open WhatsApp',
  // Wave 1 (JWA-61): saved addresses, reorder, Arabic-tolerant search.
  savedAddresses: 'Saved addresses', noSavedAddresses: 'No saved addresses yet.', addAddress: 'Add an address',
  addressLabel: 'Label', addressLabelHint: 'e.g. Home, Work', addressLine: 'Address',
  addressUsesCurrentLocation: 'Saved using your current location.',
  deleteAddress: 'Delete', deleteAddressConfirmTitle: 'Delete this address?',
  savedAddressLimitReached: 'You have reached the limit of 5 saved addresses. Delete one to add another.',
  saveThisAddress: 'Save this address for next time',
  reorder: 'Reorder', reorderReplaceCartBody: 'This will clear your current cart and add this order’s items instead.',
  reorderNoneAvailableTitle: 'Nothing to reorder', reorderNoneAvailableBody: 'None of the items in this order are available anymore.',
  reorderSomeUnavailableTitle: 'Some items were unavailable', reorderSomeUnavailableBody: 'Added what’s still available to your cart. Not available anymore:',
  reorderErrorTitle: 'Could not reorder',
  // Wave 2 (JWA-69): nearest-landmark field at checkout + customer accept/reject
  // of a merchant-proposed per-line substitution on the order tracking screen.
  landmark: 'Nearest landmark (optional)', landmarkHint: 'e.g. near the big mosque, next to the pharmacy',
  substitutionProposedTitle: 'The store proposed a substitution',
  substitutionProposedBody: '"{original}" is unavailable. Replace it with "{substitute}"?',
  substitutionNoPriceChange: 'No change in price.', substitutionPriceIncrease: 'Price increases by', substitutionPriceDecrease: 'Price decreases by',
  substitutionAcceptedNote: 'This item was substituted with your approval.', substitutionRejectedNote: 'You declined the proposed substitution for this item.',
  err_no_pending_proposal: 'This substitution proposal is no longer pending.',
  // Wave 2 (JWA-70): merchant per-line substitution proposal UI + courier cash-balance tab.
  proposeSubstitution: 'Propose a substitution', chooseSubstituteProduct: 'Choose a replacement product',
  substitutionAwaitingCustomer: 'Awaiting customer response', noSubstituteProducts: 'No other available products in your store to offer as a replacement.',
  err_substitution_not_allowed: 'This order does not allow substitutions.', err_invalid_order_status: 'This order is no longer at a stage where you can propose a substitution.',
  err_invalid_substitute_product: 'That product cannot be used as a replacement.', err_substitute_unavailable: 'That replacement product is currently unavailable.',
  err_invalid_quantity: 'That replacement is not sold in a compatible quantity for this line.', err_already_accepted: 'This line was already substituted.',
  err_substitute_same_as_original: 'Choose a different product than the original.',
  courierCashTab: 'Cash', courierCashOutstanding: 'Cash in hand (not yet remitted)', courierCashNone: 'No outstanding cash — you are all settled up.',
  // Wave 3 (JWA-74): courier one-tap road report + offline sync queue, merchant stamp-card settings.
  pendingSync: 'Pending sync', pendingSyncCount: '{n} waiting to sync',
  reportRoadIssue: 'Road conditions', reportRoadIssueButton: 'Report an issue',
  reportRoadIssueHint: 'Reports your current (or last known) location. Other couriers and customers near here will see the delay reason.',
  reportKindClosure: 'Road closed', reportKindCheckpointDelay: 'Checkpoint delay', reportKindPowerOutage: 'Power outage',
  reportRoadIssueSent: 'Reported — thank you.', err_rate_limited: 'You reported too recently. Please wait before reporting again.',
  stampCardTitle: 'Stamp card', stampGoalLabel: 'Stamps needed for a reward', stampGoalHint: 'Leave empty to turn off the stamp card for this store. Otherwise, 3–15 delivered orders.',
  stampRewardLabel: 'Reward value (₪)', stampRewardHint: 'Credited as a discount on the order that reaches the goal.',
  stampCardSaved: 'Stamp card settings saved.',
  // Wave 3 (JWA-73): customer-facing eta_reason note (store list/detail/order) and
  // stamp-card progress (store page + account). Raw server `kind` values only —
  // closure | checkpoint_delay | power_outage — with a fallback for any other value.
  etaDelayClosure: 'Delayed — nearby road closure', etaDelayCheckpointDelay: 'Delayed — checkpoint nearby', etaDelayPowerOutage: 'Delayed — power outage nearby', etaDelayOther: 'Delayed — local road conditions',
  stampProgressCount: '{count} of {goal} stamps', stampProgressReward: 'Reach {goal} to get {reward} off your next order',
  stampProgressReached: 'Reward ready — applied automatically on your next order', noStampCards: 'No stamp cards yet',
  loyaltyDiscountApplied: 'Stamp card reward',
};
const ar: Dict = {
  appName: 'إلك', welcome: 'جائع؟ نوصّل لك.', login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور (8 أحرف على الأقل)', name: 'الاسم الكامل',
  phone: 'رقم الهاتف', phoneHint: 'رقم فلسطيني، مثال: ‎+970599123456‎ أو ‎+972599123456‎',
  iAmCustomer: 'أريد أن أطلب', iAmCourier: 'أريد التوصيل', logout: 'تسجيل الخروج',
  restaurants: 'المطاعم', orders: 'الطلبات', account: 'حسابي', search: 'ابحث عن مطعم',
  closed: 'مغلق', outOfRange: 'بعيد جداً', min: 'الحد الأدنى', unitMin: 'دقيقة', unitKm: 'كم', add: 'أضف', cart: 'السلة', checkout: 'إتمام الطلب', placeOrder: 'أرسل الطلب',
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
  // شاشات التاجر (v2، راجع SPEC_MULTISTORE.md).
  products: 'المنتجات', addProduct: 'إضافة منتج', productName: 'اسم المنتج', price: 'السعر', priceHint: 'السعر بالشيكل',
  stock: 'الكمية المتوفرة', stockHint: 'اتركه فارغاً إذا كنت لا تتابع كمية هذا المنتج', productAvailable: 'متوفر', productUnavailable: 'غير متوفر',
  save: 'حفظ', saved: 'تم الحفظ', close: 'إغلاق', unit: 'الوحدة', unit_piece: 'قطعة', unit_kg: 'كيلوغرام', unit_g: 'غرام', unit_l: 'لتر', unit_ml: 'مليلتر',
  noProducts: 'لا توجد منتجات بعد', newOrder: 'طلب جديد', accept: 'قبول', reject: 'رفض', startPreparing: 'ابدأ التحضير', markReady: 'جاهز للاستلام',
  storeOpen: 'المتجر مفتوح — يستقبل الطلبات', storeClosed: 'المتجر مغلق', storePhone: 'رقم هاتف المتجر', callCustomer: 'اتصال بالزبون',
  deliveryCode: 'رمز التسليم', enterDeliveryCode: 'اطلب من الزبون رمز التسليم المكوّن من 4 أرقام', confirmDelivery: 'تأكيد التسليم',
  couldNotDeliver: 'تعذر التسليم', deliveryFailedReasonTitle: 'لماذا تعذر تسليم هذا الطلب؟',
  reasonCustomerUnreachable: 'تعذر الوصول إلى الزبون', reasonWrongAddress: 'عنوان خاطئ أو غير مكتمل', reasonRefused: 'رفض الزبون استلام الطلب', reasonOther: 'سبب آخر',
  s_delivery_failed: 'تعذر التسليم', err_bad_delivery_code: 'رمز التسليم غير صحيح. اطلب من الزبون التأكد منه.',
  err_locked_pending_admin: 'محاولات خاطئة كثيرة. تم قفل هذا التسليم — تواصل مع الدعم.',
  productSection: 'القسم (الرف/قسم القائمة)', productSectionHint: 'مثال: أطباق رئيسية، ألبان، ممر 3', sectionDefault: 'عام',
  err_delivery_code_locked: 'تم قفل هذا الطلب بعد محاولات خاطئة متعددة. فقط الإدارة يمكنها إكماله الآن.',
  // شاشات العميل (v2، راجع SPEC_MULTISTORE.md): شبكة الفئات، المتجر/المول، البحث،
  // الخيارات، الاستبدال، تأكيد العمر، حد الدفع عند الاستلام، رمز التسليم في التتبع.
  categories: 'الفئات', nearby: 'قريب منك', searchPlaceholder: 'ابحث عن متجر أو منتج', noResults: 'لا توجد نتائج',
  mall: 'المول', storesInMall: 'المتاجر داخل هذا المول', viewCart: 'عرض السلة', storeClosedShort: 'مغلق',
  outOfStock: 'غير متوفر', left: 'متبقي', prescriptionRequired: 'يتطلب وصفة طبية — يرجى زيارة الصيدلية أو الاتصال بها.',
  optionsTitle: 'الخيارات', required: 'إلزامي', optional: 'اختياري', chooseOne: 'اختر واحداً', chooseUpTo: 'اختر حتى',
  addToCart: 'أضف إلى السلة', switchStoreTitle: 'بدء سلة جديدة؟',
  switchStoreBody: 'سلتك الحالية تحتوي على أصناف من متجر آخر. إضافة هذا الصنف ستفرغ سلتك الحالية.',
  switchStoreConfirm: 'إفراغ السلة والإضافة', switchStoreCancel: 'الإبقاء على سلتي الحالية',
  allowSubstitution: 'اسمح باستبدال الصنف إذا لم يكن متوفراً', substitutionNotes: 'ملاحظات حول الاستبدال (اختياري)',
  confirmAge: 'أؤكد أنني بالغ السن القانوني لشراء الصنف/الأصناف المقيدة بالعمر في هذا الطلب',
  codLimitWarning: 'قد يكون هذا الطلب كبيراً جداً للدفع عند الاستلام لهذه الفئة. إذا رُفض، يرجى زيارة المتجر أو الاتصال به.',
  deliveryCodeHint: 'أعط هذا الرمز للمندوب فقط عند وصول طلبك.',
  err_cod_limit_exceeded: 'هذا الطلب كبير جداً للدفع عند الاستلام في هذه الفئة. يرجى زيارة المتجر أو الاتصال به مباشرة.',
  err_age_confirmation_required: 'يرجى تأكيد أنك بالغ السن القانوني لشراء هذا الصنف.',
  err_out_of_stock: 'أحد الأصناف نفد للتو من المخزون.', err_prescription_required: 'هذا الصنف يتطلب وصفة طبية ولا يمكن طلبه عبر التطبيق.',
  err_store_closed: 'هذا المتجر مغلق.', err_address_outside_palestine: 'يرجى اختيار عنوان توصيل داخل فلسطين.',
  err_product_unavailable: 'أحد الأصناف لم يعد متوفراً.',
  // الموجة 1 (JWA-63): شارتا التحقق وتعهد السعر + شاشة الثقة والأمان.
  // الشارتان تظهران فقط عندما يرسل الخادم القيمة الحقيقية true — لا افتراض من التطبيق.
  verifiedBadge: 'تم التحقق من إلك', priceMatchPledgeBadge: 'تعهد السعر: السعر داخل التطبيق = سعر المحل',
  trustSafety: 'الثقة والأمان', trustSafetyTitle: 'الثقة والأمان',
  trustSafetyIntro: 'هذه الصفحة تعرض فقط ما يقدّمه إلك فعلاً اليوم. لن نضيف ميزة هنا قبل أن تكون موجودة فعلاً في التطبيق.',
  trustSafetyDeliveryCodeTitle: 'رمز تأكيد التسليم',
  trustSafetyDeliveryCodeBody: 'الطلبات من المتاجر التي تتطلب ذلك تحصل على رمز لمرة واحدة. يجب على المندوب الحصول على هذا الرمز منك قبل أن يُعلَّم الطلب كمُسلَّم، فلا يمكن تأكيد التسليم دون علمك.',
  trustSafetyCodLimitTitle: 'حدود الدفع عند الاستلام',
  trustSafetyCodLimitBody: 'بعض الفئات تضع حداً أقصى لحجم الطلب المدفوع نقداً عند الاستلام، لتقليل المبالغ النقدية التي يحملها المندوب وتقليل خطر الاحتيال.',
  trustSafetyAgeRxTitle: 'الأصناف المقيدة بالعمر والتي تتطلب وصفة طبية',
  trustSafetyAgeRxBody: 'الأصناف المقيدة بالعمر تتطلب منك تأكيد أنك بالغ السن القانوني قبل الطلب. أما الأصناف التي تتطلب وصفة طبية فلا يمكن طلبها عبر التطبيق إطلاقاً — يُطلب منك التواصل مع الصيدلية مباشرة.',
  trustSafetyAccountDeletionTitle: 'حذف الحساب',
  trustSafetyAccountDeletionBody: 'يمكنك حذف حسابك وبياناتك الشخصية نهائياً في أي وقت من إعدادات حسابك.',
  trustSafetyReportsTitle: 'الإبلاغ عن مشكلة',
  trustSafetyReportsBody: 'يمكنك الإبلاغ عن إساءة أو خلل أو طلب المساعدة في أي وقت؛ سيتواصل معك فريقنا عبر البريد الإلكتروني إذا تركت عنوانك.',
  trustSafetyManageAccount: 'إدارة حذف الحساب', trustSafetyOpenSupport: 'الإبلاغ عن مشكلة',
  // الموجة 1 (JWA-62): تتبع طلب صادق (تنبيه عند توقف موقع المندوب) + دعم بشري عبر واتساب.
  locationStale: 'الموقع المباشر لا يتحدّث حالياً — المندوب لا يزال في الطريق.',
  supportWhatsappTitle: 'تحدث مع شخص عبر واتساب', supportWhatsappBody: 'تخطَّ النموذج — راسل فريق الدعم مباشرة عبر واتساب.',
  supportWhatsappButton: 'فتح واتساب',
  // الموجة 1 (JWA-61): العناوين المحفوظة، إعادة الطلب، البحث المتسامح مع اللهجة.
  savedAddresses: 'العناوين المحفوظة', noSavedAddresses: 'لا توجد عناوين محفوظة بعد.', addAddress: 'إضافة عنوان',
  addressLabel: 'الاسم', addressLabelHint: 'مثال: المنزل، العمل', addressLine: 'العنوان',
  addressUsesCurrentLocation: 'تم الحفظ باستخدام موقعك الحالي.',
  deleteAddress: 'حذف', deleteAddressConfirmTitle: 'حذف هذا العنوان؟',
  savedAddressLimitReached: 'وصلت إلى الحد الأقصى وهو 5 عناوين محفوظة. احذف عنواناً لإضافة آخر.',
  saveThisAddress: 'احفظ هذا العنوان للمرة القادمة',
  reorder: 'إعادة الطلب', reorderReplaceCartBody: 'سيؤدي هذا إلى إفراغ سلتك الحالية وإضافة أصناف هذا الطلب بدلاً منها.',
  reorderNoneAvailableTitle: 'لا يوجد ما يمكن إعادة طلبه', reorderNoneAvailableBody: 'لم يعد أي من أصناف هذا الطلب متوفراً.',
  reorderSomeUnavailableTitle: 'بعض الأصناف لم تعد متوفرة', reorderSomeUnavailableBody: 'تمت إضافة ما لا يزال متوفراً إلى سلتك. لم يعد متوفراً:',
  reorderErrorTitle: 'تعذرت إعادة الطلب',
  // الموجة 2 (JWA-69): حقل أقرب معلم عند إتمام الطلب + قبول/رفض الزبون لاستبدال
  // مقترح من المتجر لصنف معين في شاشة تتبع الطلب.
  landmark: 'أقرب معلم (اختياري)', landmarkHint: 'مثال: بجانب المسجد الكبير، قرب الصيدلية',
  substitutionProposedTitle: 'اقترح المتجر استبدالاً',
  substitutionProposedBody: '"{original}" غير متوفر. استبداله بـ "{substitute}"؟',
  substitutionNoPriceChange: 'لا تغيير في السعر.', substitutionPriceIncrease: 'يزيد السعر بمقدار', substitutionPriceDecrease: 'ينقص السعر بمقدار',
  substitutionAcceptedNote: 'تم استبدال هذا الصنف بموافقتك.', substitutionRejectedNote: 'رفضت الاستبدال المقترح لهذا الصنف.',
  err_no_pending_proposal: 'اقتراح الاستبدال هذا لم يعد قائماً.',
  // الموجة 2 (JWA-70): واجهة التاجر لاقتراح استبدال لصنف معين + شاشة رصيد النقد لدى المندوب.
  proposeSubstitution: 'اقتراح استبدال', chooseSubstituteProduct: 'اختر منتجاً بديلاً',
  substitutionAwaitingCustomer: 'بانتظار رد الزبون', noSubstituteProducts: 'لا توجد منتجات أخرى متاحة في متجرك لعرضها كبديل.',
  err_substitution_not_allowed: 'هذا الطلب لا يسمح بالاستبدال.', err_invalid_order_status: 'هذا الطلب لم يعد في مرحلة تسمح باقتراح استبدال.',
  err_invalid_substitute_product: 'لا يمكن استخدام هذا المنتج كبديل.', err_substitute_unavailable: 'المنتج البديل غير متوفر حالياً.',
  err_invalid_quantity: 'هذا البديل غير مطابق في وحدة القياس لهذا الصنف.', err_already_accepted: 'تم استبدال هذا الصنف مسبقاً.',
  err_substitute_same_as_original: 'اختر منتجاً مختلفاً عن الأصلي.',
  courierCashTab: 'النقد', courierCashOutstanding: 'النقد بحوزتك (لم يُسلَّم بعد)', courierCashNone: 'لا يوجد نقد متبقٍ — حسابك مسدد بالكامل.',
  // الموجة 3 (JWA-74): بلاغ الطريق بلمسة واحدة من المندوب + طابور المزامنة دون اتصال، وإعدادات بطاقة أختام التاجر.
  pendingSync: 'بانتظار المزامنة', pendingSyncCount: '{n} بانتظار المزامنة',
  reportRoadIssue: 'حالة الطريق', reportRoadIssueButton: 'الإبلاغ عن مشكلة',
  reportRoadIssueHint: 'سيتم الإبلاغ بموقعك الحالي (أو آخر موقع معروف). سيرى المندوبون والزبائن القريبون سبب التأخير.',
  reportKindClosure: 'إغلاق طريق', reportKindCheckpointDelay: 'تأخير عند حاجز', reportKindPowerOutage: 'انقطاع كهرباء',
  reportRoadIssueSent: 'تم الإبلاغ — شكراً لك.', err_rate_limited: 'لقد أبلغت مؤخراً جداً. يرجى الانتظار قبل الإبلاغ مجدداً.',
  stampCardTitle: 'بطاقة الأختام', stampGoalLabel: 'عدد الأختام المطلوبة للمكافأة', stampGoalHint: 'اتركه فارغاً لإيقاف بطاقة الأختام لهذا المتجر. وإلا، من 3 إلى 15 طلباً مُسلَّماً.',
  stampRewardLabel: 'قيمة المكافأة (₪)', stampRewardHint: 'تُحتسب كخصم على الطلب الذي يصل إلى الهدف.',
  stampCardSaved: 'تم حفظ إعدادات بطاقة الأختام.',
  // الموجة 3 (JWA-73): سبب التأخير (eta_reason) للزبون في قائمة المتاجر/تفاصيل المتجر/الطلب،
  // وتقدّم بطاقة الأختام في صفحة المتجر والحساب. قيم `kind` الخام من الخادم فقط.
  etaDelayClosure: 'تأخير — إغلاق طريق قريب', etaDelayCheckpointDelay: 'تأخير — حاجز قريب', etaDelayPowerOutage: 'تأخير — انقطاع كهرباء قريب', etaDelayOther: 'تأخير — ظروف طريق محلية',
  stampProgressCount: '{count} من {goal} أختام', stampProgressReward: 'اجمع {goal} أختام لتحصل على خصم {reward} على طلبك القادم',
  stampProgressReached: 'المكافأة جاهزة — ستُطبّق تلقائياً على طلبك القادم', noStampCards: 'لا توجد بطاقات أختام بعد',
  loyaltyDiscountApplied: 'مكافأة بطاقة الأختام',
};
const dicts: Record<Lang, Dict> = { en, ar };

const LANG_KEY = 'elak_lang';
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

// Maps the server's raw road_report `kind` slug (API.md "Road reports (Wave 3)")
// to a localized note. Unknown/future kinds fall back to etaDelayOther rather than
// showing the raw slug or hiding the delay entirely.
const ETA_REASON_KEYS: Record<string, string> = { closure: 'etaDelayClosure', checkpoint_delay: 'etaDelayCheckpointDelay', power_outage: 'etaDelayPowerOutage' };
export const etaReasonText = (t: (k: string) => string, reason: string | null | undefined) => (reason ? t(ETA_REASON_KEYS[reason] ?? 'etaDelayOther') : null);
