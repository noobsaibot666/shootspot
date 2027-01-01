import { GEAR_CREDITS, MIT_TEXT, TRADEMARK_NOTE } from '@shootspot/shared/gear';
import { Linking, Text, View } from 'react-native';
import { space, type, useTheme } from '../theme/tokens';
import { Body, Heading, ListRow, Screen } from '../ui';

const open = (url: string) => void Linking.openURL(url).catch(() => {});

/** Data sources of the weather and the viewfinder, with the credit and licence text their licences ask for. */
export default function Credits() {
  const t = useTheme();
  return (
    <Screen scroll padded={false}>
      <View style={{ padding: space.lg }}>
        <Body>
          The viewfinder's camera list comes from three open projects. We combined them, removed
          duplicates and left out sizes that could not be right. Thank you to everyone who maintains
          them.
        </Body>
      </View>
      {GEAR_CREDITS.map((credit) => (
        <View key={credit.name}>
          <View style={{ paddingHorizontal: space.lg, gap: space.xs }}>
            <Heading>{credit.name}</Heading>
            <Body muted>
              {credit.author}. {credit.note}
            </Body>
          </View>
          <ListRow icon="globe" label="Project" onPress={() => open(credit.url)} />
          <ListRow
            icon="flag"
            label="Licence"
            value={credit.licence}
            onPress={() => open(credit.licenceUrl)}
          />
        </View>
      ))}
      <View style={{ paddingHorizontal: space.lg, gap: space.xs }}>
        <Heading>Open-Meteo</Heading>
        <Body muted>
          Weather forecast and terrain height on location pages. We round the values and work out
          the light and the time the sun clears the hills from them.
        </Body>
      </View>
      <ListRow icon="globe" label="Project" onPress={() => open('https://open-meteo.com/')} />
      <ListRow
        icon="flag"
        label="Licence"
        value="CC BY 4.0"
        onPress={() => open('https://creativecommons.org/licenses/by/4.0/')}
      />
      <View style={{ paddingHorizontal: space.lg, gap: space.lg }}>
        <Body muted>{TRADEMARK_NOTE}</Body>
        <Heading>MIT licence</Heading>
        <Text style={[type.caption, { color: t.muted }]}>{MIT_TEXT}</Text>
      </View>
    </Screen>
  );
}
