import { createContext, useCallback, useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Keyboard, ScrollView, TextInput, type ScrollViewProps } from 'react-native';

export const FormFocusContext = createContext<(() => void) | null>(null);

export function FormScrollView({
  ref, onScroll, onLayout, ...props
}: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const scroll = useRef<ScrollView>(null);
  const focused = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(null);
  const offset = useRef(0);
  const frame = useRef<number | null>(null);
  useImperativeHandle(ref, () => scroll.current!, []);

  const reveal = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const input = focused.current;
      const view = scroll.current;
      if (!input || !view || input !== TextInput.State.currentlyFocusedInput()) return;

      view.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) => {
        input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
          if (input !== TextInput.State.currentlyFocusedInput() || !inputHeight || !height) return;
          const bottom = Math.min(top + height, Keyboard.metrics()?.screenY ?? Infinity);
          const visibleHeight = bottom - top - 24;
          if (visibleHeight <= 0) return;
          const delta = inputTop < top
            ? inputTop - top - 12
            : inputTop + Math.min(inputHeight, visibleHeight) + 12 - bottom;
          if (inputTop < top || delta > 0) view.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
        });
      });
    });
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', reveal);
    const change = Keyboard.addListener('keyboardDidChangeFrame', reveal);
    return () => {
      show.remove();
      change.remove();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [reveal]);

  return (
    <FormFocusContext.Provider value={() => {
      focused.current = TextInput.State.currentlyFocusedInput();
      reveal();
    }}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEventThrottle={16}
        {...props}
        onLayout={event => { onLayout?.(event); reveal(); }}
        onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; onScroll?.(event); }}
      />
    </FormFocusContext.Provider>
  );
}
