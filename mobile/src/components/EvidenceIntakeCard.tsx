import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';
import type { LocalAttachment } from '../types';

interface Props {
  title: string;
  screenshotHint: string;
  audioHint: string;
  pickPhotoLabel: string;
  takePhotoLabel: string;
  pickAudioLabel: string;
  recordAudioLabel: string;
  stopRecordLabel: string;
  clearLabel: string;
  guardianLabel: string;
  submitLabel: string;
  incomingShareBadge: string;
  imageFile: LocalAttachment | null;
  audioFile: LocalAttachment | null;
  guardianEmail: string;
  submitting: boolean;
  onChangeImage: (file: LocalAttachment | null) => void;
  onChangeAudio: (file: LocalAttachment | null) => void;
  onChangeGuardianEmail: (val: string) => void;
  onError: (msg: string | null) => void;
  onSubmit: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function EvidenceIntakeCard({
  title,
  screenshotHint,
  audioHint,
  pickPhotoLabel,
  takePhotoLabel,
  pickAudioLabel,
  recordAudioLabel,
  stopRecordLabel,
  clearLabel,
  guardianLabel,
  submitLabel,
  incomingShareBadge,
  imageFile,
  audioFile,
  guardianEmail,
  submitting,
  onChangeImage,
  onChangeAudio,
  onChangeGuardianEmail,
  onError,
  onSubmit,
}: Props) {
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(audioRecorder);

  const pickFromGallery = async () => {
    onError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      onError('Photo library permission is required to select a UPI screenshot.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    const fallbackName = asset.uri.split('/').pop() || 'receipt.jpg';
    const mime = asset.mimeType || (fallbackName.endsWith('.png') ? 'image/png' : 'image/jpeg');
    onChangeImage({
      uri: asset.uri,
      name: asset.fileName || fallbackName,
      sizeBytes: asset.fileSize || 1024,
      mimeType: mime,
      source: 'gallery',
    });
  };

  const captureCamera = async () => {
    onError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      onError('Camera permission is required to photograph a receipt.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    const name = asset.fileName || `receipt_${Date.now()}.jpg`;
    onChangeImage({
      uri: asset.uri,
      name,
      sizeBytes: asset.fileSize || 1024,
      mimeType: asset.mimeType || 'image/jpeg',
      source: 'camera',
    });
  };

  const pickAudioDoc = async () => {
    onError(null);
    const res = await DocumentPicker.getDocumentAsync({
      type: ['audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    onChangeAudio({
      uri: asset.uri,
      name: asset.name,
      sizeBytes: asset.size || 2048,
      mimeType: asset.mimeType || 'audio/mpeg',
      source: 'picker',
    });
  };

  const toggleRecording = async () => {
    onError(null);
    if (recorderState.isRecording) {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      const uri = audioRecorder.uri || recorderState.url;
      if (uri) {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onChangeAudio({
          uri,
          name: `call_memo_${Date.now()}.m4a`,
          sizeBytes: Math.max(2048, recorderState.fileSize || 8192),
          mimeType: 'audio/mp4',
          source: 'recording',
        });
      }
      return;
    }

    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      onError('Microphone permission is required to record call playback or a voice memo.');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await audioRecorder.prepareToRecordAsync();
    audioRecorder.record();
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{title}</Text>

      <View style={styles.block}>
        <Text style={styles.hint}>{screenshotHint}</Text>
        <View style={styles.btnRow}>
          <Pressable
            onPress={pickFromGallery}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          >
            <Ionicons name="images-outline" size={15} color={COLORS.textPrimary} />
            <Text style={styles.actionBtnText}>{pickPhotoLabel}</Text>
          </Pressable>
          <Pressable
            onPress={captureCamera}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          >
            <Ionicons name="camera-outline" size={15} color={COLORS.textPrimary} />
            <Text style={styles.actionBtnText}>{takePhotoLabel}</Text>
          </Pressable>
        </View>

        {imageFile && (
          <View style={styles.previewBox}>
            <Image source={{ uri: imageFile.uri }} style={styles.thumb} resizeMode="cover" />
            <View style={styles.previewMeta}>
              <Text style={styles.fileName} numberOfLines={1}>
                {imageFile.name}
              </Text>
              <Text style={styles.fileSize}>
                {formatBytes(imageFile.sizeBytes)}
                {imageFile.source === 'share' ? ` · ${incomingShareBadge}` : ''}
              </Text>
            </View>
            <Pressable onPress={() => onChangeImage(null)} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>{clearLabel}</Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.block}>
        <Text style={styles.hint}>{audioHint}</Text>
        <View style={styles.btnRow}>
          <Pressable
            onPress={pickAudioDoc}
            style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
          >
            <Ionicons name="musical-notes-outline" size={15} color={COLORS.textPrimary} />
            <Text style={styles.actionBtnText}>{pickAudioLabel}</Text>
          </Pressable>
          <Pressable
            onPress={toggleRecording}
            style={({ pressed }) => [
              styles.actionBtn,
              recorderState.isRecording && styles.recordingBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={recorderState.isRecording ? 'stop-circle' : 'mic-outline'}
              size={15}
              color={recorderState.isRecording ? COLORS.redText : COLORS.textPrimary}
            />
            <Text
              style={[
                styles.actionBtnText,
                recorderState.isRecording && { color: COLORS.redText },
              ]}
            >
              {recorderState.isRecording
                ? `${stopRecordLabel} (${Math.floor(recorderState.durationMillis / 1000)}s)`
                : recordAudioLabel}
            </Text>
          </Pressable>
        </View>

        {audioFile && (
          <View style={styles.previewBox}>
            <Ionicons name="document-attach-outline" size={20} color={COLORS.textSecondary} />
            <View style={styles.previewMeta}>
              <Text style={styles.fileName} numberOfLines={1}>
                {audioFile.name}
              </Text>
              <Text style={styles.fileSize}>
                {formatBytes(audioFile.sizeBytes)}
                {audioFile.source === 'share' ? ` · ${incomingShareBadge}` : ''}
              </Text>
            </View>
            <Pressable onPress={() => onChangeAudio(null)} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>{clearLabel}</Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.block}>
        <Text style={styles.hint}>{guardianLabel}</Text>
        <TextInput
          value={guardianEmail}
          onChangeText={onChangeGuardianEmail}
          placeholder="guardian@example.com"
          placeholderTextColor={COLORS.textDim}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
      </View>

      <Pressable
        disabled={submitting || recorderState.isRecording}
        onPress={onSubmit}
        style={({ pressed }) => [
          styles.submitBtn,
          (submitting || recorderState.isRecording) && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons name="cloud-upload-outline" size={16} color={COLORS.textPrimary} />
        <Text style={styles.submitBtnText}>{submitLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  block: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 10,
    gap: 8,
  },
  hint: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  recordingBtn: {
    borderColor: COLORS.redBorder,
    backgroundColor: COLORS.redBg,
  },
  actionBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    padding: 8,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceMuted,
  },
  previewMeta: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    color: COLORS.textPrimary,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  fileSize: {
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  clearBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearBtnText: {
    color: COLORS.redAccent,
    fontSize: 11,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    color: COLORS.textPrimary,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 8,
    paddingVertical: 12,
  },
  submitBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
});
