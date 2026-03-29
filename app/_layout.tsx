import { useEffect, useState } from 'react';
// 1. Import useRootNavigationState
import { Slot, useRouter, useSegments, useRootNavigationState } from 'expo-router'; 
import { supabase } from '../lib/supabase';

export default function RootLayout() {
  const [session, setSession] = useState(null);
  const [initialized, setInitialized] = useState(false);
  const segments = useSegments();
  const router = useRouter();
  
  // 2. Initialize the navigation state watcher
  const navigationState = useRootNavigationState(); 

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      setSession(initialSession);
      setInitialized(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!initialized) return;
    
    // 3. CRITICAL CHECK: Do not route if the navigation tree isn't ready
    if (!navigationState?.key) return; 

    const inAuthGroup = segments[0] === '(auth)';

    if (session && inAuthGroup) {
      router.replace('/(home)');
    } else if (!session && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    }
    // 4. Added navigationState?.key to the dependency array
  }, [session, initialized, segments, navigationState?.key]); 

  return <Slot />; 
}