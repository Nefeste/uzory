// из nardy: src/state/phone.ts @ 2e8dc53 — сверяем только кэш покупок, включая чтение для каталога.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAndroidId } from 'expo-application';
import { Platform } from 'react-native';
import { protectPurchases } from './restore';

// Одна проверка для всех читателей и записей за запуск. В браузере нет копии Android.
export const phoneStorage = protectPurchases(AsyncStorage, Platform.OS === 'android' ? () => getAndroidId() : null);
