import { getLocales } from 'expo-localization';

type Dict = Record<string, string>;
const en: Dict = {
  welcome: 'Hungry? We deliver.', login: 'Log in', register: 'Create account', email: 'Email', password: 'Password (min 8)', name: 'Full name',
  iAmCustomer: 'I want to order', iAmCourier: 'I want to deliver', logout: 'Log out',
  restaurants: 'Restaurants', orders: 'Orders', account: 'Account', search: 'Search restaurants',
  closed: 'Closed', outOfRange: 'Too far', min: 'Min', add: 'Add', cart: 'Cart', checkout: 'Checkout', placeOrder: 'Place order',
  subtotal: 'Subtotal', delivery: 'Delivery', total: 'Total', address: 'Delivery address', notes: 'Notes for the restaurant',
  cash: 'Cash on delivery', card: 'Card (test mode)', emptyCart: 'Your cart is empty', noOrders: 'No orders yet',
  online: 'Online — receive orders', offline: 'Offline', available: 'Available orders', active: 'My deliveries', claim: 'Take order',
  markPicked: 'Picked up', markDelivered: 'Delivered', tracking: 'Order tracking', courier: 'Courier', retry: 'Retry',
  err_network_error: 'No connection to the server.', err_invalid_credentials: 'Wrong email or password.', err_email_taken: 'Email already registered.',
  err_restaurant_closed: 'The restaurant is closed.', err_out_of_delivery_range: 'This address is too far for delivery.',
  err_below_minimum_order: 'Order is below the minimum.', err_item_unavailable: 'An item is no longer available.', err_payment_failed: 'Payment failed.',
  err_already_taken_or_unavailable: 'Another courier took this order.', err_go_online_first: 'Go online first.', err_validation: 'Please check the data entered.',
  err_unknown: 'Something went wrong. Try again.',
  s_placed: 'Order placed', s_accepted: 'Accepted', s_preparing: 'Preparing', s_ready: 'Ready for pickup', s_picked_up: 'On the way', s_delivered: 'Delivered', s_cancelled: 'Cancelled', s_rejected: 'Rejected',
  cancel: 'Cancel order',
};
const ar: Dict = {
  welcome: 'جائع؟ نوصّل لك.', login: 'تسجيل الدخول', register: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور (8 أحرف على الأقل)', name: 'الاسم الكامل',
  iAmCustomer: 'أريد أن أطلب', iAmCourier: 'أريد التوصيل', logout: 'تسجيل الخروج',
  restaurants: 'المطاعم', orders: 'الطلبات', account: 'حسابي', search: 'ابحث عن مطعم',
  closed: 'مغلق', outOfRange: 'بعيد جداً', min: 'الحد الأدنى', add: 'أضف', cart: 'السلة', checkout: 'إتمام الطلب', placeOrder: 'أرسل الطلب',
  subtotal: 'المجموع الفرعي', delivery: 'التوصيل', total: 'الإجمالي', address: 'عنوان التوصيل', notes: 'ملاحظات للمطعم',
  cash: 'الدفع عند الاستلام', card: 'بطاقة (وضع تجريبي)', emptyCart: 'السلة فارغة', noOrders: 'لا توجد طلبات بعد',
  online: 'متصل — استقبال الطلبات', offline: 'غير متصل', available: 'الطلبات المتاحة', active: 'توصيلاتي', claim: 'استلام الطلب',
  markPicked: 'تم الاستلام من المطعم', markDelivered: 'تم التسليم', tracking: 'تتبع الطلب', courier: 'المندوب', retry: 'إعادة المحاولة',
  err_network_error: 'لا يوجد اتصال بالخادم.', err_invalid_credentials: 'البريد أو كلمة المرور غير صحيحة.', err_email_taken: 'البريد مسجل مسبقاً.',
  err_restaurant_closed: 'المطعم مغلق.', err_out_of_delivery_range: 'العنوان بعيد جداً عن المطعم.',
  err_below_minimum_order: 'قيمة الطلب أقل من الحد الأدنى.', err_item_unavailable: 'أحد الأصناف لم يعد متوفراً.', err_payment_failed: 'فشلت عملية الدفع.',
  err_already_taken_or_unavailable: 'مندوب آخر أخذ هذا الطلب.', err_go_online_first: 'فعّل حالة الاتصال أولاً.', err_validation: 'تحقق من البيانات المدخلة.',
  err_unknown: 'حدث خطأ. حاول مرة أخرى.',
  s_placed: 'تم إرسال الطلب', s_accepted: 'تم القبول', s_preparing: 'قيد التحضير', s_ready: 'جاهز للاستلام', s_picked_up: 'في الطريق', s_delivered: 'تم التسليم', s_cancelled: 'ملغي', s_rejected: 'مرفوض',
  cancel: 'إلغاء الطلب',
};
const dicts: Record<string, Dict> = { en, ar };
const lang = getLocales()[0]?.languageCode ?? 'en';
const dict = dicts[lang] ?? en;
export const isRTL = lang === 'ar';
export const t = (k: string) => dict[k] ?? en[k] ?? k;
export const errText = (code: string) => t('err_' + code) !== 'err_' + code ? t('err_' + code) : t('err_unknown');
