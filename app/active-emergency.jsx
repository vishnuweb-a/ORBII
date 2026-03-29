import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ActivityIndicator, Alert } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../lib/supabase';
import * as Location from 'expo-location';

export default function ActiveEmergency() {
  const router = useRouter();
  const { emergencyId } = useLocalSearchParams(); 
  
  const [location, setLocation] = useState(null);
  const [emergencyData, setEmergencyData] = useState(null);
  const [helperProfile, setHelperProfile] = useState(null);

  // 1. Initial Load & Location Tracking
  useEffect(() => {
    const loadEmergency = async () => {
      const { data } = await supabase.from('emergencies').select('*').eq('id', emergencyId).single();
      if (data) {
        setEmergencyData(data);
        if (data.helper_id) fetchHelperDetails(data.helper_id);
      }
    };
    loadEmergency();

    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        let currentLoc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setLocation({
          latitude: currentLoc.coords.latitude,
          longitude: currentLoc.coords.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }
    })();
  }, [emergencyId]);

  // 2. Real-Time Listener: Wait for a Helper to Accept!
  useEffect(() => {
    if (!emergencyData) return;

    const victimChannel = supabase
      .channel('victim-updates')
      .on('postgres_changes', { 
        event: 'UPDATE', 
        schema: 'public', 
        table: 'emergencies',
        filter: `id=eq.${emergencyData.id}` 
      }, (payload) => {
        const updatedEmergency = payload.new;
        setEmergencyData(updatedEmergency);
        
        // A helper accepted!
        if (updatedEmergency.helper_id) {
          fetchHelperDetails(updatedEmergency.helper_id);
        }
        
        // Helper marked it as resolved
        if (updatedEmergency.status === 'resolved') {
          Alert.alert("Emergency Resolved", "Your rescue has been completed.");
          router.replace('/(home)');
        }
      })
      .subscribe();

    return () => supabase.removeChannel(victimChannel);
  }, [emergencyData]);

  const fetchHelperDetails = async (helperId) => {
    const { data } = await supabase.from('profiles').select('full_name, mobile_no').eq('id', helperId).single();
    if (data) setHelperProfile(data);
  };

  // 3. Cancel Emergency
  const cancelSOS = async () => {
    await supabase.from('emergencies').update({ status: 'cancelled' }).eq('id', emergencyId);
    router.replace('/(home)'); // Teleport back home
  };

  if (!emergencyData || !location) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#ff3b30" />
        <Text style={{marginTop: 10, color: '#666'}}>Securing your connection...</Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      {/* TOP SECTION: MAP */}
      <View style={styles.mapSection}>
        <MapView style={StyleSheet.absoluteFillObject} provider={PROVIDER_GOOGLE} region={location}>
          <Marker coordinate={location}>
            <View style={styles.victimMarker}><Ionicons name="person" size={16} color="white" /></View>
          </Marker>
        </MapView>
      </View>

      {/* BOTTOM SECTION: STATUS DASHBOARD */}
      <View style={styles.dashboardSection}>
        <View style={styles.dragHandle} />
        
        {!helperProfile ? (
          // STATE 1: BROADCASTING (Waiting for Helper)
          <View style={styles.activeEmergencyContainer}>
             <ActivityIndicator size="large" color="#ff3b30" style={{ marginBottom: 15 }} />
             <Text style={styles.waitingTitle}>SOS BROADCASTING...</Text>
             <Text style={styles.waitingSubtitle}>Alerting all nearby helpers. Please stay safe.</Text>
             <TouchableOpacity style={styles.cancelButton} onPress={cancelSOS}>
               <Text style={styles.cancelButtonText}>Cancel Emergency</Text>
             </TouchableOpacity>
          </View>
        ) : (
          // STATE 2: HELPER EN ROUTE!
          <View style={styles.helperIncomingContainer}>
            <View style={styles.helperHeader}>
              <Ionicons name="checkmark-circle" size={30} color="#34C759" />
              <Text style={styles.helperTitle}>HELP IS ON THE WAY</Text>
            </View>
            <View style={styles.helperCard}>
              <Text style={styles.helperLabel}>RESPONDER DETAILS:</Text>
              <Text style={styles.helperName}>{helperProfile.full_name || "Community Helper"}</Text>
              <Text style={styles.helperPhone}>{helperProfile.mobile_no || "Phone not provided"}</Text>
            </View>
            <TouchableOpacity style={styles.cancelButton} onPress={cancelSOS}>
               <Text style={styles.cancelButtonText}>Cancel Emergency</Text>
             </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  loadingScreen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  mapSection: { flex: 0.55 }, // Takes up 55% of screen
  victimMarker: { backgroundColor: '#ff3b30', padding: 8, borderRadius: 20, borderWidth: 3, borderColor: 'white' },
  dashboardSection: { flex: 0.45, backgroundColor: 'white', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, shadowColor: '#000', shadowOffset: { width: 0, height: -5 }, shadowOpacity: 0.1, elevation: 15, marginTop: -20 },
  dragHandle: { width: 40, height: 5, backgroundColor: '#ccc', borderRadius: 3, alignSelf: 'center', marginBottom: 15 },
  
  // Broadcasting State
  activeEmergencyContainer: { alignItems: 'center', paddingVertical: 10 },
  waitingTitle: { fontSize: 20, fontWeight: '900', color: '#ff3b30', marginBottom: 5 },
  waitingSubtitle: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 20 },
  
  // Helper En Route State
  helperIncomingContainer: { paddingVertical: 5 },
  helperHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 15 },
  helperTitle: { fontSize: 20, fontWeight: '900', color: '#34C759', letterSpacing: 1 },
  helperCard: { backgroundColor: '#f8f9fa', padding: 20, borderRadius: 15, borderWidth: 1, borderColor: '#e0e0e0', marginBottom: 20 },
  helperLabel: { fontSize: 12, fontWeight: 'bold', color: '#888', marginBottom: 5 },
  helperName: { fontSize: 24, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  helperPhone: { fontSize: 18, color: '#007AFF', fontWeight: 'bold' },
  
  cancelButton: { padding: 15, borderRadius: 12, borderWidth: 2, borderColor: '#e0e0e0', width: '100%', alignItems: 'center' },
  cancelButtonText: { fontWeight: 'bold', color: '#666', fontSize: 16 },
});