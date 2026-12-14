// The public Supabase project URL and publishable key go here.
// Keep privileged keys and Google OAuth secrets in the provider dashboards.
const production = {
  url: 'https://eqhnsfyxolsdekshjaew.supabase.co',
  publishableKey: 'sb_publishable_qUZzPzUrc0Tgp_ksmxIy0g_gT5FDftR',
  emailMode: 'link',
  googleEnabled: 'auto',
  pdfReaderUrl: 'https://eqhnsfyxolsdekshjaew.supabase.co/functions/v1/naec-paper',
};

// Only an explicitly selected release build may target the existing live project.
const url = process.env.NEXT_PUBLIC_IPS_LOCAL_URL || '';
if (url && url !== 'http://127.0.0.1:56321') throw Error('Invalid local endpoint');
export const authConfig = process.env.NEXT_PUBLIC_IPS_RELEASE === 'yes' ? production : {
  ...production,
  url: typeof window === 'undefined' && !url ? 'http://127.0.0.1:56321' : url,
  publishableKey: process.env.NEXT_PUBLIC_IPS_LOCAL_KEY || (typeof window === 'undefined' ? 'unit-test' : ''),
  pdfReaderUrl: (url || 'http://127.0.0.1:56321') + '/functions/v1/naec-paper',
};
