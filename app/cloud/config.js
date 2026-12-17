// PrintSmart Arena cloud configuration (public anon client constants + env overrides).
'use strict';

const SUPABASE_URL = process.env.PSA_SUPABASE_URL || 'https://mehvmxjpwxhechmcqixu.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.PSA_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1laHZteGpwd3hoZWNobWNxaXh1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNjQxNDMsImV4cCI6MjExMjg0MDE0M30.QuX-xKqGcwNWq7Ran_B09c8bFsvEA1ERwFA36HYEck0';
const SITE_URL = (process.env.PSA_SITE_URL || 'https://print.arenaai.in').replace(/\/+$/, '');

module.exports = {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SITE_URL,
};
