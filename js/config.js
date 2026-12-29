const SUPABASE_URL = 'https://yjydiogejhdylrwlmcqi.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlqeWRpb2dlamhkeWxyd2xtY3FpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1NTIzMjYsImV4cCI6MjExNDEyODMyNn0.eF-QWKdbvxnJjP3mK-WuhVJlgRejVrg9fysFZ7K-QlA';

const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;