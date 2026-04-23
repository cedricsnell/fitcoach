import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { ActivityIndicator, View } from 'react-native';
import { Colors } from '@/constants/colors';

export default function Index() {
  const { session, profile, loading } = useAuthStore();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background }}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  if (!session) return <Redirect href="/(auth)/login" />;
  if (!profile?.onboarding_complete) return <Redirect href="/(auth)/onboarding/step1-basics" />;
  return <Redirect href="/(tabs)" />;
}
