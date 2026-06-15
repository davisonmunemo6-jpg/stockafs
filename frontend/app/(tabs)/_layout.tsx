/**
 * Tab layout with custom AI command bar pinned above the tab bar.
 * Auth gate: redirect to /login if no session.
 */
import React, { useCallback } from 'react';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/src/lib/auth';
import { COLORS } from '@/src/lib/colors';
import { AICommandBar } from '@/src/components/AICommandBar';
import { executeAiAction } from '@/src/lib/aiExecutor';
import type { AiCommandResult } from '@/src/lib/types';

export default function TabsLayout() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleResult = useCallback(
    async (r: AiCommandResult) => {
      await executeAiAction(r, {
        userId: session?.user.id ?? null,
        navigate: (path, params) => router.push({ pathname: path as any, params } as any),
      });
    },
    [router, session]
  );

  if (loading) return null;
  if (!session) return <Redirect href="/login" />;

  // Tab bar fixed height; AI bar height ~52 + 6 + 6
  const aiBarHeight = 64;
  const tabBarHeight = 64 + insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.textMuted,
          tabBarStyle: [styles.tabBar, { height: tabBarHeight, paddingBottom: insets.bottom + 6 }],
          tabBarLabelStyle: styles.tabLabel,
          sceneStyle: { paddingBottom: aiBarHeight, backgroundColor: '#FFFFFF' },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} />,
            tabBarTestID: 'tab-home',
          }}
        />
        <Tabs.Screen
          name="balance"
          options={{
            title: 'Balance',
            tabBarIcon: ({ color, size }) => <Ionicons name="grid" size={size} color={color} />,
            tabBarTestID: 'tab-balance',
          }}
        />
        <Tabs.Screen
          name="add"
          options={{
            title: 'Add',
            tabBarIcon: ({ color, size }) => <Ionicons name="add-circle" size={size + 6} color={color} />,
            tabBarTestID: 'tab-add',
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'History',
            tabBarIcon: ({ color, size }) => <Ionicons name="time" size={size} color={color} />,
            tabBarTestID: 'tab-history',
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color, size }) => <Ionicons name="settings" size={size} color={color} />,
            tabBarTestID: 'tab-settings',
          }}
        />
      </Tabs>

      {/* AI command bar pinned above tab bar */}
      <View style={[styles.aiBarWrap, { bottom: tabBarHeight }]} pointerEvents="box-none">
        <AICommandBar onResult={handleResult} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFFEE',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 6,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  aiBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
