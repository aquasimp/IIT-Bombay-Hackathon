import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, MONO_FONT } from '../theme';

interface Props {
  title: string;
  audioUrl?: string | null;
  voice?: string;
  engine?: string;
  script?: string;
  isLow: boolean;
  lowNotice: string;
  playLabel: string;
  pauseLabel: string;
  replayLabel: string;
}

export function PollyPlayerCard({
  title,
  audioUrl,
  voice,
  engine,
  script,
  isLow,
  lowNotice,
  playLabel,
  pauseLabel,
  replayLabel,
}: Props) {
  const player = useAudioPlayer(audioUrl || null, { downloadFirst: true });
  const status = useAudioPlayerStatus(player);

  const handleTogglePlay = async () => {
    if (!audioUrl) return;
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
    }).catch(() => {});

    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.1)) {
      await player.seekTo(0);
    }
    player.play();
  };

  const handleReplay = async () => {
    if (!audioUrl) return;
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
    }).catch(() => {});
    await player.seekTo(0);
    player.play();
  };

  const pct =
    status.duration > 0 ? Math.min(100, Math.round((status.currentTime / status.duration) * 100)) : 0;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="volume-high-outline" size={16} color={COLORS.textSecondary} />
          <Text style={styles.title}>{title}</Text>
        </View>
        <Text style={styles.voiceMeta}>
          {voice || 'Kajal'} ({engine || 'neural'})
        </Text>
      </View>

      {isLow && <Text style={styles.lowNotice}>{lowNotice}</Text>}

      {audioUrl ? (
        <View style={styles.playerRow}>
          <Pressable
            onPress={handleTogglePlay}
            style={({ pressed }) => [styles.playBtn, pressed && styles.pressed]}
          >
            <Ionicons
              name={status.playing ? 'pause' : 'play'}
              size={15}
              color={COLORS.whiteBtnText}
            />
            <Text style={styles.playBtnText}>
              {status.playing ? pauseLabel : playLabel}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleReplay}
            style={({ pressed }) => [styles.replayBtn, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={14} color={COLORS.textPrimary} />
            <Text style={styles.replayText}>{replayLabel}</Text>
          </Pressable>

          <Text style={styles.timeMeta}>
            {Math.floor(status.currentTime || 0)}s / {Math.floor(status.duration || 0)}s
          </Text>
        </View>
      ) : null}

      {audioUrl ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%` }]} />
        </View>
      ) : null}

      {script ? <Text style={styles.scriptText}>{script}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  voiceMeta: {
    color: COLORS.textDim,
    fontFamily: MONO_FONT,
    fontSize: 10,
  },
  lowNotice: {
    color: COLORS.greenText,
    fontSize: 11,
    lineHeight: 16,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.whiteBtnBg,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  playBtnText: {
    color: COLORS.whiteBtnText,
    fontSize: 12,
    fontWeight: '700',
  },
  replayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  replayText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  timeMeta: {
    marginLeft: 'auto',
    color: COLORS.textMuted,
    fontFamily: MONO_FONT,
    fontSize: 11,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.textPrimary,
  },
  scriptText: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.75,
  },
});
