// اختبارات بطاقات القراء: رمز الإمام، ورمز الراوي، واسم الطريق
//
// القاعدة المطلوبة في طرف السطر:
//   • اجتمع راويا الإمام  → رمز الإمام.
//   • انفرد راوٍ أو اجتمع طريقاه → رمز الراوي.
//   • انفرد طريق من طرق الراوي → اسم الطريق مكتوبا (ولا رمز للطرق).

import { describe, expect, it } from 'vitest';
import {
  chipsForUnits,
  describeReaderChips,
  getImamSymbol,
  getPathShortName,
  resolveReaderChips,
  scopeToUnits,
} from '@/lib/tashjeer/reader-symbols';
import {
  createDefaultTransmissionCatalog,
  normalizeTransmissionCatalog,
} from '@/lib/transmissions/catalog';

describe('رمز الإمام', () => {
  it('يطابق رموز الأئمة ترتيب طيبة النشر ويترك خلف العاشر بلا رمز', () => {
    expect([
      'imam-nafi', 'imam-ibn-kathir', 'imam-abu-amr', 'imam-ibn-amir',
      'imam-asim', 'imam-hamzah', 'imam-al-kisai', 'imam-abu-jafar',
      'imam-yaqub', 'imam-khalaf',
    ].map((id) => getImamSymbol(id))).toEqual(['أ', 'د', 'ح', 'ك', 'ن', 'ف', 'ر', 'ث', 'ظ', '']);
  });


  it('يرقّي الرموز الافتراضية القديمة المحفوظة ويحفظ الرمز الذي خصصه المشرف', () => {
    const base = createDefaultTransmissionCatalog();
    const oldImams: Record<string, string> = {
      'imam-nafi': 'أ', 'imam-ibn-kathir': 'ت', 'imam-abu-amr': 'ث',
      'imam-ibn-amir': 'خ', 'imam-asim': 'ذ', 'imam-hamzah': 'ض',
      'imam-al-kisai': 'ظ', 'imam-abu-jafar': 'غ', 'imam-yaqub': 'ش',
      'imam-khalaf': 'خل',
    };
    const oldNarrators: Record<string, string> = {
      'narrator-qalun': 'ب', 'narrator-warsh': 'ج', 'narrator-al-bazzi': 'د',
      'narrator-qunbul': 'هـ', 'narrator-al-duri-abu-amr': 'و', 'narrator-al-susi': 'ز',
      'narrator-hisham': 'ح', 'narrator-ibn-dhakwan': 'ط', 'narrator-hafs': '',
      'narrator-shubah': 'ي', 'narrator-khalaf-hamzah': 'ك', 'narrator-khallad': 'ل',
      'narrator-al-layth': 'م', 'narrator-al-duri-kisai': 'ن', 'narrator-ibn-wardan': 'س',
      'narrator-ibn-jammaz': 'ع', 'narrator-ruways': 'ف', 'narrator-rawh': 'ص',
      'narrator-idris': 'ق', 'narrator-ishaq': 'ر',
    };
    const catalog = normalizeTransmissionCatalog({
      ...base,
      imams: base.imams.map((imam) => ({
        ...imam,
        symbol: imam.id === 'imam-nafi' ? 'رمز خاص' : oldImams[imam.id],
      })),
      narrators: base.narrators.map((narrator) => ({
        ...narrator,
        symbol: oldNarrators[narrator.id],
      })),
    });

    expect(catalog.imams.find((imam) => imam.id === 'imam-nafi')?.symbol).toBe('رمز خاص');
    expect(catalog.imams.find((imam) => imam.id === 'imam-ibn-kathir')?.symbol).toBe('د');
    expect(catalog.imams.find((imam) => imam.id === 'imam-khalaf')?.symbol).toBe('');
    expect(catalog.narrators.find((item) => item.id === 'narrator-al-bazzi')?.symbol).toBe('ه');
    expect(catalog.narrators.find((item) => item.id === 'narrator-hafs')?.symbol).toBe('ع');
    expect(catalog.narrators.find((item) => item.id === 'narrator-idris')?.symbol).toBe('');
  });

  it('يتقدّم رمز لوحة التحكم على البذرة', () => {
    const base = createDefaultTransmissionCatalog();
    const catalog = normalizeTransmissionCatalog({
      ...base,
      imams: base.imams.map((imam) =>
        imam.id === 'imam-nafi' ? { ...imam, symbol: 'ن' } : imam
      ),
    });

    expect(getImamSymbol('imam-nafi', catalog)).toBe('ن');
  });
});


describe('رموز الرواة في طيبة النشر', () => {
  it('يوزّع رموز الثلاثيات على الرواة بالترتيب الصحيح', () => {
    const expected: Array<[string, string]> = [
      ['narrator-qalun', 'ب'],
      ['narrator-warsh', 'ج'],
      ['narrator-al-bazzi', 'ه'],
      ['narrator-qunbul', 'ز'],
      ['narrator-al-duri-abu-amr', 'ط'],
      ['narrator-al-susi', 'ي'],
      ['narrator-hisham', 'ل'],
      ['narrator-ibn-dhakwan', 'م'],
      ['narrator-shubah', 'ص'],
      ['narrator-hafs', 'ع'],
      ['narrator-khalaf-hamzah', 'ض'],
      ['narrator-khallad', 'ق'],
      ['narrator-al-layth', 'س'],
      ['narrator-al-duri-kisai', 'ت'],
      ['narrator-ibn-wardan', 'خ'],
      ['narrator-ibn-jammaz', 'ذ'],
      ['narrator-ruways', 'غ'],
      ['narrator-rawh', 'ش'],
      ['narrator-idris', ''],
      ['narrator-ishaq', ''],
    ];
    const catalog = createDefaultTransmissionCatalog();
    expect(catalog.narrators.map(({ id, symbol }) => [id, symbol])).toEqual(expected);
  });
});

describe('اختصار البطاقات', () => {
  it('يرفع راويي الإمام إلى بطاقة إمام واحدة', () => {
    const chips = resolveReaderChips({
      kind: 'NARRATORS',
      narratorIds: ['narrator-qalun', 'narrator-warsh'],
    });

    expect(chips).toHaveLength(1);
    expect(chips[0]).toMatchObject({ kind: 'IMAM', id: 'imam-nafi', symbol: 'أ' });
    expect(chips[0].narratorIds).toEqual(['narrator-qalun', 'narrator-warsh']);
  });

  it('يبقي الراوي المنفرد ببطاقة راوٍ ويطبع اسمه', () => {
    const chips = resolveReaderChips({ kind: 'NARRATORS', narratorIds: ['narrator-qalun'] });

    expect(chips).toHaveLength(1);
    expect(chips[0]).toMatchObject({
      kind: 'NARRATOR',
      id: 'narrator-qalun',
      symbol: 'ب',
      name: 'قالون',
      text: 'ب',
    });
  });

  it('يحفظ رمز الطريق إن وضعه المشرف، ويبقى النص اسم الطريق', () => {
    const base = createDefaultTransmissionCatalog();
    const catalog = normalizeTransmissionCatalog({
      ...base,
      paths: base.paths.map((path) =>
        path.id === 'path-warsh-al-azraq' ? { ...path, symbol: 'أز' } : path
      ),
    });

    const chips = resolveReaderChips({ kind: 'PATHS', pathIds: ['path-warsh-al-azraq'] }, catalog);
    expect(chips[0]).toMatchObject({ kind: 'PATH', name: 'الأزرق', symbol: 'أز', text: 'الأزرق' });
  });

  it('يطبع اسم الطريق بلا رمز إذا انفرد بالوجه', () => {
    const chips = resolveReaderChips({ kind: 'PATHS', pathIds: ['path-warsh-al-azraq'] });

    expect(chips).toHaveLength(1);
    expect(chips[0]).toMatchObject({ kind: 'PATH', name: 'الأزرق', symbol: '' });
    expect(chips[0].text).toBe('الأزرق');
  });

  it('يرجع إلى الراوي إذا اجتمع طريقاه', () => {
    const chips = resolveReaderChips({
      kind: 'PATHS',
      pathIds: ['path-warsh-al-azraq', 'path-warsh-al-asbahani'],
    });

    expect(chips).toHaveLength(1);
    expect(chips[0]).toMatchObject({ kind: 'NARRATOR', id: 'narrator-warsh', symbol: 'ج' });
  });

  it('يجمع الطريق المنفرد مع إمام كامل في بطاقتين متمايزتين', () => {
    const chips = chipsForUnits([
      { narratorId: 'narrator-warsh', pathId: 'path-warsh-al-azraq' },
      { narratorId: 'narrator-hafs' },
      { narratorId: 'narrator-shubah' },
    ]);

    // الترتيب ترتيب الأمة: طريق ورش (الثاني في الطيبة) قبل إمام عاصم.
    expect(chips.map((chip) => chip.kind)).toEqual(['PATH', 'IMAM']);
    expect(chips[0].name).toBe('الأزرق');
    expect(chips[1].id).toBe('imam-asim');
  });

  it('يعكس ترتيب الإمام والراوي والطريق المحفوظ في لوحة الإدارة على بطاقات التشجير', () => {
    const base = createDefaultTransmissionCatalog();
    const reordered = normalizeTransmissionCatalog({
      ...base,
      imams: base.imams.map((imam) =>
        imam.id === 'imam-asim' ? { ...imam, order: 1 }
          : imam.id === 'imam-nafi' ? { ...imam, order: 2 }
            : imam
      ),
      narrators: base.narrators.map((narrator) =>
        narrator.id === 'narrator-warsh' ? { ...narrator, order: 1 }
          : narrator.id === 'narrator-qalun' ? { ...narrator, order: 2 }
            : narrator
      ),
      paths: [
        ...base.paths,
        {
          ...base.paths.find((path) => path.id === 'path-warsh-al-asbahani')!,
          id: 'path-warsh-extra-test',
          shortName: 'ورش / طريق اختباري',
          fullName: 'طريق اختباري عن ورش',
          code: 'warsh-extra-test',
          order: 3,
        },
      ],
    });

    const readerChips = chipsForUnits([
      { narratorId: 'narrator-qalun' },
      { narratorId: 'narrator-hafs' },
    ], reordered);
    expect(readerChips.map((chip) => chip.id)).toEqual(['narrator-hafs', 'narrator-qalun']);

    const routeChips = chipsForUnits([
      { narratorId: 'narrator-warsh', pathId: 'path-warsh-extra-test' },
      { narratorId: 'narrator-warsh', pathId: 'path-warsh-al-asbahani' },
    ], reordered);
    expect(routeChips.map((chip) => chip.id)).toEqual([
      'path-warsh-al-asbahani',
      'path-warsh-extra-test',
    ]);
  });

  it('يصف البطاقات وصفا مفهوما للمراجعة', () => {
    const chips = resolveReaderChips({ kind: 'IMAMS', imamIds: ['imam-nafi'] });
    expect(describeReaderChips(chips)).toBe('نافع (بكماله)');
  });
});

describe('وحدات القراءة', () => {
  it('يحوّل نطاق الطرق إلى وحدات طرق', () => {
    const units = scopeToUnits({ kind: 'PATHS', pathIds: ['path-qalun-abu-nashit'] });
    expect(units).toEqual([{ narratorId: 'narrator-qalun', pathId: 'path-qalun-abu-nashit' }]);
  });

  it('يحوّل نطاق الإمام إلى وحدات رواة كاملة', () => {
    const units = scopeToUnits({ kind: 'IMAMS', imamIds: ['imam-nafi'] });
    expect(units).toEqual([{ narratorId: 'narrator-qalun' }, { narratorId: 'narrator-warsh' }]);
  });

  it('يعطي اسم الطريق مجردا من اسم راويه', () => {
    expect(getPathShortName('path-warsh-al-asbahani')).toBe('الأصبهاني');
    expect(getPathShortName('path-hafs-ubayd')).toBe('عبيد');
  });
});
