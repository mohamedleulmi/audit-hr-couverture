import { useState, type ChangeEvent } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import {
    ROOF_CATEGORIES,
    type AuditItemDraft,
    
    type Severity,
} from '../types/audit';
import { compressImageToDataUrl } from '../lib/imageUtils';

interface AuditItemEditorProps {
    item: AuditItemDraft;
    index: number;
    onChange: (updated: AuditItemDraft) => void;
    onRemove: () => void;
}

const SEVERITIES: { value: Severity; label: string; activeClass: string }[] = [
    { value: 'ok', label: 'Conforme', activeClass: 'bg-green-600 text-white border-green-600' },
    { value: 'info', label: 'Info', activeClass: 'bg-blue-600 text-white border-blue-600' },
    { value: 'warning', label: 'À surveiller', activeClass: 'bg-amber-600 text-white border-amber-600' },
    { value: 'critical', label: 'Urgent', activeClass: 'bg-red-600 text-white border-red-600' },
];

export function AuditItemEditor({ item, index, onChange, onRemove }: AuditItemEditorProps) {
    const [compressing, setCompressing] = useState(false);

    async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        setCompressing(true);
        try {
            const compressedDataUrl = await compressImageToDataUrl(file);
            onChange({ ...item, photoDataUrl: compressedDataUrl });
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Erreur lors de la compression photo.');
        } finally {
            setCompressing(false);
            e.target.value = '';
        }
    }

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Constat #{index + 1}
        </span>
                <button
                    type="button"
                    onClick={onRemove}
                    className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg"
                    aria-label="Supprimer ce constat"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>

        {/* Zone / Constat en saisie libre + suggestions */}
      <input
        type="text"
        list={`roof-category-suggestions-${item.id}`}
        value={item.category}
        onChange={(e) => onChange({ ...item, category: e.target.value })}
        placeholder="Zone ou constat (ex: Noue gauche, Velux chambre...)"
        className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium"
      />
      <datalist id={`roof-category-suggestions-${item.id}`}>
        {ROOF_CATEGORIES.map((cat) => (
          <option key={cat} value={cat} />
        ))}
      </datalist>

            {/* Niveau de sévérité */}
            <div className="grid grid-cols-4 gap-1.5">
                {SEVERITIES.map((sev) => {
                    const active = item.severity === sev.value;
                    return (
                        <button
                            key={sev.value}
                            type="button"
                            onClick={() => onChange({ ...item, severity: sev.value })}
                            className={`py-2 px-1 rounded-lg text-xs font-semibold border transition ${
                                active ? sev.activeClass : 'bg-white text-slate-600 border-slate-200'
                            }`}
                        >
                            {sev.label}
                        </button>
                    );
                })}
            </div>

            {/* Zone Photo */}
            {item.photoDataUrl ? (
                <div className="relative">
                    <img
                        src={item.photoDataUrl}
                        alt={item.caption || 'Photo toiture'}
                        className="w-full h-48 object-cover rounded-xl border border-slate-200"
                    />
                    <button
                        type="button"
                        onClick={() => onChange({ ...item, photoDataUrl: null })}
                        className="absolute top-2 right-2 bg-slate-900/80 text-white text-xs px-2.5 py-1.5 rounded-lg"
                    >
                        Remplacer
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer active:bg-slate-100">
                        <Camera className="w-4 h-4 text-slate-900" />
                        <span>{compressing ? 'Compression...' : 'Prendre photo'}</span>
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handleFileChange}
                            className="hidden"
                        />
                    </label>

                    <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer active:bg-slate-100">
                        <ImagePlus className="w-4 h-4 text-slate-900" />
                        <span>Galerie</span>
                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleFileChange}
                            className="hidden"
                        />
                    </label>
                </div>
            )}

            {/* Légende / Observation */}
            <textarea
                rows={2}
                value={item.caption}
                onChange={(e) => onChange({ ...item, caption: e.target.value })}
                placeholder="Légende & constat (ex: 3 tuiles fissurées côté sud, solin zinc décollé...)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
        </div>
    );
}
