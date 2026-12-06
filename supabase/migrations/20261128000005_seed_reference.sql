-- SKILLEX MVP — 0005 reference seed data (skills & languages ONLY; no users, no conversations)

insert into public.skills (name, slug, category, is_seeded) values
  ('HTML','html','Programming',true), ('CSS','css','Programming',true),
  ('JavaScript','javascript','Programming',true), ('TypeScript','typescript','Programming',true),
  ('React','react','Programming',true), ('Next.js','next-js','Programming',true),
  ('Node.js','node-js','Programming',true), ('Python','python','Programming',true),
  ('Java','java','Programming',true), ('C++','cplusplus','Programming',true),
  ('SQL','sql','Programming',true), ('Web Development','web-development','Programming',true),
  ('Mobile Development','mobile-development','Programming',true), ('System Design','system-design','Programming',true),
  ('Git','git','Programming',true), ('DevOps','devops','Programming',true),
  ('UI/UX','ui-ux','Design',true), ('Figma','figma','Design',true),
  ('Graphic Design','graphic-design','Design',true), ('Product Design','product-design','Design',true),
  ('Illustration','illustration','Design',true), ('3D Modeling','3d-modeling','Design',true),
  ('Machine Learning','machine-learning','AI & ML',true), ('Data Science','data-science','AI & ML',true),
  ('AI Tools','ai-tools','AI & ML',true), ('Prompt Engineering','prompt-engineering','AI & ML',true),
  ('Data Analysis','data-analysis','AI & ML',true),
  ('Video Editing','video-editing','Video & Media',true), ('Premiere Pro','premiere-pro','Video & Media',true),
  ('After Effects','after-effects','Video & Media',true), ('Photography','photography','Video & Media',true),
  ('Music Production','music-production','Video & Media',true),
  ('Digital Marketing','digital-marketing','Marketing',true), ('SEO','seo','Marketing',true),
  ('Social Media','social-media','Marketing',true), ('Content Writing','content-writing','Writing',true),
  ('Copywriting','copywriting','Writing',true), ('Technical Writing','technical-writing','Writing',true),
  ('Public Speaking','public-speaking','Communication',true), ('English Communication','english-communication','Communication',true),
  ('Entrepreneurship','entrepreneurship','Business',true), ('Product Management','product-management','Business',true),
  ('Finance Basics','finance-basics','Business',true), ('Excel','excel','Business',true),
  ('Productivity','productivity','Personal Growth',true), ('Mathematics','mathematics','Academics',true),
  ('Physics','physics','Academics',true), ('Chemistry','chemistry','Academics',true)
on conflict (slug) do nothing;

insert into public.languages (code, name) values
  ('en','English'), ('hi','Hindi'), ('te','Telugu'), ('ta','Tamil'), ('kn','Kannada'),
  ('ml','Malayalam'), ('mr','Marathi'), ('bn','Bengali'), ('gu','Gujarati'), ('pa','Punjabi'),
  ('ur','Urdu'), ('or','Odia'), ('es','Spanish'), ('fr','French'), ('de','German'),
  ('pt','Portuguese'), ('ar','Arabic'), ('zh','Chinese'), ('ja','Japanese'), ('ko','Korean'),
  ('ru','Russian'), ('it','Italian'), ('id','Indonesian'), ('tr','Turkish')
on conflict (code) do nothing;
