// رموز القراء والرواة في طيبة النشر
//
// ترتيب ابن الجزري في البيت:
// أبج دهز حطي كلم نصع فضق رست ثخذ ظغش
//
// كل ثلاثية: رمز الإمام ثم رمزا راوييه، على ترتيب طيبة النشر.
// خلف العاشر وراوياه إدريس وإسحاق بلا رموز في هذا الاصطلاح.

export const DEFAULT_NARRATOR_SYMBOLS: Record<string, string> = {
  // نافع: أبج
  'narrator-qalun': 'ب',
  'narrator-warsh': 'ج',

  // ابن كثير: دهز
  'narrator-al-bazzi': 'ه',
  'narrator-qunbul': 'ز',

  // أبو عمرو: حطي
  'narrator-al-duri-abu-amr': 'ط',
  'narrator-al-susi': 'ي',

  // ابن عامر: كلم
  'narrator-hisham': 'ل',
  'narrator-ibn-dhakwan': 'م',

  // عاصم: نصع
  'narrator-shubah': 'ص',
  'narrator-hafs': 'ع',

  // حمزة: فضق
  'narrator-khalaf-hamzah': 'ض',
  'narrator-khallad': 'ق',

  // الكسائي: رست
  'narrator-al-layth': 'س',
  'narrator-al-duri-kisai': 'ت',

  // أبو جعفر: ثخذ
  'narrator-ibn-wardan': 'خ',
  'narrator-ibn-jammaz': 'ذ',

  // يعقوب: ظغش
  'narrator-ruways': 'غ',
  'narrator-rawh': 'ش',

  // خلف العاشر: لا رمز له ولا لراوييه.
  'narrator-idris': '',
  'narrator-ishaq': '',
};

/** رمز الإمام: الحرف الأول من ثلاثيته في طيبة النشر. */
export const DEFAULT_IMAM_SYMBOLS: Record<string, string> = {
  'imam-nafi': 'أ',
  'imam-ibn-kathir': 'د',
  'imam-abu-amr': 'ح',
  'imam-ibn-amir': 'ك',
  'imam-asim': 'ن',
  'imam-hamzah': 'ف',
  'imam-al-kisai': 'ر',
  'imam-abu-jafar': 'ث',
  'imam-yaqub': 'ظ',

  // خلف العاشر لم ينفرد برمز في اصطلاح الطيبة.
  'imam-khalaf': '',
};
