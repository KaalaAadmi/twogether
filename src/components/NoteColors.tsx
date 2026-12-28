import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { NOTE_COLORS } from '@convex/rules';
import { useMutation } from 'convex/react';
import { Alert, Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';

const NAMES = ['Butter', 'Periwinkle', 'Rose', 'Mint', 'Lilac', 'Peach'];

/** Row of swatches for a note or goal; the first (outlined) one clears the colour. */
export function NoteColors({ id, color }: { id: Id<'notes'>; color: string | null }) {
  const set = useMutation(api.notes.setColor);
  const pick = (c: string | null) => set({ id, color: c }).catch(() => Alert.alert("Couldn't save", 'Check your connection and try again.'));
  return (
    <View accessibilityRole="radiogroup" className="flex-row flex-wrap items-center gap-3">
      <Pressable accessibilityRole="radio" accessibilityLabel="No colour" accessibilityState={{ selected: !color }} onPress={() => pick(null)} hitSlop={4} className="size-9 items-center justify-center rounded-full border border-line bg-surf">
        {!color && <Icon name="check" size={16} color="ink" />}
      </Pressable>
      {NOTE_COLORS.map((c, i) => (
        <Pressable key={c} accessibilityRole="radio" accessibilityLabel={NAMES[i]} accessibilityState={{ selected: color === c }} onPress={() => pick(c)} hitSlop={4} className="size-9 items-center justify-center rounded-full border border-line" style={{ backgroundColor: c }}>
          {color === c && <Icon name="check" size={16} color="#221D24" />}
        </Pressable>
      ))}
    </View>
  );
}
