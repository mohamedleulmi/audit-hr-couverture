import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthGateProps {
    children: (session: Session) => ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setSession(data.session);
            setLoading(false);
        });

        const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
            setSession(newSession);
        });

        return () => listener.subscription.unsubscribe();
    }, []);

    async function handleLogin(e: FormEvent) {
        e.preventDefault();
        setErrorMsg(null);
        setSubmitting(true);
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setErrorMsg(error.message);
        setSubmitting(false);
    }

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
                Chargement...
            </div>
        );
    }

    if (!session) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4">
                <form
                    onSubmit={handleLogin}
                    className="w-full max-w-sm bg-white rounded-2xl shadow-xl p-6 space-y-4"
                >
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">Audit Toiture Pro</h1>
                        <p className="text-sm text-slate-500">Connexion espace artisan</p>
                    </div>

                    {errorMsg && (
                        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{errorMsg}</div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                            Email
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                            placeholder="artisan@entreprise.fr"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                            Mot de passe
                        </label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full rounded-xl bg-slate-900 text-white font-semibold py-3 text-sm hover:bg-slate-800 disabled:opacity-50"
                    >
                        {submitting ? 'Connexion...' : 'Se connecter'}
                    </button>
                </form>
            </div>
        );
    }

    return <>{children(session)}</>;
}
