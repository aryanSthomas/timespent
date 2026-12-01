// app/(tabs)/_layout.tsx
// Bottom tab navigator using Expo Router

import React from 'react';
import { Tabs } from 'expo-router';
import { useColorScheme, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

interface TabConfig {
  name:        string;
  title:       string;
  icon:        IoniconsName;
  iconFocused: IoniconsName;
}

const TABS: TabConfig[] = [
  {
    name:        'dashboard',
    title:       'Dashboard',
    icon:        'home-outline',
    iconFocused: 'home',
  },
  {
    name:        'history',
    title:       'Calendar',
    icon:        'calendar-outline',
    iconFocused: 'calendar',
  },
  {
    name:        'settings',
    title:       'Settings',
    icon:        'settings-outline',
    iconFocused: 'settings',
  },
];

export default function TabsLayout() {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.tabBar,
          borderTopColor:  theme.border,
          borderTopWidth:  StyleSheet.hairlineWidth,
          height:          60,
          paddingBottom:   8,
          paddingTop:      6,
        },
        tabBarActiveTintColor:   theme.tabBarActive,
        tabBarInactiveTintColor: theme.tabBarInactive,
        tabBarLabelStyle: {
          fontSize:   11,
          fontWeight: '600',
          marginTop:  2,
        },
      }}
    >
      {TABS.map(tab => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ focused, size }) => (
              <Ionicons
                name={focused ? tab.iconFocused : tab.icon}
                size={size ?? 22}
                color={focused ? theme.tabBarActive : theme.tabBarInactive}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
