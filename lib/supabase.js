// lib/supabase.js
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://auopdtkgstnyglijbufq.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF1b3BkdGtnc3RueWdsaWpidWZxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NDI4MjcsImV4cCI6MjA5MDAxODgyN30.Et-33VezdE38dz1EVDDsPc-h1DSm-cIqcg-4K1bNH8k';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
