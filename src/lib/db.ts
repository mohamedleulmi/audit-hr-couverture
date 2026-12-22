import Dexie, { type Table } from 'dexie';
import type { AuditDraft } from '../types/audit';

class RoofAuditLocalDB extends Dexie {
    drafts!: Table<AuditDraft, string>;

    constructor() {
        super('RoofAuditLocalDB');
        this.version(1).stores({
            drafts: 'id, updatedAt',
        });
    }
}

export const localDb = new RoofAuditLocalDB();
export const CURRENT_DRAFT_ID = 'active-draft';

export function createEmptyDraft(): AuditDraft {
    return {
        id: CURRENT_DRAFT_ID,
        title: `Audit toiture du ${new Date().toLocaleDateString('fr-FR')}`,
        companyName: '',
        companyLogoDataUrl: null,
        roofType: '',
        globalSummary: '',
        client: {
            fullName: '',
            email: '',
            phone: '',
            address: '',
            postalCode: '',
            city: '',
        },
        items: [],
        updatedAt: new Date().toISOString(),
    };
}
type LegacyDraftInput = Partial<AuditDraft> & {
    roof_type?:string | null;
    company_name?: string | null;
    company_logo_data_url?:string | null;
};
export function normalizeDraft(saved?: LegacyDraftInput | null): AuditDraft {
    const base = createEmptyDraft();
    if(!saved) return base;

    return {
        ...base,
        ...saved,
        id:CURRENT_DRAFT_ID,
        companyName: saved.companyName ?? '',
        companyLogoDataUrl: saved.companyLogoDataUrl ?? saved.company_logo_data_url ?? null,
        roofType: saved.roofType ?? saved.roof_type ?? '',
        globalSummary: saved.globalSummary ?? '',
        client: {...base.client,...(saved.client ?? {}),},
        items: Array.isArray(saved.items) ? saved.items : [],
        updatedAt: saved.updatedAt ?? new Date().toISOString(),
    };
}
