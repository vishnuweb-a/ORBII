import React, { useEffect, useState } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Alert, Platform } from 'react-native';
import { supabase } from '../../lib/supabase';
import Constants from 'expo-constants';

// --- PUSH NOTIFICATION IMPORTS ---
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

// Tells the app to show alerts even if the app is currently open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function HomeLayout() {
  const router = useRouter();
  const [currentUserId, setCurrentUserId] = useState(null);
  const [incomingSOS, setIncomingSOS] = useState(null);
  const [victimProfile, setVictimProfile] = useState(null);

  useEffect(() => {
    // 1. Get the current user
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setCurrentUserId(user.id);
        
        // 2. Ask for Notification Permission and save the token!
        registerForPushNotificationsAsync().then(token => {
          if (token) savePushTokenToDatabase(user.id, token);
        });
      }
    });

    // 3. Listen for live emergencies while the app is open
    const sosChannel = supabase
      .channel('public:emergencies')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'emergencies' }, async (payload) => {
        const newEmergency = payload.new;
        if (newEmergency && newEmergency.user_id !== currentUserId) {
          setIncomingSOS(newEmergency);
          const { data } = await supabase.from('profiles').select('full_name').eq('id', newEmergency.user_id).single();
          if (data) setVictimProfile(data);
        }
      })
      .subscribe();

    return () => supabase.removeChannel(sosChannel);
  }, [currentUserId]);

  // --- GENERATE EXPO PUSH TOKEN ---
  async function registerForPushNotificationsAsync() {
    
    // --- THE NEW EXPO GO SAFETY CHECK ---
    if (Constants.appOwnership === 'expo') {
      console.log('Push notifications blocked in Expo Go. Build the APK to test!');
      return null;
    }

    let token;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    if (Device.isDevice) {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        Alert.alert('Permission Denied', 'Failed to get push token for push notification!');
        return;
      }
      
      // 🚨 YOUR HARDCODED PROJECT ID
      const projectId = "e2f107b2-fbd6-4fd4-bba8-3eda25b0e155";
      
      try {
        token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        // 🚨 ON-SCREEN SUCCESS ALERT
        Alert.alert("TOKEN SUCCESS!", "Grabbed token successfully!");
      } catch (e) {
        // 🚨 ON-SCREEN ERROR ALERT
        Alert.alert("TOKEN ERROR", String(e));
      }
    } else {
      Alert.alert('Device Error', 'Must use physical device for Push Notifications');
    }

    return token;
  }

  // --- SAVE TOKEN TO SUPABASE ---
  const savePushTokenToDatabase = async (userId, token) => {
    if (!token) return; // Prevent saving if token is null
    const { error } = await supabase
      .from('profiles')
      .update({ push_token: token })
      .eq('id', userId);
    
    if (error) Alert.alert("Database Error", "Error saving push token: " + error.message);
  };

  // --- SMART ACCEPT LOGIC ---
  const handleAcceptRescue = async () => {
    if (!incomingSOS) return; 
    
    const { data: currentEmergency } = await supabase
      .from('emergencies')
      .select('helper_id')
      .eq('id', incomingSOS.id)
      .single();

    if (currentEmergency && currentEmergency.helper_id && currentEmergency.helper_id !== currentUserId) {
      Alert.alert(
        "Another Helper is Responding!", 
        "Someone else has already accepted this rescue. Proceed as backup?", 
        [
          { text: "No, cancel", style: "cancel", onPress: () => setIncomingSOS(null) },
          { text: "Yes, go anyway", onPress: () => initiateRescue() }
        ]
      );
    } else {
      await supabase.from('emergencies').update({ helper_id: currentUserId }).eq('id', incomingSOS.id);
      initiateRescue();
    }
  };

  const initiateRescue = () => {
    if (!incomingSOS) return;
    const emId = incomingSOS.id;
    setIncomingSOS(null); 
    router.push({ pathname: '/active-rescue', params: { emergencyId: emId } }); 
  };

  return (
    <>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: '#007AFF', tabBarStyle: { height: 60 } }}>
        <Tabs.Screen name="index" options={{ title: 'HOME', tabBarIcon: ({ color }) => <Ionicons name="home" size={24} color={color} /> }} />
        <Tabs.Screen name="explore" options={{ title: 'EXPLORE', tabBarIcon: ({ color }) => <Ionicons name="map" size={24} color={color} /> }} />
        <Tabs.Screen name="helper" options={{ title: 'HELPERS', tabBarIcon: ({ color }) => <Ionicons name="people-outline" size={28} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'PROFILE', tabBarIcon: ({ color }) => <Ionicons name="settings-outline" size={24} color={color} /> }} />
      </Tabs>

      <Modal visible={!!incomingSOS} transparent={true} animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.alertCard}>
            <View style={styles.alertHeader}>
              <Ionicons name="warning" size={40} color="white" />
              <Text style={styles.alertTitle}>EMERGENCY ALERT</Text>
            </View>
            <View style={styles.alertBody}>
              <Text style={styles.alertSubtitle}>Someone nearby needs immediate help!</Text>
              <View style={styles.victimInfoBox}>
                <Text style={styles.victimName}>{victimProfile?.full_name || 'Unknown User'}</Text>
              </View>
              <View style={styles.buttonRow}>
                <TouchableOpacity style={styles.declineButton} onPress={() => setIncomingSOS(null)}>
                  <Text style={styles.declineText}>Too Far</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.acceptButton} onPress={handleAcceptRescue}>
                  <Text style={styles.acceptText}>ACCEPT RESCUE</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 20 },
  alertCard: { backgroundColor: 'white', borderRadius: 20, overflow: 'hidden' },
  alertHeader: { backgroundColor: '#ff3b30', padding: 20, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  alertTitle: { color: 'white', fontSize: 24, fontWeight: '900' },
  alertBody: { padding: 25, alignItems: 'center' },
  alertSubtitle: { fontSize: 16, color: '#666', marginBottom: 20, fontWeight: '600' },
  victimInfoBox: { backgroundColor: '#ffe6e6', width: '100%', padding: 20, borderRadius: 12, alignItems: 'center', marginBottom: 25 },
  victimName: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  buttonRow: { flexDirection: 'row', width: '100%', gap: 15 },
  declineButton: { flex: 1, paddingVertical: 15, borderRadius: 10, backgroundColor: '#f0f0f0', alignItems: 'center' },
  declineText: { color: '#666', fontWeight: 'bold', fontSize: 16 },
  acceptButton: { flex: 2, paddingVertical: 15, borderRadius: 10, backgroundColor: '#34C759', alignItems: 'center' },
  acceptText: { color: 'white', fontWeight: '900', fontSize: 18 },
});