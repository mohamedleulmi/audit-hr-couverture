export type Severity = 'ok' | 'info' | 'warning' | 'critical';

export const ROOF_CATEGORIES = [
    'Couverture (Tuiles / Ardoises)',
    'Faîtage & Arêtiers',
    'Zinguerie & Solins',
    'Gouttières & Descentes',
    'Étanchéité & Fenêtres de toit',
    'Charpente & Isolation',
] as const;

export type RoofCategory = string;
export const ROOF_TYPE_SUGGESTIONS = [
    'Couverture (Tuiles / Ardoises)',
    'Faîtage & Arêtiers',
    'Zinguerie & Solins',
    'Gouttières & Descentes',
    'Étanchéité & Fenêtres de toit',
    'Charpente & Isolation',
] as const;


export interface ClientInfo {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    postalCode: string;
    city: string;
}

export interface AuditItemDraft {
    id: string;
    category: RoofCategory;
    severity: Severity;
    caption: string;
    photoDataUrl: string | null;
}

export interface AuditDraft {
    id: string;
    title: string;
    companyName:string;
    companyLogoDataUrl:string | null;
    roofType: string;
    globalSummary: string;
    client: ClientInfo;
    items: AuditItemDraft[];
    updatedAt: string;
}

export interface SavedAuditRow {
    id: string;
    title: string;
    status: string;
    roof_type: string | null;
    created_at: string;
    clients: {
        full_name: string;
        city: string | null;
        email: string | null;
    } | null;
}
