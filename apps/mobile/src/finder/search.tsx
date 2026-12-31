import { TextInput, View } from 'react-native';
import { radius, space, type, useTheme } from '../theme/tokens';
import { Icon } from '../ui/icon';

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, ' ');

/** Every typed word has to appear, in any order and ignoring punctuation: "fx 6", "fx6". */
export function matches(query: string, text: string): boolean {
  const spaced = plain(text);
  const joined = spaced.replaceAll(' ', '');
  const words = plain(query).split(' ').filter(Boolean);
  return words.every((w) => spaced.includes(w) || joined.includes(w));
}

export function SearchField(props: {
  value: string;
  onChange(v: string): void;
  placeholder: string;
}) {
  const t = useTheme();
  return (
    <View
      style={{
        margin: space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        backgroundColor: t.surface,
        borderRadius: radius.control,
        paddingHorizontal: space.md,
      }}
    >
      <Icon name="search" size={18} color={t.muted} />
      <TextInput
        accessibilityLabel={props.placeholder}
        placeholder={props.placeholder}
        placeholderTextColor={t.muted}
        value={props.value}
        onChangeText={props.onChange}
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="while-editing"
        style={[type.body, { flex: 1, minHeight: 48, color: t.ink }]}
      />
    </View>
  );
}
