import * as SecureStore from 'expo-secure-store';

export const UPLOAD_KEY = 'uploadKey';
export const siteUrl = () => process.env.EXPO_PUBLIC_CONVEX_SITE_URL!;

export const getUploadKey = () => SecureStore.getItemAsync(UPLOAD_KEY);
export const setUploadKey = (k: string) => SecureStore.setItemAsync(UPLOAD_KEY, k);
