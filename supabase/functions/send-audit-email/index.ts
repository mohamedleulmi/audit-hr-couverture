import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }

    try {
        // 1. Vérification du JWT de l'artisan connecté
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Non autorisé' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
            { global: { headers: { Authorization: authHeader } } }
        );

        const { data: userData, error: authErr } = await supabaseClient.auth.getUser();
        if (authErr || !userData.user) {
            return new Response(JSON.stringify({ error: 'Session invalide' }), {
                status: 401,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        // 2. Lecture de la requête
        const { to, clientName, auditTitle, filename, pdfBase64 } = await req.json();
        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        const fromEmail = Deno.env.get('FROM_EMAIL') ?? 'Audit Toiture <onboarding@resend.dev>';

        if (!resendApiKey) {
            throw new Error('Secret RESEND_API_KEY non configuré sur Supabase.');
        }

        // 3. Appel API Resend avec le PDF en pièce jointe
        const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from: fromEmail,
                to: [to],
                subject: `Rapport d'audit toiture - ${auditTitle}`,
                html: `
          <p>Bonjour ${clientName},</p>
          <p>Veuillez trouver en pièce jointe le rapport complet suite à l'audit de votre toiture (<strong>${auditTitle}</strong>).</p>
          <p>Restant à votre disposition pour toute question.</p>
        `,
                attachments: [
                    {
                        filename: filename || 'audit-toiture.pdf',
                        content: pdfBase64,
                    },
                ],
            }),
        });

        if (!resendRes.ok) {
            const errText = await resendRes.text();
            throw new Error(`Erreur Resend : ${errText}`);
        }

        const result = await resendRes.json();
        return new Response(JSON.stringify(result), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Erreur serveur' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
    }
});
