import { Image } from 'expo-image';
import { View, type ViewStyle } from 'react-native';
import { shotPhoto, type Shot } from './shots';

/** A shot in the shape of its frame; the part the phone could not see stays black. */
export function ShotImage({ shot, style }: { shot: Shot; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          aspectRatio: shot.aspect,
          backgroundColor: '#000',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Image
        source={{ uri: shotPhoto(shot.id).uri }}
        style={{ width: `${shot.cover.x * 100}%`, height: `${shot.cover.y * 100}%` }}
        contentFit="fill"
        accessibilityLabel={shot.title || 'Shot'}
      />
    </View>
  );
}
