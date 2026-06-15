/**
 * Tiny global toast manager. No external deps.
 * Mounted once near the app root via <ToastHost />.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View, Platform } from 'react-native';

type Variant = 'success' | 'error' | 'info';
interface ToastMsg {
  id: number;
  text: string;
  variant: Variant;
}

let counter = 0;
let listeners: ((msg: ToastMsg) => void)[] = [];

export function toast(text: string, variant: Variant = 'info') {
  const msg: ToastMsg = { id: ++counter, text, variant };
  for (const l of listeners) l(msg);
}

export function ToastHost() {
  const [queue, setQueue] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const cb = (msg: ToastMsg) => setQueue((q) => [...q, msg]);
    listeners.push(cb);
    return () => {
      listeners = listeners.filter((l) => l !== cb);
    };
  }, []);

  const dismiss = (id: number) => setQueue((q) => q.filter((m) => m.id !== id));

  return (
    <View pointerEvents="box-none" style={styles.host} testID="toast-host">
      {queue.map((m) => (
        <ToastView key={m.id} msg={m} onDone={() => dismiss(m.id)} />
      ))}
    </View>
  );
}

function ToastView({ msg, onDone }: { msg: ToastMsg; onDone: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(-20)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(translate, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(translate, { toValue: -20, duration: 200, useNativeDriver: true }),
      ]).start(() => onDone());
    }, 2800);
    return () => clearTimeout(t);
  }, [opacity, translate, onDone]);

  const bg =
    msg.variant === 'success' ? '#15803D' : msg.variant === 'error' ? '#B91C1C' : '#1F3864';
  return (
    <Animated.View style={[styles.toast, { backgroundColor: bg, opacity, transform: [{ translateY: translate }] }]}>
      <Text style={styles.toastText} numberOfLines={3}>
        {msg.text}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 60 : 30,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  toast: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 5,
  },
  toastText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
