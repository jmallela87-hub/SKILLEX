/** Static About SKILLEX content, shared by public /info pages and Settings → About. */
export const APP_VERSION = 'v1.0.0';
export const CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || '';

export interface InfoDoc { slug: string; title: string; subtitle: string; body: { h?: string; p: string[] }[] }

export const INFO_DOCS: InfoDoc[] = [
  {
    slug: 'mission', title: 'Our Mission', subtitle: 'Why we built SKILLEX.',
    body: [
      { p: ['SKILLEX exists so anyone can learn from real people, teach what they already know, and turn skills into real projects — without paywalls.'] },
      { h: 'What we believe', p: ['Skills grow fastest when they are exchanged. Everyone has something to teach and something to learn.', 'Building together beats learning alone. Projects and communities turn knowledge into experience.', 'Privacy is a default, not a feature. You decide who can find you, what location is shown, and who can send you requests.'] },
    ],
  },
  {
    slug: 'guidelines', title: 'Community Guidelines', subtitle: 'Rules and expectations for all users.',
    body: [
      { h: 'Be respectful', p: ['Treat every member with respect. Harassment, hate speech, threats and discrimination are not allowed.'] },
      { h: 'Be honest', p: ['Represent your skills and experience truthfully. Do not impersonate other people or organisations.'] },
      { h: 'Keep it safe', p: ['Never share passwords, payment details or exact home addresses in messages. SKILLEX only ever shows your city.', 'Use Block and Report if someone makes you uncomfortable. Reports are reviewed by the SKILLEX team.'] },
      { h: 'No spam', p: ['Do not send bulk or unsolicited promotional requests. Skill requests should be genuine.'] },
    ],
  },
  {
    slug: 'terms', title: 'Terms & Conditions', subtitle: 'Platform terms of use.',
    body: [
      { p: ['Template notice: these terms are a starting point for the MVP and must be reviewed by a qualified lawyer for your jurisdiction before public launch.'] },
      { h: 'Accounts', p: ['You must provide accurate information and keep your credentials secure. You are responsible for activity on your account.'] },
      { h: 'Content', p: ['You own the content you post. You grant SKILLEX a limited licence to display it to other users according to your privacy settings.'] },
      { h: 'Conduct', p: ['You agree to follow the Community Guidelines. We may suspend accounts that violate them.'] },
      { h: 'Termination', p: ['You can permanently delete your account at any time from Settings → Account.'] },
    ],
  },
  {
    slug: 'privacy', title: 'Privacy Policy', subtitle: 'How we collect, use and protect your data.',
    body: [
      { p: ['Template notice: review this policy with legal counsel (e.g. for India\'s DPDP Act / GDPR) before public launch.'] },
      { h: 'What we store', p: ['Account email and a securely hashed password (managed by Supabase Auth — SKILLEX never sees or stores plaintext passwords).', 'Profile details you enter: name, username, bio, country, city, education, profession, skills, learning goals, languages and an optional profile image.', 'Messages, requests, projects, communities, saved items and activity you create.'] },
      { h: 'Location', p: ['We only ever collect a city and country. No GPS, no street address. You can show city, country only, or nothing.'] },
      { h: 'Your controls', p: ['Turn off profile discovery, restrict who can send requests, block users, export your data, or delete your account permanently from Settings.'] },
      { h: 'Security', p: ['Database access is protected with Row Level Security: private messages are readable only by conversation members, and you can only edit your own records.'] },
    ],
  },
  {
    slug: 'contact', title: 'Contact Us', subtitle: 'Get support or reach out to our team.',
    body: [{ p: ['For support, feedback or safety concerns, email the SKILLEX team. For urgent safety issues inside the app, use Block and Report on the person\'s profile or conversation.'] }],
  },
];

export const getInfoDoc = (slug?: string) => INFO_DOCS.find((d) => d.slug === slug);
