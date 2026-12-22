import { useEffect, useState, type ChangeEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  FileDown,
  History,
  LogOut,
  Plus,
  RotateCcw,
  Send,
  Share2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { AuditItemEditor } from './components/AuditItemEditor';
import { createEmptyDraft, CURRENT_DRAFT_ID, localDb, normalizeDraft } from './lib/db';
import { blobToRawBase64, compressImageToDataUrl, dataUrlToBlob } from './lib/imageUtils';
import { generateAuditPdfBlob } from './lib/pdfGenerator';
import { supabase } from './lib/supabase';
import {
  ROOF_TYPE_SUGGESTIONS,
  type AuditDraft,
  type AuditItemDraft,
  type SavedAuditRow,
} from './types/audit';

function AuditWorkspace({ session }: { session: Session }) {
  const [tab, setTab] = useState<'editor' | 'history'>('editor');
  const [draft, setDraft] = useState<AuditDraft>(createEmptyDraft);
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [history, setHistory] = useState<SavedAuditRow[]>([]);

  useEffect(() => {
    localDb.drafts.get(CURRENT_DRAFT_ID).then((saved) => {
      if (saved) setDraft(normalizeDraft(saved));
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    localDb.drafts.put({ ...draft, id: CURRENT_DRAFT_ID, updatedAt: new Date().toISOString() });
  }, [draft, ready]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  async function loadHistory() {
    const { data } = await supabase
      .from('audits')
      .select('id, title, status, roof_type, created_at, clients(full_name, city, email)')
      .order('created_at', { ascending: false })
      .limit(25);
    if (data) setHistory(data as unknown as SavedAuditRow[]);
  }

  function addConstat() {
    const newItem: AuditItemDraft = {
      id: crypto.randomUUID(),
      category: 'Couverture (Tuiles / Ardoises)',
      severity: 'warning',
      caption: '',
      photoDataUrl: null,
    };
    setDraft((prev) => ({ ...prev, items: [...prev.items, newItem] }));
  }

  function resetDraft() {
    if (!confirm('Réinitialiser le brouillon actuel ?')) return;
    const fresh = createEmptyDraft();
    setDraft(fresh);
    localDb.drafts.put(fresh);
    setStatusBanner(null);
  }

  async function handleLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.type === 'image/png') {
        const reader = new FileReader();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          reader.onerror = () => reject(new Error('Lecture du logo impossible.'));
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        setDraft((prev) => ({ ...prev, companyLogoDataUrl: dataUrl }));
      } else {
        const compressed = await compressImageToDataUrl(file, 512, 0.85);
        setDraft((prev) => ({ ...prev, companyLogoDataUrl: compressed }));
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de l’import du logo.',
      });
    } finally {
      e.target.value = '';
    }
  }

  function getSafeFilename() {
    const slug = (draft.client.fullName || 'client')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    return `audit-toiture-${slug || 'rapport'}.pdf`;
  }

  function handleDownloadPdf() {
    const blob = generateAuditPdfBlob(draft);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = getSafeFilename();
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleNativeShare() {
    const blob = generateAuditPdfBlob(draft);
    const file = new File([blob], getSafeFilename(), { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: draft.title,
        text: `Bonjour ${draft.client.fullName}, veuillez trouver ci-joint le rapport d'audit de votre toiture.`,
        files: [file],
      });
    } else {
      handleDownloadPdf();
    }
  }

  async function handleSyncAndSendEmail() {
    setStatusBanner(null);
    if (!draft.client.fullName.trim() || !draft.client.address.trim()) {
      setStatusBanner({
        type: 'error',
        text: 'Veuillez renseigner au minimum le nom et l’adresse du client.',
      });
      return;
    }

    if (!isOnline) {
      setStatusBanner({
        type: 'error',
        text: 'Mode hors-ligne : votre audit est sauvegardé sur le téléphone. Synchronisez dès le retour de la 4G.',
      });
      return;
    }

    setBusyMessage('Sauvegarde cloud & génération PDF...');
    try {
      const userId = session.user.id;

      const { data: clientRow, error: clientErr } = await supabase
        .from('clients')
        .insert({
          user_id: userId,
          full_name: draft.client.fullName.trim(),
          email: draft.client.email.trim() || null,
          phone: draft.client.phone.trim() || null,
          address: draft.client.address.trim(),
          postal_code: draft.client.postalCode.trim() || null,
          city: draft.client.city.trim() || null,
        })
        .select('id')
        .single();
      if (clientErr || !clientRow) throw new Error(clientErr?.message ?? 'Erreur création client');

      const { data: auditRow, error: auditErr } = await supabase
        .from('audits')
        .insert({
          user_id: userId,
          client_id: clientRow.id,
          title: draft.title.trim(),
          roof_type: draft.roofType.trim() || null,
          global_summary: draft.globalSummary.trim(),
          status: draft.client.email.trim() ? 'sent' : 'completed',
        })
        .select('id')
        .single();
      if (auditErr || !auditRow) throw new Error(auditErr?.message ?? 'Erreur création audit');

      for (let i = 0; i < draft.items.length; i++) {
        const item = draft.items[i];
        let storagePath: string | null = null;

        if (item.photoDataUrl) {
          setBusyMessage(`Envoi photo ${i + 1}/${draft.items.length}...`);
          storagePath = `${userId}/${auditRow.id}/${item.id}.jpg`;
          const photoBlob = dataUrlToBlob(item.photoDataUrl);
          const { error: upErr } = await supabase.storage
            .from('audit-photos')
            .upload(storagePath, photoBlob, { contentType: 'image/jpeg', upsert: true });
          if (upErr) throw new Error(`Upload photo #${i + 1} : ${upErr.message}`);
        }

        const { error: itemErr } = await supabase.from('audit_items').insert({
          audit_id: auditRow.id,
          user_id: userId,
          category: item.category,
          severity: item.severity,
          caption: item.caption.trim() || 'RAS',
          storage_path: storagePath,
          sort_order: i,
        });
        if (itemErr) throw new Error(itemErr.message);
      }

      const pdfBlob = generateAuditPdfBlob(draft);
      const pdfPath = `${userId}/${auditRow.id}/rapport.pdf`;
      await supabase.storage
        .from('audit-photos')
        .upload(pdfPath, pdfBlob, { contentType: 'application/pdf', upsert: true });
      await supabase.from('audits').update({ pdf_path: pdfPath }).eq('id', auditRow.id);

      if (draft.client.email.trim()) {
        setBusyMessage('Envoi de l’email au client...');
        const pdfBase64 = await blobToRawBase64(pdfBlob);
        const { error: fnErr } = await supabase.functions.invoke('send-audit-email', {
          body: {
            to: draft.client.email.trim(),
            clientName: draft.client.fullName.trim(),
            auditTitle: draft.title.trim(),
            filename: getSafeFilename(),
            pdfBase64,
          },
        });
        if (fnErr) {
          throw new Error(
            `Audit sauvegardé, mais échec d’envoi email (${fnErr.message}). Utilisez le bouton Partager.`
          );
        }
      }

      setStatusBanner({
        type: 'success',
        text: draft.client.email.trim()
          ? `Audit sauvegardé et envoyé par mail à ${draft.client.email} !`
          : 'Audit sauvegardé dans le cloud avec succès !',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur inattendue.',
      });
    } finally {
      setBusyMessage(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-28">
      <header className="sticky top-0 z-20 bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2">
          <span className="font-bold text-base">AuditToit</span>
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full ${
              isOnline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isOnline ? 'En ligne' : 'Hors-ligne'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = tab === 'editor' ? 'history' : 'editor';
              setTab(next);
              if (next === 'history') loadHistory();
            }}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"
          >
            <History className="w-4 h-4" />
            <span>{tab === 'editor' ? 'Historique' : 'Éditeur'}</span>
          </button>
          <button
            type="button"
            onClick={resetDraft}
            title="Nouveau brouillon"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            title="Déconnexion"
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {tab === 'history' ? (
        <main className="max-w-xl mx-auto p-4 space-y-3">
          <h2 className="text-base font-bold text-slate-800">Derniers audits synchronisés</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500 bg-white p-4 rounded-xl">
              Aucun audit enregistré sur le serveur pour le moment.
            </p>
          ) : (
            history.map((row) => (
              <div
                key={row.id}
                className="bg-white rounded-xl p-4 border border-slate-200 flex justify-between items-center"
              >
                <div>
                  <p className="font-semibold text-sm text-slate-900">{row.title}</p>
                  <p className="text-xs text-slate-500">
                    {row.clients?.full_name} {row.clients?.city ? `• ${row.clients.city}` : ''}
                  </p>
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {new Date(row.created_at).toLocaleDateString('fr-FR')}
                </span>
              </div>
            ))
          )}
        </main>
      ) : (
        <main className="max-w-xl mx-auto p-4 space-y-4">
          {statusBanner && (
            <div
              className={`p-3.5 rounded-xl text-sm font-medium ${
                statusBanner.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {statusBanner.text}
            </div>
          )}

          {/* Section 1 : Infos Client */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              1. Coordonnées Client
            </h2>
            <input
              type="text"
              placeholder="Nom complet du client *"
              value={draft.client.fullName}
              onChange={(e) =>
                setDraft({ ...draft, client: { ...draft.client, fullName: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                placeholder="Téléphone"
                value={draft.client.phone}
                onChange={(e) =>
                  setDraft({ ...draft, client: { ...draft.client, phone: e.target.value } })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="email"
                placeholder="Email (pour envoi auto)"
                value={draft.client.email}
                onChange={(e) =>
                  setDraft({ ...draft, client: { ...draft.client, email: e.target.value } })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <input
              type="text"
              placeholder="Adresse du chantier *"
              value={draft.client.address}
              onChange={(e) =>
                setDraft({ ...draft, client: { ...draft.client, address: e.target.value } })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Code postal"
                value={draft.client.postalCode}
                onChange={(e) =>
                  setDraft({ ...draft, client: { ...draft.client, postalCode: e.target.value } })
                }
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="Ville"
                value={draft.client.city}
                onChange={(e) =>
                  setDraft({ ...draft, client: { ...draft.client, city: e.target.value } })
                }
                className="col-span-2 rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </section>

          {/* Section 2 : Infos Entreprise & Toiture */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              2. Entreprise & Toiture
            </h2>
            <input
              type="text"
              placeholder="Nom de l'entreprise (optionnel)"
              value={draft.companyName}
              onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Titre du rapport"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />

            <input
              type="text"
              list="roof-type-suggestions"
              placeholder="Type de couverture (saisie libre, ex: Fibro-ciment, Shingle...)"
              value={draft.roofType}
              onChange={(e) => setDraft({ ...draft, roofType: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <datalist id="roof-type-suggestions">
              {ROOF_TYPE_SUGGESTIONS.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>

            {draft.companyLogoDataUrl ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <img
                  src={draft.companyLogoDataUrl}
                  alt="Logo entreprise"
                  className="h-12 max-w-[140px] object-contain bg-white rounded-lg p-1 border border-slate-200"
                />
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, companyLogoDataUrl: null })}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Retirer le logo
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center py-2.5 px-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer">
                <span>Ajouter le logo de l&apos;entreprise (PNG / JPG)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleLogoChange}
                />
              </label>
            )}
          </section>

          {/* Section 3 : Constats & Photos */}
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                3. Photos & Constats ({draft.items.length})
              </h2>
            </div>

            {draft.items.map((item, idx) => (
              <AuditItemEditor
                key={item.id}
                item={item}
                index={idx}
                onChange={(updated) =>
                  setDraft((prev) => ({
                    ...prev,
                    items: prev.items.map((it) => (it.id === item.id ? updated : it)),
                  }))
                }
                onRemove={() =>
                  setDraft((prev) => ({
                    ...prev,
                    items: prev.items.filter((it) => it.id !== item.id),
                  }))
                }
              />
            ))}

            <button
              type="button"
              onClick={addConstat}
              className="w-full py-3.5 rounded-2xl border-2 border-dashed border-slate-400 bg-white text-slate-800 font-semibold text-sm flex items-center justify-center gap-2 active:bg-slate-50"
            >
              <Plus className="w-5 h-5" />
              Ajouter une photo / un constat
            </button>
          </section>

          {/* Section 4 : Synthèse */}
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              4. Conclusion & Préconisations
            </h2>
            <textarea
              rows={3}
              placeholder="Conclusion globale, travaux recommandés à court ou moyen terme..."
              value={draft.globalSummary}
              onChange={(e) => setDraft({ ...draft, globalSummary: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </section>
        </main>
      )}

      {tab === 'editor' && (
        <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 px-3 py-2.5 shadow-lg">
          <div className="max-w-xl mx-auto grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex flex-col items-center justify-center py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold"
            >
              <FileDown className="w-4 h-4 mb-0.5" />
              PDF
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="flex flex-col items-center justify-center py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold"
            >
              <Share2 className="w-4 h-4 mb-0.5" />
              Partager
            </button>

            <button
              type="button"
              disabled={Boolean(busyMessage)}
              onClick={handleSyncAndSendEmail}
              className="col-span-2 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>
                {busyMessage
                  ? busyMessage
                  : draft.client.email.trim()
                    ? 'Sauvegarder & Mail'
                    : 'Sauvegarder Cloud'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return <AuthGate>{(session) => <AuditWorkspace session={session} />}</AuthGate>;
}
