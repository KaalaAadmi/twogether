import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { api } from '@convex/_generated/api';
import { useAction, useMutation, useQuery } from 'convex/react';

import { Line, Pill } from '@/components/Pickers';
import { COLORS, colorName, localDate, timeOf } from '@/lib/calendar';
import { msg } from '@/lib/error';

const MIN = 60_000, DAY = 86_400_000;
const dateLabel = (ms: number) => new Date(ms).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' });

function When({ label, value, allDay, onChange }: { label: string; value: number; allDay: boolean; onChange: (ms: number) => void }) {
  return (
    <Line label={label}>
      <Pill label={`${label} date`} mode="date" value={value} onChange={onChange} text={dateLabel(value)} />
      {!allDay && <Pill label={`${label} time`} mode="time" value={value} onChange={onChange} text={timeOf(value)} />}
    </Line>
  );
}

// New event, or edit when `edit` (a Google event id) is given.
export default function NewEvent() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const existing = useQuery(api.calendar.event, edit ? { googleEventId: edit } : 'skip');
  if (edit && existing === undefined) return null;
  return <Form key={edit ?? 'new'} init={existing ?? undefined} />;
}

function Form({ init }: { init?: NonNullable<ReturnType<typeof useQuery<typeof api.calendar.event>>> }) {
  const save = useAction(api.calendar.save);
  const setDefault = useMutation(api.calendar.setColor);
  const me = useQuery(api.users.me);
  const calName = me?.couple?.calendarName;
  const [title, setTitle] = useState(init?.title ?? '');
  const [place, setPlace] = useState(init?.location ?? '');
  const [allDay, setAllDay] = useState(init?.allDay ?? false);
  const [start, setStart] = useState(() => {
    if (init) return init.allDay ? Date.parse(`${init.start}T12:00:00`) : Date.parse(init.start);
    const d = new Date(); d.setMinutes(0, 0, 0); return d.getTime() + 3_600_000;
  });
  const [end, setEnd] = useState(() => (init ? (init.allDay ? Date.parse(`${init.end}T12:00:00`) - DAY : Date.parse(init.end)) : start + 3_600_000));
  const [color, setColor] = useState<string | undefined>(init?.colorId);
  const [busy, setBusy] = useState(false);
  const shown = color ?? me?.member?.defaultColorId;

  const onStart = (ms: number) => { setEnd((e) => e + (ms - start)); setStart(ms); }; // keep the duration
  const onEnd = (ms: number) => setEnd(ms > start ? ms : allDay ? start : start + 15 * MIN); // never end before the start
  const submit = async () => {
    setBusy(true);
    try {
      await save({
        ...(init && { googleEventId: init.googleEventId }),
        title, allDay, location: place, ...(color && { colorId: color }),
        start: allDay ? localDate(start) : new Date(start).toISOString(),
        end: allDay ? localDate(end + DAY) : new Date(end).toISOString(), // Google's all-day end is exclusive
      });
      router.back();
    } catch (e) {
      setBusy(false);
      Alert.alert("Couldn't save", msg(e));
    }
  };

  return (
    <ScrollView className="bg-bg" contentContainerClassName="gap-4 p-5 pb-10" keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <TextInput accessibilityLabel="Event title" value={title} onChangeText={setTitle} maxLength={200} placeholder="Title, e.g. Pottery class" placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
      <View className="overflow-hidden rounded-2xl border border-line bg-surf">
        <Line label="All day"><Switch accessibilityLabel="All day" className="self-center" value={allDay} onValueChange={setAllDay} /></Line>
        <View className="h-px bg-line" />
        <When label="Starts" value={start} allDay={allDay} onChange={onStart} />
        <View className="h-px bg-line" />
        <When label="Ends" value={end} allDay={allDay} onChange={onEnd} />
      </View>
      <TextInput accessibilityLabel="Location" value={place} onChangeText={setPlace} maxLength={200} placeholder="Location (optional)" placeholderTextColor="#9A8F97" className="min-h-12 rounded-2xl border border-line bg-surf px-4 text-base text-ink" />
      <Text className="text-muted">Calendar: <Text className="font-semibold text-ink">{calName ?? 'Shared calendar'}</Text></Text>
      <View className="gap-2">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted">Colour · {colorName(shown, me?.couple?.calendarColor)}</Text>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-3">
          {COLORS.map(([id, name, hex]) => (
            <Pressable key={id} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ selected: shown === id }} onPress={() => setColor(id)} hitSlop={4} className="size-11 items-center justify-center rounded-full" style={{ backgroundColor: hex, borderWidth: shown === id ? 3 : 0, borderColor: '#221D24' }} />
          ))}
        </View>
        {!!color && color !== me?.member?.defaultColorId && (
          <Pressable accessibilityRole="button" onPress={() => setDefault({ colorId: color }).then(() => Alert.alert('Saved', `${colorName(color)} is now your default.`)).catch(() => Alert.alert("Couldn't save", 'Check your connection.'))} className="min-h-11 justify-center">
            <Text className="font-semibold text-accent">Make {colorName(color)} my default</Text>
          </Pressable>
        )}
        <Text className="text-xs text-muted">Apple Calendar ignores event colours. They show in TwoGether and Google Calendar.</Text>
      </View>
      <Pressable accessibilityRole="button" disabled={busy} onPress={submit} className="min-h-12 items-center justify-center rounded-2xl bg-ink active:scale-[0.98]" style={{ opacity: busy ? 0.5 : 1 }}>
        <Text className="font-bold text-bg">{busy ? 'Saving…' : 'Save'}</Text>
      </Pressable>
    </ScrollView>
  );
}
