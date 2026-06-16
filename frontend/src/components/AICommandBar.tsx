/**
 * AI command bar pinned just above the bottom tab nav.
 * - Text input + send
 * - Microphone button to record audio → Whisper → text
 */
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS } from '@/src/lib/colors';
import { parseAiCommand } from '@/src/lib/ai';
import {
  prepareAudioMode,
  requestMicPermission,
  transcribeAudio,
  useVoiceRecorder,
} from '@/src/lib/voice';
import { toast } from './Toast';
import type { AiCommandResult } from '@/src/lib/types';

interface Props {
  onResult: (result: AiCommandResult) => Promise<void> | void;
}

export function AICommandBar({ onResult }: Props) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const sessionId = useRef<string>(`afs-${Date.now()}`);
  const recorder = useVoiceRecorder();

  useEffect(() => {
    prepareAudioMode().catch(() => {});
  }, []);

  const submit = useCallback(
    async (override?: string) => {
      const value = (override ?? text).trim();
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
    },
    [text, loading, onResult]
  );

  const startRecording = useCallback(async () => {
    if (Platform.OS === 'web') {
      // expo-audio recording is limited on web; bail out gracefully.
      toast('Voice input is only available on the device build.', 'info');
      return;
    }
    try {
      const granted = await requestMicPermission();
      if (!granted) {
        setMicDenied(true);
        toast('Microphone permission is required for voice input.', 'error');
        return;
      }
      setMicDenied(false);
      await prepareAudioMode();
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch (e: any) {
      toast(e?.message || 'Could not start recording', 'error');
    }
  }, [recorder]);

  const stopRecording = useCallback(async () => {
    if (!recording) return;
    try {
      await recorder.stop();
    } catch {
      // ignore
    }
    setRecording(false);
    const uri = recorder.uri;
    if (!uri) {
      toast('No audio captured.', 'error');
      return;
    }
    setTranscribing(true);
    try {
      const transcript = await transcribeAudio(uri);
      if (!transcript) {
        toast("Didn't catch that. Try again?", 'info');
        return;
      }
      setText(transcript);
      // Auto-submit the transcribed command for the wow factor
      submit(transcript);
    } catch (e: any) {
      toast(e?.message || 'Transcription failed', 'error');
    } finally {
      setTranscribing(false);
    }
  }, [recorder, recording, submit]);

  const toggleMic = useCallback(() => {
    if (transcribing || loading) return;
    if (micDenied) {
      Linking.openSettings();
      return;
    }
    if (recording) stopRecording();
    else startRecording();
  }, [recording, transcribing, loading, micDenied, startRecording, stopRecording]);

  const placeholder = recording
    ? '● Listening… tap mic to stop'
    : transcribing
      ? 'Transcribing…'
      : 'Try: add 78 bins oranges from c select';

  return (
    <View style={styles.wrap} testID="ai-command-bar">
      <View style={styles.iconWrap}>
        <Ionicons name="sparkles" size={18} color={COLORS.accent} />
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={recording ? '#DC2626' : '#94A3B8'}
        style={styles.input}
        onSubmitEditing={() => submit()}
        returnKeyType="send"
        editable={!loading && !recording && !transcribing}
        autoCorrect={false}
        autoCapitalize="none"
        testID="ai-command-input"
      />
      <TouchableOpacity
        onPress={toggleMic}
        disabled={loading || transcribing}
        style={[
          styles.micBtn,
          recording && styles.micBtnActive,
          (loading || transcribing) && styles.micBtnDisabled,
        ]}
        testID="ai-command-mic"
      >
        {transcribing ? (
          <ActivityIndicator color={COLORS.accent} size="small" />
        ) : (
          <Ionicons
            name={recording ? 'stop' : 'mic'}
            size={18}
            color={recording ? '#FFFFFF' : COLORS.accent}
          />
        )}
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => submit()}
        disabled={loading || !text.trim() || recording}
        style={[styles.sendBtn, (!text.trim() || loading || recording) && styles.sendBtnDisabled]}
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
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3E5F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  micBtnActive: {
    backgroundColor: '#DC2626',
  },
  micBtnDisabled: {
    opacity: 0.5,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#A7C7A9',
  },
});
