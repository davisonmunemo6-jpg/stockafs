/**
 * AI command bar pinned just above the bottom tab nav.
 * On submit: posts text to backend, then executes the returned action.
 */
import React, { useState, useRef, useCallback } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { parseAiCommand } from '@/src/lib/ai';
import { toast } from './Toast';
import type { AiCommandResult } from '@/src/lib/types';

interface Props {
  onResult: (result: AiCommandResult) => Promise<void> | void;
}

export function AICommandBar({ onResult }: Props) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const sessionId = useRef<string>(`afs-${Date.now()}`);

  const submit = useCallback(async () => {
    const value = text.trim();
    if (!value || loading) return;
    setLoading(true);
    try {
      const result = await parseAiCommand(value, sessionId.current);
      setText('');
      await onResult(result);
    } catch (e: any) {
      toast(e?.message || 'AI command failed', 'error');
    } finally {
      setLoading(false);
    }
  }, [text, loading, onResult]);

  return (
    <View style={styles.wrap} testID="ai-command-bar">
      <View style={styles.iconWrap}>
        <Ionicons name="sparkles" size={18} color={COLORS.accent} />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Try: add 78 bins oranges from c select"
        placeholderTextColor="#94A3B8"
        style={styles.input}
        onSubmitEditing={submit}
        returnKeyType="send"
        editable={!loading}
        autoCorrect={false}
        autoCapitalize="none"
        testID="ai-command-input"
      />
      <TouchableOpacity
        onPress={submit}
        disabled={loading || !text.trim()}
        style={[styles.sendBtn, (!text.trim() || loading) && styles.sendBtnDisabled]}
        testID="ai-command-send"
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <Ionicons name="send" size={16} color="#FFFFFF" />
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 6,
    marginHorizontal: 12,
    marginBottom: 6,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 4,
  },
  iconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F3E5F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 6,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  sendBtnDisabled: {
    backgroundColor: '#A7C7A9',
  },
});
