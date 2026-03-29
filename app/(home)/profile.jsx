import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, SafeAreaView, ActivityIndicator, Alert, ScrollView, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import { supabase } from '../../lib/supabase';

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [userAuth, setUserAuth] = useState(null);

  // Profile Form State
  const [fullName, setFullName] = useState('');
  const [mobileNo, setMobileNo] = useState('');
  const [altMobileNo, setAltMobileNo] = useState('');
  const [address, setAddress] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);

  useEffect(() => {
    fetchProfile();
  }, []);

  // --- FETCH DATA FUNCTION ---
  async function fetchProfile() {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      setUserAuth(user);

      if (user) {
        const { data, error, status } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();

        if (error && status !== 406) throw error;

        // Load the data into state, including the avatar!
        if (data) {
          setFullName(data.full_name || '');
          setMobileNo(data.mobile_no || '');
          setAltMobileNo(data.alt_mobile_no || '');
          setAddress(data.address || '');
          setAvatarUrl(data.avatar_url || null); 
        }
      }
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  // --- SAVE DATA FUNCTION ---
  async function saveProfile() {
    try {
      setSaving(true);
      if (!userAuth) throw new Error('No user logged in!');

      const updates = {
        id: userAuth.id,
        email: userAuth.email,
        full_name: fullName,
        mobile_no: mobileNo,
        alt_mobile_no: altMobileNo,
        address: address,
        updated_at: new Date(),
      };

      const { error } = await supabase.from('profiles').upsert(updates);
      if (error) throw error;
      
      setIsEditing(false);
    } catch (error) {
      Alert.alert('Error saving profile', error.message);
    } finally {
      setSaving(false);
    }
  }

  // --- IMAGE PICKER FUNCTION ---
  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permissionResult.granted === false) {
      Alert.alert("Permission Refused", "You need to allow access to your photos to change your avatar.");
      return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled) {
      uploadAvatar(result.assets[0]);
    }
  };

  // --- SUPABASE UPLOAD FUNCTION ---
  // --- SUPABASE UPLOAD FUNCTION (UPDATED) ---
  const uploadAvatar = async (imageFile) => {
    try {
      setSaving(true);
      const filePath = `${userAuth.id}/${Date.now()}.jpg`; 

      // 1. Upload the image to the 'avatars' bucket
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, decode(imageFile.base64), { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      // 2. Get the public URL
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);
      
      setAvatarUrl(publicUrl); 
      
      // 3. UPDATED: Safely upsert the entire profile so we don't hit RLS errors
      // if the row doesn't exist yet!
      const updates = {
        id: userAuth.id,
        email: userAuth.email,
        full_name: fullName,
        mobile_no: mobileNo,
        alt_mobile_no: altMobileNo,
        address: address,
        avatar_url: publicUrl,
        updated_at: new Date(),
      };

      const { error: profileError } = await supabase.from('profiles').upsert(updates);
      if (profileError) throw profileError;
      
      Alert.alert("Success", "Profile picture updated!");
    } catch (error) {
      Alert.alert("Upload failed", error.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#007AFF" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          
          {/* COLORFUL TOP BANNER */}
          <View style={styles.headerBanner}>
            <Text style={styles.headerTitle}>User Bio</Text>
          </View>

          {/* PROFILE PICTURE SECTION */}
          <View style={styles.profilePicContainer}>
            <TouchableOpacity 
              style={styles.avatarCircle} 
              onPress={isEditing ? pickImage : null} 
              disabled={!isEditing || saving}
            >
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={{ width: 112, height: 112, borderRadius: 56 }} />
              ) : (
                <Ionicons name="person" size={60} color="#fff" />
              )}
            </TouchableOpacity>

            {isEditing && (
              <TouchableOpacity style={styles.editBadge} onPress={pickImage} disabled={saving}>
                {saving ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Ionicons name="camera" size={16} color="white" />
                )}
              </TouchableOpacity>
            )}
            <Text style={styles.userNameText}>{fullName || 'New User'}</Text>
            <Text style={styles.userEmailText}>{userAuth?.email}</Text>
          </View>

          {/* INFO CARD */}
          <View style={styles.card}>
            
            {/* Name Field */}
            <View style={styles.fieldRow}>
              <View style={[styles.iconBox, { backgroundColor: '#E5F1FF' }]}>
                <Ionicons name="person-outline" size={20} color="#007AFF" />
              </View>
              <View style={styles.fieldContent}>
                <Text style={styles.label}>Full Name</Text>
                {isEditing ? (
                  <TextInput style={styles.input} value={fullName} onChangeText={setFullName} placeholder="Enter your full name" />
                ) : (
                  <Text style={styles.valueText}>{fullName || 'Not provided'}</Text>
                )}
              </View>
            </View>

            {/* Mobile Field */}
            <View style={styles.fieldRow}>
              <View style={[styles.iconBox, { backgroundColor: '#E8F8F5' }]}>
                <Ionicons name="call-outline" size={20} color="#1ABC9C" />
              </View>
              <View style={styles.fieldContent}>
                <Text style={styles.label}>Mobile Number</Text>
                {isEditing ? (
                  <TextInput style={styles.input} value={mobileNo} onChangeText={setMobileNo} placeholder="+91 9876543210" keyboardType="phone-pad" />
                ) : (
                  <Text style={styles.valueText}>{mobileNo || 'Not provided'}</Text>
                )}
              </View>
            </View>

            {/* Alt Mobile Field */}
            <View style={styles.fieldRow}>
              <View style={[styles.iconBox, { backgroundColor: '#FEF9E7' }]}>
                <MaterialCommunityIcons name="phone-plus-outline" size={20} color="#F1C40F" />
              </View>
              <View style={styles.fieldContent}>
                <Text style={styles.label}>Alternate Mobile</Text>
                {isEditing ? (
                  <TextInput style={styles.input} value={altMobileNo} onChangeText={setAltMobileNo} placeholder="Emergency backup number" keyboardType="phone-pad" />
                ) : (
                  <Text style={styles.valueText}>{altMobileNo || 'Not provided'}</Text>
                )}
              </View>
            </View>

            {/* Address Field */}
            <View style={styles.fieldRow}>
              <View style={[styles.iconBox, { backgroundColor: '#FDEDEC' }]}>
                <Ionicons name="location-outline" size={20} color="#E74C3C" />
              </View>
              <View style={styles.fieldContent}>
                <Text style={styles.label}>Home Address</Text>
                {isEditing ? (
                  <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Enter your full address" multiline />
                ) : (
                  <Text style={styles.valueText}>{address || 'Not provided'}</Text>
                )}
              </View>
            </View>
          </View>

          {/* BOTTOM ACTIONS */}
          <View style={styles.actionContainer}>
            {!isEditing ? (
              <TouchableOpacity style={styles.primaryButton} onPress={() => setIsEditing(true)}>
                <Ionicons name="pencil" size={20} color="white" style={{ marginRight: 8 }} />
                <Text style={styles.primaryButtonText}>Complete / Edit your Profile</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.editingButtonsRow}>
                <TouchableOpacity style={styles.cancelButton} onPress={() => setIsEditing(false)}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveButton} onPress={saveProfile} disabled={saving}>
                  <Text style={styles.primaryButtonText}>{saving ? 'Saving...' : 'Save Profile'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
          
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F8' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingBottom: 40 },
  
  headerBanner: {
    backgroundColor: '#007AFF',
    height: 160,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
    alignItems: 'center',
    paddingTop: 30,
  },
  headerTitle: { fontSize: 22, fontWeight: '900', color: 'white', letterSpacing: 1 },

  profilePicContainer: {
    alignItems: 'center',
    marginTop: -60,
    marginBottom: 20,
  },
  avatarCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#A2C4C9',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'white',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 5,
    overflow: 'hidden', // Added this to keep images perfectly circular
  },
  editBadge: {
    position: 'absolute',
    bottom: 50,
    right: '35%',
    backgroundColor: '#34C759',
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'white',
    zIndex: 10, // Ensures it sits on top of the image
  },
  userNameText: { fontSize: 24, fontWeight: 'bold', color: '#333', marginTop: 12 },
  userEmailText: { fontSize: 14, color: '#888', marginTop: 2 },

  card: {
    backgroundColor: 'white',
    marginHorizontal: 20,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  iconBox: {
    width: 45,
    height: 45,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  fieldContent: { flex: 1, borderBottomWidth: 1, borderBottomColor: '#F0F0F0', paddingBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: '#A0A0A0', textTransform: 'uppercase', marginBottom: 4 },
  valueText: { fontSize: 16, color: '#333', fontWeight: '500' },
  input: { fontSize: 16, color: '#333', paddingVertical: 5 },

  actionContainer: { marginHorizontal: 20, marginTop: 30 },
  primaryButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  primaryButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  
  editingButtonsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 15 },
  cancelButton: {
    flex: 1,
    backgroundColor: 'white',
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  cancelButtonText: { color: '#666', fontWeight: 'bold', fontSize: 16 },
  saveButton: {
    flex: 1,
    backgroundColor: '#34C759',
    paddingVertical: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#34C759',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
});