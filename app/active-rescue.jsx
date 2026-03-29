import React, { useEffect, useState, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, Alert } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { supabase } from '../lib/supabase';

// --- HAVERSINE MATH FORMULA ---
const calculateDistanceAndETA = (lat1, lon1, lat2, lon2) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371; 
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = R * c;
  const timeMinutes = Math.round((distanceKm / 40) * 60);
  return { distance: distanceKm.toFixed(1), eta: timeMinutes < 1 ? "< 1" : timeMinutes };
};

export default function ActiveRescue() {
  const router = useRouter();
  // We grab the specific emergency ID that was passed when routing here
  const { emergencyId } = useLocalSearchParams(); 
  
  const [myLocation, setMyLocation] = useState(null);
  const [emergencyData, setEmergencyData] = useState(null);
  const [victimProfile, setVictimProfile] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const mapRef = useRef(null);

  useEffect(() => {
    // 1. Fetch the emergency details
    const loadEmergency = async () => {
      const { data: emData } = await supabase.from('emergencies').select('*').eq('id', emergencyId).single();
      if (emData) {
        setEmergencyData(emData);
        // Fetch victim details
        const { data: profile } = await supabase.from('profiles').select('full_name, mobile_no').eq('id', emData.user_id).single();
        if (profile) setVictimProfile(profile);
      }
    };
    loadEmergency();

    // 2. Start tracking my live location
    let locationSubscription;
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        locationSubscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 5000 }, 
          (loc) => setMyLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude })
        );
      }
    })();

    return () => {
      if (locationSubscription) locationSubscription.remove();
    };
  }, [emergencyId]);

  // 3. Update ETA and Map Framing when location changes
  useEffect(() => {
    if (myLocation && emergencyData) {
      setRouteInfo(calculateDistanceAndETA(myLocation.latitude, myLocation.longitude, emergencyData.latitude, emergencyData.longitude));
      
      if (mapRef.current) {
        mapRef.current.fitToCoordinates(
          [myLocation, { latitude: emergencyData.latitude, longitude: emergencyData.longitude }],
          { edgePadding: { top: 80, right: 80, bottom: 80, left: 80 }, animated: true }
        );
      }
    }
  }, [myLocation, emergencyData]);

  const endRescue = async () => {
    await supabase.from('emergencies').update({ status: 'resolved' }).eq('id', emergencyId);
    Alert.alert("Rescue Complete", "Thank you for keeping the community safe.");
    router.replace('/(home)'); // Teleport back to the home tabs
  };

  if (!myLocation || !emergencyData) {
    return <SafeAreaView style={styles.loadingScreen}><Text>Loading Rescue Coordinates...</Text></SafeAreaView>;
  }

  return (
    <View style={styles.container}>
      {/* TOP 60% - MAP */}
      <View style={styles.mapSection}>
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_GOOGLE}
        >
          <Marker coordinate={myLocation}>
            <View style={styles.helperMarker}><Ionicons name="car" size={20} color="white" /></View>
          </Marker>
          <Marker coordinate={{ latitude: emergencyData.latitude, longitude: emergencyData.longitude }}>
            <View style={styles.victimMarker}><Ionicons name="warning" size={20} color="white" /></View>
          </Marker>
          <Polyline 
            coordinates={[myLocation, { latitude: emergencyData.latitude, longitude: emergencyData.longitude }]}
            strokeColor="#007AFF" strokeWidth={4} lineDashPattern={[10, 10]}
          />
        </MapView>
      </View>

      {/* BOTTOM 40% - DASHBOARD */}
      <View style={styles.dashboardSection}>
        <View style={styles.dragHandle} />
        <Text style={styles.rescueHeader}>ACTIVE RESCUE</Text>
        
        <View style={styles.victimCard}>
          <View>
            <Text style={styles.victimName}>{victimProfile?.full_name || 'Unknown User'}</Text>
            <Text style={styles.victimPhone}>{victimProfile?.mobile_no || 'No phone provided'}</Text>
          </View>
          <View style={styles.etaBox}>
            <Text style={styles.etaNumber}>{routeInfo?.eta || '--'}</Text>
            <Text style={styles.etaLabel}>MINS</Text>
          </View>
        </View>

        <View style={styles.actionButtons}>
          <TouchableOpacity style={styles.callButton}>
            <Ionicons name="call" size={24} color="white" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.completeButton} onPress={endRescue}>
            <Text style={styles.completeText}>END RESCUE</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  loadingScreen: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  mapSection: { flex: 0.6 },
  helperMarker: { backgroundColor: '#007AFF', padding: 8, borderRadius: 20, borderWidth: 3, borderColor: 'white' },
  victimMarker: { backgroundColor: '#ff3b30', padding: 8, borderRadius: 20, borderWidth: 3, borderColor: 'white' },
  dashboardSection: { flex: 0.4, backgroundColor: 'white', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, shadowColor: '#000', shadowOffset: { width: 0, height: -5 }, shadowOpacity: 0.1, elevation: 15, marginTop: -20 },
  dragHandle: { width: 40, height: 5, backgroundColor: '#ccc', borderRadius: 3, alignSelf: 'center', marginBottom: 15 },
  rescueHeader: { fontSize: 14, fontWeight: 'bold', color: '#ff3b30', letterSpacing: 2, marginBottom: 15 },
  victimCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8f9fa', padding: 15, borderRadius: 15, marginBottom: 20 },
  victimName: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 5 },
  victimPhone: { fontSize: 16, color: '#666', marginTop: 5 },
  etaBox: { alignItems: 'center', backgroundColor: '#E5F1FF', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 12 },
  etaNumber: { fontSize: 24, fontWeight: '900', color: '#007AFF' },
  etaLabel: { fontSize: 10, fontWeight: 'bold', color: '#007AFF' },
  actionButtons: { flexDirection: 'row', gap: 15 },
  callButton: { backgroundColor: '#34C759', padding: 15, borderRadius: 12, justifyContent: 'center', alignItems: 'center', width: 60 },
  completeButton: { flex: 1, backgroundColor: '#1c1c1e', padding: 15, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  completeText: { color: 'white', fontWeight: 'bold', fontSize: 16, letterSpacing: 1 },
});