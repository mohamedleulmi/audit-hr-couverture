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
        roofType: 'Tuiles terre cuite',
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
