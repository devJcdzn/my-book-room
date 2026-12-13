import { useLayoutEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, type ModalProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

export function TransitionModal({ animationType = 'fade', sheet, ...props }: ModalProps & { sheet?: boolean }) {
  const reduceMotion = useReducedMotion();
  if (sheet) return <SheetModal {...props} reduceMotion={reduceMotion} />;
  return <Modal {...props} animationType={reduceMotion ? 'none' : animationType} />;
}

function SheetModal({ visible = true, children, onDismiss, reduceMotion, ...props }: ModalProps & { reduceMotion: boolean }) {
  const [presented, setPresented] = useState(visible);
  const [retainedContent, setRetainedContent] = useState(children);
  if (visible && retainedContent !== children) setRetainedContent(children);
  if (visible && !presented) setPresented(true);
  const wantsPresentation = useRef(visible);
  const wasPresented = useRef(false);
  const progress = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ opacity: progress.get() }));

  useLayoutEffect(() => {
    wantsPresentation.current = visible;
    if (visible) wasPresented.current = true;
  }, [visible]);

  useLayoutEffect(() => {
    const finishExit = () => {
      if (!wantsPresentation.current) setPresented(false);
    };
    progress.set(withTiming(visible ? 1 : 0, {
      duration: reduceMotion ? 0 : visible ? 200 : 165,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
    }, finished => {
      if (finished && !visible) scheduleOnRN(finishExit);
    }));
  }, [progress, reduceMotion, visible]);

  useLayoutEffect(() => {
    if (Platform.OS === 'ios' || presented || visible || !wasPresented.current) return;
    const frame = requestAnimationFrame(() => {
      wasPresented.current = false;
      onDismiss?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [onDismiss, presented, visible]);

  return (
    <Modal {...props} statusBarTranslucent={false} visible={presented} animationType="none" onDismiss={onDismiss}>
      <Animated.View style={[styles.content, style]} pointerEvents={visible ? 'auto' : 'none'}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.content}>
          <SafeAreaView edges={['top']} style={styles.content}>
            {visible ? children : retainedContent}
          </SafeAreaView>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({ content: { flex: 1 } });
