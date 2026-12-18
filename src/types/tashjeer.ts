// نموذج مجال التشجير - Tashjeer Domain Model
// مشروع التشجير - نظام القراءات العشر
//
// هذا الملف يعرّف النموذج الذي يعمل عليه المحرر فعليا.
// هو مستقل عن مخطط قاعدة البيانات (Prisma) عمدا، حتى يمكن للمحرر أن يعمل
// محليا بالكامل الآن، ثم يُربط بقاعدة البيانات لاحقا دون تغيير منطق الرسم.
//
// المفاهيم الأساسية:
//
//   الاختلاف (Variant)
//     موضع في الآية تختلف فيه القراءة. له فئة (أصول/فرش/مدود...) ومدى كلمات،
//     وقائمة أوجه (Alternatives). كل وجه له نطاق (Scope) يحدد من يقرأ به.
//
//   النطاق (Scope)
//     تعبير عن مجموعة من الرواة، إما بالتعداد أو بالاستثناء أو على مستوى الإمام.
//     الهدف ألا نكرر الحكم عشرين مرة عندما يقرأ به تسعة عشر راويا.
//
//   المستند (TashjeerDocument)
//     كل ما يخص تشجير آية واحدة: الاختلافات، والخطوط المرسومة، وبيانات التوثيق.
//
//   الخط (TashjeerLine) والعقدة (TashjeerNode)
//     الناتج البصري: مسار يربط موضع الكلمة بمسار أفقي (Lane) ثم ببطاقة الوجه.
//     الخطوط تُشتق تلقائيا من الاختلافات، ويمكن للمستخدم تعديلها يدويا.

import type { VariantCategory } from './index';

// ==================== النطاق ====================

/** نوع تعبير النطاق. */
export type ScopeKind =
  /** كل الرواة العشرين */
  | 'ALL'
  /** كل الرواة عدا المذكورين */
  | 'ALL_EXCEPT'
  /** قائمة رواة محددة */
  | 'NARRATORS'
  /** كل رواة إمام أو أئمة محددين */
  | 'IMAMS'
  /** طرق محددة داخل رواية */
  | 'PATHS';

/**
 * تعبير عن مجموعة قرّاء.
 *
 * الحقول تُملأ حسب `kind`:
 *   ALL          → لا شيء
 *   ALL_EXCEPT   → narratorIds (المستثنون)
 *   NARRATORS    → narratorIds
 *   IMAMS        → imamIds
 *   PATHS        → pathIds
 */
export interface ReadingScope {
  kind: ScopeKind;
  /** معرّفات الرواة، مثل: narrator-hafs */
  narratorIds?: string[];
  /** معرّفات الأئمة، مثل: imam-asim */
  imamIds?: string[];
  /** معرّفات الطرق، مثل: path-hafs-ubayd */
  pathIds?: string[];
}

// ==================== الاختلاف ====================

/** حالة التوثيق لأي عنصر يحتاج مراجعة علمية. */
export type VerificationStatus = 'DRAFT' | 'REVIEW' | 'APPROVED' | 'REJECTED';

/** مصدر الدليل. */
export type EvidenceSource = 'TAYYIBAH' | 'NASHR' | 'JANNAH' | 'OTHER';

/** دليل مرتبط بوجه من أوجه الاختلاف. */
export interface VariantEvidence {
  id: string;
  /** المصدر: الطيبة، النشر، الجنة، أو غيرها */
  source: EvidenceSource;
  /** نص الدليل كما ورد */
  text: string;
  /** مرجع الدليل: رقم البيت أو الصفحة */
  reference?: string;
  /** رابط خارجي اختياري */
  url?: string;
}

/** وجه من أوجه الاختلاف: نص معيّن يقرأ به نطاق معيّن. */
export interface CopyProvenance {
  copiedFrom?: string;
  source?: 'engine' | 'editor';
  createdAt?: string;
  updatedAt?: string;
}

export interface VariantAlternative extends CopyProvenance {
  id: string;
  /** النص المقروء بهذا الوجه (بالتشكيل) */
  text: string;
  /** وصف مختصر للوجه، مثل: بالألف، بالسين، بالإشمام */
  label: string;
  /** من يقرأ بهذا الوجه */
  scope: ReadingScope;
  /** هل هذا هو وجه رواية حفص (النص المطبوع في المصحف) */
  isBase?: boolean;
  /** ملاحظات المحرر */
  notes?: string;
  /** أدلة هذا الوجه */
  evidences?: VariantEvidence[];
  /**
   * اسم الحكم الذي يُطبع تحت الكلمة تماما في الشجرة: إمالة، تقليل، سكت،
   * إدغام، تسهيل... إن غاب استُعمل `label`. هذا هو النص الذي يقرأه المستعمل
   * فوق السطر عند موضع الكلمة، لا في طرف السطر.
   */
  ruleLabel?: string;
  /**
   * عدد حركات المد (٢، ٤، ٥، ٦). يُطبع في الهامش الأيمن قبالة السطر كما في
   * المصاحف المشجّرة، ويميّز المنفصل عن المتصل عند تعدد الأوجه في الموضع.
   */
  maddHarakat?: number;
  /**
   * الهوية الدلالية للقاعدة القرائية — لا تعتمد على الاسم العربي.
   * familyId = madd, ruleTypeId = madd_muttasil, optionId = madd_muttasil_4
   */
  ruleFamilyId?: string;
  ruleTypeId?: string;
  ruleOptionId?: string;
  /**
   * قوة الوجه كما في الكتاب المعتمد. الأصغر أقوى، فيأخذ السطر الأعلى تحت
   * الآية عند اعتماد ترتيب «قوة الوجه». يتركه المحقق فارغا إن لم يرجّح.
   *
   * @deprecated أُدمج هذا الحقل مع مفهوم «الوجه المقدَّم» في سلّم الدرجات
   * القابل للتحرير: استعمل `strengthDegreeId` و`strengthByNarrator`. يبقى
   * الحقل مقروءا لترتيب ما حُفظ قبل الترقية.
   */
  strength?: number;
  /**
   * درجة قوة الوجه العامة (معرّف من سلّم الدرجات)، تسري على كل راوٍ لم
   * تُخصَّص له درجة. أعلى الدرجات رتبةً هي «الوجه المقدَّم».
   */
  strengthDegreeId?: string;
  /**
   * درجة كل راوٍ على حدة: معرّف الراوي ← معرّف الدرجة.
   *
   * ضرورة علمية لا ترف: الوجه الواحد قد يكون مقدَّما عند راوٍ مؤخَّرا عند
   * آخر، فلا يصح حصر الترجيح في رقم واحد للوجه كله.
   */
  strengthByNarrator?: ReaderStrengthMap;
}

/** خريطة درجة القوة لكل راوٍ: معرّف الراوي ← معرّف الدرجة. */
export type ReaderStrengthMap = Record<string, string>;

/** طريقة تثبيت موضع الاختلاف: كلمات كاملة أو حروف مرئية داخل الكلمات. */
export type VariantTargetKind = 'WORDS' | 'CHARACTERS';

/** مرجع حرف مرئي داخل كلمة. الفهرس 1-based ويضم الحرف مع تشكيله التابع. */
export interface CharacterAnchor {
  /** ترتيب الكلمة داخل الآية (1-based). */
  position: number;
  /** ترتيب الحرف المرئي داخل الكلمة (1-based). */
  characterIndex: number;
}

/** نطاق متصل من الحروف، شامل للبداية والنهاية. */
export interface CharacterRange {
  start: CharacterAnchor;
  end: CharacterAnchor;
}

/**
 * موضع اختلاف واحد داخل الآية: كلمة أو مدى كلمات، أو حروف داخلها.
 *
 * الاختلاف الواحد قد يجمع مواضع متباعدة (صلة في كلمتين) دون أن يملأ ما
 * بينهما بخط. غياب القائمة يعني الاعتماد على start/end التقليدي.
 */
export interface VariantLocus {
  startPosition: number;
  endPosition: number;
  characterRange?: CharacterRange;
}

// ==================== قواعد المصحف العامة ====================

/**
 * سياسة مطابقة علامات الضبط عند تطبيق قاعدة نمطية.
 *
 * SAKIN حالة أداء لا مجرد علامة: يطابق الحرف الساكن بعلامة السكون بصورتيها
 * (ْ الحديثة و ۡ العثمانية) وكذلك الحرف «المعرّى» من الحركة، وهو رسم النون
 * والميم الساكنتين قبل الإدغام والإخفاء في الضبط العثماني.
 */
export type HarakaMatchMode = 'EXACT' | 'IGNORE' | 'NONE' | 'SAKIN';

/** موضع الحرف المطلوب داخل الكلمة، حتى لا تقيد القاعدة طول الكلمة بلا داع. */
export type PatternCharacterAnchor = 'START' | 'END' | 'INDEX';

/** مجموعات حروف معلومة يمكن اختيارها بدلا من حرف واحد، مثل حروف الإخفاء. */
export type GlobalCharacterSet =
  | 'EXACT'
  | 'IKHFAA'
  | 'IZHAR'
  | 'IDGHAM'
  | 'IQLAB'
  | 'QALQALAH'
  | 'GHUNNAH'
  | 'MAD';

/** قيد حرف واحد في قاعدة حروف عامة. */
export interface GlobalCharacterConstraint {
  /** الحرف الأساسي كما هو في الرسم العثماني. */
  baseLetter: string;
  /** إن لم تكن EXACT: المجموعة التي يجوز أن ينتمي إليها الحرف. */
  letterSet?: GlobalCharacterSet;
  /** علامات الضبط التابعة للحرف وقت إنشاء القاعدة. */
  marks: string;
  /** هل تطابق القاعدة الضبط، تتجاهله، أم تشترط غيابه؟ */
  harakaMode: HarakaMatchMode;
  /** تثبيت من بداية الكلمة أو نهايتها أو على رقم حرف مطلق. */
  anchor: PatternCharacterAnchor;
  /** إزاحة صفرية من البداية/النهاية، أو فهرس 1-based عند INDEX. */
  value: number;
}

/** نمط كلمة داخل قاعدة حروف متعددة الكلمات. */
export interface GlobalWordCharacterPattern {
  /** إزاحة الكلمة بالنسبة لأول كلمة في الموضع (0-based). */
  offset: number;
  /** الحروف التي يجب أن تتوافر في هذه الكلمة. */
  constraints: GlobalCharacterConstraint[];
  /** إن وُجد، يجب أن يساوي عدد الحروف المرئية في الكلمة تماما. */
  exactLength?: number;
}

/**
 * أين يُبحث عن تتابع الحروف؟
 *
 * القاعدة الصوتية الواحدة (كنون ساكنة قبل حرف إخفاء) تجري بين كلمتين
 * («مِنۡ ثَمَرَةٖ») وتجري داخل الكلمة الواحدة («أَنتُمۡ»، «يُنفِقُونَ»).
 * فالمحقق يختار: مطابقة عبر الكلمات كما حُدِّدت، أو داخل الكلمة الواحدة
 * حيث يُبحث عن التتابع نفسه حروفا متجاورة، أو الاثنين معا للدقة الكاملة.
 */
export type CharacterMatchScope = 'WORDS' | 'INSIDE_WORD' | 'BOTH';

/** قاعدة حروف: كلمات متجاورة داخل الآية نفسها، بلا عبور حد الآية افتراضيا. */
export interface GlobalCharacterPattern {
  kind: 'CHARACTERS';
  version: 1;
  wordCount: number;
  words: GlobalWordCharacterPattern[];
  sourceAyahKey?: number;
  sourceRange?: CharacterRange;
  /**
   * نطاق البحث عن التتابع. غيابه يعني WORDS (سلوك الإصدارات السابقة):
   * مطابقة الكلمات كما حُدِّدت بمراسي البداية/النهاية.
   */
  matchScope?: CharacterMatchScope;
}

/**
 * خاصية صرفية حتمية، تُفحص من الرسم والضبط وحدهما بلا معجم ولا تخمين.
 *
 * كل خاصية هنا لها علامة ظاهرة في الكلمة: تاء مربوطة، ألف مقصورة، ياء
 * مشددة... فما لا تظهر علامته لا يُدرج، حفاظا على حتمية النتيجة.
 */
export type MorphologyFeature =
  /** تاء التأنيث المربوطة: ـة */
  | 'TAA_MARBUTA'
  /** تاء التأنيث المبسوطة في آخر الكلمة: ـت */
  | 'TAA_MAFTUHA'
  /** ألف التأنيث المقصورة: ـى */
  | 'ALIF_MAQSURA'
  /** ألف التأنيث الممدودة: ـاء */
  | 'ALIF_MAMDUDA'
  /** ياء النسب المشددة: ـيّ */
  | 'NISBA_YAA'
  /** علامة التثنية: ـان أو ـين */
  | 'DUAL_SUFFIX'
  /** جمع المذكر السالم: ـون أو ـين */
  | 'SOUND_MASCULINE_PLURAL'
  /** جمع المؤنث السالم: ـات */
  | 'SOUND_FEMININE_PLURAL'
  /** معرّف بأل */
  | 'DEFINITE_AL'
  /** منوّن بأي تنوين */
  | 'TANWEEN'
  /** فيه حرف مشدد */
  | 'SHADDA'
  /** فيه همزة بأي صورة */
  | 'HAMZA'
  /** فيه حرف مد */
  | 'MADD_LETTER'
  /** آخره نون ساكنة (بعلامة السكون بصورتيها، أو نون معرّاة تُدغم) */
  | 'NOON_SAKINA_END'
  /** آخره ميم ساكنة (بعلامة السكون بصورتيها، أو ميم معرّاة) */
  | 'MEEM_SAKINA_END'
  /** واو الجماعة في الآخر: ـوا / ـواْ / ـوٓاْ */
  | 'PLURAL_WAW'
  /** يبدأ بهمزة الوصل ٱ كما في الرسم العثماني */
  | 'HAMZAT_WASL_START'
  /** معرّف بأل الشمسية (اللام غير المنطوقة وما بعدها مشدد) */
  | 'SHAMSI_AL'
  /** معرّف بأل القمرية (اللام الساكنة المنطوقة) */
  | 'QAMARI_AL'
  /** ينتهي بضمير متصل ظاهر من قائمة مغلقة: هم، هما، هن، كم، كما، كن، ها، نا */
  | 'ATTACHED_PRONOUN';

/**
 * فئة أداة نحوية مغلقة العدد.
 *
 * هذه هي الطريقة الوحيدة الأمينة لإدخال النحو في قاعدة آلية: الأدوات
 * محصورة معدودة، فالحكم على ما بعدها حتمي، بخلاف الإعراب المحتمِل الذي
 * يحتاج تحليلا لا يجوز أن يخمّنه المحرك.
 */
export type ParticleClass =
  /** حروف الجر */
  | 'JARR'
  /** نواصب الفعل المضارع */
  | 'NASB'
  /** جوازم الفعل المضارع */
  | 'JAZM'
  /** إنّ وأخواتها */
  | 'INNA'
  /** كان وأخواتها */
  | 'KANA'
  /** أدوات النداء */
  | 'NIDA'
  /** أدوات الاستفهام */
  | 'ISTIFHAM'
  /** أدوات الشرط */
  | 'SHART'
  /** حروف العطف */
  | 'ATF'
  /** أدوات النفي */
  | 'NAFY'
  /** الأسماء الموصولة */
  | 'MAWSUL';

/** حركة آخر حرف في الكلمة؛ علامة الإعراب الظاهرة كما رُسمت في المصحف. */
export type WordEndingHaraka =
  | 'DAMMA'
  | 'FATHA'
  | 'KASRA'
  | 'SUKUN'
  | 'TANWEEN_DAMM'
  | 'TANWEEN_FATH'
  | 'TANWEEN_KASR';

/** موقع الكلمة من الآية؛ يهم الوقف والابتداء. */
export type AyahWordPosition = 'ANY' | 'FIRST' | 'LAST' | 'NOT_LAST';

/**
 * نمط كلمة واحدة بمعايير صرفية ونحوية.
 *
 * كل المعايير المذكورة يجب أن تتحقق معا (AND). ترك المعيار فارغا يعني
 * عدم التقييد به.
 */
export interface GlobalMorphologyWordPattern {
  /** إزاحة الكلمة بالنسبة لأول كلمة في الموضع (0-based). */
  offset: number;
  /** قالب مثل «فَعْلَى»؛ ف وع ول حروف جذر بديلة، وما سواها حرف حرفي. */
  template?: string;
  /** بادئة أو لاحقة حرفية اختيارية، مثل «ال» أو «ة». */
  prefix?: string;
  suffix?: string;
  /** سياسة مطابقة علامات الضبط للقالب والبادئة واللاحقة. */
  harakaMode: HarakaMatchMode;
  /**
   * أول حرف في الكلمة من مجموعة تجويدية معلومة (حروف الإخفاء مثلا)،
   * بغضّ النظر عن حركته. يجعل قاعدة «كلمة تليها كلمة تبدأ بحرف إخفاء»
   * ممكنة بالمعايير لا بتعداد الحروف الخمسة عشر يدويا.
   */
  startsWithSet?: Exclude<GlobalCharacterSet, 'EXACT'>;
  /** آخر حرف في الكلمة من مجموعة تجويدية معلومة، بغضّ النظر عن حركته. */
  endsWithSet?: Exclude<GlobalCharacterSet, 'EXACT'>;
  /** خصائص صرفية يجب توافرها كلها في الكلمة. */
  morphologyFeatures?: MorphologyFeature[];
  /** خصائص صرفية يجب ألا تتوافر، لاستثناء ما يشبه المطلوب ولا يراد. */
  excludedMorphologyFeatures?: MorphologyFeature[];
  /** حركات آخر الكلمة المقبولة؛ تحقق واحدة منها يكفي. */
  endingHaraka?: WordEndingHaraka[];
  /** فئات الأداة التي تسبق الكلمة مباشرة؛ تحقق واحدة منها يكفي. */
  precededBy?: ParticleClass[];
  /** فئات الأداة التي تلي الكلمة مباشرة؛ تحقق واحدة منها يكفي. */
  followedBy?: ParticleClass[];
  /** موقع الكلمة من الآية. */
  ayahPosition?: AyahWordPosition;
  /** أقل عدد حروف مرئية في الكلمة. */
  minLength?: number;
  /** أكثر عدد حروف مرئية في الكلمة. */
  maxLength?: number;
}

/**
 * قاعدة على القواعد النحوية والصرفية.
 *
 * لا تدّعي إعرابا محتمِلا ولا تحليلا لغويا احتماليا: كل شرط فيها إما علامة
 * ظاهرة في الرسم، أو أداة من قائمة مغلقة معدودة.
 */
export interface GlobalMorphologyPattern {
  kind: 'MORPHOLOGY';
  version: 1;
  /**
   * عدد الكلمات المتجاورة التي تصفها القاعدة. كان 1 حصرا في الإصدارات
   * السابقة، وأصبح يقبل حتى 4 كلمات متتابعة داخل الآية الواحدة، فيمكن وصف
   * «كلمة تنتهي بنون ساكنة تليها كلمة تبدأ بحرف إخفاء» نحويا لا حرفيا فقط.
   */
  wordCount: number;
  words: GlobalMorphologyWordPattern[];
  sourceAyahKey?: number;
}

export type GlobalRulePattern = GlobalCharacterPattern | GlobalMorphologyPattern;

/**
 * سياق الأداء الذي يظهر فيه الاختلاف.
 *
 * ALWAYS     الحكم ثابت في الوقف والوصل.
 * WAQF_ONLY  لا يظهر إلا عندما ينتهي مقطع القراءة عند موضعه.
 * WASL_ONLY  لا يظهر إلا عند وصل الموضع بما بعده.
 */
export type RecitationMode = 'ALWAYS' | 'WAQF_ONLY' | 'WASL_ONLY';

/** اختلاف قرائي مستقل في موضع محدد من الآية. */
export interface Variant extends CopyProvenance {
  id: string;
  /** معرّف الآية: surah * 1000 + ayah */
  ayahKey: number;
  /** فئة الاختلاف */
  category: VariantCategory;
  /** عنوان الاختلاف، مثل: مالك / ملك */
  title: string;
  /** أول كلمة يشملها الاختلاف (1-based داخل الآية) */
  startPosition: number;
  /** آخر كلمة يشملها الاختلاف (1-based، وتساوي startPosition للكلمة الواحدة) */
  endPosition: number;
  /**
   * نوع التحديد. غيابه في ملفات الإصدار القديم يعني WORDS للحفاظ على التوافق.
   * عند CHARACTERS يبقى مدى الكلمات موجودا كي يستطيع محرك التشجير ترتيب السطر.
   */
  targetKind?: VariantTargetKind;
  /** البداية والنهاية الدقيقتان عند تحديد الحروف. */
  characterRange?: CharacterRange;
  /**
   * المواضع الفعلية للاختلاف إن تعددت وتباعدت.
   *
   * إن غابت فالمحرك يستعمل start/end (وcharacterRange) كما في الملفات القديمة.
   * إن وُجدت رُسمت علامة على كل موضع وحده، بلا خط غليظ يملأ الفجوة.
   */
  loci?: VariantLocus[];
  /** الأوجه، ويجب أن يكون فيها وجه واحد على الأقل غير وجه الأساس */
  alternatives: VariantAlternative[];
  /** شرط الأداء؛ غيابه يعني أن الاختلاف صالح في الوقف والوصل. */
  recitationMode?: RecitationMode;
  /**
   * لقطة اقتراح المحرك قبل أي تصحيح يدوي. لا تُستبدل عند التحرير، وبذلك
   * يظل Engine + Editor + Final قابلا للمقارنة في ملف JSON المرجعي.
   */
  engineSnapshot?: {
    title: string;
    category: VariantCategory;
    alternatives: VariantAlternative[];
    capturedAt: string;
  };
  /** وقت آخر تعديل يدوي لعنصر كان مصدره المحرك. */
  editorModifiedAt?: string;
  /** حالة التوثيق: البيانات الأولية مسودة حتى يعتمدها مختص */
  status: VerificationStatus;
  /** هل هذا اختلاف مشتق مؤقتا من قاعدة عامة، وليس محفوظا في قائمة الآية؟ */
  isGlobalDerived?: boolean;
  /** معرّف القاعدة العامة التي اشتُق منها، عند العرض والتدقيق. */
  globalRuleId?: string;
  /** وسم دفعة الإنشاء؛ لا يربط التحرير بين أفرادها. */
  createBatchId?: string;
  /** نص المطابقة الأصلي؛ لا يُستخرج من عنوان قابل للتحرير. */
  globalMatchedText?: string;
  /** مرساة الهوية الأصلية تبقى ثابتة حتى عند النقل المحلي إلى آية أخرى. */
  globalMatch?: { ayahKey: number; startPosition: number; endPosition: number; characterRange: CharacterRange; matchedText: string };
  /**
   * هل يحمل هذا الاختلاف المشتق تجاوزًا محليًا (FR-ED-10)؟
   * يضبطه محرك الاشتقاق عند وجود استثناء مسجَّل على الموضع.
   */
  hasLocalOverride?: boolean;
  /** شرح إضافي */
  description?: string;
  /** مصدر الاستقاء العام للاختلاف */
  sourceRef?: string;
  /**
   * مصدر هذا الاختلاف: المحرك/البيانات الأساسية (ENGINE) أو إضافة يدوية من
   * المحرر (EDITOR). أساس نظام التتبع: ماذا وجد المحرك وماذا أضاف المحرر.
   */
  origin?: EditOrigin;
  /**
   * رتبة الموضع في ترتيب المرور، يحددها المحقق يدويا لهذه الآية.
   * الأصغر يُعالج أولا فيأخذ السطر الأعلى. غيابه يعني اعتماد قاعدة المحرك.
   */
  orderRank?: number;
  /**
   * ترتيب الأوجه داخل هذا الموضع بمعرّفاتها. ما ورد هنا يُقدَّم بترتيبه،
   * وما لم يرد يأتي بعده بقاعدة المحرك. هذا هو «التحكم في كل موضع».
   */
  alternativeOrder?: string[];
  // ==================== الهوية الدلالية للقواعد القرائية (Spec §§6-7) ====================
  /** معرف المجموعة العليا: madd, farsh, usul... */
  ruleFamilyId?: string;
  /** معرف نوع القاعدة: madd_muttasil, madd_munfasil... */
  ruleTypeId?: string;
  /** معرف مجموعة الاختيار: الموضع نفسه = XOR، مواضع مختلفة = قابل للجمع */
  choiceGroupId?: string;
}

// ==================== التخطيط البصري ====================

/** موضع كلمة داخل لوحة الرسم بعد القياس والتوزيع على الأسطر. */
export interface WordBox {
  wordId: number;
  /** ترتيب الكلمة داخل الآية */
  position: number;
  /** نص الكلمة */
  text: string;
  /** رقم السطر داخل الآية (0-based) */
  lineIndex: number;
  /** إحداثي الحافة اليسرى في نظام اللوحة */
  x: number;
  /** إحداثي الحافة العليا لصندوق الكلمة */
  y: number;
  width: number;
  height: number;
  /** مركز الكلمة أفقيا: نقطة ارتباط خطوط التشجير */
  centerX: number;
  /** خط الأساس (baseline) الذي يُرسم عليه النص */
  baselineY: number;
  /** أعلى صندوق الكلمة: نقطة ربط خطوط الأصول */
  topY: number;
  /** أسفل صندوق الكلمة: نقطة ربط خطوط الفرش */
  bottomY: number;
}

/** ناتج تخطيط آية كاملة. */
export interface AyahLayout {
  ayahKey: number;
  /** صناديق الكلمات مرتبة حسب ترتيبها في الآية */
  boxes: WordBox[];
  /** فهرس سريع بالمعرّف */
  boxById: Map<number, WordBox>;
  /** فهرس سريع بالترتيب */
  boxByPosition: Map<number, WordBox>;
  /** عدد الأسطر التي احتاجتها الآية */
  lineCount: number;
  /** ارتفاع منطقة النص */
  textHeight: number;
  /** عرض اللوحة المستخدم في الحساب */
  canvasWidth: number;
}

/** إعدادات التخطيط القابلة للضبط من الواجهة. */
export interface LayoutOptions {
  /** عرض اللوحة الكلي */
  canvasWidth: number;
  /** هامش أيمن */
  paddingRight: number;
  /** هامش أيسر */
  paddingLeft: number;
  /** مسافة من أعلى اللوحة حتى أول سطر نص */
  textTop: number;
  /** حجم خط المصحف */
  fontSize: number;
  /** المسافة الأفقية بين الكلمات */
  wordGap: number;
  /** المسافة الرأسية بين أسطر النص */
  lineHeight: number;
  /** ارتفاع كل مسار (Lane) لخطوط التشجير */
  laneHeight: number;
  /** المسافة بين منطقة النص وأول مسار */
  laneGap: number;
  /**
   * مواضع يُفرض بعدها الانتقال إلى سطر نصي جديد.
   * الموضع 1-based داخل الآية، وتبقى الأسطر التلقائية فعالة عند امتلاء العرض.
   */
  forcedLineBreakAfter?: number[];
  /** إزاحة رأسية اختيارية لكل سطر نصي (مفتاحها رقم السطر 0-based). */
  lineOffsets?: Record<number, number>;
  /**
   * نص الآية في سطر واحد مهما طال: لا التفاف ولا كسر تلقائي.
   *
   * عندها يتمدد عرض اللوحة ليسع الآية، ويتكفل التكبير/التصغير في المحرر
   * بعرضها. الالتفاف كان يقطع الآية سطرين فتنكسر أعمدة التشجير.
   */
  singleLine?: boolean;
}

/**
 * ضبط تخطيط خاص بآية واحدة. حفظه في المستند يجعل موضع السطر قابلا للمراجعة
 * والتصدير، بدلا من أن يكون أثرا عابرا في المتصفح.
 */
export interface DocumentLayoutSettings extends Partial<LayoutOptions> {
  forcedLineBreakAfter: number[];
  lineOffsets: Record<number, number>;
}

// ==================== الروابط والأجزاء (التحكم اليدوي) ====================
//
// هذه البنية هي قلب مرحلة «المحرر يصحّح المحرك»:
//
//   الروابط (TashjeerLink): علاقة ينشئها المحرر يدويا بين عنصرين من عناصر
//   التشجير: وجه مع وجه (الوجه المركب)، سطر مع سطر (الدمج المنطقي)، أو جزء
//   مع سطر/قاعدة. لا تفترض الروابط شيئا عن القارئ ولا عن نتيجة المحرك؛
//   قرار المحقق هو مصدر الحقيقة، والمحرك يحترمه ويعرضه.
//
//   الأجزاء (LineSegment): مدى كلمات أو حروف داخل الآية يُعزل جزءا مستقلا
//   ثم يُربط بقاعدة في سطر آخر، فيتحقق نموذج:
//     Line → Segment → Rule
//   بدل Line → Rule وحدها. هكذا يغطي السطر كلمات موزعة دون نسخ السطر ولا
//   إنشاء سطر جديد كامل لكل قاعدة إضافية.
//
//   سجل التعديل (DocumentEditEntry): كل عملية يدوية من المحرر تسجَّل هنا
//   بقيمة الحقول قبل التعديل وبعده، فيعرف نظام التتبع لاحقا: ماذا اقترح
//   المحرك، وماذا صحّح المحرر، وما الفرق بينهما.

/** من أنشأ العنصر أو التعديل: المحرك الآلي أم المحرر يدويا. */
export type EditOrigin = 'ENGINE' | 'EDITOR';

/** نوع طرف العلاقة. */
export type LinkEndpointType = 'FACE' | 'LINE' | 'SEGMENT' | 'RULE';

/**
 * طرف علاقة.
 *
 * FACE    → «variantId::alternativeId»
 * LINE    → معرّف سطر العرض (combo::... أو variant::alt أو manual::...)
 * SEGMENT → معرّف جزء من مستند الآية
 * RULE    → معرّف اختلاف (variantId) أو قاعدة عامة (globalRuleId)
 */
export interface LinkEndpoint {
  type: LinkEndpointType;
  id: string;
}

/** أنواع العلاقات التي ينشئها المحرر. */
export type TashjeerLinkKind =
  /** وجه مركب: هذا الوجه مرتبط/متفق مع وجه آخر */
  | 'FACE_TO_FACE'
  /** دمج سطر بسطر في تركيب واحد */
  | 'LINE_TO_LINE'
  /** ربط جزء من سطر بسطر آخر */
  | 'SEGMENT_TO_LINE'
  /** ربط جزء من سطر بقاعدة (اختبار أو قاعدة عامة) */
  | 'SEGMENT_TO_RULE'
  /**
   * إلحاق اختلاف بسطر هدف (FR-ED-06): «العنصر من = طرف RULE بمعرّف اختلاف،
   * إليه = طرف FACE بمفتاح وجه (variantId::alternativeId) داخل السطر الهدف»
   * — مرساة الوجه مستقرة عبر إعادة توليد الأسطر بخلاف معرّف السطر المرئي.
   *
   * الدلالة: بناءة آلية الحافظة (اللصق/النقل الجزئي في سطر)، فيراها المستخدم
   * في لوحة العلاقات ويفككها بحذفها فيعود الاختلاف لسطره الطبيعي. عند العرض
   * تُنقل أحكام الاختلاف (entries) من أسطرها الطبيعية إلى سطر المرساة،
   * ويُسقط السطر الذي يفرغ من أحكامه، بلا مساس بكيان الاختلاف ولا بمعرّفاته.
   */
  | 'DIFFERENCE_TO_LINE'
  /**
   * نقل/نسخ حكم بصري واحد من سطر مركّب إلى سطر آخر (وليس الاختلاف كله).
   * entryFaceKey يحدد الوجه بعينه؛ from=LINE يحدد نسخة السطر المصدر،
   * وfrom=RULE يحدد نسخة الحكم المستقلة في عملية النسخ.
   */
  | 'ENTRY_TO_LINE'
  /**
   * علاقة يدوية موثقة بين اختلافين (حزمة 05/T2 — تصحيح قرار التنافي):
   * «الطرفان = طرفا RULE بمعرّفي اختلافين». المحرك يقترح (سياسات الاستوديو)،
   * والمحرر يقرر: متنافيان (وجهان لموضع واحد لا يُضربان) أو مرتبطان (بُعدان
   * يجتمعان في سطر الراوي). تصحيح المحرر يسبق السياسة في محرك التراكيب، ويُوثق
   * بعلاقة + Correction عند مخالفة اقتراح المحرك.
   */
  | 'DIFFERENCE_TO_DIFFERENCE';

/** أثر العلاقة في العرض. */
export type TashjeerLinkRelation =
  /** دمج: يظهر الطرفان في تركيب واحد (سطر واحد) */
  | 'MERGE'
  /** ربط مرجعي: تسجَّل العلاقة وتعرض دون تغيير شكل الأسطر */
  | 'REFERENCE';

/** علاقة يدوية موثقة بين عنصرين من عناصر تشجير الآية. */
export interface TashjeerLink {
  id: string;
  ayahKey: number;
  kind: TashjeerLinkKind;
  relation: TashjeerLinkRelation;
  from: LinkEndpoint;
  to: LinkEndpoint;
  /**
   * تصنيف العلاقة بين اختلافين عند kind = DIFFERENCE_TO_DIFFERENCE (حزمة
   * 05/T2): متنافيان (MUTUALLY_EXCLUSIVE — وجهان لموضع واحد لا يُضربان) أو
   * مرتبطان (RELATED — بُعدان مستقلان يجتمعان في سطر الراوي). تصحيح يدوي
   * يسبق سياسة المحرك، ويُصدَّر إلى علاقة v8 بالنوع نفسه.
   */
  differenceRelation?: 'MUTUALLY_EXCLUSIVE' | 'RELATED';
  /** الوجه الدقيق الذي تنقله عملية ENTRY_TO_LINE بصيغة variantId::alternativeId. */
  entryFaceKey?: string;
  /** السطر الدقيق الذي أُفلت عليه الحكم؛ فالوجه الواحد قد يظهر في أكثر من تركيب. */
  entryTargetLineId?: string;
  notes?: string;
  origin: EditOrigin;
  createdAt: string;
  updatedAt: string;
}

/** مفتاح وجه بصيغة «variantId::alternativeId» للاستعمال في الروابط. */
export function faceEndpointKey(variantId: string, alternativeId: string): string {
  return `${variantId}::${alternativeId}`;
}

/** جزء من سطر: مدى كلمات/حروف مستقل داخل الآية، له روابطه الخاصة. */
export interface LineSegment extends CopyProvenance {
  id: string;
  ayahKey: number;
  title: string;
  startPosition: number;
  endPosition: number;
  /** تحديد حروف داخل الكلمات إن كان الجزء حرفيا. */
  characterRange?: CharacterRange;
  notes?: string;
  origin: EditOrigin;
  createdAt: string;
  updatedAt: string;
}

/** قيد واحد في سجل التعديل: حقل واحد تغيّرت قيمته. */
export interface DocumentEditChange {
  field: string;
  before?: unknown;
  after?: unknown;
}

/** نوع العنصر الذي استهدفه التعديل، لتصفية التتبع. */
export type DocumentEditTargetType =
  | 'VARIANT'
  | 'ALTERNATIVE'
  | 'RULE'
  | 'FACE_LINK'
  | 'LINE_LINK'
  | 'DIFFERENCE_LINK'
  | 'SEGMENT'
  | 'LINE_ORDER'
  | 'DOCUMENT';

/** سطر في سجل تعديلات المستند: تتبع كل عمل يدوي قام به المحرر. */
export interface DocumentEditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  targetType: DocumentEditTargetType;
  targetId: string;
  /** فئة القاعدة/الاختلاف إن كانت معروفة، لتصفية التتبع (المدود، الفرش...). */
  category?: VariantCategory;
  summary: string;
  changes?: DocumentEditChange[];
  /** مصدر التعديل: المحرك أو المحرر. كل ما يسجَّل هنا يدوي ما لم يذكر خلافه. */
  origin: EditOrigin;
}

// ==================== الوقف والابتداء ====================

/** نوع العلامة التي يضبطها المحرر في مسار القراءة. */
export type RecitationBoundaryKind = 'WAQF' | 'IBTIDA' | 'WASL' | 'NO_WASL';

/**
 * علامة وقف أو ابتداء أو وصل داخل الآية.
 *
 * - WAQF: الوقف بعد الكلمة ذات `position`.
 * - IBTIDA: الابتداء قبل الكلمة ذات `position`.
 * - WASL: وصل بعد الكلمة؛ وعند آخر كلمة يمكن أن يصل بالآية التالية.
 * - NO_WASL: حاجز علمي يمنع الوصل بعد الكلمة، داخل الآية أو عند نهايتها.
 */
export interface RecitationBoundary {
  id: string;
  kind: RecitationBoundaryKind;
  /** ترتيب الكلمة داخل الآية (1-based). */
  position: number;
  /** من يخصه هذا الوقف أو الابتداء؛ غيابه يعني الجميع. */
  scope?: ReadingScope;
  /** وصف ظاهر للمراجع، مثل: وقف كافٍ أو وصل أولى. */
  label?: string;
  notes?: string;
  /** لا يصح إلا عند آخر كلمة: يربط نهاية الآية بأول الآية التالية. */
  connectsToNextAyah?: boolean;
}

/**
 * نافذة العمل المحفوظة مع المستند.
 *
 * الوقف والابتداء لا يقفان عند حدود الآية: قد يوصل القارئ آخر الآية بأول
 * التي بعدها فيقع الحكم بينهما، وقد يقف المحقق في وسط الآية فيريد تشجير
 * المقطع وحده. وحفظ هذين الاختيارين في المستند يجعلهما قابلين للمراجعة
 * والتصدير، لا مجرد حالة عابرة في المتصفح.
 */
export interface ReadingWindowSettings {
  /** وصل هذه الآية بالتي بعدها في نافذة واحدة متصلة المواضع. */
  linkNextAyah?: boolean;
  /** تشجير مقطع محدد وحده (مواضع النافذة، شاملة الطرفين). */
  focusSegment?: { startPosition: number; endPosition: number } | null;
}

/** سطر يدوي دلالي، للحالات التي يحتاج فيها المحقق إلى إضافة سطر مستقل. */
export interface ManualTashjeerLine {
  id: string;
  title: string;
  category: VariantCategory;
  startPosition: number;
  endPosition: number;
  /** ترتيب السطر (0 = الأقرب إلى النص). */
  lane: number;
  /** إزاحة دقيقة من موضع السطر، بوحدات SVG. */
  rowOffset?: number;
  /** نطاق السطر إن كان خاصا ببعض الرواة. */
  scope?: ReadingScope;
  /** نص مختصر يُطبع على السطر. */
  label?: string;
  isHidden?: boolean;
}

// ==================== الخطوط والعقد ====================

/** موضع ربط الخط بالكلمة. */
export type AnchorSide = 'TOP' | 'BOTTOM';

/** عقدة: نقطة ارتباط خط تشجير بكلمة. */
export interface LineNode {
  id: string;
  /** معرّف الكلمة المرتبطة */
  wordId: number;
  /** ترتيب الكلمة داخل الآية */
  position: number;
  /** بداية الحروف التي ترتبط بها العقدة، إن كان الموضع حرفيا. */
  characterStart?: number;
  /** نهاية الحروف التي ترتبط بها العقدة، إن كان الموضع حرفيا. */
  characterEnd?: number;
  /** جهة الارتباط */
  anchor: AnchorSide;
}

/** خط تشجير واحد يمثل وجها من أوجه اختلاف. */
export interface TashjeerBranch {
  id: string;
  /** الاختلاف الذي ينتمي إليه هذا الخط */
  variantId: string;
  /** الوجه الذي يمثله */
  alternativeId: string;
  /** فئة الاختلاف، تحدد اللون والمنطقة */
  category: VariantCategory;
  /** العقد المرتبطة بالكلمات */
  nodes: LineNode[];
  /** رقم المسار الأفقي المخصص لهذا الخط */
  lane: number;
  /**
   * إزاحة دقيقة من موضع المسار. لا تُستعمل إلا عندما يضبطها المحرر يدويا؛
   * تتيح تصحيح تزاحم بطاقة أو محاذاة شكل التشجير من دون تغيير بيانات الوجه.
   */
  rowOffset?: number;
  /** جهة الرسم: الأصول أعلى النص، والفرش أسفله */
  side: AnchorSide;
  /**
   * الرتبة الصريحة للاختلاف صاحب الخط (FR-ED-10): تسبق قاعدة المحرك
   * في ترتيب المسارات. غيابها يعني اعتماد الترتيب التلقائي.
   */
  orderRank?: number;
  /** نص البطاقة الظاهرة في نهاية الخط */
  label: string;
  /** لون الخط */
  color: string;
  /** هل عدّل المستخدم هذا الخط يدويا (فلا يُعاد توليده تلقائيا) */
  isManual?: boolean;
  /** هل الخط مخفي في العرض الحالي */
  isHidden?: boolean;
}

/** الخط بعد الحساب الهندسي، جاهز للرسم في SVG. */
export interface RenderedBranch extends TashjeerBranch {
  /** مسار SVG الكامل */
  path: string;
  /** إحداثي المسار الأفقي */
  laneY: number;
  /** موضع بطاقة الوجه */
  labelX: number;
  labelY: number;
  /** نقاط ارتباط الخط بالكلمات بعد الحساب */
  points: Array<{ x: number; y: number; wordId: number }>;
}

// ==================== المستند ====================

/** بيانات توثيق المستند. */
export interface DocumentMeta {
  createdAt: string;
  updatedAt: string;
  /** من أنشأ المستند (اسم محلي في هذه المرحلة) */
  author: string;
  /** حالة المستند في دورة المراجعة */
  status: VerificationStatus;
  /** ملاحظات عامة */
  notes?: string;
}

/** مستند تشجير آية واحدة: وحدة الحفظ والتحميل والتصدير. */
export interface TashjeerDocument {
  /** إصدار صيغة الملف، لدعم الترقية لاحقا */
  schemaVersion: number;
  ayahKey: number;
  surahNumber: number;
  ayahNumber: number;
  /** الاختلافات المعتمدة في هذه الآية */
  variants: Variant[];
  /** الخطوط المرسومة */
  branches: TashjeerBranch[];
  /** أسطر دلالية يضيفها المحرر عند الحاجة إلى بيان مستقل. */
  manualLines: ManualTashjeerLine[];
  /** مواضع الوقف والابتداء والوصل الخاصة بهذه الآية. */
  boundaries: RecitationBoundary[];
  /** ضبط مواضع أسطر النص لهذه الآية. */
  layout: DocumentLayoutSettings;
  /**
   * ترتيب أسطر العرض يدويا: معرّفات الأسطر بالترتيب الذي يثبته المحرر.
   * الأسطر غير المذكورة تبقى على ترتيب المحرك بعد المذكورة. تغيير رقم سطر
   * واحد يُزحزح المتأثرين تلقائيا (إدخال لا استبدال) فلا يتعطل الترتيب.
   */
  lineOrder?: string[];
  /** Explicit v8 identities/ranks materialized by editor line operations. */
  corrections?: import('@/lib/tashjeer/model/v8').Correction[];
  mergeRecords?: import('@/lib/tashjeer/merge-operations').MergeRecord[];
  suspendedLinks?: import('@/lib/tashjeer/clipboard').SuspendedLink[];
  deletedItems?: import('@/lib/tashjeer/bulk-operations').DeletedItems[];
  lines?: import('@/lib/tashjeer/model/v8').Line[];
  /** روابط المحرر اليدوية: الأوجه المركبة، دمج الأسطر، وربط الأجزاء. */
  links?: TashjeerLink[];
  /** أجزاء الأسطر: مدى كلمات/حروف لكل منها روابطه وقواعده الخاصة. */
  segments?: LineSegment[];
  /**
   * سجل التعديلات اليدوية: كل تصحيح قام به المحرر مع القيم قبل/بعد،
   * فيصبح الفرق بين نتيجة المحرك والنتيجة النهائية قابلا للمراجعة.
   */
  editLog?: DocumentEditEntry[];
  /** وصل الآية بالتالية، والمقطع المشجَّر وحده. */
  readingWindow?: ReadingWindowSettings;
  meta: DocumentMeta;
}

// ==================== سياق التحديد الموحد ====================

/** كل اللوحات والمحرر تتشارك هذا المرجع؛ لا تحتفظ أي لوحة بتحديد مستقل. */
/**
 * أنواع التحديد الموحّد (FR-ED-02): كل عنصر في المحرر قابل للتحديد المستقل
 * عبر السياق الموحّد، فلا لوحة تحتفظ بتحديد محلي مناقض.
 */
export type EditorSelectionKind =
  | 'WORD'
  | 'CHARACTER'
  | 'LOCUS'
  | 'LINE'
  | 'SEGMENT'
  | 'DIFFERENCE'
  | 'FACE'
  | 'RULE'
  | 'COMPOSITE_FACE'
  | 'WAQF_MARK';

export interface EditorSelection {
  kind: EditorSelectionKind;
  id: string;
  /** معرّف الاختلاف الأب عند تحديد وجه أو سطر مشتق منه. */
  differenceId?: string;
  /** معرّف الوجه عند تحديد جزء دقيق من السطر. */
  faceId?: string;
  /** معرّف السطر البصري الثابت. */
  lineId?: string;
  /** موضع يساعد المحرر على كشف العنصر وتمريره إلى مجال الرؤية. */
  position?: number;
  /** الكلمة الحاضنة عند تحديد حرف. */
  wordId?: number;
  /** ترتيب الحرف داخل كلمته عند تحديد حرف. */
  characterIndex?: number;
}

// ==================== خيارات العرض ====================

/** تصفية العرض داخل المحرر. */
export interface ViewFilter {
  /** الفئات الظاهرة */
  categories: VariantCategory[];
  /** إن حُدد، تُعرض الخطوط التي يشترك فيها هؤلاء الرواة فقط */
  narratorIds: string[];
  /** إظهار بطاقات الأوجه */
  showLabels: boolean;
  /** إظهار الشبكة */
  showGrid: boolean;
  /** إظهار المساطر */
  showRulers: boolean;
  /** إظهار نقاط الارتباط على الكلمات */
  showAnchors: boolean;
}
