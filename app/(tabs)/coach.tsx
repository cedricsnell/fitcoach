import { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/authStore';
import { useNutritionStore } from '@/store/nutritionStore';
import { useCoachStore } from '@/store/coachStore';
import { sendCoachMessage, loadConversationHistory, saveCoachMessage, buildQuickPrompt } from '@/lib/coach';
import { Colors } from '@/constants/colors';
import type { CoachMessage } from '@/types';

const QUICK_PROMPTS = [
  { label: '🍽️ Restaurant tonight', key: 'restaurant' },
  { label: '✈️ Traveling tomorrow', key: 'travel' },
  { label: '🤒 Feeling sick', key: 'sick' },
  { label: '💪 Post workout', key: 'workout' },
  { label: '🍺 Drank last night', key: 'hangover' },
  { label: '🏖️ Vacation mode', key: 'vacation' },
];

export default function CoachScreen() {
  const { prompt: initialPrompt } = useLocalSearchParams<{ prompt?: string }>();
  const { session, profile } = useAuthStore();
  const { todayPlan, actuals } = useNutritionStore();
  const { messages, isTyping, setMessages, addMessage, setTyping } = useCoachStore();

  const [input, setInput] = useState('');
  const flatListRef = useRef<FlatList>(null);
  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    loadConversationHistory(userId).then(setMessages);
  }, [userId]);

  useEffect(() => {
    if (initialPrompt && messages.length === 0) {
      const text = buildQuickPrompt(initialPrompt);
      if (text) handleSend(text);
    }
  }, [initialPrompt, messages.length]);

  const handleSend = useCallback(async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || !userId || !profile) return;
    setInput('');

    const userMsg: CoachMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };

    addMessage(userMsg);
    await saveCoachMessage(userId, { role: 'user', content, created_at: userMsg.created_at });
    setTyping(true);

    try {
      const planWithActuals = todayPlan ? { ...todayPlan, actuals } : null;

      const response = await sendCoachMessage(userId, content, {
        profile,
        todayPlan: planWithActuals as any,
        recentMessages: messages.slice(-10),
      });

      const savedResponse = await saveCoachMessage(userId, response);
      addMessage(savedResponse);
    } catch (err) {
      addMessage({
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: "I'm having trouble connecting right now. Please try again in a moment.",
        created_at: new Date().toISOString(),
      });
    } finally {
      setTyping(false);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [input, userId, profile, todayPlan, actuals, messages]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.coachAvatar}>
          <Text style={styles.coachEmoji}>🤖</Text>
        </View>
        <View>
          <Text style={styles.title}>FitCoach AI</Text>
          <Text style={styles.subtitle}>Your personal nutrition coach, 24/7</Text>
        </View>
      </View>

      {messages.length === 0 && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>Hey {profile?.name?.split(' ')[0] ?? 'there'}! 👋</Text>
          <Text style={styles.emptyBody}>
            I'm watching your macros in real-time. Ask me anything — planning a big dinner, going on vacation, feeling off today. I'll adjust your plan and tell you exactly what to eat.
          </Text>
          <View style={styles.quickPrompts}>
            {QUICK_PROMPTS.map((p) => (
              <TouchableOpacity key={p.key} style={styles.quickPrompt} onPress={() => handleSend(buildQuickPrompt(p.key))}>
                <Text style={styles.quickPromptText}>{p.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item: msg }) => (
          <View style={[styles.bubble, msg.role === 'user' ? styles.userBubble : styles.assistantBubble]}>
            <Text style={[styles.bubbleText, msg.role === 'user' ? styles.userText : styles.assistantText]}>
              {msg.content.replace(/<adjustment>.*?<\/adjustment>/s, '').trim()}
            </Text>
            {msg.plan_adjustment && (
              <View style={styles.adjustmentBadge}>
                <Ionicons name="flash" size={12} color={Colors.primary} />
                <Text style={styles.adjustmentText}>{(msg.plan_adjustment as any).summary}</Text>
              </View>
            )}
          </View>
        )}
        ListFooterComponent={
          isTyping ? (
            <View style={[styles.bubble, styles.assistantBubble]}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : null
        }
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Ask your coach anything..."
            placeholderTextColor={Colors.textTertiary}
            multiline
            maxLength={500}
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
          />
          <TouchableOpacity style={[styles.sendButton, !input.trim() && styles.sendDisabled]} onPress={() => handleSend()} disabled={!input.trim() || isTyping}>
            <Ionicons name="send" size={18} color={input.trim() ? '#000' : Colors.textTertiary} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  coachAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primaryDim, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.primary },
  coachEmoji: { fontSize: 20 },
  title: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary },
  subtitle: { fontSize: 12, color: Colors.textTertiary },
  emptyState: { padding: 24, gap: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  emptyBody: { fontSize: 14, color: Colors.textSecondary, lineHeight: 21 },
  quickPrompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quickPrompt: { backgroundColor: Colors.surface, borderRadius: 100, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border },
  quickPromptText: { fontSize: 13, color: Colors.textPrimary },
  messageList: { padding: 16, gap: 12, paddingBottom: 8 },
  bubble: { maxWidth: '85%', borderRadius: 18, padding: 14, gap: 8 },
  userBubble: { alignSelf: 'flex-end', backgroundColor: Colors.primary, borderBottomRightRadius: 4 },
  assistantBubble: { alignSelf: 'flex-start', backgroundColor: Colors.surface, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: Colors.border },
  bubbleText: { fontSize: 15, lineHeight: 22 },
  userText: { color: '#000', fontWeight: '500' },
  assistantText: { color: Colors.textPrimary },
  adjustmentBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primaryDim, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  adjustmentText: { fontSize: 11, color: Colors.primary, fontWeight: '600', flex: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, padding: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  input: { flex: 1, backgroundColor: Colors.surface, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border, maxHeight: 100 },
  sendButton: { backgroundColor: Colors.primary, borderRadius: 20, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  sendDisabled: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
});
