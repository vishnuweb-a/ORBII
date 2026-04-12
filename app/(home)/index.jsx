import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, Platform, ActivityIndicator, Animated, Easing, Alert } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router'; // <-- Added Router
import { supabase } from '../../lib/supabase';

export default function Home() {
  const router = useRouter();
  const [location, setLocation] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [sendingSOS, setSendingSOS] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    ).start();
  }, [pulseAnim]);

  useEffect(() => {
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

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
        checkExistingEmergency(user.id);
      }
    })();
  }, []);

  // Check if an emergency was already active (e.g., app crashed and reopened)
  const checkExistingEmergency = async (userId) => {
    const { data } = await supabase.from('emergencies').select('id').eq('user_id', userId).eq('status', 'active').single();
    if (data) {
      // Teleport them back to the active emergency screen!
      router.replace({ pathname: '/active-emergency', params: { emergencyId: data.id } });
    }
  };

  const triggerSOS = async () => {
    if (!location || !currentUserId) return Alert.alert("Hold on", "Getting your exact location...");

    setSendingSOS(true);
    const { data, error } = await supabase
      .from('emergencies')
      .insert({
        user_id: currentUserId,
        latitude: location.latitude,
        longitude: location.longitude,
        status: 'active'
      })
      .select() 
      .single();

    setSendingSOS(false);

    if (error) {
      Alert.alert("Failed", error.message);
    } else {
      // TELEPORT TO THE NEW SCREEN
      router.push({ pathname: '/active-emergency', params: { emergencyId: data.id } });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Ionicons name="menu" size={28} color="#333" />
        <View style={styles.headerTitles}>
          <Text style={styles.appTitle}>ORBII</Text>
          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>PROTECTION ACTIVE</Text>
          </View>
        </View>
        <Ionicons name="shield-checkmark" size={20} color="#007AFF" style={styles.shieldIconContainer} />
      </View>
   
      <View style={styles.mapContainer}>
          {/** commenting temporary the map feature  for testinng other parts and  features  
        {!location ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.loadingText}>Locating you...</Text>


         </View>
        ) : (
          
          <MapView style={StyleSheet.absoluteFillObject} provider={PROVIDER_GOOGLE} region={location} showsUserLocation={true} showsMyLocationButton={false}>
            <Marker coordinate={location}>
              <View style={styles.mapMarkerBlue}>
                <Ionicons name="person" size={16} color="white" />
              </View>
            </Marker>
          </MapView>
          
        )}
          */}
      </View>
      

      <View style={styles.bottomSheet}>
        <View style={styles.dragHandle} />
        
        <View style={styles.liveSecurityRow}>
          <Text style={styles.liveSecurityStats}><Text style={{fontWeight: 'bold'}}>47 Helpers nearby</Text></Text>
          <View style={styles.encryptedBadge}><Text style={styles.encryptedText}>ENCRYPTED</Text></View>
        </View>

        <View style={styles.sosContainer}>
          <Animated.View style={[styles.sosRingOuter, { transform: [{ scale: pulseAnim }], opacity: pulseAnim.interpolate({ inputRange: [1, 1.15], outputRange: [1, 0.6] }) }]}>
            <View style={styles.sosRingInner}>
              <TouchableOpacity style={styles.sosButtonCore} onPress={triggerSOS} disabled={sendingSOS}>
                <Ionicons name="warning" size={36} color="white" />
                <Text style={styles.sosButtonText}>{sendingSOS ? "..." : "SOS"}</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f0f0' },
  loadingText: { marginTop: 10, color: '#666', fontWeight: '500' },
  safeArea: { flex: 1, backgroundColor: 'white', paddingTop: Platform.OS === 'android' ? 25 : 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, backgroundColor: 'white' },
  headerTitles: { alignItems: 'center' },
  appTitle: { fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34C759', marginRight: 4 },
  statusText: { fontSize: 10, fontWeight: 'bold', color: '#34C759', letterSpacing: 0.5 },
  shieldIconContainer: { backgroundColor: '#E5F1FF', padding: 8, borderRadius: 20, overflow: 'hidden' },
  mapContainer: { flex: 1, position: 'relative' },
  mapMarkerBlue: { backgroundColor: '#007AFF', padding: 6, borderRadius: 20, borderWidth: 2, borderColor: 'white' },
  bottomSheet: { backgroundColor: 'white', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 25, paddingBottom: 20, paddingTop: 10, shadowColor: '#000', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 10 },
  dragHandle: { width: 40, height: 4, backgroundColor: '#E0E0E0', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  liveSecurityRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  liveSecurityStats: { fontSize: 15, color: '#333' },
  encryptedBadge: { backgroundColor: '#F0F8FF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 15 },
  encryptedText: { fontSize: 10, fontWeight: 'bold', color: '#007AFF' },
  sosContainer: { alignItems: 'center', justifyContent: 'center', marginVertical: 10 },
  sosRingOuter: { width: 220, height: 220, borderRadius: 110, backgroundColor: '#ffe6e6', justifyContent: 'center', alignItems: 'center' },
  sosRingInner: { width: 170, height: 170, borderRadius: 85, backgroundColor: '#ffcccc', justifyContent: 'center', alignItems: 'center' },
  sosButtonCore: { width: 130, height: 130, borderRadius: 65, backgroundColor: '#ff3b30', justifyContent: 'center', alignItems: 'center', shadowColor: '#ff3b30', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
  sosButtonText: { color: 'white', fontSize: 24, fontWeight: '900', marginTop: 2, letterSpacing: 1 },
});