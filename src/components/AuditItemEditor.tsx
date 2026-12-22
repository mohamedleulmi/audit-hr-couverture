
import { useState, useRef, useEffect, type ChangeEvent } from 'react';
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

const SEVERITIES: {
    value: Severity;
    label: string;
    activeClass: string;
}[] = [
    {
        value: 'ok',
        label: 'Conforme',
        activeClass: 'bg-green-600 text-white border-green-600',
    },
    {
        value: 'info',
        label: 'Info',
        activeClass: 'bg-blue-600 text-white border-blue-600',
    },
    {
        value: 'warning',
        label: 'À surveiller',
        activeClass: 'bg-amber-600 text-white border-amber-600',
    },
    {
        value: 'critical',
        label: 'Urgent',
        activeClass: 'bg-red-600 text-white border-red-600',
    },
];

export function AuditItemEditor({
    item,
    index,
    onChange,
    onRemove,
}: AuditItemEditorProps) {

    const [compressing, setCompressing] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [cameraReady, setCameraReady] = useState(false);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);

    // Arrêter proprement la caméra
    function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());

    streamRef.current = null;
    setCameraReady(false);

    if (videoRef.current) {
        videoRef.current.srcObject = null;
    }
}

    // Gestion de la caméra en direct
    useEffect(() => {
        if (!cameraOpen) {
            stopCamera();
            return;
        }

        let cancelled = false;

        setCameraError(null);

        if (!navigator.mediaDevices?.getUserMedia) {
            setCameraError(
                'Caméra indisponible. Utilisez le bouton « Caméra système ».'
            );
            return;
        }

        navigator.mediaDevices
            .getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' },
                },
                audio: false,
            })
            .then(async (stream) => {
                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                streamRef.current = stream;

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;

                    try {
                       await videoRef.current.play();
                       setCameraReady(true);
                    } catch {
                        if (!cancelled) {
                            setCameraError(
                                'Impossible de démarrer la prévisualisation.'
                            );
                        }
                    }
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setCameraError(
                        'Caméra bloquée ou hors HTTPS : utilisez le bouton « Caméra système ».'
                    );
                }
            });

        return () => {
            cancelled = true;
            stopCamera();
        };
    }, [cameraOpen]);

    // Capture depuis la caméra en direct
    function captureFromVideo() {
    const video = videoRef.current;

    if (!video || !video.videoWidth || !cameraReady) {
        setCameraError(
            'La caméra n’est pas encore prête. Patientez quelques secondes.'
        );
        return;
    }

    const canvas = document.createElement('canvas');

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext('2d');

    if (!context) {
        setCameraError('Impossible de capturer la photo.');
        return;
    }

    context.drawImage(video, 0, 0);

    const photoDataUrl = canvas.toDataURL('image/jpeg', 0.75);

    onChange({
        ...item,
        photoDataUrl,
    });

    setCameraOpen(false);
}

    // Sélection et compression d'une photo
    async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];

        if (!file) return;

        setCompressing(true);

        try {
            const compressedDataUrl = await compressImageToDataUrl(file);

            onChange({
                ...item,
                photoDataUrl: compressedDataUrl,
            });

            setCameraOpen(false);
        } catch (err) {
            alert(
                err instanceof Error
                    ? err.message
                    : 'Erreur lors de la compression photo.'
            );
        } finally {
            setCompressing(false);
            e.target.value = '';
        }
    }

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">

            {/* En-tête */}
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

            {/* Zone / Constat */}
            <input
                type="text"
                list={`roof-category-suggestions-${item.id}`}
                value={item.category}
                onChange={(e) =>
                    onChange({
                        ...item,
                        category: e.target.value,
                    })
                }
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
                            onClick={() =>
                                onChange({
                                    ...item,
                                    severity: sev.value,
                                })
                            }
                            className={`py-2 px-1 rounded-lg text-xs font-semibold border transition ${
                                active
                                    ? sev.activeClass
                                    : 'bg-white text-slate-600 border-slate-200'
                            }`}
                        >
                            {sev.label}
                        </button>
                    );
                })}

            </div>

            {/* Zone photo */}
            {item.photoDataUrl ? (

                <div className="relative">

                    <img
                        src={item.photoDataUrl}
                        alt={item.caption || 'Photo toiture'}
                        className="w-full h-48 object-cover rounded-xl border border-slate-200"
                    />

                    <button
                        type="button"
                        onClick={() =>
                            onChange({
                                ...item,
                                photoDataUrl: null,
                            })
                        }
                        className="absolute top-2 right-2 bg-slate-900/80 text-white text-xs px-2.5 py-1.5 rounded-lg"
                    >
                        Remplacer
                    </button>

                </div>

            ) : (

                <div className="grid grid-cols-2 gap-2">

                    {/* Prendre une photo */}
                    <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer active:bg-slate-100">

                        <Camera className="w-4 h-4 text-slate-900" />

                        <span>
                            {compressing ? 'Compression...' : 'Prendre photo'}
                        </span>

                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handleFileChange}
                            disabled={compressing}
                            className="hidden"
                        />

                    </label>

                    {/* Galerie */}
                    <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer active:bg-slate-100">

                        <ImagePlus className="w-4 h-4 text-slate-900" />

                        <span>Galerie</span>

                        <input
                            type="file"
                            accept="image/*"
                            onChange={handleFileChange}
                            disabled={compressing}
                            className="hidden"
                        />

                    </label>

                </div>

            )}

            {/* Caméra en direct */}
            {cameraOpen && (

                <div className="rounded-xl overflow-hidden bg-slate-950 p-2 space-y-2">

                    <video
                        ref={videoRef}
                        playsInline
                        muted
                        autoPlay
                        className="w-full h-60 object-cover rounded-lg"
                    />

                    {cameraError && (
                        <p className="text-xs text-amber-300">
                            {cameraError}
                        </p>
                    )}

                    <div className="flex gap-2">

                        <button
                            type="button"
                            onClick={captureFromVideo}
                            disabled={!cameraReady}
                            className="flex-1 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50"
                        >
                            Capturer
                        </button>

                        <button
                            type="button"
                            onClick={() =>
                                fallbackCameraInputRef.current?.click()
                            }
                            disabled={compressing}
                            className="py-2.5 px-3 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold"
                        >
                            Caméra système
                        </button>

                        <button
                            type="button"
                            onClick={() => setCameraOpen(false)}
                            className="py-2.5 px-3 rounded-lg bg-slate-700 text-white text-xs font-semibold"
                        >
                            Fermer
                        </button>

                    </div>

                </div>

            )}

            {/* Input caméra système */}
            <input
                ref={fallbackCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                disabled={compressing}
                className="hidden"
            />

            {/* Bouton caméra directe */}
            {!item.photoDataUrl && (

                <button
                    type="button"
                    disabled={compressing}
                    onClick={() => setCameraOpen((prev) => !prev)}
                    className="w-full flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold"
                >

                    <Camera className="w-4 h-4 text-slate-900" />

                    <span>
                        {compressing
                            ? 'Compression...'
                            : cameraOpen
                                ? 'Fermer caméra'
                                : 'Ouvrir caméra en direct'}
                    </span>

                </button>

            )}

            {/* Légende / Observation */}
            <textarea
                rows={2}
                value={item.caption}
                onChange={(e) =>
                    onChange({
                        ...item,
                        caption: e.target.value,
                    })
                }
                placeholder="Légende & constat (ex: 3 tuiles fissurées côté sud, solin zinc décollé...)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

        </div>
    );
}
