/**
 * Voice input helper — records mic audio with expo-audio, uploads to the
 * FastAPI /api/ai/transcribe endpoint (Whisper-1 via Emergent LLM key),
 * and returns the transcribed text.
 */
import {
  AudioModule,
  RecordingPresets,
  useAudioRecorder,
  setAudioModeAsync,
} from 'expo-audio';
import { Platform } from 'react-native';

const BACKEND = process.env.EXPO_PUBLIC_BACKEND_URL as string;

export async function requestMicPermission(): Promise<boolean> {
  const res = await AudioModule.requestRecordingPermissionsAsync();
  return res.granted ?? !!res.status?.includes('granted');
}

export async function prepareAudioMode(): Promise<void> {
  // Allow recording in silent mode on iOS, default routing.
  await setAudioModeAsync({
    allowsRecording: true,
    playsInSilentMode: true,
  });
}

export type AudioRecorderHook = ReturnType<typeof useAudioRecorder>;

export function useVoiceRecorder(): AudioRecorderHook {
  // .m4a (AAC) on iOS/Android by default — Whisper accepts m4a.
  return useAudioRecorder(RecordingPresets.HIGH_QUALITY);
}

/**
 * Send the recorded file at `uri` to the backend for transcription.
 */
export async function transcribeAudio(uri: string): Promise<string> {
  const filename = uri.split('/').pop() || 'audio.m4a';
  const ext = filename.split('.').pop()?.toLowerCase() || 'm4a';
  const mime =
    ext === 'wav'
      ? 'audio/wav'
      : ext === 'mp3'
        ? 'audio/mpeg'
        : ext === 'webm'
          ? 'audio/webm'
          : 'audio/m4a';

  const form = new FormData();
  // RN FormData accepts {uri, name, type} objects.
  form.append('file', {
    uri: Platform.OS === 'web' ? uri : uri,
    name: filename,
    type: mime,
  } as any);

  const res = await fetch(`${BACKEND}/api/ai/transcribe`, {
    method: 'POST',
    body: form as any,
    // NOTE: don't set Content-Type — let RN add the multipart boundary
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.detail || `Transcribe failed (${res.status})`);
  }
  return (data?.text || '').toString().trim();
}
