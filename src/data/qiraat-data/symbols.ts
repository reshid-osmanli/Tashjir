// رموز القراء والرواة في طيبة النشر
//
// تُبنى الرموز على الكلمات التسع التي نظمها ابن الجزري:
// أبج، دهز، حطي، كلم، نصع، فضق، رست، ثخذ، ظغش.
// الحرف الأول للإمام، والحرفان التاليان لراوييه على الترتيب.
// لم يُفرد خلف العاشر برمز، ولا راويَاه في هذا النسق.

/** رمز كل راوٍ في البذرة الافتراضية وفق ترتيب طيبة النشر. */
export const DEFAULT_NARRATOR_SYMBOLS: Record<string, string> = {
  // أبج — نافع
  'narrator-qalun': 'ب',
  'narrator-warsh': 'ج',

  // دهز — ابن كثير
  'narrator-al-bazzi': 'ه',
  'narrator-qunbul': 'ز',

  // حطي — أبو عمرو
  'narrator-al-duri-abu-amr': 'ط',
  'narrator-al-susi': 'ي',

  // كلم — ابن عامر
  'narrator-hisham': 'ل',
  'narrator-ibn-dhakwan': 'م',

  // نصع — عاصم
  'narrator-shubah': 'ص',
  'narrator-hafs': 'ع',

  // فضق — حمزة
  'narrator-khalaf-hamzah': 'ض',
  'narrator-khallad': 'ق',

  // رست — الكسائي
  'narrator-al-layth': 'س',
  'narrator-al-duri-kisai': 'ت',

  // ثخذ — أبو جعفر
  'narrator-ibn-wardan': 'خ',
  'narrator-ibn-jammaz': 'ذ',

  // ظغش — يعقوب
  'narrator-ruways': 'غ',
  'narrator-rawh': 'ش',

  // خلف العاشر وراويَاه: لا رمز لهم في هذا الاصطلاح.
  'narrator-idris': '',
  'narrator-ishaq': '',
};

/**
 * رمز كل إمام في البذرة الافتراضية.
 * لا رمز لخلف العاشر؛ الواو في نظم الطيبة فاصل وليست رمز قارئ.
 */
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
  'imam-khalaf': '',
};
