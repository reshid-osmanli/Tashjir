import { describe, expect, it } from 'vitest';
import { transferEntryToLine } from '@/lib/tashjeer/clipboard';
import type { TashjeerDocument, TashjeerLink, Variant, VariantAlternative } from '@/types/tashjeer';

const ayahKey = 1004;
const now = '2026-12-18T12:00:00.000Z';

function alternative(id: string): VariantAlternative {
  return {
    id,
    text: `نص ${id}`,
    label: `وجه ${id}`,
    ruleLabel: `حكم ${id}`,
    scope: { kind: 'NARRATORS', narratorIds: ['narrator-qalun', 'narrator-warsh'] },
  };
}

function variant(
  id: string,
  alternatives: VariantAlternative[],
  extra: Partial<Variant> = {}
): Variant {
  return {
    id,
    ayahKey,
    category: 'FARSH',
    title: `اختلاف ${id}`,
    startPosition: 1,
    endPosition: 1,
    alternatives,
    status: 'DRAFT',
    origin: 'EDITOR',
    ...extra,
  };
}

function fixture() {
  const source = variant('source-difference', [alternative('source-face-1'), alternative('source-face-2')]);
  const target = variant('target-difference', [alternative('target-face')], {
    startPosition: 2,
    endPosition: 2,
  });
  const relation: TashjeerLink = {
    id: 'existing-face-relation',
    ayahKey,
    kind: 'FACE_TO_FACE',
    relation: 'REFERENCE',
    from: { type: 'FACE', id: 'source-difference::source-face-1' },
    to: { type: 'FACE', id: 'target-difference::target-face' },
    origin: 'EDITOR',
    createdAt: now,
    updatedAt: now,
  };
  const document: TashjeerDocument = {
    schemaVersion: 9,
    ayahKey,
    surahNumber: 1,
    ayahNumber: 4,
    variants: [source, target],
    branches: [],
    manualLines: [],
    boundaries: [],
    layout: { forcedLineBreakAfter: [], lineOffsets: {} },
    links: [relation],
    meta: {
      createdAt: now,
      updatedAt: now,
      author: 'test',
      status: 'DRAFT',
    },
  };
  return { document, source, target, relation };
}

describe('نقل أو نسخ أداة واحدة من سطر', () => {
  it('ينسخ الوجه المحدد فقط ولا يمس المصدر، ويثبته على سطر الهدف', () => {
    const { document, source } = fixture();
    const result = transferEntryToLine(
      document,
      document.variants,
      source.id,
      'source-face-1',
      'target-difference::target-face',
      'COPY',
      { kind: 'NARRATORS', narratorIds: ['narrator-qalun'] },
      null,
      'rendered-target-line'
    );

    expect(result.error).toBeUndefined();
    expect(result.differenceId).toBeTruthy();
    const unchangedSource = result.document.variants.find((item) => item.id === source.id)!;
    expect(unchangedSource.alternatives.map((item) => item.id)).toEqual(['source-face-1', 'source-face-2']);

    const copiedDifference = result.document.variants.find((item) => item.id === result.differenceId)!;
    expect(copiedDifference.alternatives).toHaveLength(1);
    expect(copiedDifference.alternatives[0]).toMatchObject({
      id: result.alternativeId,
      copiedFrom: 'source-face-1',
      source: 'editor',
      scope: { kind: 'NARRATORS', narratorIds: ['narrator-qalun'] },
    });
    expect(result.alternativeId).not.toBe('source-face-1');

    const link = result.document.links?.at(-1);
    expect(link).toMatchObject({
      kind: 'DIFFERENCE_TO_LINE',
      relation: 'MERGE',
      targetLineId: 'rendered-target-line',
      from: { type: 'RULE', id: result.differenceId },
      to: { type: 'FACE', id: 'target-difference::target-face' },
    });
    // علاقة المصدر الأصلية تبقى مرتبطة بالأصل في عملية النسخ.
    expect(result.document.links?.[0]).toEqual(document.links?.[0]);
  });

  it('ينقل الوجه وحده، ويبقي الوجه الآخر في السطر المصدر، وينقل مرجع الوجه معه', () => {
    const { document, source } = fixture();
    const result = transferEntryToLine(
      document,
      document.variants,
      source.id,
      'source-face-1',
      'target-difference::target-face',
      'MOVE'
    );

    expect(result.error).toBeUndefined();
    const remainingSource = result.document.variants.find((item) => item.id === source.id)!;
    expect(remainingSource.alternatives.map((item) => item.id)).toEqual(['source-face-2']);

    const movedDifference = result.document.variants.find((item) => item.id === result.differenceId)!;
    expect(movedDifference.alternatives).toHaveLength(1);
    expect(movedDifference.alternatives[0].id).toBe('source-face-1');

    const remappedRelation = result.document.links?.[0];
    expect(remappedRelation?.from).toEqual({
      type: 'FACE',
      id: `${result.differenceId}::source-face-1`,
    });
    expect(result.document.links?.at(-1)?.kind).toBe('DIFFERENCE_TO_LINE');
  });

  it('ينقل نطاق قارئ واحد فقط ويبقي بقية نطاق الوجه وعلاقاته في المصدر', () => {
    const { document, source } = fixture();
    const result = transferEntryToLine(
      document,
      document.variants,
      source.id,
      'source-face-1',
      'target-difference::target-face',
      'MOVE',
      { kind: 'NARRATORS', narratorIds: ['narrator-qalun'] },
      { kind: 'NARRATORS', narratorIds: ['narrator-warsh'] }
    );

    expect(result.error).toBeUndefined();
    const sourceAfter = result.document.variants.find((item) => item.id === source.id)!;
    const remainingFace = sourceAfter.alternatives.find((item) => item.id === 'source-face-1')!;
    expect(remainingFace.scope).toEqual({ kind: 'NARRATORS', narratorIds: ['narrator-warsh'] });

    const movedDifference = result.document.variants.find((item) => item.id === result.differenceId)!;
    const movedFace = movedDifference.alternatives[0]!;
    expect(movedFace.id).not.toBe('source-face-1');
    expect(movedFace.copiedFrom).toBe('source-face-1');
    expect(movedFace.scope).toEqual({ kind: 'NARRATORS', narratorIds: ['narrator-qalun'] });

    // تبقى العلاقة على بقية النطاق، وتُنسخ علاقة مماثلة إلى الجزء المنقول.
    expect(result.document.links?.[0]?.from).toEqual({
      type: 'FACE',
      id: 'source-difference::source-face-1',
    });
    expect(result.document.links?.[1]?.from).toEqual({
      type: 'FACE',
      id: `${result.differenceId}::${movedFace.id}`,
    });
  });

  it('ينقل الحكم وحده إلى كلمة A1446 كاختلاف مستقل بلا ربطه بحكم آخر', () => {
    const { document, source } = fixture();
    const result = transferEntryToLine(
      document,
      document.variants,
      source.id,
      'source-face-1',
      'WORD::3',
      'MOVE',
      { kind: 'NARRATORS', narratorIds: ['narrator-qalun'] },
      { kind: 'NARRATORS', narratorIds: ['narrator-warsh'] }
    );

    expect(result.error).toBeUndefined();
    const remainingSource = result.document.variants.find((item) => item.id === source.id)!;
    expect(remainingSource.alternatives).toHaveLength(2);
    expect(remainingSource.alternatives.find((item) => item.id === 'source-face-1')?.scope).toEqual({
      kind: 'NARRATORS',
      narratorIds: ['narrator-warsh'],
    });

    const moved = result.document.variants.find((item) => item.id === result.differenceId)!;
    expect(moved).toMatchObject({
      startPosition: 3,
      endPosition: 3,
      targetKind: 'WORDS',
      loci: [{ startPosition: 3, endPosition: 3 }],
    });
    expect(moved.alternatives).toHaveLength(1);
    expect(moved.alternatives[0]?.scope).toEqual({
      kind: 'NARRATORS',
      narratorIds: ['narrator-qalun'],
    });

    // لا تضاف علاقة DIFFERENCE_TO_LINE عند الإفلات على كلمة من A1446.
    expect(result.document.links?.filter((link) => link.kind === 'DIFFERENCE_TO_LINE')).toHaveLength(0);
    // تظل علاقة الوجه الأصلي وبقية نطاقه كما هي.
    expect(result.document.links?.[0]?.from).toEqual({
      type: 'FACE',
      id: 'source-difference::source-face-1',
    });
    expect(result.document.links?.[1]?.from).toEqual({
      type: 'FACE',
      id: `${result.differenceId}::${result.alternativeId}`,
    });
  });

  it('يرفض إسقاط الأداة على سطر من الاختلاف نفسه دون تعديل المستند', () => {
    const { document, source } = fixture();
    const result = transferEntryToLine(
      document,
      document.variants,
      source.id,
      'source-face-1',
      'source-difference::source-face-2',
      'COPY'
    );

    expect(result.error).toContain('اختر سطرا آخر');
    expect(result.document).toBe(document);
  });

  it('لا يسمح بنقل مشتق القاعدة العامة مباشرة', () => {
    const { document, source } = fixture();
    const derived = { ...source, id: 'global:rule-x:1', isGlobalDerived: true };
    const result = transferEntryToLine(
      document,
      [derived, ...document.variants],
      derived.id,
      'source-face-1',
      'target-difference::target-face',
      'MOVE'
    );

    expect(result.error).toContain('قاعدة عامة');
    expect(result.document).toBe(document);
  });
});
