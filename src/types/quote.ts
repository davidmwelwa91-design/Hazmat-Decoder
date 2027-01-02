export type QuoteDocumentMode = 'QUOTE' | 'RFQ';

export type QuoteLineSource =
  | 'workbench'
  | 'catalogue'
  | 'equipment'
  | 'decoder'
  | 'manual';

export interface QuoteLineItem {
  id: string;
  source: QuoteLineSource;
  itemCode: string;
  partNumber: string;
  supplierCode: string;
  description: string;
  brand: string;
  category: string;
  machineRef?: string;
  qty: number;
  unit: string;
  unitPrice: number | null;
  notes?: string;
}

export interface QuoteDocumentDraft {
  mode: QuoteDocumentMode;
  referenceNumber: string;
  partyName: string;
  partyContact: string;
  currency: string;
  notes: string;
  items: QuoteLineItem[];
  updatedAt: number;
}

export function createQuoteReference(mode: QuoteDocumentMode): string {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  const rand = Math.floor(100 + Math.random() * 900);
  return `${mode === 'RFQ' ? 'HF-RFQ' : 'HF-QT'}-${ymd}-${rand}`;
}

export function createInitialQuoteDraft(mode: QuoteDocumentMode = 'QUOTE'): QuoteDocumentDraft {
  return {
    mode,
    referenceNumber: createQuoteReference(mode),
    partyName: '',
    partyContact: '',
    currency: 'USD',
    notes: '',
    items: [],
    updatedAt: Date.now(),
  };
}

export function makeQuoteLineId(
  item: Pick<QuoteLineItem, 'source' | 'itemCode' | 'partNumber' | 'description'>,
): string {
  const seed = `${item.source}::${item.itemCode}::${item.partNumber}::${item.description}`
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
  return seed;
}

export function mergeQuoteLineItems(
  existing: QuoteLineItem[],
  incoming: Array<Omit<QuoteLineItem, 'id'> & { id?: string }>,
): QuoteLineItem[] {
  const next = [...existing];
  for (const raw of incoming) {
    const lineId = raw.id || makeQuoteLineId(raw);
    const idx = next.findIndex((item) => item.id === lineId);
    const qtyToAdd = Number.isFinite(raw.qty) && raw.qty > 0 ? raw.qty : 1;
    if (idx >= 0) {
      next[idx] = {
        ...next[idx],
        qty: Number((next[idx].qty + qtyToAdd).toFixed(2)),
        unitPrice:
          raw.unitPrice !== null && Number.isFinite(raw.unitPrice)
            ? raw.unitPrice
            : next[idx].unitPrice,
        notes: raw.notes || next[idx].notes,
      };
    } else {
      next.push({
        ...raw,
        id: lineId,
        qty: Number(qtyToAdd.toFixed(2)),
      });
    }
  }
  return next;
}

export function calculateQuoteSubtotal(items: QuoteLineItem[]): number {
  return items.reduce((sum, item) => {
    if (item.unitPrice === null || !Number.isFinite(item.unitPrice)) return sum;
    return sum + item.qty * item.unitPrice;
  }, 0);
}
