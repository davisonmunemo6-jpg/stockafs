import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '@/src/lib/auth';
import { COLORS } from '@/src/lib/colors';
import { toast } from '@/src/components/Toast';

const LOGO_URL =
  'https://images.unsplash.com/photo-1546548970-71785318a17b?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwxfHxjaXRydXMlMjBmcnVpdCUyMGlsbHVzdHJhdGlvbnxlbnwwfHx8fDE3ODE1NTc2Mjl8MA&ixlib=rb-4.1.0&q=85';

export default function LoginScreen() {
  const { session, signIn, signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [loading, setLoading] = useState(false);

  if (session) return <Redirect href="/(tabs)" />;

  const submit = async () => {
    if (!email.trim() || !password.trim()) {
      toast('Email and password required', 'error');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'in') {
        await signIn(email.trim(), password);
      } else {
        await signUp(email.trim(), password);
        toast('Account created. Check your email to confirm if required.', 'success');
      }
    } catch (e: any) {
      toast(e?.message || 'Authentication failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.wrap} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoWrap}>
            <Image source={{ uri: LOGO_URL }} style={styles.logo} />
          </View>
          <Text style={styles.brand}>ALLIES FRUIT SUPPLY</Text>
          <Text style={styles.subtitle}>AFS StockTrack</Text>
          <Text style={styles.tag}>Every bin counts.</Text>

          <View style={styles.card}>
            <View style={styles.field}>
              <Ionicons name="mail-outline" size={18} color={COLORS.textMuted} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor="#94A3B8"
                style={styles.input}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                testID="login-email-input"
              />
            </View>
            <View style={styles.field}>
              <Ionicons name="lock-closed-outline" size={18} color={COLORS.textMuted} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor="#94A3B8"
                style={styles.input}
                secureTextEntry
                autoComplete="password"
                testID="login-password-input"
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.btnDisabled]}
              onPress={submit}
              disabled={loading}
              testID="login-submit-button"
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'in' ? 'SIGN IN' : 'CREATE ACCOUNT'}
                </Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode(mode === 'in' ? 'up' : 'in')}
              style={styles.linkBtn}
              testID="login-toggle-mode"
            >
              <Text style={styles.linkText}>
                {mode === 'in' ? "No account? Create one" : 'Already have one? Sign in'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.disclaimer}>
            Admins manage roles via the Supabase profiles table.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 24, alignItems: 'center' },
  logoWrap: {
    width: 140,
    height: 140,
    borderRadius: 70,
    overflow: 'hidden',
    marginTop: 30,
    borderWidth: 4,
    borderColor: COLORS.primary,
  },
  logo: { width: '100%', height: '100%' },
  brand: {
    marginTop: 18,
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.text,
    letterSpacing: 1.5,
  },
  subtitle: {
    marginTop: 4,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  tag: { marginTop: 4, color: COLORS.textMuted, fontSize: 12, fontStyle: 'italic' },
  card: {
    width: '100%',
    marginTop: 30,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 3,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    paddingLeft: 10,
    fontSize: 15,
    color: COLORS.text,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  btnDisabled: { opacity: 0.7 },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  linkBtn: { marginTop: 12, alignItems: 'center' },
  linkText: { color: COLORS.primary, fontWeight: '600', fontSize: 13 },
  disclaimer: {
    marginTop: 24,
    color: COLORS.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
});
