// Moves focus through the Editor's fields: Return goes to the next one and is Done on the last.
import { useCallback, useMemo, useRef } from 'react';
import { Keyboard, type TextInputProps } from 'react-native';

import { nextField } from './fieldEntry';
import type { TextInputRef } from './TextFieldRow';

export interface FieldFocus {
  /** Ref for a field's TextInput. */
  register(key: string): (input: TextInputRef | null) => void;
  /** Return's look and action for a one-line field. */
  returnProps(key: string): Partial<TextInputProps> & { onNext(): void };
}

export function useFieldFocus(order: readonly string[]): FieldFocus {
  const inputs = useRef(new Map<string, TextInputRef>());
  const refs = useRef(new Map<string, (input: TextInputRef | null) => void>());

  const register = useCallback((key: string) => {
    let ref = refs.current.get(key);
    if (!ref) {
      ref = (input) => {
        if (input) inputs.current.set(key, input);
        else inputs.current.delete(key);
      };
      refs.current.set(key, ref);
    }
    return ref;
  }, []);

  return useMemo(
    () => ({
      register,
      returnProps(key) {
        const next = nextField(order, key);
        const onNext = () => {
          const input = next === null ? undefined : inputs.current.get(next);
          if (input) input.focus();
          else Keyboard.dismiss();
        };
        return {
          returnKeyType: next === null ? 'done' : 'next',
          submitBehavior: next === null ? 'blurAndSubmit' : 'submit',
          onSubmitEditing: onNext,
          onNext,
        };
      },
    }),
    [order, register]
  );
}
