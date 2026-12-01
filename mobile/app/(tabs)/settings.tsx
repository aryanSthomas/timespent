// app/(tabs)/settings.tsx
// Settings: API URL editor, push notifications toggle, theme toggle, logout

import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  TextInput,
  Alert,
  useColorScheme,
  Platform,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { useAuth } from '../../hooks/useAuth';
import {
  getApiUrl,
  setApiUrl,
  DEFAULT_API_URL,
  registerPushToken,
  updateNotificationSettings,
  fetchNotificationSettings,
  type NotificationSettings,
} from '../../services/api';
import { Colors } from '../../constants/Colors';
import { getFirstName } from '../../utils/format';

// ─── Settings Row ────────────────────────────────────────────────────────────

interface SettingsRowProps {
  icon:    React.ComponentProps<typeof Ionicons>['name'];
  iconBg:  string;
  label:   string;
  sublabel?: string;
  right?:  React.ReactNode;
  onPress?: () => void;
  theme:   typeof Colors.light;
}

function SettingsRow({
  icon, iconBg, label, sublabel, right, onPress, theme,
}: SettingsRowProps) {
  const styles = rowStyles(theme);
  const inner = (
    <View style={styles.row}>
      <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color="#fff" />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.label}>{label}</Text>
        {sublabel ? <Text style={styles.sublabel}>{sublabel}</Text> : null}
      </View>
      <View style={styles.right}>{right}</View>
    </View>
  );

  return onPress ? (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
      {inner}
    </TouchableOpacity>
  ) : (
    inner
  );
}

function rowStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    row: {
      flexDirection:    'row',
      alignItems:       'center',
      paddingVertical:  13,
      paddingHorizontal: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.divider,
    },
    iconWrap: {
      width:        36,
      height:       36,
      borderRadius: 10,
      justifyContent: 'center',
      alignItems:    'center',
      marginRight:   12,
    },
    textWrap: { flex: 1 },
    label: {
      fontSize:   15,
      fontWeight: '500',
      color:      theme.text,
    },
    sublabel: {
      fontSize:  12,
      color:     theme.textMuted,
      marginTop: 2,
    },
    right: {
      marginLeft: 8,
    },
  });
}

// ─── Main screen ─────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  const { user, logout } = useAuth();
  const scheme           = useColorScheme() ?? 'light';
  const theme            = Colors[scheme];
  const styles           = makeStyles(theme);

  // API URL state
  const [apiUrl,       setApiUrlState]    = useState('');
  const [editingUrl,   setEditingUrl]     = useState(false);
  const [urlDraft,     setUrlDraft]       = useState('');
  const [savingUrl,    setSavingUrl]      = useState(false);

  // Notification state
  const [notifEnabled,     setNotifEnabled]     = useState(false);
  const [dailyDigest,      setDailyDigest]      = useState(false);
  const [notifLoading,     setNotifLoading]     = useState(false);
  const [notifSettingsBusy, setNotifSettingsBusy] = useState(false);

  // Load initial data
  useEffect(() => {
    getApiUrl().then(url => {
      setApiUrlState(url);
      setUrlDraft(url);
    });

    fetchNotificationSettings()
      .then((s: NotificationSettings) => {
        setNotifEnabled(s.enabled);
        setDailyDigest(s.daily_digest);
      })
      .catch(() => {}); // Ignore if endpoint unavailable
  }, []);

  // ── API URL ───────────────────────────────────────────────────────────────

  async function saveApiUrl() {
    if (!urlDraft.trim()) return;
    setSavingUrl(true);
    Keyboard.dismiss();
    try {
      await setApiUrl(urlDraft.trim());
      setApiUrlState(urlDraft.trim());
      setEditingUrl(false);
      Alert.alert('Saved', 'API URL updated. Restart the app if connections fail.');
    } catch {
      Alert.alert('Error', 'Failed to save API URL.');
    } finally {
      setSavingUrl(false);
    }
  }

  function resetApiUrl() {
    setUrlDraft(DEFAULT_API_URL);
  }

  // ── Notifications ─────────────────────────────────────────────────────────

  async function requestAndRegisterPush(): Promise<string | null> {
    if (Platform.OS === 'web') return null;
    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;

    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') return null;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return null;

    try {
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      return token;
    } catch {
      return null;
    }
  }

  async function handleNotifToggle(value: boolean) {
    setNotifLoading(true);
    try {
      if (value) {
        const token = await requestAndRegisterPush();
        if (!token) {
          Alert.alert(
            'Permission denied',
            'Enable notifications in your device settings to use this feature.',
          );
          setNotifLoading(false);
          return;
        }
        await registerPushToken(token);
      }
      await updateNotificationSettings({ enabled: value });
      setNotifEnabled(value);
    } catch {
      Alert.alert('Error', 'Could not update notification setting.');
    } finally {
      setNotifLoading(false);
    }
  }

  async function handleDigestToggle(value: boolean) {
    setNotifSettingsBusy(true);
    try {
      await updateNotificationSettings({ daily_digest: value });
      setDailyDigest(value);
    } catch {
      Alert.alert('Error', 'Could not update digest setting.');
    } finally {
      setNotifSettingsBusy(false);
    }
  }

  // ── Logout ────────────────────────────────────────────────────────────────

  function handleLogout() {
    Alert.alert(
      'Sign out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => logout(),
        },
      ],
    );
  }

  const firstName = getFirstName(user?.name ?? user?.email ?? '');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Page title ── */}
        <Text style={styles.pageTitle}>Settings</Text>

        {/* ── Account section ── */}
        <View style={styles.card}>
          <View style={styles.accountRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {firstName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={styles.accountName}>{user?.name ?? firstName}</Text>
              <Text style={styles.accountEmail}>{user?.email ?? '—'}</Text>
            </View>
          </View>
        </View>

        {/* ── API URL ── */}
        <Text style={styles.sectionLabel}>CONNECTION</Text>
        <View style={styles.card}>
          {editingUrl ? (
            <View style={styles.urlEditor}>
              <Text style={styles.urlEditorLabel}>API Base URL</Text>
              <TextInput
                style={[styles.urlInput, { color: theme.text, borderColor: theme.border }]}
                value={urlDraft}
                onChangeText={setUrlDraft}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholderTextColor={theme.textMuted}
                placeholder="https://timespent-api.onrender.com"
                editable={!savingUrl}
              />
              <View style={styles.urlButtons}>
                <TouchableOpacity
                  style={styles.urlResetBtn}
                  onPress={resetApiUrl}
                  disabled={savingUrl}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Reset to default</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.urlCancelBtn, { borderColor: theme.border }]}
                  onPress={() => { setEditingUrl(false); setUrlDraft(apiUrl); }}
                  disabled={savingUrl}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 14 }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.urlSaveBtn, { backgroundColor: theme.primary }]}
                  onPress={saveApiUrl}
                  disabled={savingUrl}
                >
                  {savingUrl
                    ? <ActivityIndicator color="#fff" size="small" />
                    : <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Save</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <SettingsRow
              icon="server-outline"
              iconBg={theme.info}
              label="API URL"
              sublabel={apiUrl || DEFAULT_API_URL}
              theme={theme}
              onPress={() => { setEditingUrl(true); setUrlDraft(apiUrl); }}
              right={
                <Ionicons name="pencil-outline" size={16} color={theme.textMuted} />
              }
            />
          )}
        </View>

        {/* ── Notifications ── */}
        <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
        <View style={styles.card}>
          <SettingsRow
            icon="notifications-outline"
            iconBg={theme.warning}
            label="Push notifications"
            sublabel="Get alerts about your screen time"
            theme={theme}
            right={
              notifLoading
                ? <ActivityIndicator size="small" color={theme.primary} />
                : (
                  <Switch
                    value={notifEnabled}
                    onValueChange={handleNotifToggle}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor="#fff"
                  />
                )
            }
          />
          {notifEnabled && (
            <SettingsRow
              icon="mail-outline"
              iconBg={theme.success}
              label="Daily digest"
              sublabel="Receive a summary each evening"
              theme={theme}
              right={
                notifSettingsBusy
                  ? <ActivityIndicator size="small" color={theme.primary} />
                  : (
                    <Switch
                      value={dailyDigest}
                      onValueChange={handleDigestToggle}
                      trackColor={{ false: theme.border, true: theme.primary }}
                      thumbColor="#fff"
                    />
                  )
              }
            />
          )}
        </View>

        {/* ── Appearance ── */}
        <Text style={styles.sectionLabel}>APPEARANCE</Text>
        <View style={styles.card}>
          <SettingsRow
            icon={scheme === 'dark' ? 'moon' : 'sunny'}
            iconBg={scheme === 'dark' ? '#7C3AED' : '#F59E0B'}
            label={scheme === 'dark' ? 'Dark mode' : 'Light mode'}
            sublabel="Follows your device system setting"
            theme={theme}
            right={
              <View style={[styles.themeBadge, { backgroundColor: theme.primaryLight }]}>
                <Text style={[styles.themeBadgeText, { color: theme.primary }]}>Auto</Text>
              </View>
            }
          />
        </View>

        {/* ── Account actions ── */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <SettingsRow
            icon="log-out-outline"
            iconBg={theme.error}
            label="Sign out"
            theme={theme}
            onPress={handleLogout}
            right={
              <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
            }
          />
        </View>

        {/* ── App info ── */}
        <Text style={styles.versionText}>
          TimeSpent v1.0.0 · Built with ❤️ using Expo
        </Text>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: typeof Colors.light) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.background,
    },
    scroll: { flex: 1 },
    content: {
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    pageTitle: {
      fontSize:   24,
      fontWeight: '800',
      color:      theme.text,
      letterSpacing: -0.5,
      marginBottom: 20,
    },
    sectionLabel: {
      fontSize:     11,
      fontWeight:   '700',
      color:        theme.textMuted,
      letterSpacing: 1,
      marginBottom: 6,
      marginTop:    16,
      marginLeft:   4,
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius:    16,
      borderWidth:     1,
      borderColor:     theme.cardBorder,
      overflow:        'hidden',
    },
    accountRow: {
      flexDirection: 'row',
      alignItems:    'center',
      padding:       16,
      gap:           14,
    },
    avatar: {
      width:           48,
      height:          48,
      borderRadius:    24,
      backgroundColor: theme.primary,
      justifyContent:  'center',
      alignItems:      'center',
    },
    avatarText: {
      fontSize:   20,
      fontWeight: '800',
      color:      '#fff',
    },
    accountName: {
      fontSize:   16,
      fontWeight: '700',
      color:      theme.text,
    },
    accountEmail: {
      fontSize: 13,
      color:    theme.textMuted,
      marginTop: 2,
    },
    urlEditor: {
      padding: 16,
      gap:     10,
    },
    urlEditorLabel: {
      fontSize:   13,
      fontWeight: '600',
      color:      theme.textSecondary,
    },
    urlInput: {
      height:          44,
      borderWidth:     1,
      borderRadius:    10,
      paddingHorizontal: 12,
      fontSize:        14,
      backgroundColor: theme.background,
    },
    urlButtons: {
      flexDirection:  'row',
      justifyContent: 'flex-end',
      alignItems:     'center',
      gap:            8,
      marginTop:      4,
    },
    urlResetBtn: {
      flex: 1,
    },
    urlCancelBtn: {
      paddingVertical:   8,
      paddingHorizontal: 16,
      borderRadius:      10,
      borderWidth:       1,
    },
    urlSaveBtn: {
      paddingVertical:   8,
      paddingHorizontal: 20,
      borderRadius:      10,
      minWidth:          64,
      alignItems:        'center',
    },
    themeBadge: {
      paddingHorizontal: 10,
      paddingVertical:    4,
      borderRadius:      20,
    },
    themeBadgeText: {
      fontSize:   12,
      fontWeight: '700',
    },
    versionText: {
      textAlign:  'center',
      marginTop:  24,
      fontSize:   12,
      color:      theme.textMuted,
    },
  });
}
